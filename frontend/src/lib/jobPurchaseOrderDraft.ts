import { purchaseOrderService } from "../api/purchaseOrderService";

export type JobShortageLine = {
  componentItemId: number;
  componentName: string;
  quantity: number;
  unitPrice?: number;
};

/** Build PO lines for BOM qty still needed on the job (required − allocated − incoming). */
export function buildRemainingJobMaterialPoLines(job: {
  allocations?: Array<{
    itemId?: number | null;
    quantityAllocated?: number | null;
    quantity?: number | null;
  }> | null;
  component_breakdown?: Array<{
    componentItemId: number;
    componentItemName?: string | null;
    requiredQuantity?: number | null;
    allocatedQuantity?: number | null;
    incomingQuantity?: number | null;
    openBlankPoQty?: number | null;
    componentPrice?: number | null;
  }> | null;
}): JobShortageLine[] {
  const allocs = job.allocations || [];
  return (job.component_breakdown || [])
    .map((comp) => {
      const req = Number(comp.requiredQuantity || 0);
      const fromBreakdown = Number(comp.allocatedQuantity || 0);
      const fromAllocs = allocs
        .filter((a) => Number(a.itemId) === Number(comp.componentItemId))
        .reduce((sum, a) => sum + Number(a.quantityAllocated ?? a.quantity ?? 0), 0);
      // Prefer the higher of API breakdown vs live allocations (stale either way after assign).
      const onJob = Math.max(fromBreakdown, fromAllocs);
      const incoming = Number(comp.incomingQuantity || 0) + Number(comp.openBlankPoQty || 0);
      const stillNeeded = Math.max(0, req - onJob);
      const quantity = Math.max(0, stillNeeded - incoming);
      return {
        componentItemId: Number(comp.componentItemId),
        componentName: String(comp.componentItemName || `Component #${comp.componentItemId}`),
        quantity,
        unitPrice: Number(comp.componentPrice || 0),
      };
    })
    .filter((line) => line.quantity > 0 && Number.isFinite(line.componentItemId));
}

export type JobPurchaseOrderDraftParams = {
  jobId: number | string;
  jobNumber?: string | null;
  parentItemTitle?: string | null;
  componentName?: string | null;
  quantity: number;
  /** Sales Order / SOI base unit price — never apply quotation markup again. */
  unitPrice?: number;
  salesOrderId?: number | null;
  vendorId?: number | null;
  catalogItemId?: number | null;
  /** Catalog display number e.g. IT#0023 */
  itemNumber?: string | null;
  /** Original vendor from quotation / sales order (for PO change notes). */
  sourceVendorId?: number | null;
  quotationVendorName?: string | null;
  salesOrderVendorName?: string | null;
  /** When set, all shortage lines are added to the PO draft. */
  shortageLines?: JobShortageLine[];
  /** Customer free-issue blank PO */
  is_free_issue?: boolean;
  /** Whether this PO is replacing missing/damaged material */
  isReplacement?: boolean;
  customer_id?: number | null;
  customer_name?: string | null;
  /** Subcontract operation PO — links PO to the operation job. */
  subcontractOperation?: {
    operationJobId: number;
    operationName?: string | null;
    sequence?: number | null;
    parentJobId: number | string;
    parentJobNumber?: string | null;
  } | null;
  /** When true, PO is for a subcontracted job/operation */
  isSubcontract?: boolean;
};

const DEFAULT_PO_COMPANY_ADDRESS =
  "63 Myrekirk Road, Gourdie Industrial Estate, Dundee DD2 4WB";

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export const JOB_SHORTAGE_PO_DRAFT_KEY = "pendingJobShortagePoDraft";

export function buildJobPurchaseOrderNote(params: {
  jobNumber?: string | null;
  jobId: number | string;
  parentItemTitle?: string | null;
  componentName?: string | null;
  multipleComponents?: boolean;
  isSubcontract?: boolean;
}): string {
  const jobLabel = params.jobNumber?.trim() || `#${params.jobId}`;
  const parent = params.parentItemTitle?.trim();
  const component = params.componentName?.trim();

  if (params.isSubcontract || (component && parent && component.toLowerCase() === parent.toLowerCase())) {
    return `Subcontracted production for Job ${jobLabel} — produce ${parent || component}.`;
  }
  if (params.multipleComponents && parent) {
    return `Materials for Job ${jobLabel} — sourcing missing BOM components to produce ${parent}.`;
  }
  if (component && parent) {
    return `Materials for Job ${jobLabel} — ${component} required to produce ${parent}.`;
  }
  if (component) {
    return `Materials for Job ${jobLabel} — sourcing ${component}.`;
  }
  if (parent) {
    return `Materials for Job ${jobLabel} — required to produce ${parent}.`;
  }
  return `Materials required for Job ${jobLabel}.`;
}

