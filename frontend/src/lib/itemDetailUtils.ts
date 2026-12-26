import { parseLineDocuments } from "./lineDocuments";
import { resolveCustomerFacingCatalogDescription } from "./temporaryCatalogItemNotes";

export function itemStatusColor(status?: string): string {
  const map: Record<string, string> = {
    Draft: "#9CA3AF",
    Pending: "#F59E0B",
    Approved: "#10B981",
    Ordered: "#3B82F6",
    Received: "#10B981",
    Cancelled: "#EF4444",
    Active: "#3B82F6",
    "In Progress": "#F59E0B",
    "Not Started": "#9CA3AF",
    Completed: "#10B981",
    Job: "#6B7280",
  };
  return map[status || ""] || "#6B7280";
}

export function formatItemDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  try {
    const s = String(dateStr).trim();
    const cal = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (cal) {
      const month = parseInt(cal[2], 10);
      const day = parseInt(cal[3], 10);
      const year = cal[1].slice(-2);
      return `${month}/${String(day).padStart(2, "0")}/${year}`;
    }
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return "—";
    const month = d.getMonth() + 1;
    const day = d.getDate();
    const year = d.getFullYear().toString().slice(-2);
    return `${month}/${String(day).padStart(2, "0")}/${year}`;
  } catch {
    return "—";
  }
}

