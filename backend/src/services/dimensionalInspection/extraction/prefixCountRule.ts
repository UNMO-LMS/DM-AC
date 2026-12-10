import { formatTrimmedDecimal } from "./decimalMath";

export const PREFIX_COUNT_KIND = "prefix_count" as const;

export type DimensionalSymbol = "Ø" | "R" | null;

/** Parsed count / Ø|R / numeric nominal (tolerance math uses nominal only). */
export type CalloutLead = {
  count: number | null;
  /** Original count token as printed, e.g. "4x" | "4X" — for display only. */
  countRaw: string | null;
  symbol: DimensionalSymbol;
  nominal: string;
};

export const DECIMAL_NOMINAL = String.raw`\d+\.\d{1,3}`;
export const DECIMAL_LEG = String.raw`(?:\d+\.\d{1,3}|0)`;

/** Optional count prefix capture (group 1–2). */
export const COUNT_PREFIX_RE = String.raw`(?:(\d+)\s*([xX×])\s+)?`;
/** Optional Ø/ø or R/r before nominal (group 1). */
export const SYMBOL_PREFIX_RE = String.raw`([Øø]|[Rr])?\s*`;

export function parseSymbol(ch: string | undefined): DimensionalSymbol {
  if (ch === "Ø" || ch === "ø") return "Ø";
  if (ch === "R" || ch === "r") return "R";
  return null;
}

export function parseNominalFragment(text: string): CalloutLead | null {
  const t = text.trim();
  const m = t.match(
    new RegExp(String.raw`^${COUNT_PREFIX_RE}${SYMBOL_PREFIX_RE}(${DECIMAL_NOMINAL})\s*$`, "iu")
  );
  if (!m) return null;
  const count = m[1] ? parseInt(m[1], 10) : null;
  const countRaw = m[1] && m[2] ? `${m[1]}${m[2]}` : null;
  return {
    count,
    countRaw,
    symbol: parseSymbol(m[3]),
    nominal: m[4],
  };
}

/** Lone quantity token — must not become a row (PR-3 / PR-7). */
export function isLoneCountToken(text: string): boolean {
  return /^\d+\s*[xX×]\s*$/.test(text.trim());
}

/** R-prefix size with no tolerance — deferred to later PRs. */
export function isLoneRadiusWithoutTolerance(text: string): boolean {
  const t = text.trim();
  if (/[±+]/.test(t)) return false;
  if (/\/\s*-/.test(t)) return false;
  return /^[Rr]\s*\d+(?:\.\d{1,3})?\s*$/.test(t);
}

export function isLoneBalloonDigit(text: string): boolean {
  return /^\d{1,3}$/.test(text.trim());
}

export function buildCalloutRawText(parts: string[]): string {
  return parts
    .map((p) => p.trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ");
}

export type PrefixMetaFields = {
  count: number | null;
  symbol: DimensionalSymbol;
  nominal: string;
  rawText: string;
};

export function prefixMetaFromLead(lead: CalloutLead, rawText: string): PrefixMetaFields {
  return {
    count: lead.count,
    symbol: lead.symbol,
    nominal: formatTrimmedDecimal(lead.nominal),
    rawText: rawText.replace(/\s+/g, " ").trim(),
  };
}

import type { PdfTextItem } from "../../../shared/pdf/types";

const COUNT_PAIR_DX_MAX = 50;
const COUNT_PAIR_DY = 5;

/** Count on its own text item immediately left of a nominal fragment on one baseline. */
export function findAdjacentCountItem(
  nominalItem: PdfTextItem,
  items: PdfTextItem[],
  skip: Set<PdfTextItem>
): PdfTextItem | null {
  let best: { item: PdfTextItem; dx: number } | null = null;
  for (const other of items) {
    if (other === nominalItem) continue;
    if (skip.has(other)) continue;
    if (other.page !== nominalItem.page) continue;
    if (!isLoneCountToken(other.str)) continue;
    if (Math.abs(other.y - nominalItem.y) > COUNT_PAIR_DY) continue;
    const dx = nominalItem.x - other.x;
    if (dx <= 0 || dx > COUNT_PAIR_DX_MAX) continue;
    if (!best || dx < best.dx) best = { item: other, dx };
  }
  return best?.item ?? null;
}

/** Reject callout text that is only count or lone radius without tolerance. */
export function isRejectedPrefixOnlyCallout(text: string): boolean {
  return isLoneCountToken(text) || isLoneRadiusWithoutTolerance(text);
}
