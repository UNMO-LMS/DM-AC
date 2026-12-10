import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobDimensionalPlan } from "../entity/JobDimensionalPlan";
import { JobDimensionalPlanRow } from "../entity/JobDimensionalPlanRow";
import { JobDimensionalPlanVersion } from "../entity/JobDimensionalPlanVersion";
import {
  createPlanVersion,
  finalizePlanVersion,
  patchPlanVersion,
  replaceVersionRows,
} from "../services/dimensionalInspection/dimensionalInspectionPlanService";
import { assertDimensionalIntegrationDatabaseAllowed } from "./helpers/dimensionalIntegrationDbGuard";
import {
  createDimensionalIntegrationTestJob,
  removeDimensionalIntegrationTestJob,
  type DimensionalIntegrationFixture,
} from "./helpers/dimensionalIntegrationTestJob";

const runDb = process.env.DIMENSIONAL_DB_INTEGRATION === "1";

const PDF_PATH = "uploads/__tests__/dimensional-final-immutability.pdf";
const PDF_SHA = "a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456";

type FinalSnapshot = {
  version: Record<string, unknown>;
  rows: Record<string, unknown>[];
};

function snapshotFinalVersion(version: JobDimensionalPlanVersion, rows: JobDimensionalPlanRow[]): FinalSnapshot {
  return {
    version: {
      status: version.status,
      draftSlot: version.draftSlot,
      drawingAttachmentRef: version.drawingAttachmentRef,
      drawingPage: version.drawingPage,
      drawingFilePath: version.drawingFilePath,
      drawingFileSha256: version.drawingFileSha256,
      units: version.units,
      headerSnapshotJson: version.headerSnapshotJson,
      versionNo: version.versionNo,
    },
    rows: rows
      .slice()
      .sort((a, b) => a.sortIndex - b.sortIndex)
      .map((r) => ({
        ref: r.ref,
        sortIndex: r.sortIndex,
        dimensionText: r.dimensionText,
        minValue: r.minValue,
        maxValue: r.maxValue,
        source: r.source,
        confidence: r.confidence,
        locked: r.locked,
        extractionMetaJson: r.extractionMetaJson,
      })),
  };
}

(runDb ? describe : describe.skip)(
  "PR5 — final immutability after fork + draft edits (DIMENSIONAL_DB_INTEGRATION=1)",
  () => {
    let jobId: number;
    let planId: number | null = null;
    let fixture: DimensionalIntegrationFixture;

    beforeAll(async () => {
      assertDimensionalIntegrationDatabaseAllowed();
      if (!AppDataSource.isInitialized) {
        await AppDataSource.initialize();
      }
      fixture = await createDimensionalIntegrationTestJob();
      jobId = fixture.jobId;
    });

    afterAll(async () => {
      if (planId) {
        const planRepo = AppDataSource.getRepository(JobDimensionalPlan);
        const plan = await planRepo.findOne({ where: { id: planId } });
        if (plan) await planRepo.remove(plan);
      }
      if (fixture) await removeDimensionalIntegrationTestJob(fixture);
      if (AppDataSource.isInitialized) await AppDataSource.destroy();
    });

    it("forking and editing a draft leaves the final version rows, refs, meta, and PDF fields unchanged", async () => {
      const versionRepo = AppDataSource.getRepository(JobDimensionalPlanVersion);
      const rowRepo = AppDataSource.getRepository(JobDimensionalPlanRow);

      let draft = await createPlanVersion(jobId, null, { drawingPage: 2 });
      planId = (
        await versionRepo.findOne({
          where: { id: draft.id },
          relations: ["plan"],
        })
      )?.planId ?? null;
      expect(planId).toBeTruthy();

      await patchPlanVersion(jobId, draft.id, { units: "IN" });
      await versionRepo.update(draft.id, {
        drawingFilePath: PDF_PATH,
        drawingFileSha256: PDF_SHA,
        headerSnapshotJson: { part: "IMMU-TEST", rev: "A" },
      });

      const meta = { balloonRef: 3, probe: "final-meta" };
      draft = await replaceVersionRows(jobId, draft.id, [
        {
          dimensionText: "2.500",
          minValue: "2.49",
          maxValue: "2.51",
          source: "manual",
          confidence: "manual",
          locked: false,
          extractionMetaJson: meta,
        },
        {
          dimensionText: "1.000",
          minValue: null,
          maxValue: null,
          source: "limit_stack",
          confidence: "high",
          locked: true,
          extractionMetaJson: { balloonRef: 7 },
        },
      ]);

      const finalDetail = await finalizePlanVersion(jobId, draft.id, null);
      const finalId = finalDetail.id;

      const finalVersionBefore = await versionRepo.findOneOrFail({ where: { id: finalId } });
      const finalRowsBefore = await rowRepo.find({
        where: { planVersionId: finalId },
        order: { sortIndex: "ASC" },
      });
      const beforeJson = JSON.stringify(snapshotFinalVersion(finalVersionBefore, finalRowsBefore));

      const forked = await createPlanVersion(jobId, null, { fromVersionId: finalId });
      expect(forked.status).toBe("draft");
      expect(forked.rows.length).toBe(2);

      await replaceVersionRows(
        jobId,
        forked.id,
        forked.rows.map((r, idx) => ({
          id: r.id,
          sortIndex: idx,
          dimensionText: idx === 0 ? "EDITED-DRAFT-ONLY" : r.dimensionText,
          minValue: r.minValue,
          maxValue: r.maxValue,
          source: r.source,
          confidence: r.confidence,
          locked: r.locked,
          extractionMetaJson: { ...(r.extractionMetaJson ?? {}), touched: true },
        }))
      );

      const finalVersionAfter = await versionRepo.findOneOrFail({ where: { id: finalId } });
      const finalRowsAfter = await rowRepo.find({
        where: { planVersionId: finalId },
        order: { sortIndex: "ASC" },
      });
      const afterJson = JSON.stringify(snapshotFinalVersion(finalVersionAfter, finalRowsAfter));

      expect(afterJson).toBe(beforeJson);

      const draftRows = await rowRepo.find({ where: { planVersionId: forked.id } });
      expect(draftRows.some((r) => r.dimensionText === "EDITED-DRAFT-ONLY")).toBe(true);
    });
  }
);
