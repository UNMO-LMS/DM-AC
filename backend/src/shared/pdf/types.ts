/**
 * Shared types for neutral PDF utilities (`backend/src/shared/pdf/`).
 */

export type PdfViewBox = [number, number, number, number];

export type PdfTextItem = {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDeg: number;
  page: number;
};

export type PdfPageMeta = {
  page: number;
  /** PDF viewBox [xMin, yMin, xMax, yMax] in PDF points (handles non-zero origins). */
  viewBox: PdfViewBox;
  /** Inherited /Rotate attribute on the PDF page (0, 90, 180, 270). */
  rotationDeg: number;
  /** PDF UserUnit multiplier (defaults to 1). */
  userUnit: number;
};

export type PdfTextExtractAllResult = {
  pages: number;
  items: PdfTextItem[];
  pageMetas: PdfPageMeta[];
};

export type OcrWordBox = {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  confidence: number;
};

export type OcrPageResult = {
  words: OcrWordBox[];
  fullText: string;
  avgConf: number;
};

/**
 * Axis-aligned rectangle in PDF user space (points).
 * Matches PDF coordinates before viewport scale/flip/rotation.
 */
export type PdfUserSpaceRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/**
 * Axis-aligned rectangle in viewport/raster pixel space (origin top-left, +x right, +y down).
 */
export type ViewportRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type PdfViewportParams = {
  /** PDF page viewBox [xMin, yMin, xMax, yMax] in points. */
  viewBox: PdfViewBox;
  /** Scale factor (e.g. dpi / 72). */
  scale: number;
  /** Page rotation in degrees (multiple of 90; e.g. page /Rotate + optional viewer delta). */
  rotationDeg?: number;
  /** PDF userUnit multiplier (default 1). */
  userUnit?: number;
  offsetX?: number;
  offsetY?: number;
  dontFlip?: boolean;
};

export type RasterizedPdfPage = {
  pngPath: string;
  width: number;
  height: number;
  dpi: number;
  scale: number;
  page: number;
  viewBox: PdfViewBox;
  rotationDeg: number;
  userUnit: number;
  fromCache: boolean;
};

export type StackedLimitPair = {
  high: PdfTextItem;
  low: PdfTextItem;
  dx: number;
  dy: number;
};
