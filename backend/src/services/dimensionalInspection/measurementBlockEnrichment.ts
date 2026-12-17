import { extractTextItems } from "../../shared/pdf";
import type { PdfTextItem } from "../../shared/pdf/types";
import {
  expandMeasurementBlockWithTextItems,
  normalizeUserBbox,
  resolveMeasurementBlockFromMeta,
  unionItemsToMeasurementBlock,
  type TextItemLike,
  type UserBbox,
} from "../../shared/balloonLeaderGeometry";
import { AppDataSource } from "../../config/data-source";
import { JobDimensionalPlanRow } from "../../entity/JobDimensionalPlanRow";
import { resolveVersionPdfOnDisk } from "./dimensionalExtractionService";
import type { JobDimensionalPlanVersion } from "../../entity/JobDimensionalPlanVersion";

function asTextItemLike(it: PdfTextItem): TextItemLike {
  return {
    str: it.str,
    x: it.x,
    y: it.y,
    width: it.width,
    height: it.height,
  };
}

function blocksEqual(a: UserBbox, b: UserBbox): boolean {
  return a.x0 === b.x0 && a.y0 === b.y0 && a.x1 === b.x1 && a.y1 === b.y1;
}

/**
 * Heal measurementBlock on draft rows from stored meta + PDF text layer (no full re-extract).
 * Keeps balloon positions, refs, and edited dimension values. Drops reliance on leaderTipPdf.
 */
export async function enrichVersionMeasurementBlocks(
  version: JobDimensionalPlanVersion,
  jobId: number,
  rows: JobDimensionalPlanRow[]
): Promise<JobDimensionalPlanRow[]> {
  if (!rows.length) return rows;

  let pageItems: PdfTextItem[] = [];
  try {
    const pdfPath = await resolveVersionPdfOnDisk(jobId, version);
    const text = await extractTextItems(pdfPath);
    pageItems = text.items || [];
  } catch {
    pageItems = [];
  }

  const rowRepo = AppDataSource.getRepository(JobDimensionalPlanRow);
  const out: JobDimensionalPlanRow[] = [];

  for (const row of rows) {
    const meta = { ...((row.extractionMetaJson ?? {}) as Record<string, unknown>) };
    // Legacy tip must not drive leaders.
    if (meta.leaderTipPdf != null) delete meta.leaderTipPdf;

    // Always rebuild (ignore prior measurementBlock — may be flood-fill / oversized junk).
    // Prefer stored text items when they form a coherent box; a lone bbox seed often
    // includes arrow stems and leaves bottom-side leaders floating in empty space.
    const fromItems = unionItemsToMeasurementBlock(meta.items as TextItemLike[] | undefined);
    const fromBbox = normalizeUserBbox(meta.bbox as UserBbox | undefined);
    let seed =
      fromItems ||
      fromBbox ||
      resolveMeasurementBlockFromMeta({ ...meta, measurementBlock: undefined });
    // If both exist but are far apart, items win (bbox was linked to the wrong callout).
    if (fromItems && fromBbox) {
      const cx = (fromItems.x0 + fromItems.x1) / 2 - (fromBbox.x0 + fromBbox.x1) / 2;
      const cy = (fromItems.y0 + fromItems.y1) / 2 - (fromBbox.y0 + fromBbox.y1) / 2;
      if (Math.hypot(cx, cy) > 36) seed = fromItems;
    }
    if (!seed) {
      row.extractionMetaJson = meta;
      out.push(row);
      continue;
    }

    const page = Number(meta.page) || version.drawingPage || 1;
    const onPage = pageItems.filter((it) => it.page === page).map(asTextItemLike);
    const expanded =
      onPage.length > 0 ? expandMeasurementBlockWithTextItems(seed, onPage) : seed;
    const normalized = normalizeUserBbox(expanded) || seed;
    const prev = normalizeUserBbox(meta.measurementBlock as UserBbox | undefined);
    meta.measurementBlock = normalized;
    if (!meta.bbox) meta.bbox = seed;

    const changed = !prev || !blocksEqual(prev, normalized) || row.extractionMetaJson?.leaderTipPdf != null;
    row.extractionMetaJson = meta;
    if (changed && version.status !== "final") {
      try {
        await rowRepo.save(row);
      } catch {
        // Non-fatal: still return enriched meta for this response.
      }
    }
    out.push(row);
  }

  return out;
}

/** Build measurementBlock for a link/add rect from text items in that rect (expanded). */
export function measurementBlockFromRectItems(
  rect: { x: number; y: number; width: number; height: number },
  items: TextItemLike[]
): UserBbox {
  const seed: UserBbox = {
    x0: rect.x,
    y0: rect.y,
    x1: rect.x + Math.max(1, rect.width),
    y1: rect.y + Math.max(1, rect.height),
  };
  if (!items.length) return seed;
  return expandMeasurementBlockWithTextItems(seed, items, { pad: 8 });
}
