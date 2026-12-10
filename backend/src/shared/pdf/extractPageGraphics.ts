import { loadPdfJs, openPdfDocument } from "./pdfJsLoader";
import type { PdfPageMeta, PdfUserSpaceRect, PdfViewBox } from "./types";
import { normalizePageRotation } from "./pdfUserSpace";

/** Hard cap on constructPath ops processed per page (VPS guard). */
export const DEFAULT_MAX_GRAPHICS_PATHS = 5000;

export type PdfPathDrawStyle =
  | "stroke_minmax"
  | "fill_minmax"
  | "eo_fill_stroke_minmax"
  | "bezier_stroke_path"
  | "line_stroke_path"
  | "unknown";

export type PdfCircleLikePath = {
  page: number;
  bbox: PdfUserSpaceRect;
  centerX: number;
  centerY: number;
  radius: number;
  drawStyle: PdfPathDrawStyle;
  /** True when path data used cubic beziers (typical balloon circle). */
  usesBezier: boolean;
  /** True when path data was mostly straight segments. */
  usesLineSegments: boolean;
  strokeMinMax?: [number, number, number, number];
};

export type PdfLineSegment = {
  page: number;
  bbox: PdfUserSpaceRect;
  drawStyle: "thin_line";
  length: number;
};

export type PageGraphicsStats = {
  constructPathSeen: number;
  constructPathProcessed: number;
  /** Total constructPath ops on page exceeded {@link DEFAULT_MAX_GRAPHICS_PATHS}; extraction skipped. */
  capped: boolean;
  strokeMinMax: number;
  bezierPaths: number;
  lineHeavyPaths: number;
  circleLike: number;
  thinLines: number;
};

function releaseOperatorListBuffers(ops: { fnArray: number[]; argsArray: unknown[] }): void {
  ops.fnArray.length = 0;
  ops.argsArray.length = 0;
}

export type PdfPageGraphicsResult = {
  page: number;
  pageMeta: PdfPageMeta;
  circleLikePaths: PdfCircleLikePath[];
  lineSegments: PdfLineSegment[];
  stats: PageGraphicsStats;
};

type Matrix = [number, number, number, number, number, number];

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

function multiplyMatrix(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

function transformPoint(m: Matrix, x: number, y: number): { x: number; y: number } {
  return {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5],
  };
}

function transformBbox(m: Matrix, x0: number, y0: number, x1: number, y1: number): PdfUserSpaceRect {
  const p1 = transformPoint(m, x0, y0);
  const p2 = transformPoint(m, x1, y1);
  const p3 = transformPoint(m, x0, y1);
  const p4 = transformPoint(m, x1, y0);
  const xs = [p1.x, p2.x, p3.x, p4.x];
  const ys = [p1.y, p2.y, p3.y, p4.y];
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const xMax = Math.max(...xs);
  const yMax = Math.max(...ys);
  return { x, y, width: xMax - x, height: yMax - y };
}

function countPathOps(pathData: Float32Array): { beziers: number; lines: number; closes: number } {
  let beziers = 0;
  let lines = 0;
  let closes = 0;
  let i = 0;
  while (i < pathData.length) {
    const op = pathData[i++];
    if (op === 0) i += 2;
    else if (op === 1) {
      lines++;
      i += 2;
    } else if (op === 2) {
      beziers++;
      i += 6;
    } else if (op === 3) closes++;
    else break;
  }
  return { beziers, lines, closes };
}

function mapPaintOp(op: number, OPS: Record<string, number>): PdfPathDrawStyle {
  if (op === OPS.stroke) return "stroke_minmax";
  if (op === OPS.fill) return "fill_minmax";
  if (op === OPS.eoFillStroke) return "eo_fill_stroke_minmax";
  return "unknown";
}

function isCircleLikeBbox(bbox: PdfUserSpaceRect): boolean {
  const w = bbox.width;
  const h = bbox.height;
  if (w <= 0 || h <= 0) return false;
  const minSide = Math.min(w, h);
  const maxSide = Math.max(w, h);
  if (minSide < 6 || maxSide > 32) return false;
  const aspect = minSide / maxSide;
  return aspect >= 0.78;
}

function isThinLineBbox(bbox: PdfUserSpaceRect): boolean {
  const w = bbox.width;
  const h = bbox.height;
  const minSide = Math.min(w, h);
  const maxSide = Math.max(w, h);
  if (maxSide < 8) return false;
  return minSide <= 1.5 && maxSide / Math.max(minSide, 0.001) >= 8;
}

function pageMetaFromView(page: number, view: number[], rotate: number): PdfPageMeta {
  const rawView = Array.isArray(view) && view.length >= 4 ? view : [0, 0, 612, 792];
  const viewBox: PdfViewBox = [
    Number(rawView[0]) || 0,
    Number(rawView[1]) || 0,
    Number(rawView[2]) || 0,
    Number(rawView[3]) || 0,
  ];
  return {
    page,
    viewBox,
    rotationDeg: normalizePageRotation(rotate),
    userUnit: 1,
  };
}

