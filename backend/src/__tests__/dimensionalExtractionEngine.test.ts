import fs from "fs";
import {
  extractDimensionalProposalsFromPdf,
  type DimensionalRowProposal,
} from "../services/dimensionalInspection/dimensionalExtractionEngine";
import {
  computeMergedRowsForDraft,
  EXTRACTION_TIMEOUT_MS,
  isExtractionRunStale,
  withExtractionTimeout,
} from "../services/dimensionalInspection/dimensionalExtractionService";
import { JobDimensionalPlanRow } from "../entity/JobDimensionalPlanRow";

const FIXTURES = {
  vector: "/Users/prom2/Downloads/TEST-TUBE-001_vector.pdf",
  scan: "/Users/prom2/Downloads/TEST-TUBE-001_scan.pdf",
  knl: "/Users/prom2/Downloads/KNL0036 rfq.pdf",
  answerKey: "/Users/prom2/Downloads/TEST-TUBE-001_answer_key.json",
};

function hasFile(p: string): boolean {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
}

const testIfFixtures =
  hasFile(FIXTURES.vector) &&
  hasFile(FIXTURES.scan) &&
  hasFile(FIXTURES.knl) &&
  hasFile(FIXTURES.answerKey)
    ? test
    : test.skip;

function makeRow(partial: Partial<JobDimensionalPlanRow> & { id: number }): JobDimensionalPlanRow {
  return Object.assign(new JobDimensionalPlanRow(), {
    planVersionId: 1,
    sortIndex: 0,
    ref: 1,
    dimensionText: "",
    minValue: null,
    maxValue: null,
    source: "manual",
    confidence: "manual",
    locked: false,
    extractionMetaJson: null,
    ...partial,
  });
}

