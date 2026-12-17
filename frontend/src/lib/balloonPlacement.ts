/** Balloon placement helpers for Phase 2 (extractionMetaJson only). */

import { computeBesideMeasurementBlock } from "@shared/balloonLeaderGeometry";

export type BalloonCircle = { centerX: number; centerY: number; radius: number };

export type UserBbox = { x0: number; y0: number; x1: number; y1: number };

const DEFAULT_RADIUS = 12;

export function asBalloonCircle(raw: unknown): BalloonCircle | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  const centerX = Number(c.centerX);
  const centerY = Number(c.centerY);
  const radius = Number(c.radius);
  if (![centerX, centerY].every(Number.isFinite)) return null;
  return {
    centerX,
    centerY,
    radius: Number.isFinite(radius) && radius > 0 ? radius : DEFAULT_RADIUS,
  };
}

export function rowUserBbox(meta: Record<string, unknown> | null | undefined): UserBbox | null {
  if (!meta) return null;
  const b = meta.bbox as UserBbox | { x?: number; y?: number; width?: number; height?: number } | undefined;
  if (b && typeof b === "object") {
    if ("x0" in b && typeof (b as UserBbox).x0 === "number") {
      const bb = b as UserBbox;
      if ([bb.x0, bb.y0, bb.x1, bb.y1].every((n) => typeof n === "number")) return bb;
    }
    const xy = b as { x?: number; y?: number; width?: number; height?: number };
    if (typeof xy.x === "number" && typeof xy.y === "number") {
      return {
        x0: xy.x,
        y0: xy.y,
        x1: xy.x + (xy.width ?? 12),
        y1: xy.y + (xy.height ?? 10),
      };
    }
  }
  const items = meta.items as { x?: number; y?: number; width?: number; height?: number }[] | undefined;
  if (items?.length) {
    const xs = items.map((i) => i.x ?? 0);
    const ys = items.map((i) => i.y ?? 0);
    const ws = items.map((i) => i.width ?? 12);
    const hs = items.map((i) => i.height ?? 10);
    return {
      x0: Math.min(...xs),
      y0: Math.min(...ys),
      x1: Math.max(...xs.map((x, idx) => x + (ws[idx] ?? 0))),
      y1: Math.max(...ys.map((y, idx) => y + (hs[idx] ?? 0))),
    };
  }
  const x = Number(meta.x);
  const y = Number(meta.y);
  if (Number.isFinite(x) && Number.isFinite(y)) {
    return { x0: x, y0: y, x1: x + 12, y1: y + 10 };
  }
  return null;
}

export function computeBesideBlockBalloonCircle(bbox: UserBbox, radius = DEFAULT_RADIUS): BalloonCircle {
  return computeBesideMeasurementBlock(bbox, radius);
}

export function computeGeneratedBalloonCircle(bbox: UserBbox, radius = DEFAULT_RADIUS): BalloonCircle {
  return computeBesideMeasurementBlock(bbox, radius);
}

/** Resolve circle for overlay: user-moved or printed circles win; else beside-block for generated. */
export function resolveDisplayBalloonCircle(
  meta: Record<string, unknown> | null | undefined
): BalloonCircle | null {
  if (!meta) return null;
  const stored = asBalloonCircle(meta.balloonCircle);
  const userBbox = rowUserBbox(meta);
  const userMoved = meta.balloonUserMoved === true;
  if (stored && (userMoved || meta.balloonGenerated !== true)) return stored;
  if (userBbox) return computeGeneratedBalloonCircle(userBbox);
  return stored;
}

export function ensureBalloonCircleOnMeta(
  meta: Record<string, unknown> | null | undefined
): Record<string, unknown> | null {
  const base = meta && typeof meta === "object" ? { ...meta } : {};
  if (asBalloonCircle(base.balloonCircle)) return Object.keys(base).length ? base : null;

  const bbox = rowUserBbox(base);
  if (!bbox) return Object.keys(base).length ? base : null;

  const circle = computeGeneratedBalloonCircle(bbox);
  base.balloonCircle = circle;
  base.balloonGenerated = true;
  if (!base.bbox) {
    base.bbox = bbox;
  }
  return base;
}

/** Snapshot printed circle once so moves/renumbers can whiteout the original. */
export function preservePrintedCircleSnapshot(meta: Record<string, unknown>): Record<string, unknown> {
  const next = { ...meta };
  const circle = asBalloonCircle(next.balloonCircle);
  if (circle && next.balloonCirclePrinted == null && next.balloonGenerated !== true) {
    next.balloonCirclePrinted = { ...circle };
  }
  if (typeof next.balloonRef === "number" && next.balloonPrintedRef == null) {
    next.balloonPrintedRef = next.balloonRef;
  }
  return next;
}

