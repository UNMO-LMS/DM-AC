import { openPdfDocument } from "./pdfJsLoader";
import { normalizePageRotation } from "./pdfUserSpace";
import {
  PdfPageMeta,
  PdfTextExtractAllResult,
  PdfTextItem,
  PdfViewBox,
  StackedLimitPair,
} from "./types";

/**
 * Computes text item baseline angle in degrees `[-180, 180]` from a PDF 6-element transform `[a, b, c, d, e, f]`.
 */
export function rotationFromTransform(transform: number[]): number {
  const a = Number(transform?.[0] ?? 1);
  const b = Number(transform?.[1] ?? 0);
  const deg = Math.round((Math.atan2(b, a) * 180) / Math.PI);
  return Object.is(deg, -0) ? 0 : deg;
}

/**
 * Extracts all positioned text items and page metadata (viewBox, `/Rotate`, `userUnit`)
 * from a PDF using `pdfjs-dist`.
 */
export async function extractTextItems(
  pdfInput: string | Buffer | Uint8Array
): Promise<PdfTextExtractAllResult> {
  const doc = await openPdfDocument(pdfInput);
  try {
    const numPages: number = doc.numPages;
    const items: PdfTextItem[] = [];
    const pageMetas: PdfPageMeta[] = [];

    for (let p = 1; p <= numPages; p++) {
      const page = await doc.getPage(p);
      const rawView = Array.isArray(page.view) && page.view.length >= 4 ? page.view : [0, 0, 612, 792];
      const viewBox: PdfViewBox = [
        Number(rawView[0]) || 0,
        Number(rawView[1]) || 0,
        Number(rawView[2]) || 0,
        Number(rawView[3]) || 0,
      ];
      const rotationDeg = normalizePageRotation(Number(page.rotate) || 0);
      const userUnit = Number(page.userUnit) || 1;
      pageMetas.push({
        page: p,
        viewBox,
        rotationDeg,
        userUnit,
      });

      const content = await page.getTextContent();
      for (const raw of (content?.items ?? []) as any[]) {
        if (!raw?.str || !String(raw.str).trim()) continue;
        const t = (raw.transform as number[]) ?? [1, 0, 0, 1, 0, 0];
        items.push({
          str: String(raw.str),
          x: Math.round((Number(t[4]) || 0) * 100) / 100,
          y: Math.round((Number(t[5]) || 0) * 100) / 100,
          width: Math.round((Number(raw.width) || 0) * 100) / 100,
          height: Math.round((Number(raw.height) || 0) * 100) / 100,
          rotationDeg: rotationFromTransform(t),
          page: p,
        });
      }
    }

    return { pages: numPages, items, pageMetas };
  } finally {
    if (typeof doc?.destroy === "function") {
      await doc.destroy().catch(() => undefined);
    }
  }
}

/**
 * Pairs stacked upper/lower limit text items on the same page by proximity.
 * Supports horizontal stacks (aligned x, small dy) and rotated ~90° stacks (aligned y, small dx).
 */
export function pairStackedLimits(
  items: PdfTextItem[],
  highRe: RegExp,
  lowRe: RegExp,
  maxDist = 45
): StackedLimitPair[] {
  const highs = items.filter((i) => highRe.test(i.str));
  const lows = items.filter((i) => lowRe.test(i.str));
  const pairs: StackedLimitPair[] = [];

  for (const hi of highs) {
    for (const lo of lows) {
      if (hi === lo || hi.page !== lo.page) continue;
      const dx = Math.abs(hi.x - lo.x);
      const dy = Math.abs(hi.y - lo.y);
      const dist = Math.hypot(dx, dy);
      if (dx < maxDist && dy < maxDist && dist > 0) {
        pairs.push({ high: hi, low: lo, dx, dy });
      }
    }
  }

  return pairs.sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy));
}

/**
 * Extracts title-block tolerance snippets from positioned text items and flat text join.
 */
export function extractToleranceSnippets(items: PdfTextItem[], flatText?: string): string[] {
  const flat = flatText ?? items.map((i) => i.str).join(" ");
  const out: string[] = [];
  const keys = [/X\.XX/i, /X\.XXX/i, /ANGULAR/i, /FRACTIONAL/i, /DIAMETER/i, /UNLESS OTHER/i];

  for (const i of items) {
    if (keys.some((k) => k.test(i.str))) {
      out.push(`p${i.page} "${i.str}" @(${i.x},${i.y}) rot=${i.rotationDeg}°`);
    }
  }
  for (const k of keys) {
    const m = flat.match(new RegExp(`.{0,40}${k.source}.{0,40}`, "i"));
    if (m && !out.some((o) => o.includes(m[0].slice(0, 20)))) {
      out.push(`flat: ${m[0].replace(/\s+/g, " ").trim()}`);
    }
  }

  return out.slice(0, 15);
}
