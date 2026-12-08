/**
 * Rebuild one PDF page as vector content without the inspection table region.
 */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import fs from "fs";
import { loadPdfJs, openPdfDocument } from "../../src/shared/pdf/pdfJsLoader";
import { extractTextItems, extractPageGraphics } from "../../src/shared/pdf";
import type { PdfViewBox } from "../../src/shared/pdf/types";
import type { DimensionalExclusionRegion } from "../../src/services/dimensionalInspection/extraction/exclusionRegions";
import {
  pdfUserSpaceRectMostlyInsideExclusion,
  textItemMostlyInsideExclusion,
} from "../../src/services/dimensionalInspection/extraction/exclusionRegions";
import { detectVectorBalloonsOnPage } from "../../src/services/dimensionalInspection/extraction/balloonVectorDetection";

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

function transformPointRaw(m: Matrix, x: number, y: number): { x: number; y: number } {
  return {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5],
  };
}

/** pdf-lib drawSvgPath uses an inverted Y vs pdfjs text/graphics user space. */
function transformPointForSvg(m: Matrix, x: number, y: number): { x: number; y: number } {
  const p = transformPointRaw(m, x, y);
  return { x: p.x, y: -p.y };
}

function transformPointUser(m: Matrix, x: number, y: number): { x: number; y: number } {
  const p = transformPointRaw(m, x, y);
  return { x: p.x, y: -p.y };
}

function transformBbox(m: Matrix, x0: number, y0: number, x1: number, y1: number) {
  const p1 = transformPointUser(m, x0, y0);
  const p2 = transformPointUser(m, x1, y1);
  const p3 = transformPointUser(m, x0, y1);
  const p4 = transformPointUser(m, x1, y0);
  const xs = [p1.x, p2.x, p3.x, p4.x];
  const ys = [p1.y, p2.y, p3.y, p4.y];
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function countPathOps(pathData: Float32Array): { beziers: number; lines: number } {
  let beziers = 0;
  let lines = 0;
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
    } else if (op === 3) {
      /* close */
    } else break;
  }
  return { beziers, lines };
}

function isCircleLikeBbox(bbox: { width: number; height: number }): boolean {
  const w = bbox.width;
  const h = bbox.height;
  if (w <= 0 || h <= 0) return false;
  const minSide = Math.min(w, h);
  const maxSide = Math.max(w, h);
  if (minSide < 6 || maxSide > 32) return false;
  return minSide / maxSide >= 0.78;
}

function isThinLineBbox(bbox: { width: number; height: number }): boolean {
  const w = bbox.width;
  const h = bbox.height;
  const minSide = Math.min(w, h);
  const maxSide = Math.max(w, h);
  if (maxSide < 8) return false;
  return minSide <= 1.5 && maxSide / Math.max(minSide, 0.001) >= 8;
}

function pathDataToSvg(pathData: Float32Array, ctm: Matrix): string {
  let d = "";
  let i = 0;
  while (i < pathData.length) {
    const op = pathData[i++];
    if (op === 0) {
      const p = transformPointForSvg(ctm, pathData[i++], pathData[i++]);
      d += `M ${p.x} ${p.y} `;
    } else if (op === 1) {
      const p = transformPointForSvg(ctm, pathData[i++], pathData[i++]);
      d += `L ${p.x} ${p.y} `;
    } else if (op === 2) {
      const p1 = transformPointForSvg(ctm, pathData[i++], pathData[i++]);
      const p2 = transformPointForSvg(ctm, pathData[i++], pathData[i++]);
      const p3 = transformPointForSvg(ctm, pathData[i++], pathData[i++]);
      d += `C ${p1.x} ${p1.y} ${p2.x} ${p2.y} ${p3.x} ${p3.y} `;
    } else if (op === 3) {
      d += "Z ";
    } else break;
  }
  return d.trim();
}

function balloonCircleSvg(cx: number, cy: number, r: number): string {
  const sy = -cy;
  const k = 0.552 * r;
  return (
    `M ${cx - r} ${sy} ` +
    `C ${cx - r} ${sy + k} ${cx - k} ${sy + r} ${cx} ${sy + r} ` +
    `C ${cx + k} ${sy + r} ${cx + r} ${sy + k} ${cx + r} ${sy} ` +
    `C ${cx + r} ${sy - k} ${cx + k} ${sy - r} ${cx} ${sy - r} ` +
    `C ${cx - k} ${sy - r} ${cx - r} ${sy - k} ${cx - r} ${sy} Z`
  );
}

function nearBalloonCircle(
  bbox: { x: number; y: number; width: number; height: number },
  balloons: ReturnType<typeof detectVectorBalloonsOnPage>["detected"]
): boolean {
  const cx = bbox.x + bbox.width / 2;
  const cy = bbox.y + bbox.height / 2;
  return balloons.some((b) => {
    const dx = cx - b.circle.centerX;
    const dy = cy - b.circle.centerY;
    return dx * dx + dy * dy < 400;
  });
}

