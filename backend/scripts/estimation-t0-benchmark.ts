/**
 * T0 benchmark helper — text-path baseline on a PDF (+ optional Ollama map).
 * Usage: npx ts-node scripts/estimation-t0-benchmark.ts /path/to/drawing.pdf
 */
import fs from "fs";
import path from "path";

async function main() {
  const pdfPath = process.argv[2] || path.join(process.env.HOME || "", "Downloads/sample.pdf");
  if (!fs.existsSync(pdfPath)) {
    console.error("PDF not found:", pdfPath);
    process.exit(1);
  }

  const { extractPdfTextLayer } = await import("../src/services/estimation/pdfTextExtract");
  const { heuristicExtract } = await import("../src/services/estimation/drawingExtractionService");

  const t0 = Date.now();
  const text = await extractPdfTextLayer(pdfPath);
  const textMs = Date.now() - t0;
  const heur = heuristicExtract(text.text, "text");

  const report = {
    file: pdfPath,
    hostMemoryHintGb: 8,
    visionProvider: "ollama",
    recommendedVisionModel: "qwen2.5vl:3b",
    notes: [
      "VPS documented as ~8GB RAM CPU-only — prefer small VL for last-resort only.",
      "Two additional client drawings were not provided; benchmark limited to this PDF.",
      "Primary path for Inventor exports: text layer (this sample scores high).",
    ],
    textPath: {
      pageCount: text.pageCount,
      charCount: text.charCount,
      titleBlockScore: text.titleBlockScore,
      signals: text.signals,
      elapsedMs: textMs,
    },
    heuristicFields: {
      partNumber: heur.partNumber,
      title: heur.title,
      revision: heur.revision,
      materialFamily: heur.materialFamily,
      materialGrade: heur.materialGrade,
      threads: heur.threads,
      generalTolerance: heur.generalTolerance,
      surfaceFinish: heur.surfaceFinish,
      confidence: heur.confidence,
      missingFields: heur.missingFields,
    },
    fieldAccuracyVsExpected700299: {
      partNumber: heur.partNumber === "700299",
      title: Boolean(heur.title && /Penetrator Retaining Nut/i.test(heur.title)),
      revision: heur.revision === "3",
      materialFamily: /Duplex/i.test(String(heur.materialFamily || "")),
      materialGrade: heur.materialGrade == null, // correctly absent
      threads: heur.threads.length >= 1,
      tolerance: Boolean(heur.generalTolerance),
    },
  };

  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
