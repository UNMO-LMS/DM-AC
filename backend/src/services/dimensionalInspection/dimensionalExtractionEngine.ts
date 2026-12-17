import {
  extractTextItems,
  extractToleranceSnippets,
  ocrPageFile,
  rasterizePdfPage,
  type OcrWordBox,
  type PdfTextItem,
} from "../../shared/pdf";
import type {
  DimensionalExtractionMode,
  DimensionalRowConfidence,
  DimensionalRowSource,
} from "../../entity/dimensionalInspection.types";
import {
  type DimensionalExclusionRegion,
  filterOcrWordsByExclusionRegions,
  filterTextItemsByExclusionRegions,
} from "./extraction/exclusionRegions";
import {
  TITLE_BLOCK_IGNORE,
  extractStackedLimitProposals,
  hasDiameterSymbolNearby,
  isRotatedText,
  parseDecimalToken,
} from "./extraction/stackedLimitRule";
import {
  filterTitleBlockProposals,
  isNearTitleBlockAnchor,
  isTitleBlockNoiseText,
} from "./extraction/titleBlockExclusion";
import { textItemUserSpaceBbox } from "./extraction/textItemUserSpaceBbox";
import { extractSymmetricPmProposals } from "./extraction/symmetricPmRule";
import { extractBilateralProposals } from "./extraction/bilateralRule";
import { extractPageGraphics } from "../../shared/pdf/extractPageGraphics";
import { detectVectorBalloonsOnPage } from "./extraction/balloonVectorDetection";
import { linkBalloonsToProposals } from "./extraction/balloonLinking";

export type { DimensionalExclusionRegion } from "./extraction/exclusionRegions";
export { STACKED_LIMIT_FORMAT_RULE } from "./extraction/stackedLimitRule";
export { SYMMETRIC_PM_FORMAT_RULE } from "./extraction/symmetricPmRule";
export { BILATERAL_FORMAT_RULE, UNILATERAL_FORMAT_RULE } from "./extraction/bilateralRule";

export type DimensionalRowProposal = {
  /** Stable logical key used for deduplication and ordering. */
  key: string;
  dimensionText: string;
  minValue: string | null;
  maxValue: string | null;
  source: DimensionalRowSource;
  confidence: DimensionalRowConfidence;
  extractionMetaJson: Record<string, unknown>;
};

export type DimensionalHeaderProposal = {
  units: "IN" | "MM" | null;
  drawingNo?: string;
  revision?: string;
  title?: string;
  material?: string;
  hardness?: string;
  generalTolerances: {
    x_xx?: string;
    x_xxx?: string;
    angular?: string;
    rawSnippets: string[];
  };
};

export type DimensionalPdfExtractionResult = {
  mode: DimensionalExtractionMode;
  dpi: number | null;
  page: number;
  textItemCount: number;
  ocrWordCount: number;
  header: DimensionalHeaderProposal;
  proposals: DimensionalRowProposal[];
  balloonLinkStats?: import("./extraction/balloonLinking").BalloonLinkPageStats;
};

