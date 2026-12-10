import fs from "fs";
import path from "path";
import { OcrPageResult, OcrWordBox } from "./types";

/**
 * Resolves the directory containing the bundled `eng.traineddata` file so Tesseract
 * runs 100% locally with zero runtime network downloads.
 */
export function resolveBundledTessdataDir(): string {
  const envDir = process.env.TESSDATA_DIR?.trim();
  const candidates = [
    ...(envDir ? [path.resolve(envDir)] : []),
    path.resolve(__dirname, "../../../../backend"),
    path.resolve(__dirname, "../../.."),
    path.resolve(process.cwd(), "backend"),
    path.resolve(process.cwd()),
  ];

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "eng.traineddata"))) {
      return dir;
    }
  }

  throw new Error(
    `Bundled eng.traineddata not found. Checked: ${candidates.join(", ")}`
  );
}

/**
 * Parses Tesseract TSV level-5 word entries into bounding boxes and confidence scores.
 */
export function parseTesseractTsv(tsv: string): OcrWordBox[] {
  if (!tsv || !tsv.trim()) return [];
  return tsv
    .trim()
    .split("\n")
    .slice(1)
    .filter((line) => line.startsWith("5\t"))
    .map((line) => {
      const c = line.split("\t");
      const x0 = Number(c[6]) || 0;
      const y0 = Number(c[7]) || 0;
      const w = Number(c[8]) || 0;
      const h = Number(c[9]) || 0;
      return {
        text: String(c[11] || "").trim(),
        x0,
        y0,
        x1: x0 + w,
        y1: y0 + h,
        confidence: Number(c[10]) || 0,
      };
    })
    .filter((w) => w.text.length > 0);
}

export type OcrOptions = {
  lang?: string;
  langPath?: string;
};

/**
 * Runs Tesseract OCR on a PNG buffer or file path using a fresh worker per call
 * (avoids the singleton worker state regression seen in the spike) and bundled local traineddata.
 */
export async function ocrPageBuffer(
  imageInput: Buffer | string,
  options: OcrOptions = {}
): Promise<OcrPageResult> {
  const buf = typeof imageInput === "string" ? fs.readFileSync(imageInput) : imageInput;
  const lang = options.lang ?? "eng";
  const langPath = options.langPath ?? resolveBundledTessdataDir();

  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker(lang, 1, {
    langPath,
    gzip: false,
    cacheMethod: "none",
  });

  try {
    const { data } = await worker.recognize(buf, {}, { tsv: true });
    const words = parseTesseractTsv(String((data as any)?.tsv || ""));
    const avgConf =
      words.length > 0 ? words.reduce((sum, w) => sum + w.confidence, 0) / words.length : 0;
    return {
      words,
      fullText: String(data?.text || ""),
      avgConf,
    };
  } finally {
    await worker.terminate().catch(() => undefined);
  }
}

export async function ocrPageFile(
  pngPath: string,
  options: OcrOptions = {}
): Promise<OcrPageResult> {
  if (!fs.existsSync(pngPath)) {
    throw new Error(`OCR image file not found: ${pngPath}`);
  }
  return ocrPageBuffer(fs.readFileSync(pngPath), options);
}
