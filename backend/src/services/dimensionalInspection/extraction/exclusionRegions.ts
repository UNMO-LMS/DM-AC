import type { OcrWordBox, PdfTextItem } from "../../../shared/pdf/types";
import type { PdfPageMeta, PdfUserSpaceRect } from "../../../shared/pdf/types";
import { createPdfViewport, viewportPointToPdf } from "../../../shared/pdf/pdfUserSpace";
import { textItemUserSpaceBbox } from "./textItemUserSpaceBbox";

/** Axis-aligned exclusion zone in PDF user space (points), origin bottom-left per pdfjs text positions. */
export type DimensionalExclusionRegion = {
  page: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  label?: string;
};

/** Fraction of item bbox area that must lie inside a region before the item is dropped (exclusive). */
export const EXCLUSION_MOSTLY_INSIDE_RATIO = 0.5;

function normalizeRect(r: DimensionalExclusionRegion): { x0: number; y0: number; x1: number; y1: number } {
  return {
    x0: Math.min(r.x0, r.x1),
    y0: Math.min(r.y0, r.y1),
    x1: Math.max(r.x0, r.x1),
    y1: Math.max(r.y0, r.y1),
  };
}

function rectIntersectionArea(
  a: { x0: number; y0: number; x1: number; y1: number },
  b: { x0: number; y0: number; x1: number; y1: number }
): number {
  const x0 = Math.max(a.x0, b.x0);
  const y0 = Math.max(a.y0, b.y0);
  const x1 = Math.min(a.x1, b.x1);
  const y1 = Math.min(a.y1, b.y1);
  const w = x1 - x0;
  const h = y1 - y0;
  if (w <= 0 || h <= 0) return 0;
  return w * h;
}

function bboxArea(bbox: PdfUserSpaceRect): number {
  const w = bbox.width;
  const h = bbox.height;
  if (w <= 0 || h <= 0) return 1;
  return w * h;
}

/**
 * Drop rule: exclude a text/OCR item only when **more than half** of its axis-aligned bbox area
 * lies inside an exclusion region (not a single corner or baseline point).
 * Straddling callouts (e.g. x≈538 with mask at x≥540) are kept when most of the glyph box is left of the mask.
 */
function userSpaceBboxMostlyInsideExclusion(
  bbox: PdfUserSpaceRect,
  page: number,
  regions: DimensionalExclusionRegion[],
  ratio = EXCLUSION_MOSTLY_INSIDE_RATIO
): boolean {
  const pageRegions = regions.filter((r) => r.page === page);
  if (!pageRegions.length) return false;

  const itemRect = {
    x0: bbox.x,
    y0: bbox.y,
    x1: bbox.x + bbox.width,
    y1: bbox.y + bbox.height,
  };
  const area = bboxArea(bbox);

  for (const region of pageRegions) {
    const inter = rectIntersectionArea(itemRect, normalizeRect(region));
    if (inter / area > ratio) return true;
  }
  return false;
}

export function textItemMostlyInsideExclusion(
  item: PdfTextItem,
  regions: DimensionalExclusionRegion[],
  ratio = EXCLUSION_MOSTLY_INSIDE_RATIO
): boolean {
  const bbox = textItemUserSpaceBbox(item);
  return userSpaceBboxMostlyInsideExclusion(bbox, item.page, regions, ratio);
}

export function pdfUserSpaceRectMostlyInsideExclusion(
  bbox: PdfUserSpaceRect,
  page: number,
  regions: DimensionalExclusionRegion[] | undefined,
  ratio = EXCLUSION_MOSTLY_INSIDE_RATIO
): boolean {
  if (!regions?.length) return false;
  return userSpaceBboxMostlyInsideExclusion(bbox, page, regions, ratio);
}

/** @deprecated alias — use textItemMostlyInsideExclusion */
export function textItemHitsExclusion(
  item: PdfTextItem,
  regions: DimensionalExclusionRegion[],
  ratio?: number
): boolean {
  return textItemMostlyInsideExclusion(item, regions, ratio);
}