export function parseHeaderAndTolerancesFromText(
  items: PdfTextItem[],
  flatText?: string
): DimensionalHeaderProposal {
  const flat = flatText ?? items.map((i) => i.str).join(" ");
  const rawSnippets = extractToleranceSnippets(items, flat);

  let units: "IN" | "MM" | null = null;
  if (/DIMENSIONS\s+IN\s+INCHES|\bINCHES\b|\bUNIT[S]?\s*:\s*IN\b/i.test(flat)) {
    units = "IN";
  } else if (/DIMENSIONS\s+IN\s+MM|\bMILLIMET(?:ER|RE)S\b|\bUNIT[S]?\s*:\s*MM\b/i.test(flat)) {
    units = "MM";
  }

  const x_xx = flat.match(/X\.XX\s*(?:\+\/-|±)\s*(\d+\.\d+)/i)?.[1];
  const x_xxx = flat.match(/X\.XXX\s*(?:\+\/-|±)\s*(\d+\.\d+)/i)?.[1];
  const angular = flat.match(/ANGLES?\s*(?:\+\/-|±)\s*([0-9°'"\s]+)/i)?.[1]?.trim();

  const drawingNo = flat.match(/DRAWING\s*No\.?\s*:\s*([A-Za-z0-9_-]+)/i)?.[1];
  const revision = flat.match(/\bREV\.?\s*:\s*([A-Za-z0-9_-]+)/i)?.[1];
  const title = flat.match(/\bTITLE\s*:\s*([A-Za-z0-9 _-]+?)(?=\s+(?:DRAWING|REV|UNLESS|TOLERANCES|$))/i)?.[1]?.trim();
  const material = flat.match(/\bMATERIAL\s*:\s*([A-Za-z0-9 _-]+?)(?=\s+(?:HARDNESS|UNLESS|NOTES|$))/i)?.[1]?.trim();
  const hardness = flat.match(/\bHARDNESS\s*:\s*([A-Za-z0-9 _-]+?)(?=\s+(?:UNLESS|NOTES|TITLE|$))/i)?.[1]?.trim();

  return {
    units,
    ...(drawingNo ? { drawingNo } : {}),
    ...(revision ? { revision } : {}),
    ...(title ? { title } : {}),
    ...(material ? { material } : {}),
    ...(hardness ? { hardness } : {}),
    generalTolerances: {
      ...(x_xx ? { x_xx: `+/- ${x_xx}` } : {}),
      ...(x_xxx ? { x_xxx: `+/- ${x_xxx}` } : {}),
      ...(angular ? { angular: `+/- ${angular}` } : {}),
      rawSnippets,
    },
  };
}

/**
 * Extracts dimensional inspection row proposals from positioned PDF text items on a page.
 * Rules from the approved plan:
 * - Stacked limit pairs by proximity (horizontal & 90°-rotated stacks).
 * - Rotated text and angle callouts are ALWAYS `confidence: "low"`.
 * - General tolerance is stored on header metadata and row source badge only — never auto-invents min/max.
 */
export function extractProposalsFromTextItems(
  allItems: PdfTextItem[],
  page = 1
): { header: DimensionalHeaderProposal; proposals: DimensionalRowProposal[] } {
  const pageItems = allItems.filter((i) => i.page === page);
  const items = pageItems.length > 0 ? pageItems : allItems;
  const flat = items.map((i) => i.str).join(" ");
  const header = parseHeaderAndTolerancesFromText(items, flat);

  const { horizStacks, rotatedStacks, usedItems } = extractStackedLimitProposals(items);
  const { proposals: symmetricProposals, usedItems: symUsed } = extractSymmetricPmProposals(items, usedItems);
  for (const it of symUsed) usedItems.add(it);

  const { proposals: bilateralProposals, usedItems: bilUsed } = extractBilateralProposals(items, usedItems);
  for (const it of bilUsed) usedItems.add(it);

  const proposals: DimensionalRowProposal[] = [];

  const decimalItems = items.filter((item) => {
    if (TITLE_BLOCK_IGNORE.test(item.str)) return false;
    if (isNearTitleBlockAnchor(item, items)) return false;
    return parseDecimalToken(item.str) !== null;
  });

  // 2) Angle callouts (e.g. 56°40') — always low confidence per confirmed decision
  const angleProposals: DimensionalRowProposal[] = [];
  for (const item of items) {
    if (usedItems.has(item)) continue;
    if (/ANGLES?\s*(?:\+\/-|±)/i.test(item.str) || TITLE_BLOCK_IGNORE.test(item.str)) continue;
    const m = item.str.trim().match(/^(\d{1,3}\s*°\s*\d{1,2}\s*['′"]?)$/);
    if (m) {
      usedItems.add(item);
      const label = m[1].replace(/\s+/g, "");
      angleProposals.push({
        key: `angle:${label}`,
        dimensionText: label,
        minValue: null,
        maxValue: null,
        source: "printed",
        confidence: "low",
        extractionMetaJson: {
          method: "text_layer",
          kind: "angle",
          page: item.page,
          x: item.x,
          y: item.y,
          rotationDeg: item.rotationDeg,
          bbox: (() => {
            const b = textItemUserSpaceBbox(item);
            return { x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height };
          })(),
          generalToleranceHint: header.generalTolerances.angular ?? null,
        },
      });
    }
  }

  // 3) Unpaired standalone linear dimensions (e.g. 2.280) — general_tolerance (no auto-invented min/max)
  const linearProposals: DimensionalRowProposal[] = [];
  for (const item of decimalItems) {
    if (usedItems.has(item)) continue;
    // Skip tolerance table numbers (e.g. near X.XX / X.XXX at bottom-right title block)
    const nearTolLabel = items.some(
      (o) =>
        o.page === item.page &&
        /X\.XX|TOLERANCES|ANGLES/i.test(o.str) &&
        Math.hypot(o.x - item.x, o.y - item.y) < 80
    );
    if (nearTolLabel) continue;

    usedItems.add(item);
    const rawDec = item.str.replace(/^[Ø⌀]\s*/, "").trim();
    const hasDiam = hasDiameterSymbolNearby(items, item);
    const label = `${hasDiam ? "Ø" : ""}${rawDec}`;
    const rotated = isRotatedText(item.rotationDeg);
    const decPlaces = (rawDec.split(".")[1] || "").length;
    const tolHint =
      decPlaces === 3
        ? header.generalTolerances.x_xxx
        : decPlaces === 2
          ? header.generalTolerances.x_xx
          : undefined;

    linearProposals.push({
      key: `linear:${label}`,
      dimensionText: label,
      minValue: null,
      maxValue: null,
      source: tolHint ? "general_tolerance" : "printed",
      confidence: rotated ? "low" : "high",
      extractionMetaJson: {
        method: "text_layer",
        kind: "linear",
        page: item.page,
        x: item.x,
        y: item.y,
        rotationDeg: item.rotationDeg,
        bbox: (() => {
          const b = textItemUserSpaceBbox(item);
          return { x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height };
        })(),
        generalToleranceHint: tolHint ?? null,
      },
    });
  }

  // 4) Note-derived radius/edge limits (e.g. "2) RADIUS ALL CORNERS/EDGES 0.005/0.010 U.O.S.")
  const noteProposals: DimensionalRowProposal[] = [];
  const radiusItem = items.find((i) => /RADIUS/i.test(i.str) && /(\d+\.\d+)\s*\/\s*(\d+\.\d+)/.test(i.str));
  const radiusMatch =
    radiusItem?.str.match(/(\d+\.\d+)\s*\/\s*(\d+\.\d+)/) ||
    (/RADIUS/i.test(flat) ? flat.match(/RADIUS[^0-9]{0,40}(\d+\.\d+)\s*\/\s*(\d+\.\d+)/i) : null);

  if (radiusMatch) {
    const a = Number(radiusMatch[1]);
    const b = Number(radiusMatch[2]);
    const minVal = String(Math.min(a, b));
    const maxVal = String(Math.max(a, b));
    noteProposals.push({
      key: `note:radius:${minVal}/${maxVal}`,
      dimensionText: "Radius edges",
      minValue: minVal,
      maxValue: maxVal,
      source: "note_derived",
      confidence: "high",
      extractionMetaJson: {
        method: "text_layer",
        kind: "note_radius",
        rawNote: radiusItem?.str ?? radiusMatch[0],
        ...(radiusItem ? { page: radiusItem.page, x: radiusItem.x, y: radiusItem.y } : {}),
      },
    });
  }

  // Order: stacked -> symmetric ± -> bilateral +/- -> angles -> rotated stacks -> linear -> notes
  proposals.push(
    ...horizStacks,
    ...symmetricProposals,
    ...bilateralProposals,
    ...angleProposals,
    ...rotatedStacks,
    ...linearProposals,
    ...noteProposals
  );

  // Deduplicate by key
  const seenKeys = new Set<string>();
  const deduped = proposals.filter((p) => {
    if (seenKeys.has(p.key)) return false;
    seenKeys.add(p.key);
    return true;
  });

  const filtered = filterTitleBlockProposals(deduped, items).filter(
    (p) => !isTitleBlockNoiseText(p.dimensionText)
  );

  return { header, proposals: filtered };
}

/**
 * Extracts "easy rows only" from whole-page OCR (300 DPI) when a PDF has no text layer:
 * - Horizontal stacked decimal limits (when both numbers have clean word boxes aligned in X)
 * - High-confidence standalone 3-place decimals outside the tolerance block (e.g. 2.280)
 * - Note-derived radius limits (e.g. RADIUS ... 0.005/0.010)
 * Does NOT run tile OCR or invent low-confidence vertical/angled callouts.
 */
export function extractEasyProposalsFromOcr(
  words: OcrWordBox[],
  fullText: string,
  page = 1,
  dpi = 300
): { header: DimensionalHeaderProposal; proposals: DimensionalRowProposal[] } {
  const joined = `${fullText}\n${words.map((w) => w.text).join(" ")}`;
  const header = parseHeaderAndTolerancesFromText([], joined);
  const proposals: DimensionalRowProposal[] = [];
  const usedWords = new Set<OcrWordBox>();

  // Filter clean decimal words (confidence >= 65, format d.ddd)
  const decWords = words.filter((w) => {
    if (w.confidence < 65) return false;
    const cleaned = w.text.replace(/^[Ø⌀©]\s*/, "").trim();
    return /^\d+\.\d{3}$/.test(cleaned);
  });

  // 1) Easy horizontal limit stacks: two decimal words aligned vertically (|x0_a - x0_b| <= 40, 15 <= |y0_a - y0_b| <= 140)
  for (let i = 0; i < decWords.length; i++) {
    for (let j = i + 1; j < decWords.length; j++) {
      const a = decWords[i];
      const b = decWords[j];
      if (usedWords.has(a) || usedWords.has(b)) continue;
      const dx = Math.abs(a.x0 - b.x0);
      const dy = Math.abs(a.y0 - b.y0);
      if (dx <= 40 && dy >= 15 && dy <= 140) {
        const cleanA = a.text.replace(/^[Ø⌀©]\s*/, "").trim();
        const cleanB = b.text.replace(/^[Ø⌀©]\s*/, "").trim();
        const numA = Number(cleanA);
        const numB = Number(cleanB);
        if (!Number.isFinite(numA) || !Number.isFinite(numB) || numA === numB) continue;

        usedWords.add(a);
        usedWords.add(b);

        const minStr = numA < numB ? cleanA : cleanB;
        const maxStr = numA < numB ? cleanB : cleanA;
        const minConf = Math.min(a.confidence, b.confidence);

        // Check if OCR saw Ø / © near the stack
        const hasDiamGlyph = words.some(
          (w) =>
            /^[Ø⌀©oO0]$/.test(w.text.trim()) &&
            Math.abs(w.y0 - Math.min(a.y0, b.y0)) < 120 &&
            Math.abs(w.x1 - a.x0) < 120
        );
        const prefix = hasDiamGlyph || numA > 0.5 ? "Ø" : "";

        proposals.push({
          key: `stack:${prefix}${minStr}/${maxStr}`,
          dimensionText: `${prefix}${minStr} / ${maxStr}`,
          minValue: String(Math.min(numA, numB)),
          maxValue: String(Math.max(numA, numB)),
          source: "limit_stack",
          confidence: minConf >= 80 ? "high" : "medium",
          extractionMetaJson: {
            method: "ocr_whole",
            dpi,
            page,
            kind: "limit_stack",
            bbox: {
              x0: Math.min(a.x0, b.x0),
              y0: Math.min(a.y0, b.y0),
              x1: Math.max(a.x1, b.x1),
              y1: Math.max(a.y1, b.y1),
            },
            ocrConfidence: Math.round(minConf),
          },
        });
      }
    }
  }

  // 2) Easy standalone linear decimal dimensions (e.g. 2.280), excluding title-block tolerances (0.005, 0.010)
  for (const w of decWords) {
    if (usedWords.has(w)) continue;
    const clean = w.text.replace(/^[Ø⌀©]\s*/, "").trim();
    const val = Number(clean);
    if (!Number.isFinite(val)) continue;
    // Skip standard title-block tolerance numbers (0.005, 0.010)
    if (clean === "0.005" || clean === "0.010") continue;

    usedWords.add(w);
    const tolHint = header.generalTolerances.x_xxx;
    proposals.push({
      key: `linear:${clean}`,
      dimensionText: clean,
      minValue: null,
      maxValue: null,
      source: tolHint ? "general_tolerance" : "printed",
      confidence: w.confidence >= 85 ? "high" : "medium",
      extractionMetaJson: {
        method: "ocr_whole",
        dpi,
        page,
        kind: "linear",
        bbox: { x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1 },
        ocrConfidence: Math.round(w.confidence),
        generalToleranceHint: tolHint ?? null,
      },
    });
  }

  // 3) Easy note-derived radius limits (e.g. 0.005/0.010)
  const radiusWord = words.find((w) => /(\d+\.\d{3})\s*\/\s*(\d+\.\d{3})/.test(w.text));
  const radiusMatch =
    radiusWord?.text.match(/(\d+\.\d{3})\s*\/\s*(\d+\.\d{3})/) ||
    joined.match(/RADIUS[\s\S]{0,60}?(\d+\.\d{3})\s*\/\s*(\d+\.\d{3})/i) ||
    joined.match(/\b(0\.005)\s*\/\s*(0\.010)\b/);

  if (radiusMatch) {
    const a = Number(radiusMatch[1]);
    const b = Number(radiusMatch[2]);
    const minVal = String(Math.min(a, b));
    const maxVal = String(Math.max(a, b));
    const conf = radiusWord?.confidence ?? 85;
    proposals.push({
      key: `note:radius:${minVal}/${maxVal}`,
      dimensionText: "Radius edges",
      minValue: minVal,
      maxValue: maxVal,
      source: "note_derived",
      confidence: conf >= 85 ? "high" : "medium",
      extractionMetaJson: {
        method: "ocr_whole",
        dpi,
        page,
        kind: "note_radius",
        ...(radiusWord
          ? {
              bbox: {
                x0: radiusWord.x0,
                y0: radiusWord.y0,
                x1: radiusWord.x1,
                y1: radiusWord.y1,
              },
              ocrConfidence: Math.round(radiusWord.confidence),
            }
          : {}),
      },
    });
  }

  const seen = new Set<string>();
  const deduped = proposals.filter((p) => {
    if (seen.has(p.key)) return false;
    seen.add(p.key);
    return true;
  });

  return { header, proposals: deduped };
}

/**
 * Pure PDF extraction pipeline (used by background run worker and direct fixture tests):
 * 1. Runs `extractTextItems` via `pdfjs-dist`.
 * 2. If the requested page has text items (>0), runs the text-layer path.
 * 3. Otherwise rasterizes with `pdfjs + @napi-rs/canvas` at 300 DPI and runs whole-page OCR for easy rows only.
 */
export type ExtractDimensionalProposalsOptions = {
  page?: number;
  ocrDpi?: number;
  /** Regions in PDF user space; matching text/OCR is excluded before rules run. */
  exclusionRegions?: DimensionalExclusionRegion[];
};

async function enrichTextProposalsWithVectorBalloons(
  pdfPath: string,
  pageNo: number,
  proposals: DimensionalRowProposal[],
  exclusionRegions: DimensionalExclusionRegion[] | undefined,
  allTextItems: PdfTextItem[]
) {
  // PR-6c proximity fallback (no vector circle) is intentionally deferred — not implemented.
  const graphics = await extractPageGraphics(pdfPath, pageNo);
  if (graphics.stats.capped) {
    const flagged = proposals.map((p) => ({
      ...p,
      extractionMetaJson: {
        ...p.extractionMetaJson,
        balloonGraphicsSkipped: true,
        balloonGraphicsSkipReason: "path_cap_exceeded",
        balloonGraphicsPathCount: graphics.stats.constructPathSeen,
      },
    }));
    return { proposals: flagged, balloonLinkStats: undefined };
  }
  const pageItems = allTextItems.filter((i) => i.page === pageNo);
  const vector = detectVectorBalloonsOnPage(graphics, pageItems, exclusionRegions);
  if (!vector.detected.length) {
    return { proposals, balloonLinkStats: undefined };
  }
  const linked = linkBalloonsToProposals({
    proposals,
    balloons: vector.detected,
    lineSegments: graphics.lineSegments,
  });
  return { proposals: linked.proposals, balloonLinkStats: linked.stats };
}

export async function extractDimensionalProposalsFromPdf(
  pdfPath: string,
  options: ExtractDimensionalProposalsOptions = {}
): Promise<DimensionalPdfExtractionResult> {
  const requestedPage = Math.max(1, Math.floor(options.page ?? 1));
  const ocrDpi = options.ocrDpi ?? 300;

  const textResult = await extractTextItems(pdfPath);
  const pageNo = Math.min(requestedPage, Math.max(1, textResult.pages));
  const exclusionRegions = options.exclusionRegions?.length ? options.exclusionRegions : undefined;
  const filteredItems = filterTextItemsByExclusionRegions(textResult.items, exclusionRegions);
  const pageItems = filteredItems.filter((i) => i.page === pageNo);

  if (pageItems.length > 0) {
    const { header, proposals: rawProposals } = extractProposalsFromTextItems(filteredItems, pageNo);
    const { proposals, balloonLinkStats } = await enrichTextProposalsWithVectorBalloons(
      pdfPath,
      pageNo,
      rawProposals,
      exclusionRegions,
      textResult.items
    );
    return {
      mode: "text_layer",
      dpi: null,
      page: pageNo,
      textItemCount: pageItems.length,
      ocrWordCount: 0,
      header,
      proposals,
      ...(balloonLinkStats ? { balloonLinkStats } : {}),
    };
  }

  const raster = await rasterizePdfPage(pdfPath, { dpi: ocrDpi, page: pageNo });
  const pageMeta = textResult.pageMetas.find((m) => m.page === pageNo) ?? textResult.pageMetas[0];
  const ocr = await ocrPageFile(raster.pngPath);
  const ocrWords = pageMeta
    ? filterOcrWordsByExclusionRegions(ocr.words, pageMeta, raster.width, raster.height, exclusionRegions)
    : ocr.words;
  const { header, proposals } = extractEasyProposalsFromOcr(ocrWords, ocr.fullText, pageNo, ocrDpi);

  return {
    mode: "ocr_whole",
    dpi: ocrDpi,
    page: pageNo,
    textItemCount: 0,
    ocrWordCount: ocrWords.length,
    header,
    proposals,
  };
}
