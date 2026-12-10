import type { DimensionalPlanRow } from "../../../../api/jobDimensionalInspectionApi";
import type { BalloonViewport } from "./useBalloonViewport";

export type OverlayBalloon = {
  ref: number;
  rowId: number;
  cx: number;
  cy: number;
  radius: number;
  anchorX: number;
  anchorY: number;
  generated: boolean;
  printed: boolean;
};

type UserBbox = { x0: number; y0: number; x1: number; y1: number };

function rowUserBbox(row: DimensionalPlanRow): UserBbox | null {
  const meta = row.extractionMetaJson;
  if (!meta) return null;
  const b = meta.bbox as UserBbox | undefined;
  if (b && [b.x0, b.y0, b.x1, b.y1].every((n) => typeof n === "number")) return b;
  const items = meta.items as { x?: number; y?: number; width?: number; height?: number }[] | undefined;
  if (items?.length) {
    const xs = items.map((i) => i.x ?? 0);
    const ys = items.map((i) => i.y ?? 0);
    const ws = items.map((i) => i.width ?? 0);
    const hs = items.map((i) => i.height ?? 0);
    return {
      x0: Math.min(...xs),
      y0: Math.min(...ys),
      x1: Math.max(...xs.map((x, idx) => x + (ws[idx] ?? 0))),
      y1: Math.max(...ys.map((y, idx) => y + (hs[idx] ?? 0))),
    };
  }
  return null;
}

function circlesOverlap(a: { cx: number; cy: number; r: number }, b: { cx: number; cy: number; r: number }, pad = 4): boolean {
  const dx = a.cx - b.cx;
  const dy = a.cy - b.cy;
  const dist = Math.hypot(dx, dy);
  return dist < a.r + b.r + pad;
}

export function buildOverlayBalloons(
  rows: DimensionalPlanRow[],
  viewport: BalloonViewport,
  versionHasPrintedBalloons: boolean
): OverlayBalloon[] {
  const out: OverlayBalloon[] = [];
  const placed: { cx: number; cy: number; r: number }[] = [];

  const toRaster = (x: number, y: number) => viewport.pdfToRaster(x, y);

  for (const row of rows) {
    const ref = row.ref;
    const meta = row.extractionMetaJson ?? {};
    const circle = meta.balloonCircle as
      | { centerX?: number; centerY?: number; radius?: number }
      | undefined;
    const userBbox = rowUserBbox(row);

    let cx: number;
    let cy: number;
    let radius = 14;
    let anchorX: number;
    let anchorY: number;
    let generated = false;
    let printed = Boolean(meta.balloonRef != null && circle?.centerX != null);

    if (circle?.centerX != null && circle?.centerY != null) {
      const p = toRaster(circle.centerX, circle.centerY);
      cx = p.x;
      cy = p.y;
      radius = Math.max(10, (circle.radius ?? 12) * viewport.vp.scale * 0.85);
      printed = true;
    } else if (!versionHasPrintedBalloons && userBbox) {
      const midY = (userBbox.y0 + userBbox.y1) / 2;
      const leftX = userBbox.x0 - 24;
      const p = toRaster(leftX, midY);
      cx = p.x;
      cy = p.y;
      generated = true;
      let nudge = 0;
      while (placed.some((q) => circlesOverlap({ cx, cy, r: radius }, q)) && nudge < 8) {
        nudge += 1;
        cy = p.y - nudge * (radius * 2 + 6);
      }
    } else {
      continue;
    }

    if (userBbox) {
      const a = toRaster((userBbox.x0 + userBbox.x1) / 2, (userBbox.y0 + userBbox.y1) / 2);
      anchorX = a.x;
      anchorY = a.y;
    } else {
      anchorX = cx;
      anchorY = cy;
    }

    cx = Math.max(radius, Math.min(viewport.meta.width - radius, cx));
    cy = Math.max(radius, Math.min(viewport.meta.height - radius, cy));

    out.push({ ref, rowId: row.id, cx, cy, radius, anchorX, anchorY, generated, printed });
    placed.push({ cx, cy, r: radius });
  }

  return out;
}
