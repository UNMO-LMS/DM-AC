import { describe, expect, it } from "vitest";
import type { DimensionalPlanSummaryResponse } from "../../../../api/jobDimensionalInspectionApi";
import { buildBallooningHistoryEntries } from "./buildBallooningHistory";

describe("buildBallooningHistoryEntries", () => {
  it("includes draft and finals newest first", () => {
    const summary: DimensionalPlanSummaryResponse = {
      plan: { id: 1, salesOrderItemJobId: 1, notes: null, createdAt: "", updatedAt: "" },
      draft: {
        id: 10,
        planId: 1,
        versionNo: 2,
        status: "draft",
        drawingPage: 1,
        drawingFilePath: "/a/draft.pdf",
        drawingFileSha256: null,
        units: "MM",
        finalizedAt: null,
        pdfPath: null,
        pdfGeneratedAt: null,
        sourceSupersedesVersionId: null,
        createdAt: "2026-01-02",
        updatedAt: "2026-01-02",
      },
      finals: [
        {
          id: 5,
          planId: 1,
          versionNo: 1,
          status: "final",
          drawingPage: 1,
          drawingFilePath: "/a/final.pdf",
          drawingFileSha256: null,
          units: "MM",
          finalizedAt: "2026-01-01",
          pdfPath: "x.pdf",
          pdfGeneratedAt: "2026-01-01",
          sourceSupersedesVersionId: null,
          createdAt: "2026-01-01",
          updatedAt: "2026-01-01",
        },
      ],
      versions: [],
    };
    summary.versions = [summary.draft!, summary.finals[0]];
    const entries = buildBallooningHistoryEntries(summary, { 10: 3, 5: 6 }, { 10: "draft.pdf", 5: "final.pdf" });
    expect(entries).toHaveLength(2);
    expect(entries[0]?.kind).toBe("draft");
    expect(entries[0]?.rowCount).toBe(3);
    expect(entries[1]?.fileName).toBe("final.pdf");
  });

  it("uses reportDisplayName for finalized versions", () => {
    const summary: DimensionalPlanSummaryResponse = {
      plan: { id: 1, salesOrderItemJobId: 1, notes: null, createdAt: "", updatedAt: "" },
      draft: null,
      finals: [
        {
          id: 5,
          planId: 1,
          versionNo: 1,
          status: "final",
          drawingPage: 1,
          drawingFilePath: "/a/final.pdf",
          drawingFileSha256: null,
          units: "MM",
          finalizedAt: "2026-01-01",
          pdfPath: "x.pdf",
          pdfGeneratedAt: "2026-01-01",
          sourceSupersedesVersionId: null,
          createdAt: "2026-01-01",
          updatedAt: "2026-01-01",
          reportDisplayName:
            "SI-QC-043 Inspection Report - JOB-1 - IT-1 - v1 - 2026-01-01.pdf",
        },
      ],
      versions: [],
    };
    summary.versions = [...summary.finals];
    const historyNamed = buildBallooningHistoryEntries(summary, { 5: 6 }, {});
    expect(historyNamed[0]?.fileName).toBe(
      "SI-QC-043 Inspection Report - JOB-1 - IT-1 - v1 - 2026-01-01.pdf"
    );
  });
});
