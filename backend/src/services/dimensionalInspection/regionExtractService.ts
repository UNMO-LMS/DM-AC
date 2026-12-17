import fs from "fs";
import { extractTextItems, ocrPageBuffer, rasterizePdfPage, cropRotateScalePng } from "../../shared/pdf";
import type { PdfTextItem, PdfUserSpaceRect } from "../../shared/pdf/types";
import { textItemUserSpaceBbox } from "./extraction/textItemUserSpaceBbox";
import { extractProposalsFromTextItems, type DimensionalRowProposal } from "./dimensionalExtractionEngine";
import { DimensionalInspectionError } from "./dimensionalInspectionErrors";
import { resolveVersionPdfOnDisk } from "./dimensionalExtractionService";
import { AppDataSource } from "../../config/data-source";
import { JobDimensionalPlan } from "../../entity/JobDimensionalPlan";
import { JobDimensionalPlanRow } from "../../entity/JobDimensionalPlanRow";
import { JobDimensionalPlanVersion } from "../../entity/JobDimensionalPlanVersion";
import { unionItemsToMeasurementBlock } from "../../shared/balloonLeaderGeometry";
import { computeGeneratedBalloonCircle, type UserBbox } from "./balloonPlacement";
import { measurementBlockFromRectItems } from "./measurementBlockEnrichment";

export type RegionRect = { x: number; y: number; width: number; height: number; page: number };

export type RegionExtractResult = {
  status: "ok" | "ambiguous" | "empty";
  method: "text_layer" | "ocr" | null;
  dimensionText: string;
  minValue: string | null;
  maxValue: string | null;
  confidence: "high" | "medium" | "low" | "manual";
  bbox: UserBbox | null;
  /** Full callout block for leaders (may be larger than bbox). */
  measurementBlock: UserBbox | null;
  balloonCircle: { centerX: number; centerY: number; radius: number } | null;
  rawText: string;
  proposalCount: number;
  candidates?: Array<{ dimensionText: string; minValue: string | null; maxValue: string | null }>;
};

function rectIntersect(a: PdfUserSpaceRect, b: PdfUserSpaceRect): boolean {
  return !(
    a.x + a.width < b.x ||
    b.x + b.width < a.x ||
    a.y + a.height < b.y ||
    b.y + b.height < a.y
  );
}

function itemsInRect(items: PdfTextItem[], rect: PdfUserSpaceRect, page: number): PdfTextItem[] {
  return items.filter((it) => {
    if (it.page !== page) return false;
    const b = textItemUserSpaceBbox(it);
    return rectIntersect(b, rect);
  });
}

function proposalBbox(p: DimensionalRowProposal): UserBbox | null {
  const meta = p.extractionMetaJson || {};
  const b = meta.bbox as UserBbox | undefined;
  if (b && typeof b.x0 === "number") return b;
  const x = Number(meta.x);
  const y = Number(meta.y);
  if (Number.isFinite(x) && Number.isFinite(y)) return { x0: x, y0: y, x1: x + 12, y1: y + 10 };
  return null;
}

function fromProposal(
  p: DimensionalRowProposal,
  method: "text_layer" | "ocr",
  raw: string,
  rectItems?: PdfTextItem[]
): RegionExtractResult {
  const bbox = proposalBbox(p);
  const fromMetaItems = unionItemsToMeasurementBlock(
    (p.extractionMetaJson?.items as { str?: string; x?: number; y?: number; width?: number; height?: number }[]) ||
      undefined
  );
  const fromRectItems =
    rectItems && rectItems.length && bbox
      ? measurementBlockFromRectItems(
          { x: bbox.x0, y: bbox.y0, width: bbox.x1 - bbox.x0, height: bbox.y1 - bbox.y0 },
          rectItems.map((it) => ({
            str: it.str,
            x: it.x,
            y: it.y,
            width: it.width,
            height: it.height,
          }))
        )
      : rectItems && rectItems.length
        ? unionItemsToMeasurementBlock(
            rectItems.map((it) => ({
              str: it.str,
              x: it.x,
              y: it.y,
              width: it.width,
              height: it.height,
            }))
          )
        : null;
  const placeOn = fromRectItems || fromMetaItems || bbox;
  return {
    status: "ok",
    method,
    dimensionText: p.dimensionText,
    minValue: p.minValue,
    maxValue: p.maxValue,
    confidence: p.confidence,
    bbox,
    measurementBlock: placeOn || null,
    balloonCircle: placeOn ? computeGeneratedBalloonCircle(placeOn) : null,
    rawText: raw,
    proposalCount: 1,
  };
}

