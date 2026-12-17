import fs from "fs";
import path from "path";
import { AppDataSource } from "../../config/data-source";
import { Item } from "../../entity/Item";
import { JobDimensionalPlanRow } from "../../entity/JobDimensionalPlanRow";
import { JobDimensionalPlanVersion } from "../../entity/JobDimensionalPlanVersion";
import { SalesOrderItemJob } from "../../entity/SalesOrderItemJob";
import { renderPdfFooterTemplate, renderPdfHeaderTemplate } from "../../pdf/siPdfChrome";
import { siPdfReportPageMargins } from "../../pdf/siPdfPageMargins";
import { registerPdfBrowserShutdownHooks, withPdfPage } from "../../pdf/pdfBrowserPool";
import { dedupeAttachments, parseAttachments } from "../../utils/attachmentParse";
import { ensureUploadsRoot, getUploadsRoot, resolveUploadOnDisk } from "../../utils/uploadsPath";
import { DimensionalInspectionError } from "./dimensionalInspectionErrors";
import { mapRowForReport } from "./dimensionalReportPdfFormat";
import { buildDimensionalInspectionReportHtml } from "./dimensionalReportPdfHtml";
import type { DimensionalReportHeaderModel, DimensionalReportSheetModel } from "./dimensionalReportPdfTypes";
import { buildDimensionalReportDisplayFilename } from "./dimensionalReportNaming";

registerPdfBrowserShutdownHooks();

export const DIMENSIONAL_REPORT_DOC_CODE = "QC-043";
export const DIMENSIONAL_REPORT_FORM_LABEL = "SI-QC-043";

const ROWS_PER_PAGE = 18;
const SERIAL_COLS_PORTRAIT = 6;
const SERIAL_COLS_LANDSCAPE = 10;
const MAX_SERIAL_COLUMNS = 200;

function todayLondon(): string {
  return new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function formatLondonDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function strField(v: unknown, fallback = "—"): string {
  if (v == null) return fallback;
  const s = String(v).trim();
  return s || fallback;
}

export function buildReportSheets(
  header: DimensionalReportHeaderModel,
  rows: JobDimensionalPlanRow[],
  serialCount: number,
  units: string | null
): DimensionalReportSheetModel[] {
  const reportRows = [...rows]
    .sort((a, b) => a.sortIndex - b.sortIndex)
    .map((r) => mapRowForReport(r, units));

  const qty = Math.max(1, Math.min(serialCount, MAX_SERIAL_COLUMNS));
  const useLandscape = qty > SERIAL_COLS_PORTRAIT;
  const serialChunk = useLandscape ? SERIAL_COLS_LANDSCAPE : SERIAL_COLS_PORTRAIT;

  const sheets: DimensionalReportSheetModel[] = [];
  const rowChunks: typeof reportRows[] = [];
  for (let i = 0; i < reportRows.length; i += ROWS_PER_PAGE) {
    rowChunks.push(reportRows.slice(i, i + ROWS_PER_PAGE));
  }
  if (!rowChunks.length) rowChunks.push([]);

  let sheetIndex = 0;
  for (let sFrom = 1; sFrom <= qty; sFrom += serialChunk) {
    const sTo = Math.min(qty, sFrom + serialChunk - 1);
    for (const rowChunk of rowChunks) {
      const isFirstSheet = sheetIndex === 0;
      sheets.push({
        header,
        rows: rowChunk,
        serialColFrom: sFrom,
        serialColTo: sTo,
        showFullHeader: isFirstSheet,
        sheetNote:
          qty > serialChunk
            ? `Serial columns ${sFrom}–${sTo} of ${qty} (hand-enter measured values per unit).`
            : `Serial columns 1–${qty} (blank cells for hand entry).`,
      });
      sheetIndex += 1;
    }
  }

  return sheets;
}

export function reportUsesLandscape(serialCount: number): boolean {
  return Math.max(1, serialCount) > SERIAL_COLS_PORTRAIT;
}

async function loadJobForReport(jobId: number): Promise<SalesOrderItemJob> {
  const job = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
    where: { id: jobId },
    relations: ["item", "item.salesOrder", "item.salesOrder.customer"],
  });
  if (!job) throw new DimensionalInspectionError("Job not found", 404, "JOB_NOT_FOUND");
  return job;
}