export function filterTextItemsByExclusionRegions(
  items: PdfTextItem[],
  regions: DimensionalExclusionRegion[] | undefined
): PdfTextItem[] {
  if (!regions?.length) return items;
  return items.filter((item) => !textItemMostlyInsideExclusion(item, regions));
}

function ocrWordUserSpaceBbox(
  word: OcrWordBox,
  pageMeta: PdfPageMeta,
  rasterWidth: number
): PdfUserSpaceRect {
  const scale = rasterWidth / (pageMeta.viewBox[2] - pageMeta.viewBox[0] || 612);
  const vp = createPdfViewport({
    viewBox: pageMeta.viewBox,
    scale,
    rotationDeg: pageMeta.rotationDeg,
    userUnit: pageMeta.userUnit,
  });
  const p1 = viewportPointToPdf(word.x0, word.y0, vp);
  const p2 = viewportPointToPdf(word.x1, word.y1, vp);
  const x0 = Math.min(p1.x, p2.x);
  const y0 = Math.min(p1.y, p2.y);
  const x1 = Math.max(p1.x, p2.x);
  const y1 = Math.max(p1.y, p2.y);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

export function ocrWordMostlyInsideExclusion(
  word: OcrWordBox,
  pageMeta: PdfPageMeta,
  rasterWidth: number,
  regions: DimensionalExclusionRegion[],
  ratio = EXCLUSION_MOSTLY_INSIDE_RATIO
): boolean {
  const pageRegions = regions.filter((r) => r.page === pageMeta.page);
  if (!pageRegions.length) return false;

  const bbox = ocrWordUserSpaceBbox(word, pageMeta, rasterWidth);
  const pseudo: PdfTextItem = {
    str: word.text,
    x: bbox.x,
    y: bbox.y,
    width: bbox.width,
    height: bbox.height,
    rotationDeg: 0,
    page: pageMeta.page,
  };
  return textItemMostlyInsideExclusion(pseudo, pageRegions, ratio);
}

export function ocrWordHitsExclusion(
  word: OcrWordBox,
  pageMeta: PdfPageMeta,
  rasterWidth: number,
  rasterHeight: number,
  regions: DimensionalExclusionRegion[]
): boolean {
  return ocrWordMostlyInsideExclusion(word, pageMeta, rasterWidth, regions);
}

export function filterOcrWordsByExclusionRegions(
  words: OcrWordBox[],
  pageMeta: PdfPageMeta,
  rasterWidth: number,
  rasterHeight: number,
  regions: DimensionalExclusionRegion[] | undefined
): OcrWordBox[] {
  if (!regions?.length) return words;
  return words.filter((w) => !ocrWordMostlyInsideExclusion(w, pageMeta, rasterWidth, regions));
}

/** True when stacked-limit anchor coordinates lie mostly inside an exclusion region. */
export function proposalUsesExcludedText(
  extractionMeta: Record<string, unknown> | undefined,
  regions: DimensionalExclusionRegion[] | undefined
): boolean {
  if (!extractionMeta || !regions?.length) return false;
  const items = extractionMeta.items;
  if (!Array.isArray(items)) return false;
  for (const raw of items) {
    if (!raw || typeof raw !== "object") continue;
    const it = raw as { x?: number; y?: number; page?: number; width?: number; height?: number };
    if (typeof it.x !== "number" || typeof it.y !== "number") continue;
    const pseudo: PdfTextItem = {
      str: "",
      x: it.x,
      y: it.y,
      width: typeof it.width === "number" ? it.width : 12,
      height: typeof it.height === "number" ? it.height : 8,
      rotationDeg: 0,
      page: typeof it.page === "number" ? it.page : 1,
    };
    if (textItemMostlyInsideExclusion(pseudo, regions)) return true;
  }
  return false;
}