function rectToBbox(rect: RegionRect): UserBbox {
  return {
    x0: rect.x,
    y0: rect.y,
    x1: rect.x + Math.max(1, rect.width),
    y1: rect.y + Math.max(1, rect.height),
  };
}

async function ocrRegion(
  pdfPath: string,
  rect: RegionRect,
  pageMetaViewBox: [number, number, number, number],
  pageRotation: number
): Promise<{ text: string; words: { text: string; x0: number; y0: number; x1: number; y1: number }[] }> {
  const dpi = 300;
  const raster = await rasterizePdfPage(pdfPath, { dpi, page: rect.page });
  const [vx0, vy0, vx1, vy1] = pageMetaViewBox;
  const pageW = Math.max(1, vx1 - vx0);
  const pageH = Math.max(1, vy1 - vy0);
  const scale = raster.width / pageW;
  // PDF user y is bottom-up; raster y is top-down.
  const rx = (rect.x - vx0) * scale;
  const ryTop = (vy1 - (rect.y + rect.height)) * scale;
  const rw = Math.max(24, rect.width * scale);
  const rh = Math.max(24, rect.height * scale);

  let best = { text: "", words: [] as { text: string; x0: number; y0: number; x1: number; y1: number }[], conf: 0 };
  for (const rot of [0, 90, 270] as const) {
    try {
      const buf = cropRotateScalePng(
        raster.pngPath,
        { x: rx, y: ryTop, width: rw, height: rh },
        { rotateDeg: rot, scale: 3 }
      );
      const o = await ocrPageBuffer(buf);
      if (o.avgConf > best.conf && o.fullText.trim()) {
        best = { text: o.fullText.replace(/\s+/g, " ").trim(), words: o.words, conf: o.avgConf };
      }
    } catch {
      /* try next rotation */
    }
  }
  void pageRotation;
  return { text: best.text, words: best.words };
}

function parseLooseDimension(text: string): {
  dimensionText: string;
  minValue: string | null;
  maxValue: string | null;
} | null {
  const t = text.trim();
  if (!t) return null;
  const stack = t.match(/([Ø⌀]?\s*\d+\.\d+)\s*[\/\\]\s*(\d+\.\d+)/);
  if (stack) {
    const a = stack[1].replace(/\s/g, "");
    const b = stack[2];
    const na = parseFloat(a.replace(/^[Ø⌀]/, ""));
    const nb = parseFloat(b);
    if (Number.isFinite(na) && Number.isFinite(nb)) {
      const lo = Math.min(na, nb);
      const hi = Math.max(na, nb);
      return { dimensionText: `${a} / ${b}`, minValue: String(lo), maxValue: String(hi) };
    }
  }
  const pm = t.match(/([Ø⌀]?\s*\d+\.\d+)\s*(?:±|\+\/-)\s*(\d+\.\d+)/);
  if (pm) {
    const nom = parseFloat(pm[1].replace(/^[Ø⌀]\s*/, ""));
    const tol = parseFloat(pm[2]);
    if (Number.isFinite(nom) && Number.isFinite(tol)) {
      return {
        dimensionText: pm[0].replace(/\s+/g, " "),
        minValue: String(nom - tol),
        maxValue: String(nom + tol),
      };
    }
  }
  const single = t.match(/[Ø⌀]?\s*\d+\.\d{2,4}/);
  if (single) {
    return { dimensionText: single[0].replace(/\s/g, ""), minValue: null, maxValue: null };
  }
  if (t.length >= 2 && t.length < 80) {
    return { dimensionText: t.slice(0, 120), minValue: null, maxValue: null };
  }
  return null;
}