export function buildSubcontractOperationPoNote(params: {
  parentJobNumber?: string | null;
  parentJobId: number | string;
  operationName?: string | null;
  sequence?: number | null;
  itemTitle?: string | null;
}): string {
  const jobLabel = params.parentJobNumber?.trim() || `#${params.parentJobId}`;
  const seq = params.sequence != null ? `Operation ${params.sequence}` : "Subcontract operation";
  const opName = params.operationName?.trim();
  const parent = params.itemTitle?.trim();
  if (opName && parent) {
    return `Subcontract PO for Job ${jobLabel} — ${seq}: ${opName} (${parent}).`;
  }
  if (opName) {
    return `Subcontract PO for Job ${jobLabel} — ${seq}: ${opName}.`;
  }
  if (parent) {
    return `Subcontract PO for Job ${jobLabel} — ${seq} (${parent}).`;
  }
  return `Subcontract PO for Job ${jobLabel} — ${seq}.`;
}

export function buildPoVendorChangeNote(params: {
  quotationVendorName?: string | null;
  salesOrderVendorName?: string | null;
  purchaseOrderVendorName: string;
}): string | null {
  const sourceName =
    (params.quotationVendorName && params.quotationVendorName.trim()) ||
    (params.salesOrderVendorName && params.salesOrderVendorName.trim()) ||
    null;
  const poName = (params.purchaseOrderVendorName || "").trim();
  if (!sourceName || !poName || sourceName.toLowerCase() === poName.toLowerCase()) {
    return null;
  }
  const parts: string[] = [];
  if (params.quotationVendorName?.trim()) {
    parts.push(`Quotation vendor: ${params.quotationVendorName.trim()}`);
  }
  if (
    params.salesOrderVendorName?.trim() &&
    params.salesOrderVendorName.trim().toLowerCase() !==
      (params.quotationVendorName || "").trim().toLowerCase()
  ) {
    parts.push(`Sales Order vendor: ${params.salesOrderVendorName.trim()}`);
  }
  parts.push(`Purchase Order vendor: ${poName}`);
  return parts.join(". ") + ".";
}

export function buildJobPurchaseOrderUrl(params: JobPurchaseOrderDraftParams): string {
  const lines = params.shortageLines?.filter((l) => l.quantity > 0) ?? [];
  const primary = lines[0];
  const search = new URLSearchParams({
    job_id: String(params.jobId),
    item_title: primary?.componentName || params.componentName || params.parentItemTitle || "Job material shortage",
    quantity: String(Math.max(1, Number(primary?.quantity ?? params.quantity) || 1)),
    unit_price: String(Number(primary?.unitPrice ?? params.unitPrice) || 0),
  });
  if (params.salesOrderId) search.set("sales_order_id", String(params.salesOrderId));
  if (params.parentItemTitle) search.set("parent_item_title", params.parentItemTitle);
  if (primary?.componentName || params.componentName) {
    search.set("component_name", primary?.componentName || params.componentName || "");
  }
  const catId = primary?.componentItemId || params.catalogItemId;
  if (catId) search.set("catalog_item_id", String(catId));
  if (params.jobNumber) search.set("job_number", params.jobNumber);
  if (params.vendorId) search.set("vendor_id", String(params.vendorId));
  if (params.is_free_issue) {
    search.set("is_free_issue", "1");
    if (params.customer_id) search.set("customer_id", String(params.customer_id));
    if (params.customer_name) search.set("customer_name", params.customer_name);
  }
  if (params.isReplacement) {
    search.set("is_replacement", "1");
  }
  if (lines.length > 1) search.set("multi_shortage", "1");
  if (params.subcontractOperation) {
    search.set("subcontract", "1");
    search.set("operation_job_id", String(params.subcontractOperation.operationJobId));
    search.set("parent_job_id", String(params.subcontractOperation.parentJobId));
    if (params.subcontractOperation.parentJobNumber) {
      search.set("parent_job_number", params.subcontractOperation.parentJobNumber);
    }
    if (params.subcontractOperation.operationName) {
      search.set("operation_name", params.subcontractOperation.operationName);
    }
    if (params.subcontractOperation.sequence != null) {
      search.set("operation_sequence", String(params.subcontractOperation.sequence));
    }
  } else if (!params.is_free_issue && (params.isSubcontract || (params.componentName && params.parentItemTitle && params.componentName.toLowerCase() === params.parentItemTitle.toLowerCase()))) {
    search.set("subcontract", "1");
    search.set("po_type", "Subcontractor");
  }
  return `/purchase-orders/add?${search.toString()}`;
}

