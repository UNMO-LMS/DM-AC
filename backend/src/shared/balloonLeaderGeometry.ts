/**
 * Shared balloon leader + measurement-block geometry (PDF user space).
 * Copied into backend/src/shared via sync-shared; frontend imports via @shared alias.
 */

export type UserBbox = { x0: number; y0: number; x1: number; y1: number };

export type BalloonCircle = { centerX: number; centerY: number; radius: number };

export type TextItemLike = {
  str?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
};

/** Hide leader when balloon sits this close to the measurement block (PDF pts). */
export const LEADER_MIN_GAP_PT = 16;

/** Clearance between generated balloon and measurement block (PDF pts). */
export const BLOCK_GAP_PT = 14;

export function normalizeUserBbox(
  b: { x0?: number; y0?: number; x1?: number; y1?: number; x?: number; y?: number; width?: number; height?: number } | null | undefined
): UserBbox | null {
  if (!b || typeof b !== "object") return null;
  if (typeof (b as UserBbox).x0 === "number" && typeof (b as UserBbox).y0 === "number") {
    const bb = b as UserBbox;
    if (![bb.x0, bb.y0, bb.x1, bb.y1].every((n) => typeof n === "number" && Number.isFinite(n))) return null;
    return {
      x0: Math.min(bb.x0, bb.x1),
      y0: Math.min(bb.y0, bb.y1),
      x1: Math.max(bb.x0, bb.x1),
      y1: Math.max(bb.y0, bb.y1),
    };
  }
  const xy = b as { x?: number; y?: number; width?: number; height?: number };
  if (typeof xy.x === "number" && typeof xy.y === "number") {
    const w = typeof xy.width === "number" ? xy.width : 12;
    const h = typeof xy.height === "number" ? xy.height : 10;
    return normalizeUserBbox({ x0: xy.x, y0: xy.y, x1: xy.x + w, y1: xy.y + h });
  }
  return null;
}

export function unionUserBboxes(a: UserBbox, b: UserBbox): UserBbox {
  return {
    x0: Math.min(a.x0, b.x0),
    y0: Math.min(a.y0, b.y0),
    x1: Math.max(a.x1, b.x1),
    y1: Math.max(a.y1, b.y1),
  };
}

export function itemToUserBbox(it: TextItemLike): UserBbox | null {
  if (typeof it.x !== "number" || typeof it.y !== "number") return null;
  const w = typeof it.width === "number" && it.width > 0 ? it.width : Math.max(4, String(it.str ?? "").length * 4);
  const h = typeof it.height === "number" && it.height > 0 ? it.height : 10;
  return normalizeUserBbox({ x0: it.x, y0: it.y, x1: it.x + w, y1: it.y + h });
}

