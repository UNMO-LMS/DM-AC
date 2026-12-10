import { PDFDocument } from "pdf-lib";
import {
  mergeTravelerWithReportPdfs,
  parseAppendVersionIds,
} from "../services/jobTravelerPdfMerge";

async function minimalPdf(width: number, height: number): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.addPage([width, height]);
  return Buffer.from(await doc.save());
}

describe("parseAppendVersionIds", () => {
  it("parses comma-separated unique ids", () => {
    expect(parseAppendVersionIds("3,1,3,2")).toEqual([3, 1, 2]);
  });

  it("returns empty for blank", () => {
    expect(parseAppendVersionIds("")).toEqual([]);
    expect(parseAppendVersionIds(undefined)).toEqual([]);
  });
});

describe("mergeTravelerWithReportPdfs", () => {
  it("returns traveler unchanged when no reports", async () => {
    const traveler = await minimalPdf(612, 792);
    const out = await mergeTravelerWithReportPdfs(traveler, []);
    expect(out.equals(traveler)).toBe(true);
  });

  it("appends reports in order preserving page count", async () => {
    const traveler = await minimalPdf(612, 792);
    const r1 = await minimalPdf(400, 600);
    const r2 = await PDFDocument.create();
    r2.addPage([500, 700]);
    r2.addPage([300, 400]);
    const r2Buf = Buffer.from(await r2.save());

    const merged = await mergeTravelerWithReportPdfs(traveler, [r1, r2Buf]);
    const parsed = await PDFDocument.load(merged);
    expect(parsed.getPageCount()).toBe(4);

    const p0 = parsed.getPage(0).getSize();
    expect(p0.width).toBeCloseTo(612, 0);
    const p2 = parsed.getPage(2).getSize();
    expect(p2.width).toBeCloseTo(500, 0);
  });

  it("supports none selected via empty list at controller layer", () => {
    expect(parseAppendVersionIds("")).toEqual([]);
  });
});
