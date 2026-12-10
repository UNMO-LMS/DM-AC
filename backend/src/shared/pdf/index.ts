/**
 * Neutral PDF primitives for drawing ingestion (Dimensional Inspection, future modules).
 *
 * TODO(estimation-consolidation): Estimation still duplicates PDF helpers under
 * `backend/src/services/estimation/` (`pdfRasterize.ts`, `pdfTextExtract.ts`, `drawingOcr.ts`).
 * Switch Estimation imports to this package in a follow-up PR with zero behaviour change.
 */
export * from "./types";
export * from "./pdfJsLoader";
export * from "./pdfUserSpace";
export * from "./extractTextItems";
export * from "./extractPageGraphics";
export * from "./rasterizePdfPage";
export * from "./ocrPage";
