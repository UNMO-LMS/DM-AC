import type { PdfTextItem } from "../../../shared/pdf/types";
import { TITLE_BLOCK_IGNORE } from "./stackedLimitRule";
import { textItemUserSpaceBbox } from "./textItemUserSpaceBbox";
import type { DimensionalRowProposal } from "../dimensionalExtractionEngine";

const TITLE_BLOCK_LABEL =
  /^(TOLERANCES|UNLESS\s+OTHERWISE|ANGLES?|X\.XX|X\.XXX|TITLE:|MATERIAL:|DRAWING\s*NO|THIRD\s+ANGLE|HARDNESS:)/i;

/** Typical title-block general-tolerance table numbers (not part dimensions). */
const TOLERANCE_TABLE_VALUE =
  /^(?:[Ø⌀]?\s*)?(?:0\.00[1-9]|0\.0[1-9]\d?|0\.\d{2,3})\s*(?:\/|\\)\s*(?:0\.00[1-9]|0\.0[1-9]\d?|0\.\d{2,3})$/;

/** Text runs that are never measurement callouts. */
export function isTitleBlockNoiseText(text: string): boolean {
  const t = String(text || "").trim();
  if (!t) return true;
  if (TITLE_BLOCK_IGNORE.test(t)) return true;
  if (TITLE_BLOCK_LABEL.test(t)) return true;
  if (/^TOLERANCES\b/i.test(t) && t.length < 40) return true;
  return false;
}

export function isNearTitleBlockAnchor(item: PdfTextItem, pageItems: PdfTextItem[], radius = 140): boolean {
  const anchors = pageItems.filter((o) => o.page === item.page && TITLE_BLOCK_IGNORE.test(o.str));
  if (!anchors.length) return false;
  return anchors.some((a) => Math.hypot(a.x - item.x, a.y - item.y) <= radius);
}

export function proposalLooksLikeTitleBlockNoise(
  proposal: DimensionalRowProposal,
  pageItems: PdfTextItem[]
): boolean {
  const text = String(proposal.dimensionText || "").trim();
  if (isTitleBlockNoiseText(text)) return true;

  const meta = proposal.extractionMetaJson || {};
  // Stacked 0.xxx / 0.yyy near TOLERANCES / X.XX is the title-block table, not a feature.
  if (TOLERANCE_TABLE_VALUE.test(text.replace(/\s+/g, " "))) {
    const x = Number(meta.x);
    const y = Number(meta.y);
    const bbox = meta.bbox as { x0?: number; y0?: number } | undefined;
    const px = Number.isFinite(x) ? x : bbox?.x0;
    const py = Number.isFinite(y) ? y : bbox?.y0;
    if (typeof px === "number" && typeof py === "number") {
      const pseudo: PdfTextItem = {
        str: text,
        x: px,
        y: py,
        width: 20,
        height: 10,
        rotationDeg: 0,
        page: Number(meta.page) || 1,
      };
      if (isNearTitleBlockAnchor(pseudo, pageItems, 180)) return true;
    }
  }

  const items = meta.items as { str?: string; x?: number; y?: number }[] | undefined;
  if (Array.isArray(items)) {
    for (const it of items) {
      if (isTitleBlockNoiseText(String(it.str || ""))) return true;
      if (typeof it.x === "number" && typeof it.y === "number") {
        const pseudo: PdfTextItem = {
          str: String(it.str || ""),
          x: it.x,
          y: it.y,
          width: 8,
          height: 10,
          rotationDeg: 0,
          page: Number(meta.page) || 1,
        };
        if (isNearTitleBlockAnchor(pseudo, pageItems)) return true;
      }
    }
  }

  const x = Number(meta.x);
  const y = Number(meta.y);
  if (Number.isFinite(x) && Number.isFinite(y)) {
    const pseudo: PdfTextItem = {
      str: text,
      x,
      y,
      width: 12,
      height: 10,
      rotationDeg: 0,
      page: Number(meta.page) || 1,
    };
    if (isNearTitleBlockAnchor(pseudo, pageItems)) {
      const dec = text.match(/^\d+\.\d{2,4}$/);
      if (!dec || text === "0.005" || text === "0.010") return true;
    }
  }

  const bbox = meta.bbox as { x0?: number; y0?: number; x1?: number; y1?: number } | undefined;
  if (bbox && typeof bbox.x0 === "number" && typeof bbox.y0 === "number") {
    const pseudo: PdfTextItem = {
      str: text,
      x: bbox.x0,
      y: bbox.y0,
      width: Math.max(1, (bbox.x1 ?? bbox.x0) - bbox.x0),
      height: Math.max(1, (bbox.y1 ?? bbox.y0) - bbox.y0),
      rotationDeg: 0,
      page: Number(meta.page) || 1,
    };
    if (isTitleBlockNoiseText(text) || isNearTitleBlockAnchor(pseudo, pageItems)) {
      return true;
    }
  }

  return false;
}

export function filterTitleBlockProposals(
  proposals: DimensionalRowProposal[],
  pageItems: PdfTextItem[]
): DimensionalRowProposal[] {
  return proposals.filter((p) => !proposalLooksLikeTitleBlockNoise(p, pageItems));
}

export function unionItemsBboxMeta(items: PdfTextItem[]): Record<string, number> {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const it of items) {
    const b = textItemUserSpaceBbox(it);
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.width);
    y1 = Math.max(y1, b.y + b.height);
  }
  if (!Number.isFinite(x0)) return {};
  return { x0, y0, x1, y1 };
}