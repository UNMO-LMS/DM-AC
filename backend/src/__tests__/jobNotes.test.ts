import {
  appendJobNotes,
  dedupeJobNoteLines,
  jobNotesContainsMarker,
  JOB_NOTES_MAX_CHARS,
} from "../utils/jobNotes";

describe("jobNotes", () => {
  it("appends a line to existing notes", () => {
    expect(appendJobNotes("line one", "line two")).toBe("line one\nline two");
  });

  it("truncates from the start when over the max length", () => {
    const existing = "x".repeat(JOB_NOTES_MAX_CHARS);
    const result = appendJobNotes(existing, "new note");
    expect(result.length).toBeLessThanOrEqual(JOB_NOTES_MAX_CHARS + 30);
    expect(result).toContain("new note");
    expect(result).toContain("older notes truncated");
  });

  it("detects stable receive markers", () => {
    const marker = "Blank PO replacement (PO#00023) received on GRN-FREE-MES-002";
    const notes = `[9/9/2026] ${marker}: 1 x item #61. Awaiting admin`;
    expect(jobNotesContainsMarker(notes, marker)).toBe(true);
  });

  it("dedupes repeated lines ignoring date stamps", () => {
    const notes = [
      "[9/9/2026, 10:00:00] Blank PO replacement (PO#00023) received on GRN-FREE-MES-002: 1 x item #61.",
      "[9/9/2026, 10:01:00] Blank PO replacement (PO#00023) received on GRN-FREE-MES-002: 1 x item #61.",
      "unique line",
    ].join("\n");
    const deduped = dedupeJobNoteLines(notes);
    expect(deduped.split("\n")).toHaveLength(2);
    expect(deduped).toContain("unique line");
  });
});
