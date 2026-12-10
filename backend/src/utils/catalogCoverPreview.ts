import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";

export type CatalogPreviewBlob = {
  itemImage: string | null;
  attachments: string[] | null;
  status?: string | null;
  itemName?: string | null;
  itemSubtitle?: string | null;
};

function extractAttachmentPath(item: unknown): string {
  if (!item) return "";
  if (typeof item === "string") return item.trim();
  if (typeof item === "object") {
    const obj = item as Record<string, unknown>;
    const p = obj.path ?? obj.filePath ?? obj.url ?? obj.name;
    if (typeof p === "string") return p.trim();
  }
  return "";
}

function isLikelyImagePath(p: string): boolean {
  const clean = p.split(/[?#]/)[0].toLowerCase();
  return /\.(png|jpe?g|gif|webp|bmp|svg|heic|heif)$/i.test(clean);
}

export function parseAttachmentsField(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map(extractAttachmentPath)
      .filter(Boolean);
  }
  if (typeof raw === "string" && raw.trim()) {
    const s = raw.trim();
    try {
      if (s.startsWith("[") || s.startsWith("{")) {
        const parsed = JSON.parse(s);
        if (Array.isArray(parsed)) return parsed.map(extractAttachmentPath).filter(Boolean);
        if (parsed) return [extractAttachmentPath(parsed)].filter(Boolean);
      }
    } catch {
      /* fall through */
    }
    if (s.includes(",")) return s.split(",").map((x) => x.trim()).filter(Boolean);
    return [s];
  }
  return [];
}

/** Matches frontend resolveCatalogImageStoragePath — cover path for thumbnails. */
export function resolveCatalogCoverStoragePath(catalog: CatalogPreviewBlob | null | undefined): string | null {
  if (!catalog) return null;
  if (catalog.itemImage && String(catalog.itemImage).trim()) {
    return String(catalog.itemImage).trim();
  }
  const paths = parseAttachmentsField(catalog.attachments);
  const img = paths.find(isLikelyImagePath);
  if (img) return img;
  for (const a of paths) {
    if (a && String(a).trim()) return String(a).trim();
  }
  return null;
}

export async function loadCatalogPreviewMap(
  catalogItemIds: number[]
): Promise<Map<number, CatalogPreviewBlob>> {
  const unique = [...new Set(catalogItemIds.filter((id) => Number.isFinite(id) && id > 0))];
  const map = new Map<number, CatalogPreviewBlob>();
  if (!unique.length) return map;

  const rows = await AppDataSource.getRepository(Item).find({
    where: { id: In(unique) },
    select: ["id", "itemImage", "attachments", "status", "itemName", "itemSubtitle"],
  });

  for (const row of rows) {
    map.set(row.id, {
      itemImage: row.itemImage || null,
      attachments: row.attachments ?? null,
      status: row.status || null,
      itemName: row.itemName || null,
      itemSubtitle: row.itemSubtitle || null,
    });
  }
  return map;
}

export function catalogPreviewForItemId(
  itemId: number | null | undefined,
  map: Map<number, CatalogPreviewBlob>
): { itemImage: string | null; item: ({ id: number } & CatalogPreviewBlob) | null } {
  const id = itemId != null ? Number(itemId) : NaN;
  if (!Number.isFinite(id) || id <= 0) {
    return { itemImage: null, item: null };
  }
  const catalog = map.get(id);
  if (!catalog) {
    return { itemImage: null, item: null };
  }
  return {
    itemImage: resolveCatalogCoverStoragePath(catalog) ?? catalog.itemImage ?? null,
    item: {
      id,
      itemImage: catalog.itemImage,
      attachments: catalog.attachments,
      status: catalog.status ?? null,
      itemName: catalog.itemName ?? null,
      itemSubtitle: catalog.itemSubtitle ?? null,
    },
  };
}

export function enrichRowsWithCatalogPreview<T extends { itemId?: number | null }>(
  rows: T[],
  map: Map<number, CatalogPreviewBlob>
): Array<
  T & {
    itemImage: string | null;
    item: ({ id: number } & CatalogPreviewBlob) | null;
  }
> {
  return rows.map((row) => {
    const preview = catalogPreviewForItemId(row.itemId, map);
    return { ...row, ...preview };
  });
}