async function assertDraftVersion(jobId: number, versionId: number) {
  const plan = await AppDataSource.getRepository(JobDimensionalPlan).findOne({
    where: { salesOrderItemJobId: jobId },
  });
  if (!plan) throw new DimensionalInspectionError("Dimensional plan not found for this job", 404);
  const version = await AppDataSource.getRepository(JobDimensionalPlanVersion).findOne({
    where: { id: versionId, planId: plan.id },
  });
  if (!version) throw new DimensionalInspectionError("Plan version not found", 404);
  if (version.status === "final") {
    throw new DimensionalInspectionError(
      "Finalized dimensional versions are immutable",
      409,
      "VERSION_FINAL"
    );
  }
  return { plan, version };
}

/**
 * Read dimension text inside a user-drawn PDF user-space box.
 * Text layer first; OCR crop as fallback. Never runs whole-sheet extraction.
 */
export async function extractRegionMeasurement(
  jobId: number,
  versionId: number,
  rect: RegionRect
): Promise<RegionExtractResult> {
  const { version } = await assertDraftVersion(jobId, versionId);
  if (!(rect.width > 2 && rect.height > 2)) {
    throw new DimensionalInspectionError("Region too small", 400, "REGION_TOO_SMALL");
  }

  const pdfPath = await resolveVersionPdfOnDisk(jobId, version);
  if (!fs.existsSync(pdfPath)) {
    throw new DimensionalInspectionError("Drawing PDF not found", 404, "DRAWING_NOT_FOUND");
  }

  const page = Math.max(1, Math.floor(rect.page || version.drawingPage || 1));
  const textResult = await extractTextItems(pdfPath);
  const userRect: PdfUserSpaceRect = {
    x: rect.x,
    y: rect.y,
    width: Math.abs(rect.width),
    height: Math.abs(rect.height),
  };
  const inBox = itemsInRect(textResult.items, userRect, page);
  const rawJoined = inBox.map((i) => i.str).join(" ").replace(/\s+/g, " ").trim();

  if (inBox.length > 0) {
    const { proposals } = extractProposalsFromTextItems(inBox, page);
    if (proposals.length === 1) {
      return fromProposal(proposals[0], "text_layer", rawJoined, inBox);
    }
    if (proposals.length > 1) {
      const bbox = rectToBbox({ ...rect, page });
      const measurementBlock = measurementBlockFromRectItems(
        rect,
        inBox.map((it) => ({ str: it.str, x: it.x, y: it.y, width: it.width, height: it.height }))
      );
      return {
        status: "ambiguous",
        method: "text_layer",
        dimensionText: "",
        minValue: null,
        maxValue: null,
        confidence: "low",
        bbox,
        measurementBlock,
        balloonCircle: null,
        rawText: rawJoined,
        proposalCount: proposals.length,
        candidates: proposals.slice(0, 8).map((p) => ({
          dimensionText: p.dimensionText,
          minValue: p.minValue,
          maxValue: p.maxValue,
        })),
      };
    }
    const loose = parseLooseDimension(rawJoined);
    if (loose) {
      const bbox = rectToBbox({ ...rect, page });
      const measurementBlock = measurementBlockFromRectItems(
        rect,
        inBox.map((it) => ({ str: it.str, x: it.x, y: it.y, width: it.width, height: it.height }))
      );
      return {
        status: "ok",
        method: "text_layer",
        dimensionText: loose.dimensionText,
        minValue: loose.minValue,
        maxValue: loose.maxValue,
        confidence: "medium",
        bbox,
        measurementBlock,
        balloonCircle: computeGeneratedBalloonCircle(measurementBlock),
        rawText: rawJoined,
        proposalCount: 1,
      };
    }
  }

  const pageMeta = textResult.pageMetas.find((p) => p.page === page) ?? textResult.pageMetas[0];
  const viewBox = (pageMeta?.viewBox ?? [0, 0, 612, 792]) as [number, number, number, number];
  const ocr = await ocrRegion(pdfPath, { ...rect, page }, viewBox, pageMeta?.rotationDeg ?? 0);
  if (ocr.text) {
    const synthetic: PdfTextItem[] = ocr.words.length
      ? ocr.words.map((w) => ({
          str: w.text,
          x: rect.x + (w.x0 / 100) * rect.width,
          y: rect.y + (1 - w.y1 / 100) * rect.height,
          width: Math.max(4, ((w.x1 - w.x0) / 100) * rect.width),
          height: Math.max(4, ((w.y1 - w.y0) / 100) * rect.height),
          rotationDeg: 0,
          page,
        }))
      : [
          {
            str: ocr.text,
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            rotationDeg: 0,
            page,
          },
        ];
    const { proposals } = extractProposalsFromTextItems(synthetic, page);
    if (proposals.length === 1) {
      const r = fromProposal(proposals[0], "ocr", ocr.text, synthetic);
      if (!r.bbox) {
        r.bbox = rectToBbox({ ...rect, page });
        r.measurementBlock = r.measurementBlock || r.bbox;
        r.balloonCircle = computeGeneratedBalloonCircle(r.measurementBlock || r.bbox);
      }
      return r;
    }
    if (proposals.length > 1) {
      const bbox = rectToBbox({ ...rect, page });
      return {
        status: "ambiguous",
        method: "ocr",
        dimensionText: "",
        minValue: null,
        maxValue: null,
        confidence: "low",
        bbox,
        measurementBlock: bbox,
        balloonCircle: null,
        rawText: ocr.text,
        proposalCount: proposals.length,
        candidates: proposals.slice(0, 8).map((p) => ({
          dimensionText: p.dimensionText,
          minValue: p.minValue,
          maxValue: p.maxValue,
        })),
      };
    }
    const loose = parseLooseDimension(ocr.text);
    if (loose) {
      const bbox = rectToBbox({ ...rect, page });
      return {
        status: "ok",
        method: "ocr",
        dimensionText: loose.dimensionText,
        minValue: loose.minValue,
        maxValue: loose.maxValue,
        confidence: "low",
        bbox,
        measurementBlock: bbox,
        balloonCircle: computeGeneratedBalloonCircle(bbox),
        rawText: ocr.text,
        proposalCount: 1,
      };
    }
  }

  const emptyBbox = rectToBbox({ ...rect, page });
  return {
    status: "empty",
    method: null,
    dimensionText: "",
    minValue: null,
    maxValue: null,
    confidence: "manual",
    bbox: emptyBbox,
    measurementBlock: emptyBbox,
    balloonCircle: computeGeneratedBalloonCircle(emptyBbox),
    rawText: rawJoined || "",
    proposalCount: 0,
  };
}

