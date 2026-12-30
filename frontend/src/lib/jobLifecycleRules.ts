import type { JobSourceType } from "../types/job.types";
import { jobNeedsReserveForSalesOrder } from "./jobFinishedGoodsReservation";

/**
 * Vendor-sourced subcontract work: the vendor supplies material, so in-house BOM
 * allocate / used-returned-broken is not the right GRN view. Includes full
 * subcontract jobs and warehouse-reserved lines whose remainder is subcontracted.
 */
export function isVendorSourcedSubcontractJob(job: {
  sourceType?: JobSourceType | string | null;
  is_fully_subcontracted?: boolean;
  is_item_subcontracted?: boolean;
  subcontractMaterialProvided?: boolean | null;
  job_notes?: string | null;
  item?: {
    is_subcontracted?: boolean;
    pricing_mode?: string | null;
    pricingMode?: string | null;
    fulfillment_mode?: string | null;
    [key: string]: unknown;
  } | null;
}): boolean {
  if (job.subcontractMaterialProvided === true) return false;

  const notes = String(job.job_notes || "");
  if (notes.includes(" units to be produced internally")) return false;

  const notesLower = notes.toLowerCase();
  const lineSubcontracted =
    !!job.is_item_subcontracted ||
    !!job.item?.is_subcontracted ||
    String(job.item?.pricing_mode || job.item?.pricingMode || "")
      .toLowerCase()
      .trim() === "subcon";

  return (
    !!job.is_fully_subcontracted ||
    String(job.sourceType || "") === "subcontract_full" ||
    notes.includes(" units to be subcontracted") ||
    notesLower.includes("fully subcontracted") ||
    notesLower.includes("vendor sources their own material") ||
    lineSubcontracted
  );
}

export function isSubcontractLinkedPo(
  po:
    | {
        is_subcontract_po?: boolean;
        po_type?: string | null;
        poType?: string | null;
      }
    | null
    | undefined
): boolean {
  if (!po) return false;
  if (typeof po.is_subcontract_po === "boolean") return po.is_subcontract_po;
  const t = String(po.po_type || po.poType || "").toLowerCase();
  return t.includes("subcontract");
}