describe("PR 3 — dimensionalExtractionEngine & merge rules", () => {
  test("computeMergedRowsForDraft preserves locked rows untouched and skips duplicate proposals", () => {
    const lockedEdited = makeRow({
      id: 10,
      sortIndex: 0,
      ref: 1,
      dimensionText: "2.280",
      minValue: "2.275",
      maxValue: "2.285",
      source: "general_tolerance",
      confidence: "manual",
      locked: true,
      extractionMetaJson: { proposalKey: "linear:2.280" },
    });

    const unlockedStale = makeRow({
      id: 11,
      sortIndex: 1,
      ref: 2,
      dimensionText: "OLD_UNLOCKED",
      locked: false,
    });

    const proposals: DimensionalRowProposal[] = [
      {
        key: "linear:2.280",
        dimensionText: "2.280",
        minValue: null,
        maxValue: null,
        source: "general_tolerance",
        confidence: "high",
        extractionMetaJson: {},
      },
      {
        key: "note:radius:0.005/0.01",
        dimensionText: "Radius edges",
        minValue: "0.005",
        maxValue: "0.01",
        source: "note_derived",
        confidence: "high",
        extractionMetaJson: {},
      },
    ];

    const merged = computeMergedRowsForDraft([lockedEdited, unlockedStale], proposals);
    expect(merged.lockedKept).toHaveLength(1);
    expect(merged.lockedKept[0].id).toBe(10);
    expect(merged.lockedKept[0].minValue).toBe("2.275");
    expect(merged.unlockedToRemove).toHaveLength(1);
    expect(merged.unlockedToRemove[0].id).toBe(11);
    expect(merged.skippedLockedCount).toBe(1);
    expect(merged.proposalsToInsert).toHaveLength(1);
    expect(merged.proposalsToInsert[0].dimensionText).toBe("Radius edges");
  });

  test("withExtractionTimeout rejects when promise exceeds timeout", async () => {
    const slow = new Promise<string>((resolve) => setTimeout(() => resolve("ok"), 150));
    await expect(withExtractionTimeout(slow, 25)).rejects.toThrow(/timed out/i);
  });

  testIfFixtures(
    "TEST-TUBE-001_vector.pdf extracts 5/5 answer-key rows via text_layer with low confidence on angle & rotated rows",
    async () => {
      const answerKey = JSON.parse(fs.readFileSync(FIXTURES.answerKey, "utf8"));
      const res = await extractDimensionalProposalsFromPdf(FIXTURES.vector, { page: 1 });

      expect(res.mode).toBe("text_layer");
      expect(res.header.units).toBe("IN");
      expect(res.header.drawingNo).toBe("TEST-TUBE-001");
      expect(res.proposals).toHaveLength(answerKey.rows.length);

      const diam1 = res.proposals.find((p) => p.dimensionText.includes("0.745") && p.dimensionText.includes("0.755"));
      expect(diam1).toBeDefined();
      expect(diam1?.source).toBe("limit_stack");
      expect(diam1?.confidence).toBe("high");
      expect(Number(diam1?.minValue)).toBeCloseTo(0.745, 5);
      expect(Number(diam1?.maxValue)).toBeCloseTo(0.755, 5);

      const angle2 = res.proposals.find((p) => p.dimensionText.includes("56°40"));
      expect(angle2).toBeDefined();
      expect(angle2?.confidence).toBe("low");
      expect(angle2?.minValue).toBeNull();
      expect(angle2?.maxValue).toBeNull();

      const wall3 = res.proposals.find((p) => p.dimensionText.includes("0.065") && p.dimensionText.includes("0.075"));
      expect(wall3).toBeDefined();
      expect(wall3?.source).toBe("limit_stack");
      expect(wall3?.confidence).toBe("low"); // rotated 90 deg -> must be low confidence

      const len4 = res.proposals.find((p) => p.dimensionText === "2.280");
      expect(len4).toBeDefined();
      expect(len4?.source).toBe("general_tolerance");
      expect(len4?.minValue).toBeNull(); // general tolerance never auto-invents min/max
      expect(len4?.maxValue).toBeNull();

      const rad5 = res.proposals.find((p) => p.dimensionText === "Radius edges");
      expect(rad5).toBeDefined();
      expect(rad5?.source).toBe("note_derived");
      expect(Number(rad5?.minValue)).toBeCloseTo(0.005, 5);
      expect(Number(rad5?.maxValue)).toBeCloseTo(0.01, 5);
    },
    60000
  );

  testIfFixtures(
    "TEST-TUBE-001_scan.pdf falls back to ocr_whole @ 300 DPI and extracts easy rows (3/5)",
    async () => {
      const res = await extractDimensionalProposalsFromPdf(FIXTURES.scan, { page: 1, ocrDpi: 300 });
      expect(res.mode).toBe("ocr_whole");
      expect(res.dpi).toBe(300);
      expect(res.header.units).toBe("IN");
      expect(res.proposals.length).toBeGreaterThanOrEqual(3);

      expect(res.proposals.some((p) => p.dimensionText.includes("0.745") && p.dimensionText.includes("0.755"))).toBe(true);
      expect(res.proposals.some((p) => p.dimensionText === "2.280")).toBe(true);
      expect(res.proposals.some((p) => p.dimensionText === "Radius edges")).toBe(true);
    },
    90000
  );

  testIfFixtures(
    "KNL0036 rfq.pdf falls back to ocr_whole @ 300 DPI and extracts easy rows (2/5: 2.280 + Radius edges)",
    async () => {
      const res = await extractDimensionalProposalsFromPdf(FIXTURES.knl, { page: 1, ocrDpi: 300 });
      expect(res.mode).toBe("ocr_whole");
      expect(res.dpi).toBe(300);
      expect(res.header.units).toBe("IN");
      expect(res.proposals.some((p) => p.dimensionText === "2.280")).toBe(true);
      expect(res.proposals.some((p) => p.dimensionText === "Radius edges")).toBe(true);
    },
    90000
  );
});

describe("dimensional extraction run staleness", () => {
  it("treats pending/running older than timeout as stale", () => {
    const createdAt = new Date(Date.now() - EXTRACTION_TIMEOUT_MS - 1000);
    expect(
      isExtractionRunStale({ status: "pending", startedAt: null, createdAt }, Date.now(), EXTRACTION_TIMEOUT_MS)
    ).toBe(true);
    expect(
      isExtractionRunStale(
        { status: "running", startedAt: new Date(Date.now() - EXTRACTION_TIMEOUT_MS - 500), createdAt },
        Date.now(),
        EXTRACTION_TIMEOUT_MS
      )
    ).toBe(true);
    expect(
      isExtractionRunStale({ status: "completed", startedAt: createdAt, createdAt }, Date.now(), EXTRACTION_TIMEOUT_MS)
    ).toBe(false);
  });
});
