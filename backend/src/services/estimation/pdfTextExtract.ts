import fs from "fs";

export type PdfTextExtractResult = {
  pageCount: number;
  text: string;
  charCount: number;
  /** 0–1 heuristic: how much title-block signal is present */
  titleBlockScore: number;
  signals: Record<string, boolean>;
};

export function scoreTitleBlock(text: string): { score: number; signals: Record<string, boolean> } {
  const t = text || "";
  const signals: Record<string, boolean> = {
    drawingNo:
      /\bdrawing\s*(?:no|number)\b/i.test(t) ||
      /\b[A-Z]{1,3}-\d{2,}(?:-[A-Z]{1,3})?-\d{3,}\b/.test(t) ||
      /\b\d{5,7}\b/.test(t),
    title:
      /\btitle\b/i.test(t) ||
      /retaining|bracket|plate|housing|nut|shaft|actuator|\brod\b/i.test(t),
    material:
      /\bmaterial\s*:/i.test(t) ||
      /\b(duplex|stainless|aluminium|aluminum|mild steel|titanium|brass|steel|aisi)\b/i.test(t),
    revision: /\brev\.?\b|\brevision\b/i.test(t),
    thread:
      /\bM\d{1,3}\s*x\s*[\d.,]+/i.test(t) ||
      /\b\d+\/\d+\s*-\s*\d+\s*UN[CF]\b/i.test(t),
    tolerance: /\bISO\s*2768|\bRa\s*[\d.,]+|±\s*[\d.,/]+/i.test(t),
  };
  const keys = Object.keys(signals);
  const hits = keys.filter((k) => signals[k]).length;
  return { score: keys.length ? hits / keys.length : 0, signals };
}

/**
 * Extract text layer from a PDF (pdf-parse v2 PDFParse API).
 */
export async function extractPdfTextLayer(filePath: string): Promise<PdfTextExtractResult> {
  if (!fs.existsSync(filePath)) {
    throw new Error("PDF file not found");
  }
  const buffer = fs.readFileSync(filePath);
  if (!buffer.length) {
    throw new Error("PDF is empty");
  }

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { PDFParse } = require("pdf-parse");
  if (!PDFParse) {
    throw new Error("pdf-parse PDFParse unavailable");
  }

  const parser = new PDFParse({ data: buffer });
  const result = await parser.getText();
  const text = String(result?.text || "")
    .replace(/\u0000/g, " ")
    .trim();
  const pageCount = Number(result?.total ?? 1) || 1;
  const { score, signals } = scoreTitleBlock(text);

  return {
    pageCount,
    text,
    charCount: text.length,
    titleBlockScore: score,
    signals,
  };
}