export function openJobPurchaseOrderDraft(params: JobPurchaseOrderDraftParams): void {
  const lines = params.shortageLines?.filter((l) => l.quantity > 0) ?? [];
  // Only store multi-line shortage draft if there are multiple lines (i.e. clicked top combined "Create Purchase Order (N items)" button)
  if (lines.length > 1) {
    localStorage.setItem(
      JOB_SHORTAGE_PO_DRAFT_KEY,
      JSON.stringify({
        jobId: params.jobId,
        jobNumber: params.jobNumber ?? null,
        parentItemTitle: params.parentItemTitle ?? null,
        salesOrderId: params.salesOrderId ?? null,
        lines,
      })
    );
  } else {
    localStorage.removeItem(JOB_SHORTAGE_PO_DRAFT_KEY);
  }
  window.open(buildJobPurchaseOrderUrl(params), "_blank", "noopener,noreferrer");
}

/**
 * Create a Draft Subcontractor PO for a fully subcontracted job and return it.
 * Unit price must be the Sales Order line base price (no markup re-applied).
 */
export async function createSubcontractJobPurchaseOrderDraft(
  params: JobPurchaseOrderDraftParams
): Promise<{ id: number; poNumber?: string }> {
  const vendorId = Number(params.vendorId);
  if (!Number.isFinite(vendorId) || vendorId <= 0) {
    throw new Error("Select a vendor on the job before creating a purchase order.");
  }

  const poVendor = await purchaseOrderService.getVendor(String(vendorId));
  const poVendorName =
    poVendor.vendorName || (poVendor as { name?: string }).name || `Vendor #${vendorId}`;

  const qty = Math.max(1, Number(params.quantity) || 1);
  // SO/quote unit price as stored — do not multiply by markup %
  const unitPrice = round2(Number(params.unitPrice) || 0);
  const subtotal = round2(unitPrice * qty);
  const title = (params.parentItemTitle || params.componentName || "Subcontract work").trim();
  const itemNumber =
    (params.itemNumber && String(params.itemNumber).trim()) ||
    (params.catalogItemId ? `IT#${String(params.catalogItemId).padStart(4, "0")}` : title.slice(0, 100));

  const baseNote = params.subcontractOperation
    ? buildSubcontractOperationPoNote({
        parentJobId: params.subcontractOperation.parentJobId,
        parentJobNumber: params.subcontractOperation.parentJobNumber,
        operationName: params.subcontractOperation.operationName,
        sequence: params.subcontractOperation.sequence,
        itemTitle: title,
      })
    : buildJobPurchaseOrderNote({
        jobId: params.jobId,
        jobNumber: params.jobNumber,
        parentItemTitle: title,
        componentName: null,
        isSubcontract: true,
      });

  const vendorChangeNote = buildPoVendorChangeNote({
    quotationVendorName: params.quotationVendorName,
    salesOrderVendorName: params.salesOrderVendorName,
    purchaseOrderVendorName: poVendorName,
  });
  const notes = [baseNote, vendorChangeNote].filter(Boolean).join("\n\n");

  const po = await purchaseOrderService.create({
    vendor_id: vendorId,
    status: "Draft",
    po_type: "Subcontractor",
    notes_to_vendor: notes,
    ship_to: DEFAULT_PO_COMPANY_ADDRESS,
    bill_to: DEFAULT_PO_COMPANY_ADDRESS,
    include_tax: true,
    sales_order_id: params.salesOrderId != null ? Number(params.salesOrderId) : null,
    sales_order_item_job_id: Number(params.jobId),
    items: [
      {
        item_number: itemNumber,
        item_description: title,
        unit_price: unitPrice,
        order_quantity: qty,
        pieces: qty,
        subtotal,
        item_id: params.catalogItemId != null ? Number(params.catalogItemId) : null,
        item_notes: notes,
      },
    ],
  });

  if (!po?.id) {
    throw new Error("Purchase order was created but no id was returned.");
  }
  return { id: po.id, poNumber: po.poNumber };
}

export type StoredJobShortagePoDraft = {
  jobId: number | string;
  jobNumber?: string | null;
  parentItemTitle?: string | null;
  salesOrderId?: number | null;
  lines: JobShortageLine[];
};

export function readJobShortagePoDraft(): StoredJobShortagePoDraft | null {
  try {
    const raw = localStorage.getItem(JOB_SHORTAGE_PO_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredJobShortagePoDraft;
    if (!parsed?.lines?.length) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearJobShortagePoDraft(): void {
  localStorage.removeItem(JOB_SHORTAGE_PO_DRAFT_KEY);
}
