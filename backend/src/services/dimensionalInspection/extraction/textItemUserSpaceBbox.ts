import type { PdfPageMeta, PdfTextItem, PdfUserSpaceRect } from "../../../shared/pdf/types";

/**
 * Axis-aligned bounding box for a pdfjs text item in canonical PDF user space (points).
 * Uses item x/y as baseline origin and width/height from the glyph run (pre-rotation approximation).
 */
export function textItemUserSpaceBbox(item: PdfTextItem): PdfUserSpaceRect {
  const w = Math.max(0, item.width || 0);
  const h = Math.max(0, item.height || 0);
  return {
    x: item.x,
    y: item.y,
    width: w || Math.max(w, item.str.length * (h || 8) * 0.5),
    height: h || 10,
  };
}

/** Page meta viewBox envelope for sanity checks on fixture pages. */
export function pageContentEnvelope(pageMeta: PdfPageMeta): PdfUserSpaceRect {
  const [x0, y0, x1, y1] = pageMeta.viewBox;
  return {
    x: x0,
    y: y0,
    width: x1 - x0,
    height: y1 - y0,
  };
}

export function bboxInsideEnvelope(bbox: PdfUserSpaceRect, envelope: PdfUserSpaceRect, slack = 2): boolean {
  return (
    bbox.x >= envelope.x - slack &&
    bbox.y >= envelope.y - slack &&
    bbox.x + bbox.width <= envelope.x + envelope.width + slack &&
    bbox.y + bbox.height <= envelope.y + envelope.height + slack
  );
}
