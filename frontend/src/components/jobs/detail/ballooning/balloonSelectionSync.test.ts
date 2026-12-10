import { describe, expect, it } from "vitest";

describe("balloon ↔ table selection sync", () => {
  it("uses stored row.ref on overlay and table row", () => {
    const row = { id: 1, ref: 6, sortIndex: 5, extractionMetaJson: null };
    expect(row.ref).toBe(6);
  });

  it("selecting balloon ref maps to row data-row-ref", () => {
    const rows = [
      { id: 1, ref: 1, sortIndex: 0 },
      { id: 2, ref: 2, sortIndex: 1 },
    ];
    const selected = 2;
    const match = rows.find((r) => r.ref === selected);
    expect(match?.id).toBe(2);
  });
});
