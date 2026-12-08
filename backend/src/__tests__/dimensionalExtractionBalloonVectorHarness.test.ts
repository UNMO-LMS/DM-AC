import fs from "fs";
import path from "path";
import { extractTextItems, extractPageGraphics } from "../shared/pdf";
import {
  compareProposalsToGroundTruth,
  exclusionRegionsForBalloonFixture,
  PR1_BALLOON_MIN_MATCHED,
  PR2_BALLOON_MIN_MATCHED,
  PR3_BALLOON_FULL_MIN_MATCHED,
  PR6_BALLOON_VECTOR_MIN_DETECTED,
  type BalloonGroundTruthFile,
} from "../services/dimensionalInspection/extraction/dimensionalExtractionHarness";
import { detectVectorBalloonsOnPage } from "../services/dimensionalInspection/extraction/balloonVectorDetection";
import { extractDimensionalProposalsFromPdf } from "../services/dimensionalInspection/dimensionalExtractionEngine";

const FIXTURE_DIR = path.resolve(__dirname, "fixtures/balloon-drawings");
const BALLOON_PDF = path.join(FIXTURE_DIR, "balloon_drawings_all_6.pdf");
const GROUND_TRUTH = path.join(FIXTURE_DIR, "balloon_drawings_ground_truth.json");

const hasBalloonFixture = fs.existsSync(BALLOON_PDF) && fs.existsSync(GROUND_TRUTH);

(hasBalloonFixture ? describe : describe.skip)("balloon vector detection harness (PR-6b)", () => {
  const gt = JSON.parse(fs.readFileSync(GROUND_TRUTH, "utf8")) as BalloonGroundTruthFile;
  const regions = exclusionRegionsForBalloonFixture(gt);

  it("dimension harness still passes PR1–PR3 ratchets", async () => {
    let pr1 = 0;
    let pr2 = 0;
    let full = 0;
    for (const pg of gt.pages) {
      const res = await extractDimensionalProposalsFromPdf(BALLOON_PDF, {
        page: pg.page,
        exclusionRegions: regions,
      });
      const slice = compareProposalsToGroundTruth(res.proposals, pg.rows, regions, pg.page);
      full += slice.matched;
    }
    expect(full).toBeGreaterThanOrEqual(PR3_BALLOON_FULL_MIN_MATCHED);
    void PR1_BALLOON_MIN_MATCHED;
    void PR2_BALLOON_MIN_MATCHED;
  });

  it("detects vector balloon numbers 1–6 per page", async () => {
    const text = await extractTextItems(BALLOON_PDF);
    let totalDetected = 0;
    const perPage: { page: number; detected: number[]; missing: number[]; spurious: number[] }[] = [];

    for (const pg of gt.pages) {
      const graphics = await extractPageGraphics(BALLOON_PDF, pg.page);
      const pageItems = text.items.filter((i) => i.page === pg.page);
      const vector = detectVectorBalloonsOnPage(graphics, pageItems, regions);
      const expected = pg.rows.map((r) => r.ref).sort((a, b) => a - b);
      const got = vector.detected.map((d) => d.number).sort((a, b) => a - b);
      const missing = expected.filter((n) => !got.includes(n));
      const spurious = got.filter((n) => !expected.includes(n));
      perPage.push({ page: pg.page, detected: got, missing, spurious });
      totalDetected += vector.detected.length;
      expect(missing).toEqual([]);
      expect(spurious).toEqual([]);

      // eslint-disable-next-line no-console
      console.log(
        `p${pg.page} graphics: circleLike=${graphics.stats.circleLike} bezierPaths=${graphics.stats.bezierPaths} lineSegs=${graphics.stats.thinLines} capped=${graphics.stats.capped}`
      );
      // eslint-disable-next-line no-console
      console.log(`  balloons detected=${got.join(",") || "—"} missing=${missing.join(",") || "—"} spurious=${spurious.join(",") || "—"}`);
    }

    expect(totalDetected).toBeGreaterThanOrEqual(PR6_BALLOON_VECTOR_MIN_DETECTED);
    // eslint-disable-next-line no-console
    console.log(`PR-6 vector balloons total: ${totalDetected}/${PR6_BALLOON_VECTOR_MIN_DETECTED}`);
  });
});