/** True for diameter / inch / [mm] / limits / THRU / chamfer fragments. */
export function isMeasurementFragment(str: string): boolean {
  const s = String(str || "").trim();
  if (!s || s.length > 48) return false;
  if (/^(THRU|THROUGH|TYP|MAX|MIN|REF)$/i.test(s)) return true;
  if (/[Ø⌀∅]/.test(s) || /^DIA\b/i.test(s)) return true;
  if (/\[\s*[\d.]/.test(s)) return true;
  if (/\d\s*\/\s*\d/.test(s)) return true;
  if (/\d+\.?\d*\s*X\s*\d+/i.test(s) || /X\s*\d+\.?\d*\s*°/i.test(s) || /°/.test(s)) return true;
  if (/^\d*\.\d+/.test(s) || /^\d+\.\d*/.test(s)) return true;
  if (/^[\d.]+$/.test(s) && s.includes(".")) return true;
  return false;
}

export function boxesNear(a: UserBbox, b: UserBbox, pad: number): boolean {
  return !(
    a.x1 + pad < b.x0 ||
    b.x1 + pad < a.x0 ||
    a.y1 + pad < b.y0 ||
    b.y1 + pad < a.y0
  );
}

export function unionItemsToMeasurementBlock(items: TextItemLike[] | null | undefined): UserBbox | null {
  if (!Array.isArray(items) || !items.length) return null;
  const fragments = items.filter((it) => isMeasurementFragment(String(it.str ?? "")));
  const use = fragments.length ? fragments : items;
  let out: UserBbox | null = null;
  for (const it of use) {
    const b = itemToUserBbox(it);
    if (!b) continue;
    out = out ? unionUserBboxes(out, b) : b;
  }
  return out;
}

/**
 * Grow a seed box by absorbing nearby measurement-like text (inch, [mm], THRU, …)
 * without a full re-extract. Caps growth so unrelated dimensions stay out.
 *
 * When fragments are found, the result is the tight union of those fragments
 * (not seed∪fragments). Oversized seeds (arrow stems, empty space under a
 * callout) were making bottom-side leaders stop far below the ink while
 * left/right still looked attached at mid-height.
 */
export function expandMeasurementBlockWithTextItems(
  seed: UserBbox,
  items: TextItemLike[],
  opts?: { pad?: number; maxWidth?: number; maxHeight?: number }
): UserBbox {
  const pad = opts?.pad ?? 18;
  const maxWidth = opts?.maxWidth ?? Math.max(120, (seed.x1 - seed.x0) * 3.5);
  const maxHeight = opts?.maxHeight ?? Math.max(80, (seed.y1 - seed.y0) * 5);
  const seedMidX = (seed.x0 + seed.x1) / 2;
  const seedMidY = (seed.y0 + seed.y1) / 2;
  const colSlop = Math.max(40, (seed.y1 - seed.y0) * 3.5);
  const rowSlop = Math.max(18, (seed.y1 - seed.y0) * 1.5);
  const colXSlop = Math.max(28, (seed.x1 - seed.x0) * 1.5);

  const matched: UserBbox[] = [];
  for (const it of items) {
    const str = String(it.str ?? "");
    if (str.trim() && !isMeasurementFragment(str)) continue;
    const ib = itemToUserBbox(it);
    if (!ib) continue;
    const ibMidX = (ib.x0 + ib.x1) / 2;
    const ibMidY = (ib.y0 + ib.y1) / 2;
    const sameColumn = Math.abs(ibMidX - seedMidX) <= colXSlop;
    const sameRow = Math.abs(ibMidY - seedMidY) <= rowSlop;
    // Stacked callouts: same column, but only adjacent lines (not arrow stems / distant text).
    if (sameColumn) {
      const lineH = 12;
      const below = Math.max(lineH * 2, pad);
      const above = Math.max(lineH * 2, pad);
      if (ib.y0 > seed.y1 + below || ib.y1 < seed.y0 - above) continue;
    } else if (sameRow) {
      if (!boxesNear(seed, ib, pad)) continue;
    } else {
      continue;
    }
    const tentative = matched.length
      ? matched.reduce((acc, b) => unionUserBboxes(acc, b), ib)
      : ib;
    if (tentative.x1 - tentative.x0 > maxWidth || tentative.y1 - tentative.y0 > maxHeight) continue;
    matched.push(ib);
  }

  if (!matched.length) return { ...seed };

  let block = matched[0];
  for (let i = 1; i < matched.length; i++) block = unionUserBboxes(block, matched[i]);

  // Fold seed in only when it is already ink-sized (not an oversized arrow stem).
  const fragW = block.x1 - block.x0;
  const fragH = Math.max(1, block.y1 - block.y0);
  const seedW = seed.x1 - seed.x0;
  const seedH = seed.y1 - seed.y0;
  if (boxesNear(seed, block, pad) && seedW <= fragW * 1.75 && seedH <= fragH * 1.75) {
    block = unionUserBboxes(block, seed);
  }
  return block;
}

/**
 * Resolve measurement block from row meta.
 * Prefers persisted `measurementBlock`. Ignores `leaderTipPdf` (legacy).
 */
export function resolveMeasurementBlockFromMeta(
  meta: Record<string, unknown> | null | undefined
): UserBbox | null {
  if (!meta) return null;
  const stored = normalizeUserBbox(meta.measurementBlock as UserBbox | undefined);
  if (stored) return stored;

  const fromItems = unionItemsToMeasurementBlock(meta.items as TextItemLike[] | undefined);
  if (fromItems) return fromItems;

  const bbox = normalizeUserBbox(meta.bbox as UserBbox | undefined);
  if (bbox) return bbox;

  const x = Number(meta.x);
  const y = Number(meta.y);
  if (Number.isFinite(x) && Number.isFinite(y)) {
    return { x0: x, y0: y, x1: x + 12, y1: y + 10 };
  }
  return null;
}

/**
 * Ink-sized block for leader tips. Full `measurementBlock` can extend past printed
 * text (PDF expand); clipping to anchor + pad stops bottom-side leaders landing low.
 */
export function resolveLeaderMeasurementBlock(
  meta: Record<string, unknown> | null | undefined
): UserBbox | null {
  const full = resolveMeasurementBlockFromMeta(meta);
  if (!full) return null;
  const ink = unionItemsToMeasurementBlock(meta?.items as TextItemLike[] | undefined);
  const bbox = normalizeUserBbox(meta?.bbox as UserBbox | undefined);
  const anchor = ink || bbox;
  if (!anchor) return full;
  const pad = ink ? 6 : 20;
  const clipped: UserBbox = {
    x0: Math.max(full.x0, anchor.x0 - pad),
    y0: Math.max(full.y0, anchor.y0 - pad),
    x1: Math.min(full.x1, anchor.x1 + pad),
    y1: Math.min(full.y1, anchor.y1 + pad),
  };
  if (clipped.x1 <= clipped.x0 + 1 || clipped.y1 <= clipped.y0 + 1) return full;
  return clipped;
}

/**
 * Leader tip: fixed pivot at the geometric center of the measurement block.
 * Balloon position only changes leader angle; the dot on the callout does not slide
 * along edges (which happened when edge choice flipped between left/bottom).
 */
export function leaderTipOnMeasurementBlock(
  _centerX: number,
  _centerY: number,
  block: UserBbox
): { x: number; y: number } {
  const x0 = Math.min(block.x0, block.x1);
  const x1 = Math.max(block.x0, block.x1);
  const y0 = Math.min(block.y0, block.y1);
  const y1 = Math.max(block.y0, block.y1);
  return {
    x: (x0 + x1) / 2,
    y: (y0 + y1) / 2,
  };
}

export function distCircleToBlock(circle: BalloonCircle, block: UserBbox): number {
  const nearestX = Math.max(block.x0, Math.min(circle.centerX, block.x1));
  const nearestY = Math.max(block.y0, Math.min(circle.centerY, block.y1));
  return Math.hypot(circle.centerX - nearestX, circle.centerY - nearestY);
}

export function shouldShowLeader(circle: BalloonCircle, tip: { x: number; y: number }, minGap = LEADER_MIN_GAP_PT): boolean {
  return Math.hypot(circle.centerX - tip.x, circle.centerY - tip.y) > circle.radius + minGap;
}

export function leaderRimStart(
  circle: BalloonCircle,
  tip: { x: number; y: number }
): { x: number; y: number } {
  const dist = Math.hypot(tip.x - circle.centerX, tip.y - circle.centerY);
  if (dist < 1e-6) return { x: circle.centerX, y: circle.centerY };
  return {
    x: circle.centerX + ((tip.x - circle.centerX) / dist) * circle.radius,
    y: circle.centerY + ((tip.y - circle.centerY) / dist) * circle.radius,
  };
}

/** Place generated balloon fully clear of the measurement block (left side). */
export function computeBesideMeasurementBlock(
  block: UserBbox,
  radius = 12
): BalloonCircle {
  const blockH = Math.max(4, block.y1 - block.y0);
  const r = Math.max(radius, Math.min(14, blockH * 0.45));
  let circle: BalloonCircle = {
    centerX: block.x0 - BLOCK_GAP_PT - r,
    centerY: (block.y0 + block.y1) / 2,
    radius: r,
  };
  let nudge = 0;
  while (distCircleToBlock(circle, block) < BLOCK_GAP_PT && nudge < 12) {
    nudge += 1;
    circle = {
      ...circle,
      centerX: block.x0 - BLOCK_GAP_PT - circle.radius - nudge * (circle.radius + 6),
    };
  }
  return circle;
}
