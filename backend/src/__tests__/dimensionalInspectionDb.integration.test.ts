import "reflect-metadata";
import { QueryFailedError } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { JobDimensionalPlan } from "../entity/JobDimensionalPlan";
import {
  DIMENSIONAL_DRAFT_SLOT,
  JobDimensionalPlanVersion,
} from "../entity/JobDimensionalPlanVersion";
import { JobDimensionalPlanRow } from "../entity/JobDimensionalPlanRow";
import { assertDimensionalIntegrationDatabaseAllowed } from "./helpers/dimensionalIntegrationDbGuard";
import {
  createDimensionalIntegrationTestJob,
  removeDimensionalIntegrationTestJob,
  type DimensionalIntegrationFixture,
} from "./helpers/dimensionalIntegrationTestJob";

const runDb = process.env.DIMENSIONAL_DB_INTEGRATION === "1";

(runDb ? describe : describe.skip)(
  "Dimensional Inspection DB constraints (DIMENSIONAL_DB_INTEGRATION=1)",
  () => {
    let jobId: number;
    let planId: number;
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

    it("second plan for the same job fails (UQ_DIM_PLAN_JOB)", async () => {
      const planRepo = AppDataSource.getRepository(JobDimensionalPlan);
      const first = planRepo.create({ salesOrderItemJobId: jobId, createdByUserId: null });
      const saved = await planRepo.save(first);
      planId = saved.id;

      const dup = planRepo.create({ salesOrderItemJobId: jobId, createdByUserId: null });
      await expect(planRepo.save(dup)).rejects.toBeInstanceOf(QueryFailedError);
    });

    it("second draft on the same plan fails (UQ_DIM_ONE_DRAFT)", async () => {
      const versionRepo = AppDataSource.getRepository(JobDimensionalPlanVersion);
      await versionRepo.save(
        versionRepo.create({
          planId,
          versionNo: 1,
          status: "draft",
          draftSlot: DIMENSIONAL_DRAFT_SLOT,
          drawingPage: 1,
        })
      );
      await expect(
        versionRepo.save(
          versionRepo.create({
            planId,
            versionNo: 2,
            status: "draft",
            draftSlot: DIMENSIONAL_DRAFT_SLOT,
            drawingPage: 1,
          })
        )
      ).rejects.toBeInstanceOf(QueryFailedError);
    });

    it("multiple final versions succeed (draft_slot NULL)", async () => {
      const versionRepo = AppDataSource.getRepository(JobDimensionalPlanVersion);
      const v3 = await versionRepo.save(
        versionRepo.create({
          planId,
          versionNo: 3,
          status: "final",
          draftSlot: null,
          units: "IN",
          drawingPage: 1,
        })
      );
      const v4 = await versionRepo.save(
        versionRepo.create({
          planId,
          versionNo: 4,
          status: "final",
          draftSlot: null,
          units: "IN",
          drawingPage: 1,
        })
      );
      expect(v3.draftSlot).toBeNull();
      expect(v4.draftSlot).toBeNull();
    });

    it("duplicate version_no on the same plan fails", async () => {
      const versionRepo = AppDataSource.getRepository(JobDimensionalPlanVersion);
      await expect(
        versionRepo.save(
          versionRepo.create({
            planId,
            versionNo: 3,
            status: "final",
            draftSlot: null,
            units: "IN",
            drawingPage: 1,
          })
        )
      ).rejects.toBeInstanceOf(QueryFailedError);
    });

    it("duplicate (plan_version_id, ref) fails; units NULL by default on new version", async () => {
      const versionRepo = AppDataSource.getRepository(JobDimensionalPlanVersion);
      const version = await versionRepo.findOne({ where: { planId, versionNo: 1 } });
      expect(version).toBeTruthy();
      expect(version!.units).toBeNull();

      const rowRepo = AppDataSource.getRepository(JobDimensionalPlanRow);
      await rowRepo.save(
        rowRepo.create({
          planVersionId: version!.id,
          sortIndex: 0,
          ref: 1,
          dimensionText: "2.280",
          source: "manual",
          confidence: "manual",
        })
      );
      await expect(
        rowRepo.save(
          rowRepo.create({
            planVersionId: version!.id,
            sortIndex: 1,
            ref: 1,
            dimensionText: "dup",
            source: "manual",
            confidence: "manual",
          })
        )
      ).rejects.toBeInstanceOf(QueryFailedError);
    });
  }
);
