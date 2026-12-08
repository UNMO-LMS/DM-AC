import fs from "fs";
import path from "path";
import { extractDimensionalProposalsFromPdf } from "../services/dimensionalInspection/dimensionalExtractionEngine";
import {
  compareBalloonRefsOnMatchedRows,
  compareProposalsToGroundTruth,
  type BalloonGroundTruthFile,
} from "../services/dimensionalInspection/extraction/dimensionalExtractionHarness";

const NO_TABLE_DIR = path.resolve(__dirname, "fixtures/balloon-drawings/no-inspection-table");
const GROUND_TRUTH = path.resolve(__dirname, "fixtures/balloon-drawings/balloon_drawings_ground_truth.json");

const PAGE_PDF_RE = /^balloon_drawings_page_(\d+)_no_table\.pdf$/;

function formatFailureReport(
  page: number,
  pdfBase: string,
  proposalsCount: number,
  slice: ReturnType<typeof compareProposalsToGroundTruth>
): string {
  const missing = slice.rowResults
    .filter((r) => r.status !== "match")
    .map((r) => `ref ${r.ref} (${r.groundTruth.nominal} ${r.groundTruth.tol}): ${r.status}`);
  return [
    `Page ${page} (${pdfBase}): expected 6 rows, got ${proposalsCount}.`,
    `match=${slice.matched} partial=${slice.partial} missing=${slice.missing} extras=${slice.extras.length} tableLeaks=${slice.tableLeaks.length}`,
    missing.length ? `Row issues: ${missing.join("; ")}` : "",
    slice.extras.length
      ? `Extras: ${slice.extras.map((p) => p.dimensionText).join(" | ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

const hasGroundTruth = fs.existsSync(GROUND_TRUTH);
const pagePdfs = hasGroundTruth
  ? fs
      .readdirSync(NO_TABLE_DIR)
      .filter((f) => PAGE_PDF_RE.test(f))
      .sort((a, b) => {
        const na = Number(PAGE_PDF_RE.exec(a)?.[1] ?? 0);
        const nb = Number(PAGE_PDF_RE.exec(b)?.[1] ?? 0);
        return na - nb;
      })
  : [];

const hasFixtures = hasGroundTruth && pagePdfs.length === 6;

(hasFixtures ? describe : describe.skip)(
  "production extraction — no-inspection-table per-page PDFs (no exclusionRegions)",
  () => {
    const gt = JSON.parse(fs.readFileSync(GROUND_TRUTH, "utf8")) as BalloonGroundTruthFile;

    const cases = pagePdfs.map((filename) => ({
      filename,
      page: Number(PAGE_PDF_RE.exec(filename)![1]),
    }));

    it.each(cases)(
      "page $page ($filename): 6 rows, GT texts, no table leaks, balloonRef 1..6",
      async ({ filename, page }) => {
      const pdfPath = path.join(NO_TABLE_DIR, filename);
      const groundRows = gt.pages.find((p) => p.page === page)?.rows;
      expect(groundRows).toBeDefined();
      expect(groundRows!.length).toBe(6);

      const res = await extractDimensionalProposalsFromPdf(pdfPath, { page: 1 });
      const slice = compareProposalsToGroundTruth(res.proposals, groundRows!, undefined, page);

      if (
        res.proposals.length !== 6 ||
        slice.matched !== 6 ||
        slice.partial !== 0 ||
        slice.missing !== 0 ||
        slice.extras.length > 0 ||
        slice.tableLeaks.length > 0
      ) {
        throw new Error(formatFailureReport(page, filename, res.proposals.length, slice));
      }

      const refs = compareBalloonRefsOnMatchedRows(res.proposals, groundRows!, undefined, page);
      if (refs.matched !== 6 || refs.mismatches.length > 0) {
        throw new Error(
          `Page ${page} balloonRef mismatches: ${refs.mismatches
            .map((m) => `ref ${m.ref} expected ${m.expected} got ${m.got ?? "null"}`)
            .join("; ")}`
        );
      }

      const balloonRefs = res.proposals
        .map((p) => p.extractionMetaJson?.balloonRef)
        .filter((n): n is number => typeof n === "number")
        .sort((a, b) => a - b);
      expect(balloonRefs).toEqual([1, 2, 3, 4, 5, 6]);
      }
    );
  }
);
