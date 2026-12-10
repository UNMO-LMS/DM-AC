import type { PdfCircleLikePath, PdfPageGraphicsResult } from "../../../shared/pdf/extractPageGraphics";
import type { PdfTextItem, PdfUserSpaceRect } from "../../../shared/pdf/types";
import type { DimensionalExclusionRegion } from "./exclusionRegions";
import { pdfUserSpaceRectMostlyInsideExclusion, textItemMostlyInsideExclusion } from "./exclusionRegions";
import { isLoneCountToken } from "./prefixCountRule";
import { textItemUserSpaceBbox } from "./textItemUserSpaceBbox";

/** Balloon circle radius on fixture PDFs (user points). */
export const BALLOON_RADIUS_MIN = 6;
export const BALLOON_RADIUS_MAX = 14;

const BALLOON_DIGIT_RE = /^\d{1,3}$/;

export type VectorBalloonDetection = {
  number: number;
  circle: PdfCircleLikePath;
  digitItem: PdfTextItem;
  digitBbox: PdfUserSpaceRect;
  drawStyle: PdfCircleLikePath["drawStyle"];
};

export type BalloonVectorPageResult = {
  page: number;
  detected: VectorBalloonDetection[];
  /** Numbers in 1..99 seen as digits but not linked to a circle. */
  spuriousDigits: number[];
  /** Circle-like paths with no qualifying lone digit inside. */
  orphanCircles: PdfCircleLikePath[];
};

function textCenter(item: PdfTextItem): { x: number; y: number } {
  const b = textItemUserSpaceBbox(item);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

function centerInsideCircle(center: { x: number; y: number }, circle: PdfCircleLikePath): boolean {
  const dx = center.x - circle.centerX;
  const dy = center.y - circle.centerY;
  const r = circle.radius * 1.05;
  return dx * dx + dy * dy <= r * r;
}

function isBalloonDigitCandidate(item: PdfTextItem): boolean {
  const text = item.str.trim();
  if (!BALLOON_DIGIT_RE.test(text)) return false;
  if (isLoneCountToken(text)) return false;
  return true;
}

/** Drop table/interior refs unless the callout circle sits mostly outside the mask (edge balloon). */
function balloonPairHitsExclusion(
  digitItem: PdfTextItem,
  circle: PdfCircleLikePath,
  pageRegions: DimensionalExclusionRegion[] | undefined
): boolean {
  if (!pageRegions?.length) return false;
  const digitInside = textItemMostlyInsideExclusion(digitItem, pageRegions);
  if (!digitInside) return false;
  const circleInside = pdfUserSpaceRectMostlyInsideExclusion(circle.bbox, circle.page, pageRegions);
  return digitInside && circleInside;
}

/**
 * R6b — vector balloon detect: near-circular stroke path + exactly one qualifying digit inside.
 */
export function detectVectorBalloonsOnPage(
  graphics: PdfPageGraphicsResult,
  textItems: PdfTextItem[],
  exclusionRegions: DimensionalExclusionRegion[] | undefined
): BalloonVectorPageResult {
  const pageRegions = exclusionRegions?.filter((r) => r.page === graphics.page) ?? [];
  const pageDigits = textItems.filter((i) => i.page === graphics.page).filter((i) => isBalloonDigitCandidate(i));

  const circles = graphics.circleLikePaths.filter(
    (c) => c.radius >= BALLOON_RADIUS_MIN && c.radius <= BALLOON_RADIUS_MAX
  );

  const detected: VectorBalloonDetection[] = [];
  const usedDigits = new Set<PdfTextItem>();
  const orphanCircles: PdfCircleLikePath[] = [];

  for (const circle of circles) {
    const inside = pageDigits.filter(
      (d) => !usedDigits.has(d) && centerInsideCircle(textCenter(d), circle)
    );
    if (inside.length !== 1) {
      orphanCircles.push(circle);
      continue;
    }
    const digitItem = inside[0];
    if (balloonPairHitsExclusion(digitItem, circle, pageRegions)) {
      orphanCircles.push(circle);
      continue;
    }
    const num = Number(digitItem.str.trim());
    if (!Number.isFinite(num) || num < 1 || num > 99) {
      orphanCircles.push(circle);
      continue;
    }
    usedDigits.add(digitItem);
    detected.push({
      number: num,
      circle,
      digitItem,
      digitBbox: textItemUserSpaceBbox(digitItem),
      drawStyle: circle.drawStyle,
    });
  }

  const spuriousDigits = pageDigits
    .filter((d) => !usedDigits.has(d))
    .map((d) => Number(d.str.trim()))
    .filter((n) => Number.isFinite(n));

  return { page: graphics.page, detected, spuriousDigits, orphanCircles };
}
