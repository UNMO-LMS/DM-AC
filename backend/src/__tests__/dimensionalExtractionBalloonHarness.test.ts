import fs from "fs";
import path from "path";
import { extractDimensionalProposalsFromPdf } from "../services/dimensionalInspection/dimensionalExtractionEngine";
import {
  compareProposalsToGroundTruth,
  exclusionRegionsForBalloonFixture,
  isBilateralRowTol,
  isSymmetricPlusMinusTol,
  PR1_BALLOON_MIN_MATCHED,
  PR2_BALLOON_MIN_MATCHED,
  PR3_BALLOON_FULL_MIN_MATCHED,
  pr1SymmetricRows,
  pr2BilateralRows,
  summarizeHarness,
  type BalloonGroundTruthFile,
  type HarnessReport,
} from "../services/dimensionalInspection/extraction/dimensionalExtractionHarness";

const FIXTURE_DIR = path.resolve(__dirname, "fixtures/balloon-drawings");
const BALLOON_PDF = path.join(FIXTURE_DIR, "balloon_drawings_all_6.pdf");
const GROUND_TRUTH = path.join(FIXTURE_DIR, "balloon_drawings_ground_truth.json");

const hasBalloonFixture = fs.existsSync(BALLOON_PDF) && fs.existsSync(GROUND_TRUTH);

(hasBalloonFixture ? describe : describe.skip)("balloon drawings benchmark harness", () => {
  const gt = JSON.parse(fs.readFileSync(GROUND_TRUTH, "utf8")) as BalloonGroundTruthFile;
  const regions = exclusionRegionsForBalloonFixture(gt);
  const pr1Rows = pr1SymmetricRows(gt);
  const pr2Rows = pr2BilateralRows(gt);

  it("PR-1 scope: 22 symmetric ± rows in ground truth", () => {
    expect(pr1Rows.length).toBe(22);
    expect(pr1Rows.filter((r) => !isSymmetricPlusMinusTol(r.tol))).toHaveLength(0);
  });

  it("PR-2 scope: 14 bilateral rows in ground truth", () => {
    expect(pr2Rows.length).toBe(14);
    expect(pr2Rows.filter((r) => !isBilateralRowTol(r.tol))).toHaveLength(0);
  });

  it("produces harness report with PR-1 and PR-2 ratchets", async () => {
    const report: HarnessReport = {
      pages: [],
      totals: {
        matched: 0,
        partial: 0,
        missing: 0,
        extras: 0,
        tableLeaks: 0,
        circledDigitFalsePositives: 0,
      },
    };

    const pr1MatchedByRef: number[] = [];
    const pr2MatchedByRef: number[] = [];

    for (const pg of gt.pages) {
      const res = await extractDimensionalProposalsFromPdf(BALLOON_PDF, {
        page: pg.page,
        exclusionRegions: regions,
      });
      const slice = compareProposalsToGroundTruth(res.proposals, pg.rows, regions, pg.page);
      report.pages.push({
        page: pg.page,
        drawingId: pg.drawingId,
        ...slice,
      });
      report.totals.matched += slice.matched;
      report.totals.partial += slice.partial;
      report.totals.missing += slice.missing;
      report.totals.extras += slice.extras.length;
      report.totals.tableLeaks += slice.tableLeaks.length;
      report.totals.circledDigitFalsePositives += slice.circledDigitFalsePositives.length;

      for (const rr of slice.rowResults) {
        if (rr.status === "match" && isSymmetricPlusMinusTol(rr.groundTruth.tol)) {
          pr1MatchedByRef.push(rr.ref);
        }
        if (rr.status === "match" && isBilateralRowTol(rr.groundTruth.tol)) {
          pr2MatchedByRef.push(rr.ref);
        }
      }
    }

    expect(report.totals.tableLeaks).toBe(0);
    expect(report.totals.circledDigitFalsePositives).toBe(0);
    expect(report.totals.extras).toBe(0);

    const pr1Matched = pr1MatchedByRef.length;
    const pr2Matched = pr2MatchedByRef.length;
    const fullMatched = report.totals.matched;
    expect(pr1Matched).toBeGreaterThanOrEqual(PR1_BALLOON_MIN_MATCHED);
    expect(pr2Matched).toBeGreaterThanOrEqual(PR2_BALLOON_MIN_MATCHED);
    expect(fullMatched).toBeGreaterThanOrEqual(PR3_BALLOON_FULL_MIN_MATCHED);

    // eslint-disable-next-line no-console
    console.log(summarizeHarness(report));
    // eslint-disable-next-line no-console
    console.log(`PR-1 symmetric matches: ${pr1Matched}/${pr1Rows.length}`, pr1MatchedByRef.sort((a, b) => a - b));
    // eslint-disable-next-line no-console
    console.log(`PR-2 bilateral matches: ${pr2Matched}/${pr2Rows.length}`, pr2MatchedByRef.sort((a, b) => a - b));
    // eslint-disable-next-line no-console
    console.log(`PR-3 full fixture matches: ${fullMatched}/36`);
  });
});
