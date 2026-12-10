import {
  PdfUserSpaceRect,
  PdfViewBox,
  PdfViewportParams,
  ViewportRect,
} from "./types";

export type AffineTransform2D = [number, number, number, number, number, number];

export type ComputedPdfViewport = {
  viewBox: PdfViewBox;
  scale: number;
  rotationDeg: number;
  userUnit: number;
  width: number;
  height: number;
  transform: AffineTransform2D;
};

/**
 * Normalizes a rotation angle to 0, 90, 180, or 270 degrees.
 */
export function normalizePageRotation(rotationDeg = 0): 0 | 90 | 180 | 270 {
  const r = ((Math.round(rotationDeg) % 360) + 360) % 360;
  if (r === 0 || r === 90 || r === 180 || r === 270) {
    return r;
  }
  throw new Error(`Invalid PDF page rotation: ${rotationDeg}. Must be a multiple of 90 degrees.`);
}

/**
 * Exact replica of pdfjs-dist `PageViewport` 2D affine matrix construction,
 * supporting non-zero viewBox origins `[xMin, yMin, xMax, yMax]`, `/Rotate` (0/90/180/270),
 * `userUnit`, and `scale`.
 */
export function createPdfViewport(params: PdfViewportParams): ComputedPdfViewport {
  const viewBox = params.viewBox;
  const userUnit = params.userUnit ?? 1;
  const rawScale = params.scale;
  if (!(rawScale > 0) || !(userUnit > 0)) {
    throw new Error(`Invalid viewport scale (${rawScale}) or userUnit (${userUnit})`);
  }
  const rotationDeg = normalizePageRotation(params.rotationDeg ?? 0);
  const offsetX = params.offsetX ?? 0;
  const offsetY = params.offsetY ?? 0;
  const dontFlip = params.dontFlip ?? false;

  const scale = rawScale * userUnit;
  const centerX = (viewBox[2] + viewBox[0]) / 2;
  const centerY = (viewBox[3] + viewBox[1]) / 2;

  let rotateA: number;
  let rotateB: number;
  let rotateC: number;
  let rotateD: number;

  switch (rotationDeg) {
    case 180:
      rotateA = -1;
      rotateB = 0;
      rotateC = 0;
      rotateD = 1;
      break;
    case 90:
      rotateA = 0;
      rotateB = 1;
      rotateC = 1;
      rotateD = 0;
      break;
    case 270:
      rotateA = 0;
      rotateB = -1;
      rotateC = -1;
      rotateD = 0;
      break;
    case 0:
      rotateA = 1;
      rotateB = 0;
      rotateC = 0;
      rotateD = -1;
      break;
  }

  if (dontFlip) {
    rotateC = -rotateC;
    rotateD = -rotateD;
  }

  let offsetCanvasX: number;
  let offsetCanvasY: number;
  let width: number;
  let height: number;

  if (rotateA === 0) {
    offsetCanvasX = Math.abs(centerY - viewBox[1]) * scale + offsetX;
    offsetCanvasY = Math.abs(centerX - viewBox[0]) * scale + offsetY;
    width = (viewBox[3] - viewBox[1]) * scale;
    height = (viewBox[2] - viewBox[0]) * scale;
  } else {
    offsetCanvasX = Math.abs(centerX - viewBox[0]) * scale + offsetX;
    offsetCanvasY = Math.abs(centerY - viewBox[1]) * scale + offsetY;
    width = (viewBox[2] - viewBox[0]) * scale;
    height = (viewBox[3] - viewBox[1]) * scale;
  }

  const transform: AffineTransform2D = [
    rotateA * scale,
    rotateB * scale,
    rotateC * scale,
    rotateD * scale,
    offsetCanvasX - rotateA * scale * centerX - rotateC * scale * centerY,
    offsetCanvasY - rotateB * scale * centerX - rotateD * scale * centerY,
  ];

  return {
    viewBox: [viewBox[0], viewBox[1], viewBox[2], viewBox[3]],
    scale: rawScale,
    rotationDeg,
    userUnit,
    width,
    height,
    transform,
  };
}

/**
 * Converts a point `(x, y)` in PDF user space (points) to viewport pixel coordinates.
 */
export function pdfPointToViewport(
  x: number,
  y: number,
  viewportParams: PdfViewportParams | ComputedPdfViewport
): { x: number; y: number } {
  const vp = "transform" in viewportParams ? viewportParams : createPdfViewport(viewportParams);
  const m = vp.transform;
  return {
    x: x * m[0] + y * m[2] + m[4],
    y: x * m[1] + y * m[3] + m[5],
  };
}

/**
 * Converts a point `(vx, vy)` in viewport pixel space back to PDF user space (points).
 */
export function viewportPointToPdf(
  vx: number,
  vy: number,
  viewportParams: PdfViewportParams | ComputedPdfViewport
): { x: number; y: number } {
  const vp = "transform" in viewportParams ? viewportParams : createPdfViewport(viewportParams);
  const m = vp.transform;
  const d = m[0] * m[3] - m[1] * m[2];
  if (Math.abs(d) < 1e-12) {
    throw new Error("Singular viewport transform matrix");
  }
  return {
    x: (vx * m[3] - vy * m[2] + m[2] * m[5] - m[4] * m[3]) / d,
    y: (-vx * m[1] + vy * m[0] + m[4] * m[1] - m[5] * m[0]) / d,
  };
}

/**
 * Converts an axis-aligned rectangle in PDF user space to a normalized
 * axis-aligned bounding box in viewport pixel space.
 */
export function pdfRectToViewportRect(
  rect: PdfUserSpaceRect,
  viewportParams: PdfViewportParams | ComputedPdfViewport
): ViewportRect {
  const vp = "transform" in viewportParams ? viewportParams : createPdfViewport(viewportParams);
  const p1 = pdfPointToViewport(rect.x, rect.y, vp);
  const p2 = pdfPointToViewport(rect.x + rect.width, rect.y + rect.height, vp);
  const xMin = Math.min(p1.x, p2.x);
  const yMin = Math.min(p1.y, p2.y);
  const xMax = Math.max(p1.x, p2.x);
  const yMax = Math.max(p1.y, p2.y);
  return {
    x: xMin,
    y: yMin,
    width: xMax - xMin,
    height: yMax - yMin,
  };
}

/**
 * Converts a user-drawn box in viewport pixel space to a normalized
 * axis-aligned rectangle in PDF user space (points).
 */
export function viewportRectToPdfRect(
  rect: ViewportRect,
  viewportParams: PdfViewportParams | ComputedPdfViewport
): PdfUserSpaceRect {
  const vp = "transform" in viewportParams ? viewportParams : createPdfViewport(viewportParams);
  const p1 = viewportPointToPdf(rect.x, rect.y, vp);
  const p2 = viewportPointToPdf(rect.x + rect.width, rect.y + rect.height, vp);
  const xMin = Math.min(p1.x, p2.x);
  const yMin = Math.min(p1.y, p2.y);
  const xMax = Math.max(p1.x, p2.x);
  const yMax = Math.max(p1.y, p2.y);
  return {
    x: xMin,
    y: yMin,
    width: xMax - xMin,
    height: yMax - yMin,
  };
}
