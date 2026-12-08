import type { PdfLineSegment } from "../../../shared/pdf/extractPageGraphics";
import type { PdfUserSpaceRect } from "../../../shared/pdf/types";
import type { DimensionalRowProposal } from "../dimensionalExtractionEngine";

export function isCircledDigitProposal(proposal: DimensionalRowProposal): boolean {
  const d = String(proposal.dimensionText || "").trim();
  if (!/^\d{1,2}$/.test(d)) return false;
  if (proposal.minValue != null || proposal.maxValue != null) return false;
  const n = Number(d);
  return n >= 1 && n <= 99;
}
import { isLoneCountToken } from "./prefixCountRule";
import { textItemUserSpaceBbox } from "./textItemUserSpaceBbox";
import type { PdfTextItem } from "../../../shared/pdf/types";

export function metaBboxFromProposal(proposal: DimensionalRowProposal): PdfUserSpaceRect | null {
  const meta = proposal.extractionMetaJson;
  const raw = meta?.bbox as { x?: number; y?: number; width?: number; height?: number } | undefined;
  if (raw && typeof raw.x === "number" && typeof raw.y === "number") {
    return {
      x: raw.x,
      y: raw.y,
      width: typeof raw.width === "number" ? raw.width : 8,
      height: typeof raw.height === "number" ? raw.height : 10,
    };
  }
  const items = meta?.items;
  if (!Array.isArray(items) || !items.length) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const it of items as { x?: number; y?: number; width?: number; height?: number; str?: string }[]) {
    if (typeof it.x !== "number" || typeof it.y !== "number") continue;
    const w = it.width ?? Math.max(4, (it.str?.length ?? 1) * 4);
    const h = it.height ?? 10;
    x0 = Math.min(x0, it.x);
    y0 = Math.min(y0, it.y);
    x1 = Math.max(x1, it.x + w);
    y1 = Math.max(y1, it.y + h);
  }
  if (!Number.isFinite(x0)) return null;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** Dimension callout anchor — excludes a freestanding count prefix token from the union. */
export function proposalBalloonTargetBbox(proposal: DimensionalRowProposal): PdfUserSpaceRect | null {
  const meta = proposal.extractionMetaJson;
  const items = meta?.items as { str?: string; x?: number; y?: number; width?: number; height?: number }[] | undefined;
  if (!Array.isArray(items) || !items.length) return metaBboxFromProposal(proposal);

  const dimItems = items.filter((it) => !isLoneCountToken(String(it.str ?? "")));
  if (!dimItems.length) return metaBboxFromProposal(proposal);

  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const it of dimItems) {
    if (typeof it.x !== "number" || typeof it.y !== "number") continue;
    const pseudo = { str: it.str ?? "", x: it.x, y: it.y, width: it.width ?? 8, height: it.height ?? 10, rotationDeg: 0, page: 1 };
    const b = textItemUserSpaceBbox(pseudo as PdfTextItem);
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.width);
    y1 = Math.max(y1, b.y + b.height);
  }
  if (!Number.isFinite(x0)) return metaBboxFromProposal(proposal);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

export function pointNearBbox(
  pt: { x: number; y: number },
  bbox: PdfUserSpaceRect,
  pad = 6
): boolean {
  return (
    pt.x >= bbox.x - pad &&
    pt.x <= bbox.x + bbox.width + pad &&
    pt.y >= bbox.y - pad &&
    pt.y <= bbox.y + bbox.height + pad
  );
}

export function distancePointToBbox(pt: { x: number; y: number }, bbox: PdfUserSpaceRect): number {
  const cx = Math.max(bbox.x, Math.min(pt.x, bbox.x + bbox.width));
  const cy = Math.max(bbox.y, Math.min(pt.y, bbox.y + bbox.height));
  const dx = pt.x - cx;
  const dy = pt.y - cy;
  return Math.sqrt(dx * dx + dy * dy);
}

export function lineSegmentEndpoints(line: PdfLineSegment): [{ x: number; y: number }, { x: number; y: number }] {
  const b = line.bbox;
  if (b.width >= b.height) {
    const y = b.y + b.height / 2;
    return [
      { x: b.x, y },
      { x: b.x + b.width, y },
    ];
  }
  const x = b.x + b.width / 2;
  return [
    { x, y: b.y },
    { x, y: b.y + b.height },
  ];
}

export function touchesCircleEdge(
  pt: { x: number; y: number },
  centerX: number,
  centerY: number,
  radius: number,
  tol = 2.5
): boolean {
  const dx = pt.x - centerX;
  const dy = pt.y - centerY;
  const d = Math.sqrt(dx * dx + dy * dy);
  return Math.abs(d - radius) <= tol;
}