async function loadFinalVersion(
  jobId: number,
  versionId: number
): Promise<JobDimensionalPlanVersion> {
  const version = await AppDataSource.getRepository(JobDimensionalPlanVersion).findOne({
    where: { id: versionId },
    relations: ["plan", "rows"],
  });
  if (!version?.plan) throw new DimensionalInspectionError("Plan version not found", 404);
  if (version.plan.salesOrderItemJobId !== jobId) {
    throw new DimensionalInspectionError("Plan version not found", 404);
  }
  if (version.status !== "final") {
    throw new DimensionalInspectionError(
      "Dimensional inspection report PDF is only available for finalized versions",
      409,
      "VERSION_DRAFT"
    );
  }
  return version;
}

export async function buildDimensionalReportModel(
  jobId: number,
  versionId: number
): Promise<{ header: DimensionalReportHeaderModel; version: JobDimensionalPlanVersion; serialCount: number }> {
  const [job, version] = await Promise.all([loadJobForReport(jobId), loadFinalVersion(jobId, versionId)]);

  const item = job.item;
  const so = item?.salesOrder;
  const customer =
    so?.customer_name ||
    so?.customer?.customerName ||
    strField(so?.customer?.company, "—");

  let catalogItem: Item | null = null;
  const catalogItemId = item?.itemId ?? null;
  if (catalogItemId) {
    catalogItem = await AppDataSource.getRepository(Item).findOne({ where: { id: catalogItemId } });
  }

  const extracted =
    version.headerSnapshotJson &&
    typeof version.headerSnapshotJson === "object" &&
    (version.headerSnapshotJson as Record<string, unknown>).extractedHeader &&
    typeof (version.headerSnapshotJson as Record<string, unknown>).extractedHeader === "object"
      ? ((version.headerSnapshotJson as Record<string, unknown>).extractedHeader as Record<string, unknown>)
      : {};

  // Part Number = catalog part name (not itemId / IT#…). Part Description = item description.
  const partNumber =
    strField(catalogItem?.itemName, "") ||
    strField(item?.itemTitle, "—");

  const partDescription =
    catalogItem?.description == null
      ? ""
      : String(catalogItem.description).trim();

  const qty = Math.max(1, Math.round(Number(item?.quantity) || 1));

  const header: DimensionalReportHeaderModel = {
    formCode: DIMENSIONAL_REPORT_FORM_LABEL,
    reportRef: `KNL${String(job.job_number || jobId).replace(/\D/g, "").slice(-6) || jobId}`,
    customer,
    partNumber,
    partDescription,
    jobNumber: strField(job.job_number, String(jobId)),
    salesOrderNumber: strField(so?.sales_order_number, "—"),
    drawingNumber: strField(extracted.drawingNo, "—"),
    drawingRevision: strField(extracted.revision, "—"),
    quantity: qty,
    units: strField(version.units, "—"),
    material: strField(extracted.material, "—"),
    hardness: strField(extracted.hardness, "—"),
    inspectionDate: formatLondonDate(version.finalizedAt ?? version.pdfGeneratedAt),
  };

  return { header, version, serialCount: qty };
}

function relativePdfPath(jobId: number, versionNo: number): string {
  return `/uploads/dimensional-inspection/job-${jobId}/SI-QC-043-v${versionNo}.pdf`;
}

function absolutePdfPath(relative: string): string {
  const resolved = resolveUploadOnDisk(relative);
  if (resolved) return resolved;
  const root = getUploadsRoot();
  return path.join(root, relative.replace(/^\/uploads\/?/, ""));
}

export async function renderDimensionalReportPdfBuffer(
  jobId: number,
  versionId: number
): Promise<Buffer> {
  const { header, version, serialCount } = await buildDimensionalReportModel(jobId, versionId);
  const rows = version.rows || [];
  const sheets = buildReportSheets(header, rows, serialCount, version.units);
  const html = buildDimensionalInspectionReportHtml(sheets, version.versionNo);
  const landscape = reportUsesLandscape(serialCount);
  const issuedDate = header.inspectionDate !== "—" ? header.inspectionDate : todayLondon();

  return withPdfPage(async (page) => {
    await page.setViewport({
      width: landscape ? 1400 : 1100,
      height: landscape ? 900 : 1200,
    });
    await page.setContent(html, { waitUntil: "load", timeout: 60_000 });
    const pdf = await page.pdf({
      format: "A4",
      landscape,
      scale: 0.92,
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: renderPdfHeaderTemplate(DIMENSIONAL_REPORT_DOC_CODE, version.versionNo),
      footerTemplate: renderPdfFooterTemplate(issuedDate, version.versionNo),
      margin: siPdfReportPageMargins,
    });
    return Buffer.from(pdf);
  });
}