const TEXT_OPS = new Set([
  "showText",
  "showSpacedText",
  "nextLineShowText",
  "nextLineSetSpacingShowText",
  "setTextMatrix",
  "setLeadingText",
  "moveText",
  "setLeadingMoveText",
  "setFont",
]);

export async function rebuildPdfPageWithoutTableRegion(
  srcPdfPath: string,
  pageNumber: number,
  region: DimensionalExclusionRegion
): Promise<Uint8Array> {
  const srcBytes = fs.readFileSync(srcPdfPath);
  const textAll = await extractTextItems(srcBytes);
  const pageMeta = textAll.pageMetas.find((m) => m.page === pageNumber);
  if (!pageMeta) throw new Error(`No page meta for page ${pageNumber}`);
  const viewBox: PdfViewBox = pageMeta.viewBox;
  const pageWidth = viewBox[2] - viewBox[0];
  const pageHeight = viewBox[3] - viewBox[1];

  const srcGraphics = await extractPageGraphics(srcBytes, pageNumber);
  const pageItems = textAll.items.filter((i) => i.page === pageNumber);
  const balloons = detectVectorBalloonsOnPage(srcGraphics, pageItems, [region]).detected;

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([pageWidth, pageHeight]);

  const pdfjsDoc = await openPdfDocument(srcBytes);
  const pdfjs = await loadPdfJs();
  const { OPS } = pdfjs;
  const srcPage = await pdfjsDoc.getPage(pageNumber);
  const ops = await srcPage.getOperatorList();

  let ctm: Matrix = [...IDENTITY];
  const stack: Matrix[] = [];
  let lineWidth = 1;

  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    const args = ops.argsArray[i];
    const fnName = Object.keys(OPS).find((k) => OPS[k as keyof typeof OPS] === fn) ?? "";
    if (TEXT_OPS.has(fnName)) continue;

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
    if (fn === OPS.setLineWidth) {
      lineWidth = Number(args[0]) || 1;
      continue;
    }
    if (fn !== OPS.constructPath) continue;

    const paintOp = args[0] as number;
    const pathPayload = args[1] as [Float32Array | null] | null;
    const minMax = args[2] as Float32Array | null | undefined;
    const pathData = pathPayload?.[0];
    if (!(pathData instanceof Float32Array) || !minMax || minMax.length < 4) continue;

    const bbox = transformBbox(ctm, minMax[0], minMax[1], minMax[2], minMax[3]);
    if (pdfUserSpaceRectMostlyInsideExclusion(bbox, pageNumber, [region])) continue;

    const { beziers } = countPathOps(pathData);
    if (isCircleLikeBbox(bbox) && beziers > 0 && nearBalloonCircle(bbox, balloons)) continue;

    const paintStroke =
      paintOp === OPS.stroke || paintOp === OPS.closeStroke || paintOp === OPS.eoStroke;

    if (isThinLineBbox(bbox)) {
      const { x, y, width, height } = bbox;
      if (width >= height) {
        page.drawLine({
          start: { x, y: y + height / 2 },
          end: { x: x + width, y: y + height / 2 },
          thickness: Math.max(0.35, lineWidth),
          color: rgb(0, 0, 0),
        });
      } else {
        page.drawLine({
          start: { x: x + width / 2, y },
          end: { x: x + width / 2, y: y + height },
          thickness: Math.max(0.35, lineWidth),
          color: rgb(0, 0, 0),
        });
      }
      continue;
    }

    const svg = pathDataToSvg(pathData, ctm);
    if (!svg) continue;
    if (paintStroke) {
      page.drawSvgPath(svg, {
        borderColor: rgb(0, 0, 0),
        borderWidth: Math.max(0.25, lineWidth),
      });
    } else {
      page.drawSvgPath(svg, { color: rgb(0, 0, 0), borderWidth: 0 });
    }
  }

  srcPage.cleanup();

  for (const b of balloons) {
    const c = b.circle;
    page.drawSvgPath(balloonCircleSvg(c.centerX, c.centerY, c.radius), {
      borderColor: rgb(0, 0, 0),
      borderWidth: 0.75,
    });
  }

  const balloonDigitKeys = new Set(
    balloons.map((b) => `${b.digitItem.str}|${b.digitItem.x}|${b.digitItem.y}|${b.digitItem.page}`)
  );

  const emitText = (it: (typeof textAll.items)[number]) => {
    const s = (it.str ?? "").trim();
    if (!s) return;
    const size = Math.min(14, Math.max(6, it.height || 10));
    page.drawText(s, {
      x: it.x,
      y: it.y,
      size,
      font,
      color: rgb(0, 0, 0),
    });
  };

  for (const it of textAll.items) {
    if (it.page !== pageNumber) continue;
    const key = `${it.str}|${it.x}|${it.y}|${it.page}`;
    const isBalloonDigit = balloonDigitKeys.has(key);
    if (textItemMostlyInsideExclusion(it, [region]) && !isBalloonDigit) continue;
    emitText(it);
  }

  void pageHeight;
  return doc.save();
}