export function markBalloonMoved(
  meta: Record<string, unknown> | null | undefined,
  circle: BalloonCircle,
  _previousCircle?: BalloonCircle | null
): Record<string, unknown> {
  const next = preservePrintedCircleSnapshot(meta && typeof meta === "object" ? meta : {});
  next.balloonCircle = circle;
  next.balloonUserMoved = true;
  next.balloonGenerated = next.balloonGenerated === true && next.balloonCirclePrinted == null;
  // Leaders use measurementBlock (or bbox/items); never persist tip points.
  delete next.leaderTipPdf;
  return next;
}

/** Distance under this is a nudge — never marks needsMeasurementRerun. */
export const BALLOON_NUDGE_MAX_PT = 14;
export const BALLOON_NEAR_OTHER_PAD_PT = 28;

function distToBbox(cx: number, cy: number, bbox: UserBbox): number {
  const nearestX = Math.max(bbox.x0, Math.min(cx, bbox.x1));
  const nearestY = Math.max(bbox.y0, Math.min(cy, bbox.y1));
  return Math.hypot(cx - nearestX, cy - nearestY);
}

/**
 * After drag drop: mark needsMeasurementRerun when moved beyond a nudge and
 * landed nearer another row's dimension block than its own. Never changes values.
 */
export function evaluateBalloonDropNeedsRerun(
  movedMeta: Record<string, unknown>,
  newCircle: BalloonCircle,
  previousCircle: BalloonCircle | null,
  otherRows: Array<{ meta: Record<string, unknown> }>
): Record<string, unknown> {
  const next = markBalloonMoved(movedMeta, newCircle, previousCircle);
  const moveDist = previousCircle
    ? Math.hypot(newCircle.centerX - previousCircle.centerX, newCircle.centerY - previousCircle.centerY)
    : Infinity;
  if (moveDist < BALLOON_NUDGE_MAX_PT) return next;

  const ownBbox = rowUserBbox(movedMeta);
  const ownDist = ownBbox ? distToBbox(newCircle.centerX, newCircle.centerY, ownBbox) : Infinity;

  for (const other of otherRows) {
    const ob = rowUserBbox(other.meta);
    if (!ob) continue;
    const d = distToBbox(newCircle.centerX, newCircle.centerY, ob);
    if (d <= BALLOON_NEAR_OTHER_PAD_PT && d + 4 < ownDist) {
      next.needsMeasurementRerun = true;
      next.needsMeasurementRerunReason = "dropped_near_other_dimension";
      return next;
    }
  }
  return next;
}

export function clearNeedsMeasurementRerun(meta: Record<string, unknown>): Record<string, unknown> {
  const next = { ...meta };
  delete next.needsMeasurementRerun;
  delete next.needsMeasurementRerunReason;
  return next;
}

export function rowNeedsMeasurementRerun(meta: Record<string, unknown> | null | undefined): boolean {
  return meta?.needsMeasurementRerun === true;
}

export function shouldWhiteoutPrintedBalloon(
  meta: Record<string, unknown> | null | undefined,
  rowRef: number
): boolean {
  if (!meta) return false;
  const printed = asBalloonCircle(meta.balloonCirclePrinted);
  if (!printed) return false;
  if (meta.balloonUserMoved === true) return true;
  const printedRef = Number(meta.balloonPrintedRef ?? meta.balloonRef);
  if (Number.isFinite(printedRef) && printedRef !== rowRef) return true;
  const current = asBalloonCircle(meta.balloonCircle);
  if (!current) return true;
  const dx = current.centerX - printed.centerX;
  const dy = current.centerY - printed.centerY;
  return Math.hypot(dx, dy) > 0.5;
}

/**
 * Move row `rowId` to `newRef` (1..n), shift others, return contiguous refs + sortIndex.
 */
export function renumberRowsInsertShift<T extends { id: number; ref: number }>(
  rows: T[],
  rowId: number,
  newRef: number
): Array<T & { ref: number; sortIndex: number }> {
  const n = rows.length;
  if (!n) return [];
  const target = Math.max(1, Math.min(n, Math.floor(newRef)));
  const sorted = [...rows].sort((a, b) => a.ref - b.ref || a.id - b.id);
  const fromIdx = sorted.findIndex((r) => r.id === rowId);
  if (fromIdx < 0) {
    throw new Error(`Row ${rowId} not found`);
  }
  const [moved] = sorted.splice(fromIdx, 1);
  sorted.splice(target - 1, 0, moved);
  return sorted.map((r, i) => ({ ...r, ref: i + 1, sortIndex: i }));
}

export function assertContiguousRefs(refs: number[]): void {
  const sorted = [...refs].sort((a, b) => a - b);
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i] !== i + 1) {
      throw new Error(`Refs must be contiguous 1..n (got ${sorted.join(",")})`);
    }
  }
}