/**
 * Bump when inspection-report header/body mapping changes so on-disk finals
 * are regenerated on next download instead of serving a stale cached PDF.
 */
export const DIMENSIONAL_REPORT_RENDER_REV = 3;

function reportRenderRevOf(version: JobDimensionalPlanVersion): number {
  const snap =
    version.headerSnapshotJson && typeof version.headerSnapshotJson === "object"
      ? (version.headerSnapshotJson as Record<string, unknown>)
      : {};
  const n = Number(snap.reportRenderRev);
  return Number.isFinite(n) ? n : 0;
}

async function writeCachedPdf(
  version: JobDimensionalPlanVersion,
  jobId: number,
  buffer: Buffer
): Promise<string> {
  const rel = relativePdfPath(jobId, version.versionNo);
  const abs = absolutePdfPath(rel);
  await fs.promises.mkdir(path.dirname(abs), { recursive: true });
  await fs.promises.writeFile(abs, buffer);
  version.pdfPath = rel;
  version.pdfGeneratedAt = new Date();
  const prev =
    version.headerSnapshotJson && typeof version.headerSnapshotJson === "object"
      ? { ...(version.headerSnapshotJson as Record<string, unknown>) }
      : {};
  prev.reportRenderRev = DIMENSIONAL_REPORT_RENDER_REV;
  version.headerSnapshotJson = prev;
  await AppDataSource.getRepository(JobDimensionalPlanVersion).save(version);
  return rel;
}

export async function ensureDimensionalReportPdf(jobId: number, versionId: number): Promise<{
  relativePath: string;
  absolutePath: string;
  buffer: Buffer;
  cached: boolean;
}> {
  const version = await loadFinalVersion(jobId, versionId);
  const cacheFresh = reportRenderRevOf(version) >= DIMENSIONAL_REPORT_RENDER_REV;
  if (cacheFresh && version.pdfPath?.trim()) {
    const abs = absolutePdfPath(version.pdfPath);
    if (fs.existsSync(abs)) {
      const buffer = await fs.promises.readFile(abs);
      return { relativePath: version.pdfPath, absolutePath: abs, buffer, cached: true };
    }
  }

  const buffer = await renderDimensionalReportPdfBuffer(jobId, versionId);
  const versionFresh = await loadFinalVersion(jobId, versionId);
  const rel = await writeCachedPdf(versionFresh, jobId, buffer);
  return { relativePath: rel, absolutePath: absolutePdfPath(rel), buffer, cached: false };
}

export async function attachDimensionalReportToItem(jobId: number, versionId: number): Promise<{
  relativePath: string;
  itemId: number;
  attachments: string[];
}> {
  const { relativePath } = await ensureDimensionalReportPdf(jobId, versionId);
  const job = await loadJobForReport(jobId);
  const itemId = job.item?.itemId;
  if (!itemId) {
    throw new DimensionalInspectionError(
      "Job has no catalog item — link an item before saving the report to attachments",
      400,
      "NO_CATALOG_ITEM"
    );
  }

  const itemRepo = AppDataSource.getRepository(Item);
  const item = await itemRepo.findOne({ where: { id: itemId } });
  if (!item) throw new DimensionalInspectionError("Catalog item not found", 404, "ITEM_NOT_FOUND");

  const current = parseAttachments(item.attachments);
  const next = dedupeAttachments([...current, relativePath]);
  item.attachments = next;
  await itemRepo.save(item);

  return { relativePath, itemId, attachments: next };
}

export async function suggestedDimensionalReportFilenameForVersion(
  jobId: number,
  versionId: number
): Promise<string> {
  const [job, version] = await Promise.all([loadJobForReport(jobId), loadFinalVersion(jobId, versionId)]);
  let itemCode = "";
  const catalogItemId = job.item?.itemId ?? null;
  if (catalogItemId) {
    const catalogItem = await AppDataSource.getRepository(Item).findOne({ where: { id: catalogItemId } });
    itemCode =
      catalogItem?.itemName?.trim() ||
      catalogItem?.itemId?.trim() ||
      "";
  }
  if (!itemCode) itemCode = job.item?.itemTitle?.trim() || "Item";
  return buildDimensionalReportDisplayFilename({
    jobNumber: String(job.job_number || jobId),
    itemCode,
    versionNo: version.versionNo,
    finalizedAt: version.finalizedAt,
    pdfGeneratedAt: version.pdfGeneratedAt,
  });
}

export function assertUploadsRootReady(): void {
  ensureUploadsRoot();
}