/** Human-readable PO / receiving status for subcontract job UI. */
export function formatLinkedPurchaseOrderStatus(po: {
  receiving_status?: string | null;
  status?: string | null;
} | null | undefined): string {
  if (!po) return "Raised";
  const raw = String(po.receiving_status || po.status || "").trim();
  if (!raw) return "Raised";
  const lower = raw.toLowerCase();
  if (lower.includes("partial")) return "Partially Received";
  if (lower === "received") return "Received";
  if (lower === "ordered") return "Ordered";
  if (lower === "draft") return "Draft";
  if (lower === "approved") return "Approved";
  if (lower === "cancelled" || lower === "canceled") return "Cancelled";
  if (lower === "closed") return "Closed";
  return raw
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

export type JobLifecycleRules = {
  sourceType: JobSourceType;
  primaryTag: string | null;
  secondaryTag: string | null;
  hideAllocate: boolean;
  hideViewGrn: boolean;
  hideBomTab: boolean;
  hideRoutingTab: boolean;
  hideSchedulingFields: boolean;
  hideConvertToInternal: boolean;
  hideSubcontractToggle: boolean;
  hideComponentCondition: boolean;
  lockStatus: boolean;
  showFreeIssueReceive: boolean;
  showAllocationSummary: boolean;
  /** Vendor-sourced full subcontract (not customer free-issue). */
  isPureVendorSubcontract: boolean;
  /** PO exists but vendor goods not fully received yet. */
  showSubcontractPoTracking: boolean;
  showSubcontractPoBanner: boolean;
  /** Vendor goods received; finished units not yet reserved for the SO. */
  showAwaitingReserve: boolean;
  /** Completed job: finished goods still need reserve-for-SO (incl. left in general pool). */
  needsFinishedGoodsReserveForSo: boolean;
  /** Completed blank SO / PO job: ready to release finished goods into warehouse general stock. */
  needsBlankSoWarehouseRelease?: boolean;
  showReleaseIntoWarehouse?: boolean;
  /** Finished goods reserved against the sales order. */
  showReservedForSo: boolean;
  /** Units deducted from warehouse for this SO (full quantity). */
  showShippedForSo: boolean;
  /** Some units shipped, order line not fully shipped. */
  showPartiallyShippedForSo: boolean;
  shippedQtyForSo: number;
  onHandShowsReservedOnly: boolean;
  freeIssueMaterialReceived: boolean;
  /** Subcontract + customer free-issue pending arrival. */
  customerFreeIssuePending: boolean;
  freeIssueExpectedDate: string | null;
};

export function resolveJobSourceType(job: {
  sourceType?: JobSourceType | string | null;
  is_fully_subcontracted?: boolean;
  is_item_subcontracted?: boolean;
  produced_qty?: number;
  units_completed_full_routing_sequence?: number;
  item?: {
    free_issue?: boolean;
    fulfillment_mode?: string | null;
    reserve_qty?: number;
    quantity?: number;
    is_subcontracted?: boolean;
    pricing_mode?: string | null;
    pricingMode?: string | null;
  } | null;
  job_notes?: string | null;
}): JobSourceType {
  const lineSubcontracted =
    !!job.is_item_subcontracted ||
    !!job.item?.is_subcontracted ||
    String(job.item?.pricing_mode || job.item?.pricingMode || "")
      .toLowerCase()
      .trim() === "subcon";

  const inHouseProduced = Math.max(
    Number(job.produced_qty || 0),
    Number(job.units_completed_full_routing_sequence || 0)
  );

  const mode = String(job.item?.fulfillment_mode || (job as any).fulfillment_mode || "").toUpperCase();
  const reserveQty = Number(job.item?.reserve_qty || (job as any).reserve_qty || 0);
  const qty = Number(job.item?.quantity || (job as any).ordered_qty || (job as any).total_order || 0);
  const notes = String(job.job_notes || "");
  const isPartialLineStock =
    mode === "PARTIAL_STOCK" || (reserveQty > 0 && qty > 0 && reserveQty < qty);
  const isPartialWarehouseNote =
    /^\d+ units reserved from warehouse\./m.test(notes) ||
    notes.includes(" units to be subcontracted") ||
    notes.includes(" units to be produced internally");

  if (isPartialLineStock || isPartialWarehouseNote) {
    return "reserved_partial";
  }

  const isFullStockReserved =
    job.sourceType === "reserved" ||
    mode === "STOCK_RESERVED" ||
    (reserveQty > 0 && qty > 0 && reserveQty >= qty) ||
    notes.includes("Job completed — reserved from warehouse") ||
    notes.includes("Fulfilled using Warehouse Stock");

  if (isFullStockReserved) {
    return "reserved";
  }

  // Persisted full-subcontract flags win: on a full subcontract, produced_qty is the VENDOR's
  // output (set when the subcontract GRN is received), not in-house work. The heal service
  // clears both flags for genuine partial/hybrid jobs, so they are reliable here.
  if (job.is_fully_subcontracted && job.sourceType === "subcontract_full") {
    return "subcontract_full";
  }

  // If in-house units were already produced, this job cannot be fully subcontracted.
  if (inHouseProduced > 0) {
    if (job.sourceType && job.sourceType !== "subcontract_full") {
      return job.sourceType as JobSourceType;
    }
    return "standard_manufacture";
  }

  // Fully subcontracted wins over a stale/wrong sourceType (e.g. standard_manufacture).
  if (job.is_fully_subcontracted || job.sourceType === "subcontract_full" || lineSubcontracted) {
    return "subcontract_full";
  }
  if (job.sourceType) return job.sourceType as JobSourceType;
  if (job.item?.free_issue) return "free_issue";
  return "standard_manufacture";
}

export function getJobSourceTypeTagMeta(sourceType: JobSourceType): {
  label: string;
  className: string;
} {
  switch (sourceType) {
    case "reserved":
      return { label: "Reserved", className: "bg-emerald-50 text-emerald-800 border-emerald-200" };
    case "free_issue":
      return { label: "Free Issue", className: "bg-amber-50 text-amber-900 border-amber-200" };
    case "reserved_partial":
      return { label: "Partial Reserve", className: "bg-amber-50 text-amber-900 border-amber-200" };
    case "subcontract_full":
      return {
        label: "Fully Subcontracted",
        className: "bg-purple-50 text-purple-900 border-purple-200",
      };
    default:
      return { label: "Manufacture", className: "bg-slate-50 text-slate-700 border-slate-200" };
  }
}

export function isAssemblyCategory(cat?: string | null): boolean {
  if (!cat) return false;
  const c = String(cat).toLowerCase().replace(/[\s_-]+/g, " ").trim();
  return (
    c === "assemblies component" ||
    c === "assemblies" ||
    c === "assembly" ||
    c === "assembly component" ||
    c.includes("assembl")
  );
}

export function isRawMaterialCategory(cat?: string | null): boolean {
  if (!cat) return false;
  const c = String(cat).toLowerCase().replace(/[\s_-]+/g, " ").trim();
  return (
    c === "raw material" ||
    c === "raw materials" ||
    c === "material"
  );
}

export function isAssemblyOrRawMaterialCategory(cat?: string | null): boolean {
  return isAssemblyCategory(cat) || isRawMaterialCategory(cat);
}

export function resolveComponentInventoryCategory(comp: {
  inventoryCategory?: string | null;
  itemCategory?: string | null;
  inventory_category?: string | null;
  item_category?: string | null;
  tags?: string[] | null;
  material_form?: string | null;
  tool_id?: string | null;
  inventory_group?: string | null;
  [key: string]: any;
}): string | null {
  const direct = String(
    comp.inventoryCategory ||
    comp.inventory_category ||
    comp.itemCategory ||
    comp.item_category ||
    ""
  ).trim();
  if (direct) return direct;

  const tags = (comp.tags || []).map((t: string) => String(t || "").trim());
  if (tags.includes("Material")) return "Raw Material";
  if (tags.includes("Tools")) return "Tooling";

  if (String(comp.tool_id || "").trim()) return "Tooling";
  if (String(comp.material_form || "").trim()) return "Raw Material";
  if (String(comp.inventory_group || "").trim()) return "Consumables & Hardware";

  return null;
}

export function isComponentAssemblyOrRawMaterial(comp: {
  inventoryCategory?: string | null;
  itemCategory?: string | null;
  inventory_category?: string | null;
  item_category?: string | null;
  tags?: string[] | null;
  material_form?: string | null;
  tool_id?: string | null;
  inventory_group?: string | null;
  [key: string]: any;
}): boolean {
  const cat = resolveComponentInventoryCategory(comp);
  return isAssemblyOrRawMaterialCategory(cat);
}

/**
 * Returns true if an item's BOM in a job only contains Assemblies Component or Raw Material.
 * Neither assembly components nor raw material can be destroyed during a job or returned as reusable,
 * so Component Condition is hidden when a job's BOM consists solely of these categories.
 */
export function hasOnlyAssemblyOrRawMaterialBom(
  components?: Array<{
    inventoryCategory?: string | null;
    itemCategory?: string | null;
    [key: string]: any;
  }> | null,
  allocations?: Array<{
    itemId?: number | null;
    quantityAllocated?: number | null;
    quantity?: number | null;
    quantityDestroyed?: number | null;
    item?: any;
    itemCategory?: string | null;
    inventoryCategory?: string | null;
    [key: string]: any;
  }> | null
): boolean {
  if (Array.isArray(components) && components.length > 0) {
    return components.every((c) => isComponentAssemblyOrRawMaterial(c));
  }
  if (Array.isArray(allocations) && allocations.length > 0) {
    return allocations.every((a) => {
      const item: any = a.item || a;
      return isComponentAssemblyOrRawMaterial({
        inventoryCategory: a.inventoryCategory || item?.inventoryCategory || item?.inventory_category,
        itemCategory: a.itemCategory || item?.itemCategory,
        tags: a.tags || item?.tags,
      });
    });
  }
  return false;
}

export function getJobLifecycleRules(job: {
  sourceType?: JobSourceType | string | null;
  is_fully_subcontracted?: boolean;
  is_item_subcontracted?: boolean;
  resources_allocated?: boolean;
  status?: string;
  export_job_status?: string | null;
  subcontractMaterialProvided?: boolean | null;
  freeIssueExpectedDate?: string | null;
  freeIssueReceivedDate?: string | null;
  subcontract_toggle_available?: boolean;
  needsSubcontractPo?: boolean;
  is_blank_so?: boolean;
  inventory_reserved_at?: string | null;
  inventory_shipped_at?: string | null;
  shipped_qty?: number | null;
  produced_qty?: number;
  ordered_qty?: number;
  job_notes?: string | null;
  item?: {
    free_issue?: boolean;
    fulfillment_mode?: string | null;
    reserve_qty?: number;
    quantity?: number;
    received_qty?: number;
    free_issue_eta?: string | null;
    is_subcontracted?: boolean;
    pricing_mode?: string | null;
    pricingMode?: string | null;
  } | null;
  component_breakdown?: Array<{
    componentItemId?: number;
    availabilitySource?: string | null;
    requiredQuantity?: number | null;
    freeIssueGrnReceivedQty?: number | null;
    availableQuantity?: number | null;
    shortage?: number | null;
    inventoryCategory?: string | null;
    itemCategory?: string | null;
    tags?: string[] | null;
    material_form?: string | null;
    tool_id?: string | null;
    inventory_group?: string | null;
    [key: string]: any;
  }> | null;
  allocations?: Array<{
    itemId?: number | null;
    quantityAllocated?: number | null;
    quantity?: number | null;
    quantityDestroyed?: number | null;
    item?: any;
    itemCategory?: string | null;
    inventoryCategory?: string | null;
    [key: string]: any;
  }> | null;
  job_linked_purchase_orders?: unknown[];
  linked_purchase_orders?: unknown[];
  job_linked_grns?: unknown[];
}): JobLifecycleRules {
  const sourceType = resolveJobSourceType(job);
  const freeIssueExpectedDate =
    (job.freeIssueExpectedDate && String(job.freeIssueExpectedDate).slice(0, 10)) ||
    (job.item?.free_issue_eta && String(job.item.free_issue_eta).slice(0, 10)) ||
    null;

  const freeIssueBomComponents = (job.component_breakdown || []).filter(
    (c) => c.availabilitySource === "customer_free_issue_grn"
  );

  const isCustomerFreeIssueLine =
    !!job.item?.free_issue || freeIssueBomComponents.length > 0;

  const freeIssueBomFullyReceived =
    freeIssueBomComponents.length > 0 &&
    freeIssueBomComponents.every((c) => {
      const req = Number(c.requiredQuantity || 0);
      if (req <= 0) return true;
      const received = Number(c.freeIssueGrnReceivedQty ?? 0);
      const onJob = (job.allocations || [])
        .filter((a) => Number(a.itemId) === Number(c.componentItemId))
        .reduce(
          (sum, a) =>
            sum + Number(a.quantityAllocated ?? a.quantity ?? 0) - Number(a.quantityDestroyed || 0),
          0
        );
      // Prefer GRN received qty; fall back to on-job when received isn't populated yet.
      const covered = Math.max(received, onJob);
      return covered + 1e-9 >= req;
    });

  // When BOM names specific free-issue components, only full coverage counts —
  // a partial receive must not unlock Create PO / clear the Receive Material CTA.
  const freeIssueReceived =
    freeIssueBomComponents.length > 0
      ? freeIssueBomFullyReceived
      : !!job.freeIssueReceivedDate ||
        (Number(job.item?.received_qty || 0) > 0 &&
          (!!job.item?.free_issue || sourceType === "free_issue")) ||
        (!!job.resources_allocated && isCustomerFreeIssueLine && sourceType !== "subcontract_full") ||
        (!!job.resources_allocated && !!job.freeIssueReceivedDate);

  // Once customer free-issue is fully received, stop prompting — do not keep waiting solely because
  // status text still says "Waiting for Free Issue Material".
  const waitingFreeIssue =
    (sourceType === "free_issue" || (sourceType === "subcontract_full" && isCustomerFreeIssueLine)) &&
    !freeIssueReceived;

  const linkedPos = (job.job_linked_purchase_orders || job.linked_purchase_orders || []) as Array<{
    receiving_status?: string | null;
    status?: string | null;
    grns?: unknown[];
    is_blank_po?: boolean;
  }>;
  const vendorLinkedPos = linkedPos.filter(
    (p) => !p.is_blank_po && !Boolean((p as any).customer_name) && !Boolean((p as any).customerId) && !Boolean((p as any).customer_id)
  );

  const poReceivingLabel = (p: { receiving_status?: string | null; status?: string | null }) =>
    String(p.receiving_status || p.status || "").toLowerCase();

  const isPoFullyReceived = (p: { receiving_status?: string | null; status?: string | null }) => {
    const r = poReceivingLabel(p);
    return r.includes("received") && !r.includes("partial");
  };

  const subcontractLinkedPos = vendorLinkedPos.filter((p) => isSubcontractLinkedPo(p as any));
  const vendorSourcedSubcontract = isVendorSourcedSubcontractJob({
    ...job,
    sourceType,
  });
  const treatAsVendorSubcontractPo =
    (sourceType === "subcontract_full" || vendorSourcedSubcontract) && !isCustomerFreeIssueLine;
  const poFullyReceived = (treatAsVendorSubcontractPo ? subcontractLinkedPos : linkedPos).some(
    isPoFullyReceived
  );
  const hasLinkedGrn =
    treatAsVendorSubcontractPo
      ? subcontractLinkedPos.some((p) => (p.grns || []).length > 0)
      : linkedPos.some((p) => (p.grns || []).length > 0) || (job.job_linked_grns || []).length > 0;

  const isPureVendorSubcontract = treatAsVendorSubcontractPo;

  const inHouseCompletedQty = Math.max(
    0,
    Number((job as any).units_completed_full_routing_sequence ?? 0)
  );

  const notes = String(job.job_notes || "");
  const reserveSignals = {
    inventory_reserved_at: job.inventory_reserved_at,
    job_notes: notes,
    produced_qty: job.produced_qty,
    ordered_qty: job.ordered_qty ?? job.item?.quantity,
  };
  const vendorQtyReceived = isPureVendorSubcontract
    ? inHouseCompletedQty > 0
      ? poFullyReceived
      : poFullyReceived || Number(job.produced_qty || 0) > 0
    : Number(job.produced_qty || 0) > 0;
  const statusLower = String(job.status || "").toLowerCase().trim();
  const exportStatusLower = String(job.export_job_status || "").toLowerCase().trim();
  const orderedQtyForComplete = Number(job.item?.quantity ?? job.ordered_qty ?? 0);
  const jobCompleted =
    ["completed", "done", "closed", "fulfilled"].includes(statusLower) ||
    ["completed", "done", "closed", "fulfilled"].includes(exportStatusLower) ||
    statusLower.includes("complet") ||
    exportStatusLower.includes("complet") ||
    (orderedQtyForComplete > 0 && Number(job.produced_qty || 0) >= orderedQtyForComplete);

  const needsPo =
    !jobCompleted &&
    !waitingFreeIssue &&
    (job.needsSubcontractPo === true ||
      (sourceType === "subcontract_full" && subcontractLinkedPos.length === 0));

  const vendorGoodsReadyForReserve = isPureVendorSubcontract
    ? poFullyReceived || (jobCompleted && (vendorQtyReceived || hasLinkedGrn))
    : jobCompleted || vendorQtyReceived;

  const isBlankOrder = Boolean(job.is_blank_so || (job as any).is_blank_po);

  const notesLower = notes.toLowerCase();
  const alreadyReleasedToPool =
    notesLower.includes("placed ") && notesLower.includes("general unreserved warehouse stock pool") ||
    notesLower.includes("left unreserved for this sales order") ||
    notesLower.includes("released into warehouse");

  const needsBlankSoWarehouseRelease =
    isBlankOrder &&
    (jobCompleted || vendorQtyReceived || Number(job.produced_qty || 0) > 0) &&
    !alreadyReleasedToPool;

  const needsFinishedGoodsReserveForSo =
    !isBlankOrder &&
    (sourceType === "subcontract_full" ||
      sourceType === "free_issue" ||
      sourceType === "standard_manufacture" ||
      sourceType === "reserved_partial") &&
    vendorGoodsReadyForReserve &&
    jobNeedsReserveForSalesOrder(reserveSignals);

  const showAwaitingReserve = needsFinishedGoodsReserveForSo;

  const showSubcontractPoTracking =
    isPureVendorSubcontract &&
    vendorLinkedPos.length > 0 &&
    !poFullyReceived &&
    !jobCompleted;
  const orderedQty = Number(job.item?.quantity ?? job.ordered_qty ?? 0);
  const shippedQty = Number(job.shipped_qty ?? 0);
  const fullyShipped =
    shippedQty > 0 && (orderedQty <= 0 || shippedQty >= orderedQty) && !!job.inventory_shipped_at;
  const partiallyShipped = shippedQty > 0 && orderedQty > 0 && shippedQty < orderedQty;
  const showShippedForSo = fullyShipped;
  const showPartiallyShippedForSo = partiallyShipped;
  const showReservedForSo =
    !!job.inventory_reserved_at &&
    !fullyShipped &&
    !showAwaitingReserve &&
    (!isPureVendorSubcontract || inHouseCompletedQty > 0);

  let primaryTag: string | null = null;
  let secondaryTag: string | null = null;
  switch (sourceType) {
    case "reserved":
      primaryTag = "Reserved from Warehouse";
      break;
    case "free_issue":
      primaryTag = "Free Issue Material";
      break;
    case "reserved_partial":
      primaryTag = "Reserved + Partial Production";
      break;
    case "subcontract_full":
      primaryTag = "Fully Subcontracted";
      if (isCustomerFreeIssueLine) {
        secondaryTag = freeIssueReceived
          ? "Customer Free Issue Received"
          : freeIssueExpectedDate
            ? `Customer Free Issue (ETA: ${freeIssueExpectedDate})`
            : "Customer Free Issue";
      } else if (job.subcontractMaterialProvided === true || job.resources_allocated) {
        secondaryTag = "Company material to vendor";
      } else {
        secondaryTag = null;
      }
      break;
    default:
      break;
  }

  const showFreeIssueReceive = waitingFreeIssue;
  const freeIssueMaterialReceived =
    (sourceType === "free_issue" || (sourceType === "subcontract_full" && isCustomerFreeIssueLine)) &&
    freeIssueReceived &&
    !waitingFreeIssue;

  return {
    sourceType,
    primaryTag,
    secondaryTag,
    hideAllocate:
      sourceType === "reserved" ||
      (sourceType === "subcontract_full" &&
        job.subcontractMaterialProvided !== true &&
        !job.resources_allocated) ||
      waitingFreeIssue,
    hideViewGrn: sourceType === "reserved",
    hideBomTab:
      sourceType === "reserved" ||
      (isPureVendorSubcontract && job.subcontractMaterialProvided !== true),
    hideRoutingTab:
      sourceType === "reserved" ||
      (isPureVendorSubcontract && job.subcontractMaterialProvided !== true),
    hideSchedulingFields: sourceType === "reserved" || sourceType === "subcontract_full",
    hideConvertToInternal: sourceType === "reserved" || sourceType === "subcontract_full",
    hideSubcontractToggle:
      sourceType === "reserved" ||
      sourceType === "subcontract_full" ||
      job.subcontract_toggle_available === false ||
      (job as { job_origin?: string }).job_origin === "stock" ||
      Boolean((job as { is_stock_job?: boolean }).is_stock_job),
    hideComponentCondition:
      (sourceType === "subcontract_full" &&
        job.subcontractMaterialProvided !== true &&
        !job.resources_allocated) ||
      Boolean(job.is_fully_subcontracted && job.subcontractMaterialProvided !== true && !job.resources_allocated) ||
      sourceType === "free_issue" ||
      Boolean(job.item?.free_issue) ||
      hasOnlyAssemblyOrRawMaterialBom(job.component_breakdown, job.allocations),
    lockStatus: sourceType === "reserved" || fullyShipped,
    showFreeIssueReceive,
    showAllocationSummary:
      sourceType === "reserved" ||
      sourceType === "reserved_partial" ||
      (sourceType === "subcontract_full" && Number(job.item?.reserve_qty || 0) > 0),
    showSubcontractPoBanner: needsPo,
    isPureVendorSubcontract,
    showSubcontractPoTracking,
    showAwaitingReserve,
    needsFinishedGoodsReserveForSo,
    needsBlankSoWarehouseRelease,
    showReleaseIntoWarehouse: needsBlankSoWarehouseRelease,
    showReservedForSo,
    showShippedForSo,
    showPartiallyShippedForSo,
    shippedQtyForSo: shippedQty,
    onHandShowsReservedOnly:
      sourceType === "reserved" || (sourceType === "subcontract_full" && showReservedForSo),
    freeIssueMaterialReceived,
    customerFreeIssuePending: sourceType === "subcontract_full" && isCustomerFreeIssueLine && waitingFreeIssue,
    freeIssueExpectedDate,
  };
}

export type JobResourceAllocationStatus = "allocated" | "not_allocated" | "not_required";

/** Jobs list / export: warehouse allocation column semantics. */
export function getJobResourceAllocationStatus(job: {
  resources_allocated?: boolean;
  sourceType?: JobSourceType | string | null;
  is_fully_subcontracted?: boolean;
  is_item_subcontracted?: boolean;
  subcontractMaterialProvided?: boolean | null;
  freeIssueExpectedDate?: string | null;
  freeIssueReceivedDate?: string | null;
  item_free_issue?: boolean;
  fulfillment_mode?: string | null;
  reserve_qty?: number;
  item_quantity?: number;
  ordered_qty?: number;
  job_notes?: string | null;
  item?: {
    free_issue?: boolean;
    fulfillment_mode?: string | null;
    reserve_qty?: number;
    quantity?: number;
    is_subcontracted?: boolean;
    pricing_mode?: string | null;
  } | null;
}): JobResourceAllocationStatus {
  const lifecycleInput = {
    ...job,
    item: job.item ?? {
      free_issue: job.item_free_issue,
      fulfillment_mode: job.fulfillment_mode,
      reserve_qty: job.reserve_qty,
      quantity: job.item_quantity ?? job.ordered_qty,
      is_subcontracted: job.is_item_subcontracted,
    },
  };
  const sourceType = resolveJobSourceType(lifecycleInput);
  const mode = String(job.fulfillment_mode || job.item?.fulfillment_mode || "").toUpperCase();
  const reserveQty = Number(job.reserve_qty ?? job.item?.reserve_qty ?? 0);
  const qty = Number(job.item_quantity ?? job.ordered_qty ?? job.item?.quantity ?? 0);
  const isStockReserved =
    sourceType === "reserved" ||
    mode === "STOCK_RESERVED" ||
    (reserveQty > 0 && qty > 0 && reserveQty >= qty);

  if (job.resources_allocated || isStockReserved) {
    return "allocated";
  }

  const lifecycle = getJobLifecycleRules(lifecycleInput);

  if (lifecycle.isPureVendorSubcontract && job.subcontractMaterialProvided !== true) {
    return "not_required";
  }

  return "not_allocated";
}
