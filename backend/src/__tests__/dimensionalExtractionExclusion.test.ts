import fs from "fs";
import path from "path";
import {
  extractDimensionalProposalsFromPdf,
  extractProposalsFromTextItems,
} from "../services/dimensionalInspection/dimensionalExtractionEngine";
import {
  EXCLUSION_MOSTLY_INSIDE_RATIO,
  filterTextItemsByExclusionRegions,
  proposalUsesExcludedText,
  textItemMostlyInsideExclusion,
  type DimensionalExclusionRegion,
} from "../services/dimensionalInspection/extraction/exclusionRegions";
import { inferInspectionTableExclusionRegions } from "./helpers/dimensionalExclusionTestUtils";
import type { PdfTextItem } from "../shared/pdf/types";
import {
  compareProposalsToGroundTruth,
  exclusionRegionsForBalloonFixture,
  type BalloonGroundTruthFile,
} from "../services/dimensionalInspection/extraction/dimensionalExtractionHarness";
import { extractTextItems } from "../shared/pdf/extractTextItems";

const FIXTURE_DIR = path.resolve(__dirname, "fixtures/balloon-drawings");
const BALLOON_PDF = path.join(FIXTURE_DIR, "balloon_drawings_all_6.pdf");
const GROUND_TRUTH = path.join(FIXTURE_DIR, "balloon_drawings_ground_truth.json");

const hasBalloonFixture = fs.existsSync(BALLOON_PDF) && fs.existsSync(GROUND_TRUTH);

function countTableLimitStacks(
  proposals: Awaited<ReturnType<typeof extractDimensionalProposalsFromPdf>>["proposals"],
  regions: DimensionalExclusionRegion[]
): number {
  return proposals.filter(
    (p) => p.source === "limit_stack" && proposalUsesExcludedText(p.extractionMetaJson, regions)
  ).length;
}

(hasBalloonFixture ? describe : describe.skip)("dimensional extraction — exclusionRegions (PR-0)", () => {
  const gt = JSON.parse(fs.readFileSync(GROUND_TRUTH, "utf8")) as BalloonGroundTruthFile;
  const regions = exclusionRegionsForBalloonFixture(gt);

  it("requires exclusionRegions for balloon benchmark pages (table must not drive stacks)", async () => {
    const page = 1;
    const pageRegions = regions.filter((r) => r.page === page);

    const unmasked = await extractDimensionalProposalsFromPdf(BALLOON_PDF, { page });
    const masked = await extractDimensionalProposalsFromPdf(BALLOON_PDF, { page, exclusionRegions: regions });

    expect(countTableLimitStacks(unmasked.proposals, pageRegions)).toBeGreaterThan(0);
    expect(countTableLimitStacks(masked.proposals, pageRegions)).toBe(0);
  });

  it("filterTextItemsByExclusionRegions removes inspection table text on page 1", async () => {
    const all = await extractTextItems(BALLOON_PDF);
    const page1 = all.items.filter((i) => i.page === 1);
    const filtered = filterTextItemsByExclusionRegions(page1, regions.filter((r) => r.page === 1));
    expect(filtered.length).toBeLessThan(page1.length);
    expect(filtered.some((i) => /INSPECTION REPORT/i.test(i.str))).toBe(false);
    expect(filtered.some((i) => i.x >= 540 && i.y >= 330)).toBe(false);
  });

  it("fails CI gate: all 6 pages have zero table leaks when mask is applied", async () => {
    for (const pg of gt.pages) {
      const res = await extractDimensionalProposalsFromPdf(BALLOON_PDF, {
        page: pg.page,
        exclusionRegions: regions,
      });
      const pageRegions = regions.filter((r) => r.page === pg.page);
      const leaks = countTableLimitStacks(res.proposals, pageRegions);
      const pureTableLinear = res.proposals.filter((p) => {
        const items = (p.extractionMetaJson?.items as { x?: number }[] | undefined) ?? [];
        return items.some((it) => typeof it.x === "number" && it.x >= 540);
      });
      expect(leaks).toBe(0);
      expect(pureTableLinear.length).toBe(0);
    }
  });

  it("omitting exclusionRegions allows table leaks on page 1 (production has no auto-mask)", async () => {
    const pg = gt.pages[0];
    const unmasked = await extractDimensionalProposalsFromPdf(BALLOON_PDF, { page: pg.page });
    const pageRegions = regions.filter((r) => r.page === pg.page);
    const report = compareProposalsToGroundTruth(unmasked.proposals, pg.rows, pageRegions, pg.page);
    expect(report.tableLeaks.length).toBeGreaterThan(0);
  });
});

describe("dimensional extraction — exclusionRegions unit", () => {
  it("returns all items when regions undefined", () => {
    const items = [{ str: "1.00", x: 600, y: 400, width: 10, height: 8, rotationDeg: 0, page: 1 }];
    expect(filterTextItemsByExclusionRegions(items, undefined)).toHaveLength(1);
  });

  it("keeps callouts straddling mask edge (bbox mostly outside)", () => {
    const region: DimensionalExclusionRegion = {
      page: 1,
      x0: 540,
      y0: 330,
      x1: 900,
      y1: 580,
      label: "table",
    };
    const straddling: PdfTextItem = {
      str: "150.0 ±0.1",
      x: 518,
      y: 273,
      width: 48,
      height: 10,
      rotationDeg: 0,
      page: 1,
    };
    const mostlyInside: PdfTextItem = {
      str: "INSPECTION REPORT",
      x: 556,
      y: 480,
      width: 120,
      height: 10,
      rotationDeg: 0,
      page: 1,
    };
    expect(textItemMostlyInsideExclusion(straddling, [region], EXCLUSION_MOSTLY_INSIDE_RATIO)).toBe(false);
    expect(textItemMostlyInsideExclusion(mostlyInside, [region])).toBe(true);
    const kept = filterTextItemsByExclusionRegions([straddling, mostlyInside], [region]);
    expect(kept.map((i) => i.str)).toEqual(["150.0 ±0.1"]);
  });

  it("inferInspectionTableExclusionRegions detects INSPECTION REPORT pages", async () => {
    if (!hasBalloonFixture) return;
    const all = await extractTextItems(BALLOON_PDF);
    const inferred = inferInspectionTableExclusionRegions(all.items, 1);
    expect(inferred.length).toBeGreaterThan(0);
    expect(inferred[0].page).toBe(1);
  });
});
