import fs from "fs";
import path from "path";
import { extractDimensionalProposalsFromPdf } from "../services/dimensionalInspection/dimensionalExtractionEngine";
import {
  compareProposalsToGroundTruth,
  exclusionRegionsForBalloonFixture,
  type BalloonGroundTruthFile,
} from "../services/dimensionalInspection/extraction/dimensionalExtractionHarness";
import { buildDraftRowsFromExtraction } from "../services/dimensionalInspection/dimensionalExtractionService";

const FIXTURE_DIR = path.resolve(__dirname, "fixtures/balloon-drawings");
const BALLOON_PDF = path.join(FIXTURE_DIR, "balloon_drawings_all_6.pdf");
const GROUND_TRUTH = path.join(FIXTURE_DIR, "balloon_drawings_ground_truth.json");
const hasFixture = fs.existsSync(BALLOON_PDF) && fs.existsSync(GROUND_TRUTH);

(hasFixture ? describe : describe.skip)("balloon draft row refs (service-level pure apply)", () => {
  const gt = JSON.parse(fs.readFileSync(GROUND_TRUTH, "utf8")) as BalloonGroundTruthFile;
  const regions = exclusionRegionsForBalloonFixture(gt);

  it("draft rows[].ref equals GT ref for all 36 pages", async () => {
    const mismatches: string[] = [];

    for (const pg of gt.pages) {
      const res = await extractDimensionalProposalsFromPdf(BALLOON_PDF, { page: pg.page, exclusionRegions: regions });
      const slice = compareProposalsToGroundTruth(res.proposals, pg.rows, regions, pg.page);
      const rows = buildDraftRowsFromExtraction([], res.proposals);

      for (const rr of slice.rowResults) {
        if (rr.status !== "match" || !rr.proposal) continue;
        const row = rows.find(
          (r) => (r.extractionMetaJson as { proposalKey?: string })?.proposalKey === rr.proposal!.key
        );
        if (row?.ref !== rr.ref) {
          mismatches.push(`p${pg.page} gtRef=${rr.ref} rowRef=${row?.ref} key=${rr.proposal.key}`);
        }
      }
    }

    expect(mismatches).toEqual([]);
  });
});
