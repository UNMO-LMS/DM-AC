import fs from "fs";
import path from "path";
import { extractDimensionalProposalsFromPdf } from "../services/dimensionalInspection/dimensionalExtractionEngine";
import {
  compareBalloonRefsOnMatchedRows,
  exclusionRegionsForBalloonFixture,
  PR1_BALLOON_MIN_MATCHED,
  PR2_BALLOON_MIN_MATCHED,
  PR3_BALLOON_FULL_MIN_MATCHED,
  PR6_BALLOON_REF_MIN_MATCHED,
  summarizeHarness,
  compareProposalsToGroundTruth,
  type BalloonGroundTruthFile,
  type HarnessReport,
} from "../services/dimensionalInspection/extraction/dimensionalExtractionHarness";
import { extractPageGraphics } from "../shared/pdf";
import { performance } from "perf_hooks";

const FIXTURE_DIR = path.resolve(__dirname, "fixtures/balloon-drawings");
const BALLOON_PDF = path.join(FIXTURE_DIR, "balloon_drawings_all_6.pdf");
const GROUND_TRUTH = path.join(FIXTURE_DIR, "balloon_drawings_ground_truth.json");
const hasFixture = fs.existsSync(BALLOON_PDF) && fs.existsSync(GROUND_TRUTH);

(hasFixture ? describe : describe.skip)("balloon link + ref harness (PR-6d/e)", () => {
  const gt = JSON.parse(fs.readFileSync(GROUND_TRUTH, "utf8")) as BalloonGroundTruthFile;
  const regions = exclusionRegionsForBalloonFixture(gt);

  it("links balloonRef to GT on matched rows + preserves dimension ratchets", async () => {
    const report: HarnessReport = {
      pages: [],
      totals: { matched: 0, partial: 0, missing: 0, extras: 0, tableLeaks: 0, circledDigitFalsePositives: 0 },
    };
    let balloonRefMatched = 0;
    let leaderTotal = 0;
    let nearestTotal = 0;
    const perPage: string[] = [];

    const heapBeforeMb = process.memoryUsage().heapUsed / 1e6;
    const mem0 = process.memoryUsage().heapUsed;
    const t0 = performance.now();

    for (const pg of gt.pages) {
      const pageT0 = performance.now();
      await extractPageGraphics(BALLOON_PDF, pg.page);
      const pageGraphicsMs = performance.now() - pageT0;

      const res = await extractDimensionalProposalsFromPdf(BALLOON_PDF, { page: pg.page, exclusionRegions: regions });
      const slice = compareProposalsToGroundTruth(res.proposals, pg.rows, regions, pg.page);
      report.pages.push({ page: pg.page, drawingId: pg.drawingId, ...slice });
      report.totals.matched += slice.matched;
      report.totals.partial += slice.partial;
      report.totals.missing += slice.missing;
      report.totals.extras += slice.extras.length;
      report.totals.tableLeaks += slice.tableLeaks.length;
      report.totals.circledDigitFalsePositives += slice.circledDigitFalsePositives.length;

      const refSlice = compareBalloonRefsOnMatchedRows(res.proposals, pg.rows, regions, pg.page);
      balloonRefMatched += refSlice.matched;

      const stats = res.balloonLinkStats ?? { leader: 0, nearest: 0, unlinked: 0, ambiguous: 0 };
      leaderTotal += stats.leader;
      nearestTotal += stats.nearest;

      perPage.push(
        `p${pg.page} links leader=${stats.leader} nearest=${stats.nearest} balloonRefMatch=${refSlice.matched}/6 graphicsMs=${pageGraphicsMs.toFixed(0)} refMismatch=${refSlice.mismatches.map((m) => `${m.expected}->${m.got}`).join(",") || "—"}`
      );
    }

    const elapsedMs = performance.now() - t0;
    const heapAfterMb = process.memoryUsage().heapUsed / 1e6;
    const memPeak = process.memoryUsage().heapUsed - mem0;

    // eslint-disable-next-line no-console
    console.log(perPage.join("\n"));
    // eslint-disable-next-line no-console
    console.log(
      `PR-6d/e totals: balloonRefMatched=${balloonRefMatched} leader=${leaderTotal} nearest=${nearestTotal} extractMs=${elapsedMs.toFixed(0)} heapBeforeMB=${heapBeforeMb.toFixed(1)} heapAfterMB=${heapAfterMb.toFixed(1)} heapDeltaMB=${(memPeak / 1e6).toFixed(1)}`
    );
    // eslint-disable-next-line no-console
    console.log(summarizeHarness(report));

    expect(report.totals.extras).toBe(0);
    expect(report.totals.tableLeaks).toBe(0);
    expect(report.totals.circledDigitFalsePositives).toBe(0);
    expect(report.totals.matched).toBeGreaterThanOrEqual(PR3_BALLOON_FULL_MIN_MATCHED);
    expect(report.totals.matched).toBeGreaterThanOrEqual(PR1_BALLOON_MIN_MATCHED);
    expect(report.totals.matched).toBeGreaterThanOrEqual(PR2_BALLOON_MIN_MATCHED);
    expect(balloonRefMatched).toBeGreaterThanOrEqual(PR6_BALLOON_REF_MIN_MATCHED);
  });
});
