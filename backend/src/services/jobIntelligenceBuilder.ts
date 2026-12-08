import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { Quotation } from "../entity/Quotation";
import { QuotationItem } from "../entity/QuotationItem";
import { Routing } from "../entity/Routing";
import { Item } from "../entity/Item";
import { ItemCadModel } from "../entity/ItemCadModel";
import { SalesOrderItemAttachment } from "../entity/SalesOrderItemAttachment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobComponentAvailabilityService } from "./jobComponentAvailabilityService";
import { normalizeJobStatusKey } from "./jobsAiSummary";
import {
  findOverdueJobs,
  isCustomerBreakdownQuestion,
  parseJobReference,
} from "./jobContextBuilder";
import { formatJobsCsvDownloadReply } from "./jobsCsvExport";

const LABOR_RATE_PER_MINUTE = 0.5;

export interface JobIntelligenceProfile {
  jobId: number;
  jobNumber: string | null;
  partName: string;
  customerName: string;
  status: string;
  dueDate: string | null;
  priority: string | null;
  salesOrderNumber: string | null;
  orderedQty: number;
  producedQty: number;
  remainingQty: number;
  revenue: number | null;
  estimatedCost: number | null;
  margin: number | null;
  catalogItemId: number | null;
  salesOrderId: number | null;
  salesOrderItemId: number | null;
  resourcesAllocated: boolean;
  isFullySubcontracted: boolean;
  vendorName: string | null;
  linkedVendorName: string | null;
  attachedPdfs: Array<{
    id: number;
    fileName: string;
    fileType: string | null;
    filePath: string | null;
    downloadUrl: string;
  }>;
  cadModels: Array<{
    id: number;
    fileName: string;
    itemId: number;
    downloadUrl: string;
    viewUrl: string;
  }>;
  quotations: Array<{ id: number; number: string; amount: number | null; date: string | null }>;
  purchaseOrders: Array<{
    id: number;
    poNumber: string;
    supplier: string;
    status: string;
    receivingStatus: string | null;
  }>;
  assignedMachines: Array<{
    machineName: string;
    schedulingStatus: string;
    operationName: string;
    sequenceOrder: number;
  }>;
  bom: Array<{ itemName: string; quantity: number; unit: string }>;
  routingOperations: Array<{
    operationName: string;
    sequence: number;
    machineType: string | null;
    status: string | null;
  }>;
}

function formatDueDateShort(value: string | null): string {
  if (!value) return "—";
  const parts = value.split("-");
  if (parts.length !== 3) return value;
  return `${parts[2]}/${parts[1]}`;
}

