import { PDFDocument } from "pdf-lib";

/**
 * Append report PDFs after the traveler. Each source page keeps its own size/orientation.
 */
export async function mergeTravelerWithReportPdfs(
  travelerPdf: Buffer,
  reportPdfs: Buffer[]
): Promise<Buffer> {
  if (!reportPdfs.length) return travelerPdf;

  const merged = await PDFDocument.create();
  const traveler = await PDFDocument.load(travelerPdf, { ignoreEncryption: true });
  const travelerPages = await merged.copyPages(traveler, traveler.getPageIndices());
  for (const p of travelerPages) merged.addPage(p);

  for (const buf of reportPdfs) {
    if (!buf?.length) continue;
    const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
    const copied = await merged.copyPages(doc, doc.getPageIndices());
    for (const p of copied) merged.addPage(p);
  }

  const out = await merged.save();
  return Buffer.from(out);
}

export function parseAppendVersionIds(raw: unknown): number[] {
  if (raw == null || raw === "") return [];
  const parts = Array.isArray(raw)
    ? raw.flatMap((v) => String(v).split(","))
    : String(raw).split(",");
  const ids: number[] = [];
  const seen = new Set<number>();
  for (const p of parts) {
    const n = Number(p.trim());
    if (!Number.isFinite(n) || n <= 0 || seen.has(n)) continue;
    seen.add(n);
    ids.push(n);
  }
  return ids;
}