export function formatItemCurrency(value?: number | null): string {
  return `£${Number(value || 0).toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Legacy machine detail (Cost Calculator, specs, shifts) — not yet migrated to React.
 *  Returns a React Router path (basename `/app` is applied by `<Link>`). */
export function machineDetailUrl(machineId: number, tab = "cost-calculator"): string {
  return `/scheduling/machines/${machineId}?tab=${tab}`;
}

/** Absolute browser href for plain `<a>` tags (Router basename is not applied). */
export function machineDetailHref(machineId: number, tab = "cost-calculator"): string {
  const base = window.location.pathname.startsWith("/app") ? "/app" : "";
  return `${base}${machineDetailUrl(machineId, tab)}`;
}

export function itemDetailUrl(itemId: number, query?: Record<string, string>): string {
  const params = new URLSearchParams(query || {});
  const from = params.get("from");
  const base =
    from === "inventory-v2" ? "/inventory-v2" : "/items";
  if (from === "inventory-v2" || from === "items-v2") {
    params.delete("from");
  }
  const qs = params.toString();
  return `${base}/view/${itemId}${qs ? `?${qs}` : ""}`;
}

/** Absolute browser href for opening item detail in a new tab (includes `/app` basename when needed). */
export function itemDetailHref(itemId: number, query?: Record<string, string>): string {
  const base = typeof window !== "undefined" && window.location.pathname.startsWith("/app") ? "/app" : "";
  return `${base}${itemDetailUrl(itemId, query)}`;
}

export function graphMonthLabel(dateStr: string): string {
  const s = String(dateStr || "").slice(0, 10);
  const cal = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (cal) {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return months[parseInt(cal[2], 10) - 1] || cal[2];
  }
  const d = new Date(dateStr);
  return d.toLocaleString("en-GB", { month: "short" });
}

export function normalizeUploadPath(path?: string | null): string | null {
  if (!path) return null;
  let value = String(path).trim();
  if (!value) return null;
  // Strip surrounding JSON array wrappers or stray quotes: '["/uploads/foo.pdf"]' -> /uploads/foo.pdf
  if ((value.startsWith("[") && value.endsWith("]")) || (value.startsWith('"') && value.endsWith('"'))) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === "string") {
        value = parsed[0];
      } else if (typeof parsed === "string") {
        value = parsed;
      }
    } catch {
      // Fallback: strip surrounding brackets/quotes
      value = value.replace(/^\[+|\]+$/g, "").replace(/^\"+|\"+$/g, "");
    }
  }
  // Also remove any leftover surrounding quotes
  value = value.replace(/^\"+|\"+$/g, "");
  if (value.startsWith("http") || value.startsWith("blob:") || value.startsWith("data:")) return value;
  if (value.startsWith("/uploads")) return value;
  if (value.startsWith("uploads")) return `/${value}`;
  if (value.startsWith("/")) return `/uploads${value}`;
  return `/uploads/items and inventory/${value}`;
}

export function getItemImageSrc(imagePath?: string | null): string | null {
  return normalizeUploadPath(imagePath);
}

export function isImagePathNormalized(path?: string | null): boolean {
  const p = normalizeUploadPath(path);
  if (!p) return false;
  const clean = String(p).split(/[?#]/)[0];
  return /\.(png|jpe?g|gif|webp|bmp|svg|heic|heif)$/i.test(clean);
}

export function isPdfPathNormalized(path?: string | null): boolean {
  const p = normalizeUploadPath(path);
  if (!p) return false;
  const clean = String(p).split(/[?#]/)[0];
  return /\.pdf$/i.test(clean);
}

export type CatalogDocumentFile = { name: string; path: string };

/** True when `itemImage` is a photo suitable for the summary cover box. */
export function isCatalogPhotoCoverPath(path?: string | null): boolean {
  const p = normalizeUploadPath(path);
  return Boolean(p && isImagePathNormalized(p));
}

/**
 * PDFs and other non-photo files are sometimes stored on `itemImage` only.
 * They belong in Documents & Files, not as the catalog cover thumbnail.
 */
export function itemImageShouldAppearInDocuments(itemImage?: string | null): boolean {
  const p = normalizeUploadPath(itemImage);
  if (!p) return false;
  if (isPdfPathNormalized(p)) return true;
  if (isImagePathNormalized(p)) return false;
  return true;
}

export function catalogFileLooksLikePdf(path?: string | null, fileName?: string | null): boolean {
  if (isPdfPathNormalized(path)) return true;
  if (fileName && /\.pdf$/i.test(fileName.trim())) return true;
  return false;
}

export function uploadPathsEqual(a?: string | null, b?: string | null): boolean {
  const x = normalizeUploadPath(a);
  const y = normalizeUploadPath(b);
  return Boolean(x && y && x.toLowerCase() === y.toLowerCase());
}

/** Subtitle / supplementary description for catalog search and line items — never the item name or IT# id. */
export function catalogItemDescriptionLine(item: {
  itemSubtitle?: string | null;
  description?: string | null;
  status?: string | null;
}): string {
  return resolveCustomerFacingCatalogDescription({
    itemSubtitle: item.itemSubtitle,
    description: item.description,
    catalogStatus: item.status,
  });
}

export function mergeItemImageIntoDocumentFiles(
  files: CatalogDocumentFile[],
  itemImage?: string | null,
  displayName?: string | null
): CatalogDocumentFile[] {
  const cover = normalizeUploadPath(itemImage);
  if (!cover) return files;
  const key = cover.toLowerCase();
  if (files.some((f) => (normalizeUploadPath(f.path) || "").toLowerCase() === key)) return files;
  const name = (displayName && displayName.trim()) || cover.split("/").pop() || "Document";
  return [...files, { name, path: cover }];
}

/** Attachments + cover image as a single document list (deduped). */
export function catalogItemMediaFiles(item: {
  attachments?: unknown;
  itemImage?: string | null;
}): CatalogDocumentFile[] {
  return mergeItemImageIntoDocumentFiles(parseLineDocuments(item.attachments), item.itemImage);
}

export type ItemSummaryPreview =
  | { path: string; name?: string; variant: "image" }
  | { path: string; name?: string; variant: "pdf" }
  | { path: string; name?: string; variant: "file" };

/**
 * Summary left panel: photo cover when available; otherwise first document/PDF thumbnail
 * (file still lives in Documents & Files).
 */
export function resolveItemSummaryPreview(args: {
  itemImage?: string | null;
  documentFiles?: CatalogDocumentFile[];
  item?: {
    itemImage?: string | null;
    attachments?: Array<string | { name?: string; path?: string; filePath?: string }> | string | null;
  } | null;
}): ItemSummaryPreview | null {
  const {
    itemImage = args.item?.itemImage,
    documentFiles = (args.item ? catalogItemMediaFiles(args.item) : []),
    item,
  } = args;

  const explicitCover = normalizeUploadPath(itemImage);
  if (explicitCover) {
    const coverName = explicitCover.split("/").pop() || undefined;
    if (isImagePathNormalized(explicitCover)) {
      return { path: explicitCover, name: coverName, variant: "image" };
    }
    if (catalogFileLooksLikePdf(explicitCover, coverName)) {
      return { path: explicitCover, name: coverName, variant: "pdf" };
    }
  }

  const photo = resolveItemSummaryCoverPath({ ...args, itemImage, documentFiles, item });
  if (photo) return { path: photo, variant: "image" };

  if (explicitCover) {
    const coverName = explicitCover.split("/").pop() || undefined;
    return { path: explicitCover, name: coverName, variant: "file" };
  }

  for (const f of documentFiles) {
    const norm = normalizeUploadPath(f.path);
    if (!norm) continue;
    if (catalogFileLooksLikePdf(norm, f.name)) {
      return { path: norm, name: f.name, variant: "pdf" };
    }
    if (!isImagePathNormalized(norm)) {
      return { path: norm, name: f.name, variant: "file" };
    }
  }

  if (itemImageShouldAppearInDocuments(itemImage)) {
    const norm = normalizeUploadPath(itemImage);
    if (norm) {
      const name = norm.split("/").pop() || undefined;
      return {
        path: norm,
        name,
        variant: catalogFileLooksLikePdf(norm, name) ? "pdf" : "file",
      };
    }
  }

  if (item) {
    const legacy = getItemPreviewSource(item);
    const norm = legacy ? normalizeUploadPath(legacy) : null;
    if (norm) {
      const name = norm.split("/").pop() || undefined;
      if (isImagePathNormalized(norm)) {
        return { path: norm, name, variant: "image" };
      }
      return {
        path: norm,
        name,
        variant: catalogFileLooksLikePdf(norm, name) ? "pdf" : "file",
      };
    }
  }

  return null;
}

/** Cover image for item summary — raster photos only (not PDFs/drawings). */
export function resolveItemSummaryCoverPath(args: {
  itemImage?: string | null;
  documentFiles?: CatalogDocumentFile[];
  item?: {
    itemImage?: string | null;
    attachments?: Array<string | { name?: string; path?: string; filePath?: string }> | string | null;
  } | null;
}): string | null {
  const {
    itemImage = args.item?.itemImage,
    documentFiles = (args.item ? catalogItemMediaFiles(args.item) : []),
    item,
  } = args;
  const coverNorm = normalizeUploadPath(itemImage);
  if (coverNorm && isImagePathNormalized(coverNorm)) {
    return coverNorm;
  }
  if (coverNorm) {
    for (const f of documentFiles) {
      if (uploadPathsEqual(f.path, coverNorm) && isImagePathNormalized(f.path)) {
        return normalizeUploadPath(f.path);
      }
    }
  }
  for (const f of documentFiles) {
    const norm = normalizeUploadPath(f.path);
    if (norm && isImagePathNormalized(norm)) return norm;
  }
  if (item) {
    const preview = getItemPreviewSource(item);
    if (preview && isImagePathNormalized(preview)) return preview;
  }
  return null;
}

/**
 * Item preview for catalog tables, detail panels, etc.
 * Supports raster images and PDF thumbnails (same as in Item Detail).
 */
export function getCatalogItemPreview(
  item?: {
    itemImage?: string | null;
    attachments?: Array<string | { name?: string; path?: string; filePath?: string }> | string | null;
    v2GradeHub?: { gradeCoverImage?: string | null };
  } | null
): ItemSummaryPreview | null {
  if (!item) return null;
  const hubCover = String(item.v2GradeHub?.gradeCoverImage || "").trim();
  if (hubCover && isImagePathNormalized(hubCover)) {
    return { path: normalizeUploadPath(hubCover)!, variant: "image" };
  }
  return resolveItemSummaryPreview({
    itemImage: item.itemImage,
    documentFiles: catalogItemMediaFiles(item),
    item,
  });
}

/** Storage path for opening catalog cover (image or PDF) in a new tab. */
export function getCatalogCoverOpenPath(
  item?: {
    itemImage?: string | null;
    attachments?: Array<string | { name?: string; path?: string; filePath?: string }> | string | null;
    v2GradeHub?: { gradeCoverImage?: string | null };
  } | null
): string | null {
  const preview = getCatalogItemPreview(item);
  if (preview?.path) return preview.path;
  const legacy = getItemPreviewSource(item);
  return legacy ? normalizeUploadPath(legacy) : null;
}

/** Circular list / PO / BOM avatar — photos only (not PDF drawings). */
export function getCatalogAvatarSource(
  item?: {
    itemImage?: string | null;
    attachments?: Array<string | { name?: string; path?: string; filePath?: string }> | string | null;
    v2GradeHub?: { gradeCoverImage?: string | null };
  } | null
): string | null {
  if (!item) return null;
  const hubCover = String(item.v2GradeHub?.gradeCoverImage || "").trim();
  if (hubCover && isImagePathNormalized(hubCover)) {
    return normalizeUploadPath(hubCover);
  }
  return resolveItemSummaryCoverPath({
    itemImage: item.itemImage,
    documentFiles: catalogItemMediaFiles(item),
    item,
  });
}

export function getItemPreviewSource(item?: {
  itemImage?: string | null;
  cadThumbnailUrl?: string | null;
  attachments?: Array<string | { name?: string; path?: string }> | string | null;
} | null): string | null {
  if (item?.itemImage) {
    const imageSrc = getItemImageSrc(item.itemImage);
    if (imageSrc && isImagePathNormalized(imageSrc)) return imageSrc;
  }

  let list: any[] = [];
  const raw = item?.attachments;
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string") {
    const s = raw.trim();
    try {
      if (s.startsWith("[") || s.startsWith("{")) {
        const parsed = JSON.parse(s);
        if (Array.isArray(parsed)) list = parsed;
        else if (parsed) list = [parsed];
      } else if (s.includes(",")) {
        list = s.split(",").map((x) => x.trim()).filter(Boolean);
      } else if (s) {
        list = [s];
      }
    } catch {
      list = [s];
    }
  }

  for (const attachment of list) {
    const rawPath = typeof attachment === "string" ? attachment : attachment?.path || attachment?.filePath;
    const normalized = normalizeUploadPath(rawPath);
    if (normalized && isImagePathNormalized(normalized)) return normalized;
  }

  if (item?.cadThumbnailUrl) {
    const cadSrc = getItemImageSrc(item.cadThumbnailUrl);
    if (cadSrc && isImagePathNormalized(cadSrc)) return cadSrc;
  }

  return null;
}

/** Raw path to store on a quotation line (catalog cover or first attachment). */
export function resolveCatalogImageStoragePath(catalog?: {
  itemImage?: string | null;
  attachments?: Array<string | { name?: string; path?: string; filePath?: string }> | string | null;
} | null): string | null {
  if (catalog?.itemImage && String(catalog.itemImage).trim()) {
    return String(catalog.itemImage).trim();
  }
  let list: any[] = [];
  const raw = catalog?.attachments;
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string" && raw.trim()) {
    const s = raw.trim();
    try {
      if (s.startsWith("[") || s.startsWith("{")) {
        const parsed = JSON.parse(s);
        if (Array.isArray(parsed)) list = parsed;
        else if (parsed) list = [parsed];
      } else if (s.includes(",")) {
        list = s.split(",").map((x) => x.trim()).filter(Boolean);
      } else {
        list = [s];
      }
    } catch {
      list = [s];
    }
  }
  for (const attachment of list) {
    const rawPath =
      typeof attachment === "string"
        ? attachment
        : attachment?.path || attachment?.filePath || attachment?.name;
    if (rawPath && String(rawPath).trim()) return String(rawPath).trim();
  }
  return null;
}

/** Thumbnail/preview URL for a quotation line (catalog image, attachments, or line supporting doc). */
export function getQuotationLineCatalogForPreview(line: {
  itemImage?: string | null;
  previewCatalog?: {
    itemImage?: string | null;
    attachments?: Array<string | { path?: string; filePath?: string; name?: string }> | string | null;
  } | null;
  item?: {
    itemImage?: string | null;
    attachments?: Array<string | { path?: string; filePath?: string; name?: string }> | string | null;
  } | null;
}): {
  itemImage?: string | null;
  attachments?: Array<string | { path?: string; filePath?: string; name?: string }> | string | null;
} {
  const nested = line.previewCatalog ?? line.item;
  return {
    itemImage: line.itemImage ?? nested?.itemImage ?? null,
    attachments: nested?.attachments ?? null,
  };
}

function quotationOnlyDocumentPathKeys(line: {
  documents?: unknown;
  subcontract_document?: string | null;
  previewCatalog?: {
    itemImage?: string | null;
    attachments?: Array<string | { path?: string; filePath?: string; name?: string }> | string | null;
  } | null;
  item?: {
    itemImage?: string | null;
    attachments?: Array<string | { path?: string; filePath?: string; name?: string }> | string | null;
  } | null;
}): Set<string> {
  const keys = new Set<string>();
  for (const d of parseLineDocuments(line.documents)) {
    const p = normalizeUploadPath(d.path);
    if (p) keys.add(p.toLowerCase());
  }
  const sub = normalizeQuotationLineSubcontractDocument(
    line.subcontract_document,
    getQuotationLineCatalogForPreview(line)
  );
  if (sub) {
    const p = normalizeUploadPath(sub);
    if (p) keys.add(p.toLowerCase());
  }
  return keys;
}

/**
 * Row thumbnail: catalog item cover/attachments only (Items detail uploads).
 * Quotation/SO line documents and supporting docs never become the line cover.
 */
export function resolveQuotationLineThumbnailPath(line: {
  itemImage?: string | null;
  documents?: unknown;
  subcontract_document?: string | null;
  previewCatalog?: {
    itemImage?: string | null;
    attachments?: Array<string | { path?: string; filePath?: string; name?: string }> | string | null;
  } | null;
  item?: {
    itemImage?: string | null;
    attachments?: Array<string | { path?: string; filePath?: string; name?: string }> | string | null;
  } | null;
}): string | null {
  const fromCatalog = getItemPreviewSource(getQuotationLineCatalogForPreview(line));
  if (!fromCatalog) return null;
  const norm = normalizeUploadPath(fromCatalog);
  if (!norm) return null;
  if (quotationOnlyDocumentPathKeys(line).has(norm.toLowerCase())) return null;
  return fromCatalog;
}

/** Catalog item cover for thumbnails (image or PDF drawing path). */
export function resolveCatalogItemCoverPath(catalog?: {
  itemImage?: string | null;
  attachments?: Array<string | { name?: string; path?: string; filePath?: string }> | string | null;
} | null): string | null {
  if (!catalog) return null;
  if (catalog.itemImage) {
    const fromImage = getItemImageSrc(catalog.itemImage);
    if (fromImage) return fromImage;
  }
  return getItemPreviewSource(catalog);
}

/** True when the catalog line thumbnail is a PDF drawing (not quotation/SO-only uploads). */
export function isQuotationLinePdfCover(line: {
  itemImage?: string | null;
  documents?: unknown;
  subcontract_document?: string | null;
  previewCatalog?: {
    itemImage?: string | null;
    attachments?: Array<string | { path?: string; filePath?: string; name?: string }> | string | null;
  } | null;
  item?: {
    itemImage?: string | null;
    attachments?: Array<string | { path?: string; filePath?: string; name?: string }> | string | null;
  } | null;
}): boolean {
  const preview = resolveQuotationLineThumbnailPath(line);
  if (!preview) return false;
  if (isPdfPathNormalized(preview)) return true;
  if (!isImagePathNormalized(preview)) {
    // Catalog drawings are often stored without a .pdf suffix — still render as PDF thumbnail.
    return true;
  }
  return false;
}

export function previewCatalogFromItem(catalog?: {
  itemImage?: string | null;
  attachments?: Array<string | { path?: string; filePath?: string; name?: string }> | string | null;
} | null) {
  if (!catalog) return null;
  return {
    itemImage: catalog.itemImage ?? null,
    attachments: catalog.attachments ?? null,
  };
}

/** Catalog PDF/image used for cover — must not be duplicated into quotation line subcontract_document. */
export function normalizeQuotationLineSubcontractDocument(
  subcontract_document: string | null | undefined,
  catalog?: {
    itemImage?: string | null;
    attachments?: Array<string | { path?: string; filePath?: string; name?: string }> | string | null;
  } | null
): string | null {
  const sub = subcontract_document?.trim();
  if (!sub) return null;
  const catalogPath = resolveCatalogImageStoragePath(catalog);
  if (catalogPath) {
    const a = normalizeUploadPath(sub);
    const b = normalizeUploadPath(catalogPath);
    if (a && b && a === b) return null;
  }
  return sub;
}

/** Manual/subcon line has a user-uploaded supporting document (not the catalog cover image). */
export function quotationLineHasSupportingDocument(line: {
  itemId?: number | null;
  subcontract_document?: string | null;
  documents?: unknown;
  itemImage?: string | null;
  previewCatalog?: {
    itemImage?: string | null;
    attachments?: Array<string | { path?: string; filePath?: string; name?: string }> | string | null;
  } | null;
  item?: {
    itemImage?: string | null;
    attachments?: Array<string | { path?: string; filePath?: string; name?: string }> | string | null;
  } | null;
}): boolean {
  if (normalizeQuotationLineSubcontractDocument(line.subcontract_document, getQuotationLineCatalogForPreview(line))) {
    return true;
  }
  if (parseLineDocuments(line.documents).length > 0) return true;
  return false;
}

/** Build cover/thumbnail fields for quotation or sales-order canvas lines from API DTO + nested catalog item. */
export function quotationLineCoverFields(dto: {
  itemImage?: string | null;
  subcontract_document?: string | null;
  subcontractDocument?: string | null;
  item?: {
    itemImage?: string | null;
    attachments?: Array<string | { path?: string; filePath?: string; name?: string }> | string | null;
  } | null;
}): {
  itemImage: string | null;
  previewCatalog: ReturnType<typeof previewCatalogFromItem>;
  subcontract_document: string | null;
} {
  const catalog =
    dto.item != null
      ? { itemImage: dto.item.itemImage ?? dto.itemImage ?? null, attachments: dto.item.attachments ?? null }
      : dto.itemImage
        ? { itemImage: dto.itemImage, attachments: null as string | null }
        : null;
  const rawSub = dto.subcontract_document ?? dto.subcontractDocument ?? null;
  return {
    itemImage: resolveCatalogImageStoragePath(catalog) ?? dto.itemImage ?? null,
    previewCatalog: previewCatalogFromItem(catalog),
    subcontract_document: normalizeQuotationLineSubcontractDocument(rawSub, catalog),
  };
}

export type CatalogItemDetailPathOpts = {
  /** Legacy tag bucket (Material, Tool, Other) from BOM breakdown. */
  itemCategory?: string | null;
  /** Inventory v2 catalog category (Raw Material, Tooling, etc.). */
  inventoryCategory?: string | null;
  /** When BOM uses a v2 size row, open the group parent in Inventory 2. */
  parentCatalogItemId?: number | null;
};

function usesInventoryV2Detail(opts: CatalogItemDetailPathOpts): boolean {
  const inv = String(opts.inventoryCategory || "").trim().toLowerCase();
  if (
    inv === "raw material" ||
    inv === "tooling" ||
    inv === "consumables & hardware" ||
    inv === "assemblies component"
  ) {
    return true;
  }
  const tag = String(opts.itemCategory || "").trim().toLowerCase();
  return tag === "material" || tag === "tool";
}

/** In-app path to open a catalog row from jobs / BOM (Inventory 2 vs Items). */
export function catalogItemDetailPath(
  catalogItemId: number,
  itemCategoryOrOpts?: string | null | CatalogItemDetailPathOpts
): string {
  const opts: CatalogItemDetailPathOpts =
    typeof itemCategoryOrOpts === "string"
      ? { itemCategory: itemCategoryOrOpts }
      : itemCategoryOrOpts && typeof itemCategoryOrOpts === "object"
        ? itemCategoryOrOpts
        : {};
  if (usesInventoryV2Detail(opts)) {
    const parentId = Number(opts.parentCatalogItemId);
    const viewId = Number.isFinite(parentId) && parentId > 0 ? parentId : catalogItemId;
    return `/inventory-v2/view/${viewId}`;
  }
  return `/items/view/${catalogItemId}`;
}
