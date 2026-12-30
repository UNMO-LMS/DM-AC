import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { listCadModelsForItem, serializeCadModel } from "./cadModelService";
import { listFinalDimensionalReportsForJob } from "./dimensionalInspection/dimensionalFinalReportsService";

export type UnifiedAttachmentSource =
  | "item_file"
  | "so_attachment"
  | "cad_model"
  | "dimensional_report";
export type UnifiedPreviewKind = "image" | "pdf" | "step" | "other";

export interface PrimaryAttachmentRef {
  source: UnifiedAttachmentSource;
  id?: number;
  path?: string;
}

export interface UnifiedAttachment {
  key: string;
  source: UnifiedAttachmentSource;
  label: string;
  previewKind: UnifiedPreviewKind;
  url: string;
  thumbUrl?: string | null;
  id?: number;
  path?: string;
  isPrimary: boolean;
}

function extOf(nameOrPath: string): string {
  const base = (nameOrPath.split("?")[0] || "").split("/").pop() || "";
  const i = base.lastIndexOf(".");
  return i >= 0 ? base.slice(i + 1).toLowerCase() : "";
}

export function previewKindFromName(nameOrPath: string, mimeHint?: string | null): UnifiedPreviewKind {
  const ext = extOf(nameOrPath);
  const mime = (mimeHint || "").toLowerCase();
  if (ext === "step" || ext === "stp" || mime.includes("step")) return "step";
  if (ext === "pdf" || mime.includes("pdf")) return "pdf";
  if (
    ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg"].includes(ext) ||
    mime.startsWith("image/")
  ) {
    return "image";
  }
  return "other";
}

function normalizePath(p: string): string {
  let out = (p || "").trim().replace(/\\/g, "/");
  if (!out) return out;
  if (!out.startsWith("http") && !out.startsWith("/")) out = `/${out}`;
  return out;
}

function parseItemAttachments(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((a) => (typeof a === "string" ? a : (a as any)?.path || (a as any)?.url || (a as any)?.filePath || ""))
      .map(normalizePath)
      .filter(Boolean);
  }
  if (typeof raw === "string") {
    const t = raw.trim();
    if (!t) return [];
    try {
      const parsed = JSON.parse(t);
      if (Array.isArray(parsed)) return parseItemAttachments(parsed);
      if (parsed) return parseItemAttachments([parsed]);
    } catch {
      /* csv */
    }
    return t
      .split(",")
      .map((p) => normalizePath(p.trim()))
      .filter(Boolean);
  }
  return [];
}

function matchesPrimary(att: UnifiedAttachment, ref: PrimaryAttachmentRef | null): boolean {
  if (!ref || ref.source !== att.source) return false;
  if (ref.source === "item_file") {
    return Boolean(ref.path && att.path && normalizePath(ref.path) === normalizePath(att.path));
  }
  return Boolean(ref.id != null && att.id != null && Number(ref.id) === Number(att.id));
}

export function pickDefaultPrimary(list: UnifiedAttachment[], preferredPath?: string | null): UnifiedAttachment | null {
  if (!list.length) return null;
  if (preferredPath) {
    const norm = normalizePath(preferredPath);
    const pref = list.find((a) => a.path && normalizePath(a.path) === norm);
    if (pref) return pref;
  }
  const imageOrPdf = list.find((a) => a.previewKind === "image" || a.previewKind === "pdf");
  if (imageOrPdf) return imageOrPdf;
  const step = list.find((a) => a.previewKind === "step");
  if (step) return step;
  return list[0];
}

export function parsePrimaryAttachmentRef(raw: unknown): PrimaryAttachmentRef | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const source = o.source;
  if (
    source !== "item_file" &&
    source !== "so_attachment" &&
    source !== "cad_model" &&
    source !== "dimensional_report"
  ) {
    return null;
  }
  return {
    source,
    id: typeof o.id === "number" ? o.id : o.id != null ? Number(o.id) : undefined,
    path: typeof o.path === "string" ? o.path : undefined,
  };
}

