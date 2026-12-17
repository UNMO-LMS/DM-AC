import type { DimensionalPlanRow } from "../../../../api/jobDimensionalInspectionApi";
import {
  asBalloonCircle,
  resolveDisplayBalloonCircle,
  rowUserBbox,
  shouldWhiteoutPrintedBalloon,
  type BalloonCircle,
} from "../../../../lib/balloonPlacement";
import {
  leaderTipOnMeasurementBlock,
  resolveLeaderMeasurementBlock,
  resolveMeasurementBlockFromMeta,
  type UserBbox,
} from "@shared/balloonLeaderGeometry";
import type { BalloonViewport } from "./useBalloonViewport";

export const BALLOON_STROKE = "#6B0000";
export const BALLOON_FILL = "#ffffff";
export const BALLOON_TEXT = "#6B0000";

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
  /** Measurement block in raster space (for tests / debug). */
  blockRaster?: { x0: number; y0: number; x1: number; y1: number } | null;
};

function circlesOverlap(
  a: { cx: number; cy: number; r: number },
  b: { cx: number; cy: number; r: number },
  pad = 4
): boolean {
  const dx = a.cx - b.cx;
  const dy = a.cy - b.cy;
  return Math.hypot(dx, dy) < a.r + b.r + pad;
}

function circleToRaster(circle: BalloonCircle, viewport: BalloonViewport) {
  const p = viewport.pdfToRaster(circle.centerX, circle.centerY);
  const radius = Math.max(10, (circle.radius ?? 12) * viewport.vp.scale * 0.85);
  return { cx: p.x, cy: p.y, radius };
}

function blockToRaster(block: UserBbox, viewport: BalloonViewport) {
  const a = viewport.pdfToRaster(block.x0, block.y0);
  const b = viewport.pdfToRaster(block.x1, block.y1);
  return {
    x0: Math.min(a.x, b.x),
    y0: Math.min(a.y, b.y),
    x1: Math.max(a.x, b.x),
    y1: Math.max(a.y, b.y),
  };
}

/** @deprecated use leaderTipOnMeasurementBlock — kept for tests that import the old name. */
export function leaderAnchorOnUserBbox(
  centerX: number,
  centerY: number,
  bbox: { x0: number; y0: number; x1: number; y1: number }
) {
  return leaderTipOnMeasurementBlock(centerX, centerY, bbox);
}

/**
 * Build overlay balloons. Leader tip = edge of measurementBlock (never leaderTipPdf).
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
    const meta = { ...((row.extractionMetaJson ?? {}) as Record<string, unknown>) };
    delete meta.leaderTipPdf;
    const userBbox = rowUserBbox(meta);
    const block = resolveLeaderMeasurementBlock(meta) || resolveMeasurementBlockFromMeta(meta) || userBbox;
    const circle = resolveDisplayBalloonCircle(meta);
    const hadStoredCircle = Boolean(asBalloonCircle(meta.balloonCircle));
    const generated =
      meta.balloonGenerated === true || (!hadStoredCircle && userBbox != null && circle != null);
    const printed = Boolean(
      meta.balloonRef != null && meta.balloonGenerated !== true && meta.balloonUserMoved !== true
    );

    if (!circle) continue;

    let { cx, cy, radius } = circleToRaster(circle, viewport);

    if (generated && meta.balloonUserMoved !== true) {
      let nudge = 0;
      const baseCy = cy;
      while (placed.some((q) => circlesOverlap({ cx, cy, r: radius }, q)) && nudge < 8) {
        nudge += 1;
        cy = baseCy - nudge * (radius * 2 + 6);
      }
    }

    cx = Math.max(radius, Math.min(viewport.meta.width - radius, cx));
    cy = Math.max(radius, Math.min(viewport.meta.height - radius, cy));

    let anchorX = cx;
    let anchorY = cy;
    let blockRaster: OverlayBalloon["blockRaster"] = null;
    if (block) {
      blockRaster = blockToRaster(block, viewport);
      const pdf = viewport.rasterToPdf(cx, cy);
      const tip = leaderTipOnMeasurementBlock(pdf.x, pdf.y, block);
      const a = viewport.pdfToRaster(tip.x, tip.y);
      anchorX = a.x;
      anchorY = a.y;
    }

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
      blockRaster,
    });
    placed.push({ cx, cy, r: radius });
  }

  return out;
}
