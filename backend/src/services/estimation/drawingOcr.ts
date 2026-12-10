import fs from "fs";

/**
 * OCR a PNG with tesseract.js. Returns plain text (may be empty on failure).
 */
export async function ocrPng(pngPath: string): Promise<{ text: string; confidence: number }> {
  if (!fs.existsSync(pngPath)) {
    throw new Error("OCR image not found");
  }
  try {
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker("eng");
    try {
      const {
        data: { text, confidence },
      } = await worker.recognize(pngPath);
      return {
        text: String(text || "").trim(),
        confidence: typeof confidence === "number" ? confidence / 100 : 0.5,
      };
    } finally {
      await worker.terminate().catch(() => undefined);
    }
  } catch (err: any) {
    return { text: "", confidence: 0 };
  }
}