/**
 * Re-read measurement for a row that was marked needsMeasurementRerun.
 * Uses existing bbox when present; otherwise returns empty so UI asks for a box.
 */
export async function reextractMarkedRow(
  jobId: number,
  versionId: number,
  rowId: number
): Promise<RegionExtractResult & { rowId: number; balloonRef: number }> {
  const { version } = await assertDraftVersion(jobId, versionId);
  const row = await AppDataSource.getRepository(JobDimensionalPlanRow).findOne({
    where: { id: rowId, planVersionId: version.id },
  });
  if (!row) throw new DimensionalInspectionError("Row not found", 404);

  const meta = (row.extractionMetaJson ?? {}) as Record<string, unknown>;
  const bbox = meta.bbox as UserBbox | undefined;
  if (!bbox || typeof bbox.x0 !== "number") {
    return {
      rowId: row.id,
      balloonRef: row.ref,
      status: "empty",
      method: null,
      dimensionText: "",
      minValue: null,
      maxValue: null,
      confidence: "manual",
      bbox: null,
      measurementBlock: null,
      balloonCircle: null,
      rawText: "",
      proposalCount: 0,
    };
  }
  const page = Number(meta.page) || version.drawingPage || 1;
  const result = await extractRegionMeasurement(jobId, versionId, {
    x: bbox.x0,
    y: bbox.y0,
    width: Math.max(4, bbox.x1 - bbox.x0),
    height: Math.max(4, bbox.y1 - bbox.y0),
    page,
  });
  return { ...result, rowId: row.id, balloonRef: row.ref };
}
