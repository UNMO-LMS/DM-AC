import type { DimensionalPlanRow } from "../../../../api/jobDimensionalInspectionApi";
import {
  asBalloonCircle,
  computeGeneratedBalloonCircle,
  rowUserBbox,
  shouldWhiteoutPrintedBalloon,
  type BalloonCircle,
} from "../../../../lib/balloonPlacement";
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
  /** Cover original printed balloon when renumbered/moved. */
  whiteout?: { cx: number; cy: number; radius: number } | null;
};

function circlesOverlap(a: { cx: number; cy: number; r: number }, b: { cx: number; cy: number; r: number }, pad = 4): boolean {
  const dx = a.cx - b.cx;
  const dy = a.cy - b.cy;
  return Math.hypot(dx, dy) < a.r + b.r + pad;
}

function circleToRaster(circle: BalloonCircle, viewport: BalloonViewport) {
  const p = viewport.pdfToRaster(circle.centerX, circle.centerY);
  const radius = Math.max(10, (circle.radius ?? 12) * viewport.vp.scale * 0.85);
  return { cx: p.x, cy: p.y, radius };
}

/**
 * Build overlay balloons for every row that has a stored circle or a derivable dimension position.
 * Prefer persisted `balloonCircle` (generated or user-moved) so reload matches the last save.
 */
export function buildOverlayBalloons(
  rows: DimensionalPlanRow[],
  viewport: BalloonViewport,
  _versionHasPrintedBalloons?: boolean
): OverlayBalloon[] {
  const out: OverlayBalloon[] = [];
  const placed: { cx: number; cy: number; r: number }[] = [];

  for (const row of rows) {
    const ref = row.ref;
    const meta = (row.extractionMetaJson ?? {}) as Record<string, unknown>;
    const stored = asBalloonCircle(meta.balloonCircle);
    const userBbox = rowUserBbox(meta);

    let circle: BalloonCircle | null = stored;
    let generated = meta.balloonGenerated === true;
    let printed = Boolean(
      meta.balloonRef != null && stored && meta.balloonGenerated !== true && meta.balloonUserMoved !== true
    );

    if (!circle && userBbox) {
      circle = computeGeneratedBalloonCircle(userBbox);
      generated = true;
      printed = false;
    }
    if (!circle) continue;

    let { cx, cy, radius } = circleToRaster(circle, viewport);

    if (generated && !stored) {
      let nudge = 0;
      const baseCy = cy;
      while (placed.some((q) => circlesOverlap({ cx, cy, r: radius }, q)) && nudge < 8) {
        nudge += 1;
        cy = baseCy - nudge * (radius * 2 + 6);
      }
    }

    let anchorX: number;
    let anchorY: number;
    if (userBbox) {
      const a = viewport.pdfToRaster((userBbox.x0 + userBbox.x1) / 2, (userBbox.y0 + userBbox.y1) / 2);
      anchorX = a.x;
      anchorY = a.y;
    } else {
      anchorX = cx;
      anchorY = cy;
    }

    cx = Math.max(radius, Math.min(viewport.meta.width - radius, cx));
    cy = Math.max(radius, Math.min(viewport.meta.height - radius, cy));

    let whiteout: OverlayBalloon["whiteout"] = null;
    if (shouldWhiteoutPrintedBalloon(meta, ref)) {
      const printedCircle = asBalloonCircle(meta.balloonCirclePrinted);
      if (printedCircle) {
        const w = circleToRaster(printedCircle, viewport);
        whiteout = { cx: w.cx, cy: w.cy, radius: w.radius + 2 };
      }
    }

    out.push({
      ref,
      rowId: row.id,
      cx,
      cy,
      radius,
      anchorX,
      anchorY,
      generated,
      printed,
      whiteout,
    });
    placed.push({ cx, cy, r: radius });
  }

  return out;
}