function formatStatusLabel(status: string): string {
  return status
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function extractOperationName(jobNotes: string | null): string {
  if (!jobNotes) return "Unknown Operation";
  const match = jobNotes.match(/Operation:\s*(.+?)\s*\(/);
  return match ? match[1].trim() : "Unknown Operation";
}

function extractSequence(jobNotes: string | null): number {
  if (!jobNotes) return 0;
  const match = jobNotes.match(/Sequence:\s*(\d+)/);
  return match ? parseInt(match[1], 10) : 0;
}

export type IntelligenceTopic =
  | "profile"
  | "pdfs"
  | "images"
  | "attachments"
  | "quotations"
  | "purchase_orders"
  | "machines"
  | "bom"
  | "routing"
  | "produced"
  | "revenue"
  | "margin"
  | "status"
  | "resources"
  | "fully_subcontracted"
  | "vendor_status"
  | "cad_models"
  | "subcontracted_list"
  | "csv_export";

export type GlobalJobQuestionTopic = "subcontracted_list" | "csv_export";

export function detectGlobalJobQuestion(message: string): GlobalJobQuestionTopic | null {
  const topic = detectIntelligenceTopic(message);
  if (topic === "subcontracted_list" || topic === "csv_export") return topic;
  return null;
}

function mdLink(label: string, url: string): string {
  return `[${label}](${url})`;
}

function itemDetailUrl(itemId: number): string {
  return `/dashboard/index.html?view=item-detail&id=${itemId}`;
}

function jobDetailUrl(jobId: number): string {
  return `/dashboard/index.html?view=edit-job&id=${jobId}`;
}

export function isContextualJobReference(message: string): boolean {
  const q = message.toLowerCase();
  return (
    /\b(this|the|current)\s+job\b/.test(q) ||
    /\bfor\s+(this|it)\b/.test(q) ||
    /\battached\b/.test(q) ||
    /\bon\s+this\s+job\b/.test(q)
  );
}

export function isLikelyJobFollowUp(message: string): boolean {
  if (parseJobReference(message)) return false;
  const q = message.toLowerCase().trim();
  return (
    /^(any|do we have|are there|show|what about|how about|and |yes,?\s)/.test(q) ||
    isContextualJobReference(message)
  );
}

export function shouldUsePageJobContext(message: string): boolean {
  if (parseJobReference(message)) return false;
  const q = message.toLowerCase();
  if (/(how many|total|all|list).*(jobs?)/.test(q) && !/\bthis\s+job\b/.test(q)) return false;
  return (
    isJobFollowUpQuestion(message) ||
    isContextualJobReference(message) ||
    isLikelyJobFollowUp(message)
  );
}

export function isJobFollowUpQuestion(message: string): boolean {
  if (parseJobReference(message)) return false;
  return (
    detectIntelligenceTopic(message) != null ||
    isContextualJobReference(message) ||
    isLikelyJobFollowUp(message)
  );
}

function isPdfFile(a: { fileName: string; fileType: string | null }): boolean {
  const t = (a.fileType || "").toLowerCase();
  const f = a.fileName.toLowerCase();
  return t.includes("pdf") || f.endsWith(".pdf");
}

function isImageFile(a: { fileName: string; fileType: string | null }): boolean {
  const t = (a.fileType || "").toLowerCase();
  const f = a.fileName.toLowerCase();
  return (
    t.includes("image") ||
    /\.(jpe?g|png|gif|webp|bmp|svg|heic|tiff?)$/.test(f)
  );
}

function jobIntro(p: JobIntelligenceProfile): string {
  return `For Job #${p.jobId} (${p.partName})`;
}

export function detectIntelligenceTopic(message: string): IntelligenceTopic | null {
  const q = message.toLowerCase().trim();

  if (
    /(download|export|get).*(csv).*(jobs?)/.test(q) ||
    /csv.*(all\s+)?jobs?/.test(q) ||
    /jobs?.*csv/.test(q)
  ) {
    return "csv_export";
  }
  if (/(which|what)\s+vendor/.test(q) && /subcontract/.test(q)) return "vendor_status";
  if (/(3d\s*model|cad\s*model|\bcad\b|\bstep\b|\bstp\b)/.test(q)) return "cad_models";
  if (
    (/(fully\s*subcontract|is.*fully.*subcontract)/.test(q) ||
      (/subcontract/.test(q) && /(yes|no|answer)\b/.test(q))) &&
    parseJobReference(message)
  ) {
    return "fully_subcontracted";
  }
  if (
    (/(list|show me|find|give me|can\s+(u|you)\s+list|any)\s+.*sub\s*-?\s*contract/.test(q) ||
      /sub\s*-?\s*contracted?\s+jobs?/.test(q)) &&
    !parseJobReference(message) &&
    !isContextualJobReference(message) &&
    !/(which|what)\s+vendor/.test(q) &&
    !isCustomerBreakdownQuestion(message)
  ) {
    return "subcontracted_list";
  }
  if (/subcontract/.test(q) && parseJobReference(message)) return "fully_subcontracted";
  if (
    /resources?\s*(assigned|allocated)/.test(q) ||
    /assigned\s+(the\s+)?resources?/.test(q) ||
    /have\s+we\s+assigned/.test(q)
  ) {
    return "resources";
  }
  if (/\b(images?|photos?|pictures?)\b/.test(q)) return "images";
  if (/\bpdf/.test(q)) return "pdfs";
  if (/(attachment|attach|file|document|drawing)/.test(q)) return "attachments";
  if (/quotation/.test(q)) return "quotations";
  if (/(purchase order|\bpos?\b)/.test(q)) return "purchase_orders";
  if (/machine/.test(q)) return "machines";
  if (/\bbom\b|bill of materials/.test(q)) return "bom";
  if (/routing/.test(q)) return "routing";
  if (/how many\s+operations?/.test(q) || (/operation/.test(q) && !/subcontract/.test(q))) {
    return "routing";
  }
  if (
    /(how many|number of).*(units?|produced|completed)/.test(q) ||
    /units?\s+produced/.test(q) ||
    /how many completed/.test(q)
  ) {
    return "produced";
  }
  if (/margin/.test(q)) return "margin";
  if (/revenue|estimated cost|total cost/.test(q)) return "revenue";
  if (/status/.test(q) && !/job overview|total jobs/.test(q)) return "status";
  if (
    /(show\s+(me\s+)?|tell me about|overview of|job profile|full details).*(job)/.test(q) ||
    /^job\s*#?\d+$/i.test(message.trim())
  ) {
    return "profile";
  }
  return null;
}

export function extractJobIdFromConversation(
  message: string,
  history: Array<{ role: string; content: string }>
): number | null {
  const ref = parseJobReference(message);
  if (ref) {
    const id = parseInt(ref, 10);
    if (!isNaN(id) && String(id) === ref.replace(/\.\d+$/, "")) return id;
  }

  const sources = [...history].reverse();
  for (const entry of sources) {
    const content = entry.content || "";
    const patterns = [/Job\s+#(\d+)/i, /job\s*#?(\d+)/i, /for Job #(\d+)/i];
    for (const p of patterns) {
      const m = content.match(p);
      if (m?.[1]) return parseInt(m[1], 10);
    }
  }
  return null;
}

export function jobClarificationReply(): string {
  return "I'm not sure which job you're referring to. Could you tell me the job number? For example: Job #52.";
}

export async function buildJobIntelligenceProfile(jobId: number): Promise<JobIntelligenceProfile | null> {
  if (!AppDataSource.isInitialized) return null;

  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const job = await jobRepo
    .createQueryBuilder("job")
    .leftJoinAndSelect("job.item", "item")
    .leftJoinAndSelect("item.salesOrder", "order")
    .leftJoinAndSelect("order.customer", "customer")
    .leftJoinAndSelect("order.quotation", "quotation")
    .leftJoinAndSelect("job.vendor", "vendor")
    .where("job.id = :jobId", { jobId })
    .getOne();

  if (!job) return null;

  const order = job.item?.salesOrder;
  const soId = order?.id;
  const soItemId = job.item?.id;
  const catalogItemId = job.item?.itemId ?? null;

  const attachedPdfs: JobIntelligenceProfile["attachedPdfs"] = [];
  const seenFiles = new Set<string>();

  const attachmentServeUrl = (baseUrl: string, fileName: string, fileType: string | null) => {
    const lower = fileName.toLowerCase();
    const isPdf = (fileType || "").toLowerCase().includes("pdf") || lower.endsWith(".pdf");
    const param = isPdf ? "download=1" : "inline=1";
    const join = baseUrl.includes("?") ? "&" : "?";
    return `${baseUrl}${join}${param}`;
  };

  const pushAttachment = (
    id: number,
    fileName: string,
    fileType: string | null,
    filePath: string | null,
    downloadUrl: string
  ) => {
    const key = fileName.toLowerCase();
    if (seenFiles.has(key)) return;
    seenFiles.add(key);
    attachedPdfs.push({ id, fileName, fileType, filePath, downloadUrl });
  };

  if (soId && soItemId) {
    const attRepo = AppDataSource.getRepository(SalesOrderItemAttachment);
    const attachments = await attRepo.find({
      where: { salesOrder: { id: soId }, item: { id: soItemId } },
      select: ["id", "fileName", "fileType", "filePath"],
    });
    for (const a of attachments) {
      pushAttachment(
        a.id,
        a.fileName,
        a.fileType ?? null,
        a.filePath ?? null,
        attachmentServeUrl(
          `/api/sales-orders/${soId}/items/${soItemId}/attachments/${a.id}/raw`,
          a.fileName,
          a.fileType ?? null
        )
      );
    }
  }

  if (catalogItemId) {
    const catalogItem = await AppDataSource.getRepository(Item).findOne({
      where: { id: catalogItemId },
      select: ["id", "attachments"],
    });
    const paths = catalogItem?.attachments;
    if (Array.isArray(paths)) {
      paths.forEach((filePath, index) => {
        if (!filePath || typeof filePath !== "string") return;
        const fileName = filePath.split("/").pop() || `Attachment ${index + 1}`;
        const lower = fileName.toLowerCase();
        let fileType: string | null = null;
        if (lower.endsWith(".pdf")) fileType = "application/pdf";
        else if (/\.(jpe?g|png|gif|webp|bmp|svg|heic|tiff?)$/.test(lower)) fileType = "image/jpeg";
        pushAttachment(
          -(index + 1),
          fileName,
          fileType,
          filePath,
          attachmentServeUrl(
            `/api/items/${catalogItemId}/attachments/raw?path=${encodeURIComponent(filePath)}`,
            fileName,
            fileType
          )
        );
      });
    }
  }

  let linkedVendorName: string | null = job.vendor?.vendorName ?? null;
  if (job.is_fully_subcontracted && !linkedVendorName) {
    const linkedPos = await AppDataSource.getRepository(PurchaseOrder).find({
      where: { salesOrderItemJobId: jobId },
      relations: ["vendor"],
      order: { id: "DESC" },
      take: 1,
    });
    linkedVendorName = linkedPos[0]?.vendor?.vendorName ?? null;
  }

  const cadModels: JobIntelligenceProfile["cadModels"] = [];
  if (catalogItemId) {
    const models = await AppDataSource.getRepository(ItemCadModel).find({
      where: { itemId: catalogItemId },
      order: { uploadedAt: "DESC" },
    });
    for (const m of models) {
      cadModels.push({
        id: m.id,
        fileName: m.fileName,
        itemId: catalogItemId,
        downloadUrl: `/api/items/${catalogItemId}/cad-models/${m.id}/raw`,
        viewUrl: itemDetailUrl(catalogItemId),
      });
    }
  }

  const quotations: JobIntelligenceProfile["quotations"] = [];
  if (order?.quotation) {
    const q = order.quotation;
    quotations.push({
      id: q.id,
      number: q.quotation_number,
      amount: q.subtotal != null ? Number(q.subtotal) : null,
      date: q.quoted_date ?? null,
    });
  } else if (job.item?.quotation_item_id) {
    const qi = await AppDataSource.getRepository(QuotationItem).findOne({
      where: { id: job.item.quotation_item_id },
      relations: ["quotation"],
    });
    if (qi?.quotation) {
      quotations.push({
        id: qi.quotation.id,
        number: qi.quotation.quotation_number,
        amount: qi.total != null ? Number(qi.total) : null,
        date: qi.quotation.quoted_date ?? null,
      });
    }
  } else if (order?.quotation_id) {
    const q = await AppDataSource.getRepository(Quotation).findOne({
      where: { id: order.quotation_id },
    });
    if (q) {
      quotations.push({
        id: q.id,
        number: q.quotation_number,
        amount: q.subtotal != null ? Number(q.subtotal) : null,
        date: q.quoted_date ?? null,
      });
    }
  }

  const poRepo = AppDataSource.getRepository(PurchaseOrder);
  let poRows = await poRepo.find({
    where: { salesOrderItemJobId: jobId },
    relations: ["vendor"],
    order: { id: "DESC" },
  });
  if (!poRows.length && soId) {
    poRows = await poRepo.find({
      where: { salesOrderId: soId },
      relations: ["vendor"],
      order: { id: "DESC" },
    });
  }
  const purchaseOrders = poRows.map((p) => ({
    id: p.id,
    poNumber: p.poNumber,
    supplier: p.vendor?.vendorName ?? "Unknown",
    status: p.status,
    receivingStatus: p.receivingStatus,
  }));

  const bom: JobIntelligenceProfile["bom"] = [];
  try {
    const availability = await JobComponentAvailabilityService.checkComponentAvailability(jobId);
    for (const c of availability.components) {
      bom.push({
        itemName: c.componentItemName,
        quantity: c.requiredQuantity,
        unit: c.unitOfMeasure || "ea",
      });
    }
  } catch {
    /* no BOM */
  }

  const routingOperations: JobIntelligenceProfile["routingOperations"] = [];
  const assignedMachines: JobIntelligenceProfile["assignedMachines"] = [];

  let operationJobs: SalesOrderItemJob[] = [];
  if (soItemId) {
    const allJobsForItem = await jobRepo.find({
      where: { item: { id: soItemId } },
      order: { created_at: "ASC" },
    });
    operationJobs = allJobsForItem.filter(
      (op) => op.id !== job.id && op.job_type === "Scheduling" && op.job_notes?.includes("Operation:")
    );
  }

  if (catalogItemId) {
    const routingRepo = AppDataSource.getRepository(Routing);
    const routingRows = await routingRepo.find({
      where: { itemId: catalogItemId },
      order: { operationSequence: "ASC" },
    });
    const statusByOpJobId = new Map<number, string>();
    if (operationJobs.length) {
      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
      const assignments = await assignmentRepo.find({
        where: { job: { id: In(operationJobs.map((o) => o.id)) } },
        relations: ["machine", "job"],
      });
      for (const a of assignments) {
        if (!a.job?.id) continue;
        const opName = extractOperationName(a.job.job_notes);
        assignedMachines.push({
          machineName: a.machine?.name || a.machine?.code || "Unknown",
          schedulingStatus: a.schedulingStatus,
          operationName: opName,
          sequenceOrder: a.sequenceOrder ?? extractSequence(a.job.job_notes),
        });
        statusByOpJobId.set(a.job.id, a.schedulingStatus);
      }
    }

    for (const r of routingRows) {
      const matchingOp = operationJobs.find(
        (op) => extractOperationName(op.job_notes) === r.operationName
      );
      routingOperations.push({
        operationName: r.operationName,
        sequence: r.operationSequence,
        machineType: r.machineType,
        status: matchingOp
          ? statusByOpJobId.get(matchingOp.id) || normalizeJobStatusKey(matchingOp.status)
          : null,
      });
    }
  }

  const itemPrice = Number(job.item?.price ?? 0);
  const itemQty = Number(job.item?.quantity ?? job.ordered_qty ?? 0);
  const revenue = itemPrice * itemQty;
  const materialActual = Number(job.material_cost_actual ?? 0);
  const laborActual = Number(job.labor_cost_actual ?? 0);
  let estimatedCost = materialActual + laborActual;
  if (!estimatedCost && operationJobs.length) {
    estimatedCost = operationJobs.reduce((sum, op) => {
      const setup = Number(op.estimated_setup_time_minutes ?? 0);
      const runtime = Number(op.estimated_runtime_minutes ?? 0);
      return sum + (setup + runtime) * LABOR_RATE_PER_MINUTE;
    }, 0);
    if (!estimatedCost && revenue) estimatedCost = revenue * 0.6;
  }

  const orderedQty = job.ordered_qty ?? 0;
  const producedQty = job.produced_qty ?? 0;

  return {
    jobId: job.id,
    jobNumber: job.job_number,
    partName: job.item?.itemTitle ?? "Unknown Part",
    customerName: order?.customer_name ?? order?.customer?.customerName ?? "Unknown Customer",
    status: normalizeJobStatusKey(job.status),
    dueDate: job.due_date || job.item?.production_due_date || null,
    priority: job.priority,
    salesOrderNumber: order?.sales_order_number ?? null,
    orderedQty,
    producedQty,
    remainingQty: Math.max(0, orderedQty - producedQty),
    revenue: revenue || null,
    estimatedCost: estimatedCost || null,
    margin: revenue ? revenue - estimatedCost : null,
    catalogItemId,
    salesOrderId: soId ?? null,
    salesOrderItemId: soItemId ?? null,
    resourcesAllocated: !!job.resourcesAllocated,
    isFullySubcontracted: !!job.is_fully_subcontracted,
    vendorName: job.vendor?.vendorName ?? linkedVendorName,
    linkedVendorName,
    attachedPdfs,
    cadModels,
    quotations,
    purchaseOrders,
    assignedMachines,
    bom,
    routingOperations,
  };
}

export function formatJobProfileSummary(p: JobIntelligenceProfile): string {
  const label = `Job #${p.jobId}`;
  const due = formatDueDateShort(p.dueDate);
  const lines = [
    `${label} — ${p.partName} — ${p.customerName} — Due ${due} — ${formatStatusLabel(p.status)}`,
    `Production: ${p.producedQty} of ${p.orderedQty} ordered (${p.remainingQty} remaining)`,
  ];
  if (p.revenue != null) {
    lines.push(
      `Revenue: £${p.revenue.toFixed(2)} — Cost: £${(p.estimatedCost ?? 0).toFixed(2)} — Margin: £${(p.margin ?? 0).toFixed(2)}`
    );
  }
  const extras: string[] = [];
  const pdfs = p.attachedPdfs.filter(isPdfFile);
  const images = p.attachedPdfs.filter(isImageFile);
  if (pdfs.length) extras.push(`${pdfs.length} PDF(s)`);
  if (images.length) extras.push(`${images.length} image(s)`);
  if (p.quotations.length) extras.push(`${p.quotations.length} quotation(s)`);
  if (p.purchaseOrders.length) extras.push(`${p.purchaseOrders.length} PO(s)`);
  if (p.bom.length) extras.push(`BOM: ${p.bom.length} items`);
  if (p.routingOperations.length) extras.push(`${p.routingOperations.length} operations`);
  if (extras.length) lines.push(`I've also found: ${extras.join(", ")}.`);
  return lines.join("\n");
}

function formatAttachmentAnswer(
  profile: JobIntelligenceProfile,
  topic: "pdfs" | "images" | "attachments"
): string {
  const intro = jobIntro(profile);
  const all = profile.attachedPdfs;
  const pdfs = all.filter(isPdfFile);
  const images = all.filter(isImageFile);

  const linkLine = (a: JobIntelligenceProfile["attachedPdfs"][number]) =>
    `• ${mdLink(a.fileName, a.downloadUrl)}`;

  if (topic === "pdfs") {
    if (!pdfs.length) {
      if (images.length) {
        const names = images.map((a) => mdLink(a.fileName, a.downloadUrl)).join(", ");
        return `${intro}, I've checked the attachments — there are no PDFs, but I found ${images.length} image${images.length === 1 ? "" : "s"}: ${names}.`;
      }
      return `${intro}, I've checked the attachments and there are no PDFs linked to this job.`;
    }
    const list = pdfs.map(linkLine).join("\n");
    return `${intro}, yes — ${pdfs.length} PDF${pdfs.length === 1 ? "" : "s"} attached (click to download):\n${list}`;
  }

  if (topic === "images") {
    if (!images.length) {
      if (pdfs.length) {
        return `${intro}, I don't see any images, but there ${pdfs.length === 1 ? "is" : "are"} ${pdfs.length} PDF${pdfs.length === 1 ? "" : "s"} attached.`;
      }
      return `${intro}, I've checked and there are no images attached to this job.`;
    }
    const list = images.map(linkLine).join("\n");
    return `${intro}, yes — ${images.length} image${images.length === 1 ? "" : "s"} attached (click to open):\n${list}`;
  }

  if (!all.length) {
    return `${intro}, there are no files or attachments linked to this job.`;
  }
  const list = all.map(linkLine).join("\n");
  return `${intro}, I found ${all.length} attachment${all.length === 1 ? "" : "s"}:\n${list}`;
}

export async function findSubcontractedJobs(limit = 5): Promise<
  Array<{
    jobId: number;
    partName: string;
    customerName: string;
    vendorName: string | null;
    status: string;
    isFullySubcontracted: boolean;
  }>
> {
  if (!AppDataSource.isInitialized) return [];

  const rows = await AppDataSource.getRepository(SalesOrderItemJob)
    .createQueryBuilder("job")
    .leftJoinAndSelect("job.item", "item")
    .leftJoinAndSelect("item.salesOrder", "order")
    .leftJoinAndSelect("job.vendor", "vendor")
    .where("job.job_type = :type", { type: "Production" })
    .andWhere("(job.is_fully_subcontracted = 1 OR item.is_subcontracted = 1)")
    .orderBy("job.updated_at", "DESC")
    .take(limit)
    .getMany();

  return rows.map((job) => ({
    jobId: job.id,
    partName: job.item?.itemTitle ?? "Part",
    customerName: job.item?.salesOrder?.customer_name ?? "Unknown",
    vendorName: job.vendor?.vendorName ?? null,
    status: normalizeJobStatusKey(job.status),
    isFullySubcontracted: !!job.is_fully_subcontracted,
  }));
}

export async function answerSubcontractedListQuestion(message: string): Promise<string> {
  const q = message.toLowerCase();
  const limitMatch = q.match(/(\d+)\s+job/);
  const limit = limitMatch ? Math.min(parseInt(limitMatch[1], 10), 10) : 1;
  const rows = await findSubcontractedJobs(Math.max(limit, 1));

  if (!rows.length) {
    return "I couldn't find any subcontracted production jobs in the system right now.";
  }

  const picked = rows.slice(0, limit);
  const lines = picked.map((j) => {
    const vendor = j.vendorName ? ` — Vendor: ${j.vendorName}` : "";
    const flag = j.isFullySubcontracted ? "Fully subcontracted" : "Subcontracted line";
    return `• ${mdLink(`Job #${j.jobId}`, jobDetailUrl(j.jobId))} — ${j.partName} — ${j.customerName} — ${formatStatusLabel(j.status)}${vendor} (${flag})`;
  });

  return [
    `Yes, here ${picked.length === 1 ? "is" : "are"} ${picked.length} subcontracted job${picked.length === 1 ? "" : "s"}:`,
    ...lines,
  ].join("\n");
}

export function answerJobIntelligenceQuestion(message: string, profile: JobIntelligenceProfile): string | null {
  const topic = detectIntelligenceTopic(message);
  if (!topic || topic === "subcontracted_list" || topic === "csv_export") return null;

  const intro = jobIntro(profile);
  const q = message.toLowerCase();

  switch (topic) {
    case "profile":
      return formatJobProfileSummary(profile);

    case "resources": {
      const yesNo = profile.resourcesAllocated ? "Yes" : "No";
      const detail = profile.resourcesAllocated
        ? "Resources have been assigned to this job."
        : "Resources have not been assigned to this job yet.";
      return `${yesNo} — ${intro}, ${detail}`;
    }

    case "fully_subcontracted": {
      const yesNo = profile.isFullySubcontracted ? "Yes" : "No";
      const vendor = profile.vendorName || profile.linkedVendorName;
      const extra = profile.isFullySubcontracted && vendor ? ` The subcontractor is ${vendor}.` : "";
      return `${yesNo} — ${intro} is${profile.isFullySubcontracted ? "" : " not"} fully subcontracted.${extra}`;
    }

    case "vendor_status": {
      const vendor = profile.vendorName || profile.linkedVendorName;
      const due = formatDueDateShort(profile.dueDate);
      if (!profile.isFullySubcontracted && !vendor) {
        return `${intro} is not fully subcontracted, so there is no subcontract vendor. Current status: ${formatStatusLabel(profile.status)} (due ${due}).`;
      }
      return `${intro}, the subcontract vendor is ${vendor || "not recorded"}. Current status: ${formatStatusLabel(profile.status)} (due ${due}).`;
    }

    case "cad_models": {
      if (!profile.cadModels.length) {
        return `${intro}, I couldn't find any 3D/CAD models linked to this job's item.`;
      }
      const lines = profile.cadModels.map(
        (m) =>
          `• ${m.fileName} — ${mdLink("Download STEP", m.downloadUrl)} | ${mdLink("View on item", m.viewUrl)}`
      );
      return `${intro}, yes — ${profile.cadModels.length} 3D model${profile.cadModels.length === 1 ? "" : "s"} available:\n${lines.join("\n")}`;
    }

    case "pdfs":
      return formatAttachmentAnswer(profile, "pdfs");

    case "images":
      return formatAttachmentAnswer(profile, "images");

    case "attachments":
      return formatAttachmentAnswer(profile, "attachments");

    case "quotations":
      if (!profile.quotations.length) {
        return `${intro}, I couldn't find any quotations linked to this job.`;
      }
      const qList = profile.quotations
        .map((item) => {
          const amt = item.amount != null ? ` — £${item.amount.toFixed(2)}` : "";
          return `• ${item.number}${amt}`;
        })
        .join("\n");
      return `${intro}, yes — ${profile.quotations.length} quotation${profile.quotations.length === 1 ? "" : "s"} linked:\n${qList}`;

    case "purchase_orders":
      if (!profile.purchaseOrders.length) {
        return `${intro}, there are no purchase orders linked to this job.`;
      }
      const poList = profile.purchaseOrders
        .map(
          (po) =>
            `• ${po.poNumber} from ${po.supplier} — ${po.status}${po.receivingStatus ? ` (${po.receivingStatus})` : ""}`
        )
        .join("\n");
      return `${intro}, yes — ${profile.purchaseOrders.length} purchase order${profile.purchaseOrders.length === 1 ? "" : "s"}:\n${poList}`;

    case "machines":
      if (!profile.assignedMachines.length) {
        return `${intro}, no machines are currently assigned to this job.`;
      }
      const mList = profile.assignedMachines
        .map((m) => `• ${m.machineName} — ${m.operationName} (${m.schedulingStatus})`)
        .join("\n");
      return `${intro}, here are the assigned machines:\n${mList}`;

    case "bom":
      if (!profile.bom.length) {
        return `${intro}, there is no Bill of Materials set up for this job.`;
      }
      const bList = profile.bom.map((b) => `• ${b.itemName}: ${b.quantity} ${b.unit}`).join("\n");
      return `${intro}, the Bill of Materials has ${profile.bom.length} item${profile.bom.length === 1 ? "" : "s"}:\n${bList}`;

    case "routing": {
      const count = profile.routingOperations.length;
      if (!count) {
        return `${intro}, there are no routing operations defined for this job.`;
      }
      if (/how many\s+operations?/.test(q)) {
        return `Yes, Job #${profile.jobId} (${profile.partName}) has ${count} routing operation${count === 1 ? "" : "s"}.`;
      }
      const rList = profile.routingOperations
        .map(
          (r) =>
            `• ${r.sequence}. ${r.operationName}${r.machineType ? ` (${r.machineType})` : ""}${r.status ? ` — ${r.status}` : ""}`
        )
        .join("\n");
      return `${intro}, here ${count === 1 ? "is" : "are"} the ${count} routing operation${count === 1 ? "" : "s"}:\n${rList}`;
    }

    case "produced":
      return `${intro}, ${profile.producedQty} of ${profile.orderedQty} units have been produced — ${profile.remainingQty} still remaining.`;

    case "revenue":
      if (profile.revenue == null) return `${intro}, revenue data isn't available for this job.`;
      return `${intro}, the estimated revenue is £${profile.revenue.toFixed(2)}, cost is £${(profile.estimatedCost ?? 0).toFixed(2)}, and margin is £${(profile.margin ?? 0).toFixed(2)}.`;

    case "margin": {
      if (profile.margin == null) return `${intro}, margin data isn't available for this job.`;
      const pct = profile.revenue ? Math.round((profile.margin / profile.revenue) * 100) : 0;
      return `${intro}, the profit margin is £${profile.margin.toFixed(2)} (${pct}% of £${profile.revenue?.toFixed(2)} revenue).`;
    }

    case "status": {
      const due = formatDueDateShort(profile.dueDate);
      const pct =
        profile.orderedQty > 0 ? Math.round((profile.producedQty / profile.orderedQty) * 100) : 0;
      return `${intro}, the job is ${formatStatusLabel(profile.status)}, due ${due}, and ${pct}% complete.`;
    }

    default:
      return null;
  }
}

/** Compact snapshot for Ollama context (token-efficient). */
export function slimJobIntelligenceForOllama(p: JobIntelligenceProfile) {
  const pdfs = p.attachedPdfs.filter(isPdfFile);
  const images = p.attachedPdfs.filter(isImageFile);
  return {
    jobId: p.jobId,
    partName: p.partName,
    customerName: p.customerName,
    status: p.status,
    dueDate: p.dueDate,
    producedQty: p.producedQty,
    orderedQty: p.orderedQty,
    revenue: p.revenue,
    margin: p.margin,
    pdfCount: pdfs.length,
    pdfNames: pdfs.map((a) => a.fileName),
    imageCount: images.length,
    imageNames: images.map((a) => a.fileName),
    quotationCount: p.quotations.length,
    poCount: p.purchaseOrders.length,
    machineCount: p.assignedMachines.length,
    bomCount: p.bom.length,
    routingCount: p.routingOperations.length,
    resourcesAllocated: p.resourcesAllocated,
    isFullySubcontracted: p.isFullySubcontracted,
    vendorName: p.vendorName,
    cadModelCount: p.cadModels.length,
  };
}

export function answerGlobalJobQuestion(topic: GlobalJobQuestionTopic): string | null {
  if (topic === "csv_export") return formatJobsCsvDownloadReply();
  return null;
}

export function isStatusUpdateQuestion(message: string): boolean {
  const q = message.toLowerCase().trim();
  return /(what'?s new|any updates?|recent activity|status update|what changed|what'?s happening)/.test(q);
}

export async function buildStatusUpdateReply(): Promise<string> {
  if (!AppDataSource.isInitialized) {
    return "I can't load recent activity right now — the database isn't connected.";
  }

  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const poRepo = AppDataSource.getRepository(PurchaseOrder);
  const lines: string[] = ["Recent activity:"];

  const completed = await jobRepo
    .createQueryBuilder("job")
    .leftJoinAndSelect("job.item", "item")
    .where("job.job_type = :type", { type: "Production" })
    .andWhere("LOWER(job.status) IN (:...statuses)", {
      statuses: ["completed", "complete", "done"],
    })
    .orderBy("job.updated_at", "DESC")
    .take(3)
    .getMany();

  for (const j of completed) {
    lines.push(`✓ Completed: Job #${j.id} (${j.item?.itemTitle || "Part"})`);
  }

  const started = await jobRepo
    .createQueryBuilder("job")
    .leftJoinAndSelect("job.item", "item")
    .where("job.job_type = :type", { type: "Production" })
    .andWhere("LOWER(job.status) IN (:...statuses)", {
      statuses: ["in-progress", "in progress", "active", "pending"],
    })
    .orderBy("job.created_at", "DESC")
    .take(3)
    .getMany();

  for (const j of started) {
    lines.push(`→ Started: Job #${j.id} (${j.item?.itemTitle || "Part"})`);
  }

  const pendingPos = await poRepo
    .createQueryBuilder("po")
    .where("po.receivingStatus IS NULL OR LOWER(po.receivingStatus) != :recv", { recv: "received" })
    .andWhere("LOWER(po.status) NOT IN (:...done)", { done: ["cancelled", "canceled", "closed"] })
    .getCount();

  if (pendingPos > 0) {
    lines.push(`⏳ Pending POs: ${pendingPos} from suppliers`);
  }

  const overdue = await findOverdueJobs();
  for (const j of overdue.slice(0, 3)) {
    const due = j.dueDate ? formatDueDateShort(j.dueDate) : "—";
    lines.push(`⚠ Overdue: Job #${j.jobId} (${j.partName}, due ${due})`);
  }

  if (lines.length === 1) {
    return "No recent activity to report right now.";
  }
  return lines.join("\n");
}