/**
 * Job / machinist attachments for a sales-order line: catalog item documents + STEP only.
 * Sales-order line uploads are also supported as fallback when catalog has none.
 */
/**
 * Builds the unified attachment list for a job. `salesOrderItemId` is null for stock jobs,
 * which have no sales order line: their files come from the catalog item (`catalogItemId`)
 * and the job's dimensional reports.
 */
export async function buildUnifiedAttachmentsForSalesOrderItem(
  salesOrderItemId: number | null,
  opts?: {
    catalogItemId?: number | null;
    assignmentIdForRaw?: number | null;
    jobId?: number | null;
  }
): Promise<{
  attachments: UnifiedAttachment[];
  primaryKey: string | null;
  primaryRef: PrimaryAttachmentRef | null;
  salesOrderItemId: number | null;
  catalogItemId: number | null;
}> {
  if (!AppDataSource.isInitialized) {
    return {
      attachments: [],
      primaryKey: null,
      primaryRef: null,
      salesOrderItemId,
      catalogItemId: null,
    };
  }

  const soiRepo = AppDataSource.getRepository(SalesOrderItem);
  const soi = salesOrderItemId ? await soiRepo.findOne({ where: { id: salesOrderItemId } }) : null;
  if (!soi && !opts?.catalogItemId && !opts?.jobId) {
    return {
      attachments: [],
      primaryKey: null,
      primaryRef: null,
      salesOrderItemId,
      catalogItemId: null,
    };
  }

  let catalogItemId = opts?.catalogItemId ?? soi?.itemId ?? null;
  if (!catalogItemId && soi?.itemTitle) {
    try {
      const cleanTitle = String(soi.itemTitle).trim();
      const match = await AppDataSource.getRepository(Item)
        .createQueryBuilder("item")
        .where("LOWER(TRIM(item.itemName)) = LOWER(TRIM(:title))", { title: cleanTitle })
        .getOne();
      if (match) {
        catalogItemId = match.id;
      }
    } catch {
      /* fallback silent */
    }
  }

  const primaryRef = soi ? parsePrimaryAttachmentRef((soi as any).primaryAttachmentRef) : null;
  const list: UnifiedAttachment[] = [];
  const seenPaths = new Set<string>();

  let item: Item | null = null;
  // Catalog item files (Documents & Files) + 3D STEP models
  if (catalogItemId) {
    item = await AppDataSource.getRepository(Item).findOne({
      where: { id: catalogItemId },
      select: ["id", "attachments", "itemImage"],
    });
    const paths = parseItemAttachments(item?.attachments);

    const addCatalogFile = (p: string, labelOverride?: string) => {
      const norm = normalizePath(p);
      if (!norm || seenPaths.has(norm)) return;
      seenPaths.add(norm);
      const label = labelOverride || norm.split("/").pop() || norm;
      const kind = previewKindFromName(label);
      const url = opts?.assignmentIdForRaw
        ? `/api/machinist-portal/assignments/${opts.assignmentIdForRaw}/item-files/raw?path=${encodeURIComponent(norm)}&inline=1`
        : `/api/items/${catalogItemId}/attachments/raw?path=${encodeURIComponent(norm)}&inline=1`;
      list.push({
        key: `item_file:${norm}`,
        source: "item_file",
        label,
        previewKind: kind,
        url,
        thumbUrl: kind === "image" || kind === "pdf" ? url : null,
        path: norm,
        isPrimary: false,
      });
    };

    // 1. Cover/profile image on the item FIRST so it becomes index 0 and default primary!
    if (item?.itemImage) {
      addCatalogFile(item.itemImage, item.itemImage.split("/").pop() || "Item image");
    }

    // 2. Other catalog attachments
    for (const p of paths) addCatalogFile(p);

    const models = (await listCadModelsForItem(catalogItemId)).filter(
      (m): m is NonNullable<typeof m> => m != null && typeof m.id === "number"
    );
    for (const m of models) {
      const ser = serializeCadModel(m, catalogItemId);
      const cadUrl = opts?.assignmentIdForRaw
        ? `/api/machinist-portal/assignments/${opts.assignmentIdForRaw}/cad-models/${m.id}/raw`
        : `/api/items/${catalogItemId}/cad-models/${m.id}/raw`;
      list.push({
        key: `cad_model:${m.id}`,
        source: "cad_model",
        label: m.fileName || `CAD #${m.id}`,
        previewKind: "step",
        url: cadUrl,
        thumbUrl: ser.thumbnailUrl || null,
        id: m.id,
        path: m.stepPath,
        isPrimary: false,
      });
    }
  }

  // Fallback: If sales order line has direct documents/images attached
  if (soi && Array.isArray(soi.documents)) {
    for (const doc of soi.documents) {
      const rawPath = typeof doc === "string" ? doc : (doc as any)?.path || (doc as any)?.filePath || "";
      const norm = normalizePath(rawPath);
      if (!norm || seenPaths.has(norm)) continue;
      seenPaths.add(norm);
      const label = (typeof doc === "object" && (doc as any)?.name) || norm.split("/").pop() || norm;
      const kind = previewKindFromName(label);
      const url = norm.startsWith("http") ? norm : norm;
      list.push({
        key: `so_doc:${norm}`,
        source: "item_file",
        label,
        previewKind: kind,
        url,
        thumbUrl: kind === "image" || kind === "pdf" ? url : null,
        path: norm,
        isPrimary: false,
      });
    }
  }

  if (opts?.jobId) {
    const reports = await listFinalDimensionalReportsForJob(opts.jobId);
    for (const r of reports) {
      const url = `/api/jobs/${opts.jobId}/dimensional-reports/${r.versionId}/pdf`;
      list.push({
        key: `dimensional_report:${r.versionId}`,
        source: "dimensional_report",
        label: r.displayFileName,
        previewKind: "pdf",
        url,
        thumbUrl: url,
        id: r.versionId,
        path: r.pdfPath ?? undefined,
        isPrimary: false,
      });
    }
  }

  let primary = list.find((a) => matchesPrimary(a, primaryRef)) || null;

  // If the catalog item has an updated/active cover image:
  // If primary was an image that differs from the current itemImage, switch to the active cover image
  const coverPath = item?.itemImage ? normalizePath(item.itemImage) : null;
  const coverAtt = coverPath ? list.find((a) => a.path && normalizePath(a.path) === coverPath) : null;
  if (coverAtt) {
    if (!primary || (primary.previewKind === "image" && primary.path && normalizePath(primary.path) !== coverPath)) {
      primary = coverAtt;
    }
  }

  // Legacy primary pointed at a sales-order upload — fall back to catalog default
  if (!primary && primaryRef?.source === "so_attachment") {
    primary = pickDefaultPrimary(list, item?.itemImage);
  }
  if (!primary) primary = pickDefaultPrimary(list, item?.itemImage);
  const attachments = list.map((a) => ({
    ...a,
    isPrimary: primary ? a.key === primary.key : false,
  }));

  return {
    attachments,
    primaryKey: primary?.key ?? null,
    primaryRef: primary
      ? {
          source: primary.source,
          id: primary.id,
          path: primary.path,
        }
      : null,
    salesOrderItemId,
    catalogItemId,
  };
}

export async function setPrimaryAttachmentForSalesOrderItem(
  salesOrderItemId: number,
  ref: PrimaryAttachmentRef
): Promise<SalesOrderItem> {
  if (ref.source === "so_attachment") {
    throw new Error("SO_ATTACHMENT_NOT_ALLOWED");
  }
  if (ref.source === "dimensional_report") {
    throw new Error("DIMENSIONAL_REPORT_NOT_PRIMARY");
  }
  const repo = AppDataSource.getRepository(SalesOrderItem);
  const soi = await repo.findOne({ where: { id: salesOrderItemId } });
  if (!soi) throw new Error("SOI_NOT_FOUND");
  (soi as any).primaryAttachmentRef = {
    source: ref.source,
    ...(ref.id != null ? { id: Number(ref.id) } : {}),
    ...(ref.path ? { path: normalizePath(ref.path) } : {}),
  };
  return repo.save(soi);
}