/**
 * Extracts stroke/fill path geometry for one page (operator list), in PDF user space.
 */
export async function extractPageGraphics(
  pdfInput: string | Buffer | Uint8Array,
  pageNumber: number,
  maxPaths = DEFAULT_MAX_GRAPHICS_PATHS
): Promise<PdfPageGraphicsResult> {
  const doc = await openPdfDocument(pdfInput);
  const pdfjs = await loadPdfJs();
  const { OPS } = pdfjs;
  const page = await doc.getPage(pageNumber);
  const pageMeta = pageMetaFromView(pageNumber, page.view, page.rotate);
  const ops = await page.getOperatorList();

  let constructPathSeen = 0;
  for (let i = 0; i < ops.fnArray.length; i++) {
    if (ops.fnArray[i] === OPS.constructPath) constructPathSeen++;
  }

  if (constructPathSeen > maxPaths) {
    releaseOperatorListBuffers(ops);
    page.cleanup();
    const stats: PageGraphicsStats = {
      constructPathSeen,
      constructPathProcessed: 0,
      capped: true,
      strokeMinMax: 0,
      bezierPaths: 0,
      lineHeavyPaths: 0,
      circleLike: 0,
      thinLines: 0,
    };
    return { page: pageNumber, pageMeta, circleLikePaths: [], lineSegments: [], stats };
  }

  const circleLikePaths: PdfCircleLikePath[] = [];
  const lineSegments: PdfLineSegment[] = [];
  let constructPathProcessed = 0;
  let strokeMinMax = 0;
  let bezierPaths = 0;
  let lineHeavyPaths = 0;

  let ctm: Matrix = [...IDENTITY];
  const stack: Matrix[] = [];

  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    const args = ops.argsArray[i];

    if (fn === OPS.save) {
      stack.push([...ctm]);
      continue;
    }
    if (fn === OPS.restore) {
      ctm = stack.pop() ?? [...IDENTITY];
      continue;
    }
    if (fn === OPS.transform) {
      const [a, b, c, d, e, f] = args as number[];
      ctm = multiplyMatrix(ctm, [a, b, c, d, e, f]);
      continue;
    }

    if (fn !== OPS.constructPath) continue;
    constructPathSeen++;
    if (constructPathProcessed >= maxPaths) continue;
    constructPathProcessed++;

    const paintOp = args[0] as number;
    const pathPayload = args[1] as [Float32Array | null] | null;
    const minMax = args[2] as Float32Array | null | undefined;

    let beziers = 0;
    let lines = 0;
    let closes = 0;
    const pathData = pathPayload?.[0];
    if (pathData instanceof Float32Array) {
      const counts = countPathOps(pathData);
      beziers = counts.beziers;
      lines = counts.lines;
      closes = counts.closes;
      if (beziers > 0) bezierPaths++;
      if (lines > beziers * 2) lineHeavyPaths++;
    }

    if (minMax && minMax.length >= 4) {
      const x0 = minMax[0];
      const y0 = minMax[1];
      const x1 = minMax[2];
      const y1 = minMax[3];
      const bbox = transformBbox(ctm, x0, y0, x1, y1);
      strokeMinMax++;

      if (isCircleLikeBbox(bbox)) {
        const cx = bbox.x + bbox.width / 2;
        const cy = bbox.y + bbox.height / 2;
        const radius = (bbox.width + bbox.height) / 4;
        let drawStyle = mapPaintOp(paintOp, OPS);
        if (beziers >= 4 && drawStyle === "stroke_minmax") {
          drawStyle = "bezier_stroke_path";
        } else if (lines >= 8 && beziers === 0) {
          drawStyle = "line_stroke_path";
        }
        circleLikePaths.push({
          page: pageNumber,
          bbox,
          centerX: cx,
          centerY: cy,
          radius,
          drawStyle,
          usesBezier: beziers > 0,
          usesLineSegments: lines > beziers,
          strokeMinMax: [x0, y0, x1, y1],
        });
      } else if (isThinLineBbox(bbox)) {
        lineSegments.push({
          page: pageNumber,
          bbox,
          drawStyle: "thin_line",
          length: Math.max(bbox.width, bbox.height),
        });
      }
    }
  }

  releaseOperatorListBuffers(ops);
  page.cleanup();

  const stats: PageGraphicsStats = {
    constructPathSeen,
    constructPathProcessed,
    capped: false,
    strokeMinMax,
    bezierPaths,
    lineHeavyPaths,
    circleLike: circleLikePaths.length,
    thinLines: lineSegments.length,
  };

  return { page: pageNumber, pageMeta, circleLikePaths, lineSegments, stats };
}
