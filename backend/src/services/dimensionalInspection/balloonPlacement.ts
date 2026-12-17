/** Balloon placement helpers — keep in sync with frontend/src/lib/balloonPlacement.ts */

export type BalloonCircle = { centerX: number; centerY: number; radius: number };
export type UserBbox = { x0: number; y0: number; x1: number; y1: number };

const DEFAULT_RADIUS = 12;
const GENERATED_OFFSET_X = 24;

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

export function computeGeneratedBalloonCircle(bbox: UserBbox, radius = DEFAULT_RADIUS): BalloonCircle {
  return {
    centerX: bbox.x0 - GENERATED_OFFSET_X,
    centerY: (bbox.y0 + bbox.y1) / 2,
    radius,
  };
}

/**
 * Ensure every proposal/row meta has a balloonCircle (generated from bbox/x/y when missing).
 * Printed circles from vector linking are left untouched; snapshot printed originals for whiteout.
 */
export function ensureBalloonCircleOnMeta(
  meta: Record<string, unknown> | null | undefined
): Record<string, unknown> {
  const base = meta && typeof meta === "object" ? { ...meta } : {};
  const existing = asBalloonCircle(base.balloonCircle);
  if (existing) {
    if (base.balloonGenerated !== true && base.balloonCirclePrinted == null) {
      base.balloonCirclePrinted = { ...existing };
    }
    if (typeof base.balloonRef === "number" && base.balloonPrintedRef == null) {
      base.balloonPrintedRef = base.balloonRef;
    }
    return base;
  }

  const bbox = rowUserBbox(base);
  if (!bbox) return base;

  base.balloonCircle = computeGeneratedBalloonCircle(bbox);
  base.balloonGenerated = true;
  if (!base.bbox) base.bbox = bbox;
  return base;
}

export function nudgeOverlappingGeneratedCircles(
  metas: Record<string, unknown>[]
): Record<string, unknown>[] {
  const placed: BalloonCircle[] = [];
  return metas.map((meta) => {
    const next = { ...meta };
    const circle = asBalloonCircle(next.balloonCircle);
    if (!circle || next.balloonGenerated !== true) {
      if (circle) placed.push(circle);
      return next;
    }
    let cy = circle.centerY;
    let nudge = 0;
    while (
      placed.some((p) => Math.hypot(p.centerX - circle.centerX, p.centerY - cy) < p.radius + circle.radius + 4) &&
      nudge < 8
    ) {
      nudge += 1;
      cy = circle.centerY - nudge * (circle.radius * 2 + 6);
    }
    const adjusted = { ...circle, centerY: cy };
    next.balloonCircle = adjusted;
    placed.push(adjusted);
    return next;
  });
}
