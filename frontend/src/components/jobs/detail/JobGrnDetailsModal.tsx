import React, { useEffect, useMemo, useState } from "react";
import {
  Loader2,
  X,
  AlertTriangle,
  ChevronDown,
  PackagePlus,
  CheckCircle2,
  ExternalLink,
  Package,
} from "lucide-react";
import toast from "react-hot-toast";
import { jobService } from "../../../api/jobService";
import type { JobComponentBreakdown, JobDetail, JobMaterialAllocation } from "../../../types/job.types";
import { ViewGrnModal } from "./ViewGrnModal";
import { openJobPurchaseOrderDraft } from "../../../lib/jobPurchaseOrderDraft";
import { JobAllocationModal } from "../JobAllocationModal";
import { machinistPortalService } from "../../../api/machinistPortalService";
import { ReceiveFreeIssueModal } from "./ReceiveFreeIssueModal";
import {
  getJobLifecycleRules,
  formatLinkedPurchaseOrderStatus,
  isSubcontractLinkedPo,
  isVendorSourcedSubcontractJob,
} from "../../../lib/jobLifecycleRules";
import {
  completedJobComponentSatisfied,
  jobComponentAllocationHistory,
} from "../../../lib/jobMaterialAllocationHistory";
import { JobAllocateWizardModal } from "./JobAllocateWizardModal";
import stockAllocationIcon from "../../../assets/jobs/Stock Allocation Details/stockallocationbox.svg";
import supplySummaryIcon from "../../../assets/inventory/summary.svg";
import {
  jobAllocAllocateBtn,
  jobAllocAssignRowBtn,
  jobAllocBodyRow,
  jobAllocCategoryLabel,
  jobAllocChooseStockBtn,
  jobAllocChooseStockBtnStyle,
  jobAllocCompletedPill,
  jobAllocComponentCell,
  jobAllocCreatePoBtn,
  jobAllocEmptyIconWrap,
  jobAllocInventoryCell,
  jobAllocNumCell,
  jobAllocPoppins,
  jobAllocResourcesAllocatedBadge,
  jobAllocSectionDivider,
  jobAllocSectionTitle,
  jobAllocTableHeadRow,
  jobAllocTableShell,
  jobAllocThCenter,
  jobAllocThLeft,
  jobAllocViewMoreBtn,
  jobAllocWarehouseTag,
} from "./jobStockAllocationModalUi";

interface AvailRow {
  component: string;
  grn: string;
  hasGrn: boolean;
  available: number;
  received: string;
}

interface Props {
  job: JobDetail;
  onClose: () => void;
  onSuccess?: () => void;
  onAllocate?: () => void;
  /** When opened from a BOM card, pre-open batch selection for this component. */
  initialComponentItemId?: number | null;
}

function allocatedQtyForItem(allocs: JobMaterialAllocation[], componentItemId: number): number {
  return allocs
    .filter((a) => Number(a.itemId) === componentItemId)
    .reduce((sum, a) => sum + Number(a.quantityAllocated ?? a.quantity ?? 0), 0);
}

function destroyedQtyForItem(allocs: JobMaterialAllocation[], componentItemId: number): number {
  return allocs
    .filter((a) => Number(a.itemId) === componentItemId)
    .reduce((sum, a) => sum + Number(a.quantityDestroyed ?? 0), 0);
}

function qtyCommittedOnJob(usable: number, destroyed: number): number {
  return usable + destroyed;
}

function unitsStillToAssign(req: number, usable: number, destroyed: number): number {
  return Math.max(0, req - qtyCommittedOnJob(usable, destroyed));
}

/** Enough usable qty on job (destroyed qty on old rows is historical and does not block). */
function componentLineSatisfied(req: number, usable: number): boolean {
  return req <= 0 || usable >= req;
}

/** Qty still requiring replacement for an open tool-breakage halt on this BOM line. */
function pendingHaltQtyForComponent(
  activeBreakages: Array<{ active_tool_breakage_block?: any }>,
  componentItemId: number,
  componentItemName?: string | null
): number {
  let qty = 0;
  for (const op of activeBreakages) {
    const b = op.active_tool_breakage_block;
    if (!b) continue;

    if (Array.isArray(b.shortageItems) && b.shortageItems.length > 0) {
      for (const si of b.shortageItems) {
        if (Number(si.componentItemId) === Number(componentItemId)) {
          qty += Math.max(0, Number(si.quantity || 0));
        }
      }
      continue;
    }

    const idMatch =
      b.toolItemId != null && Number(b.toolItemId) === Number(componentItemId);
    const nameMatch =
      String(b.toolName || "")
        .trim()
        .toLowerCase() ===
      String(componentItemName || "")
        .trim()
        .toLowerCase();
    if (idMatch || (b.toolItemId == null && nameMatch)) {
      qty += Math.max(1, Number(b.brokenQuantity || 1));
    }
  }
  return qty;
}

/** How many operation cards still have an open halt tied to this BOM component (not physical piece count). */
function pendingHaltOperationCountForComponent(
  activeBreakages: Array<{ active_tool_breakage_block?: any }>,
  componentItemId: number,
  componentItemName?: string | null
): number {
  let count = 0;
  for (const op of activeBreakages) {
    const b = op.active_tool_breakage_block;
    if (!b) continue;

    if (Array.isArray(b.shortageItems) && b.shortageItems.length > 0) {
      if (
        b.shortageItems.some((si: { componentItemId?: number }) =>
          Number(si.componentItemId) === Number(componentItemId)
        )
      ) {
        count += 1;
      }
      continue;
    }

    const idMatch =
      b.toolItemId != null && Number(b.toolItemId) === Number(componentItemId);
    const nameMatch =
      String(b.toolName || "")
        .trim()
        .toLowerCase() ===
      String(componentItemName || "")
        .trim()
        .toLowerCase();
    if (idMatch || (b.toolItemId == null && nameMatch)) {
      count += 1;
    }
  }
  return count;
}

/**
 * Usable on job after accounting for a halt whose destroy was not (yet) reflected on allocations
 * (e.g. destroy skipped, or stock was auto-refilled while halt is still open).
 * Used to drive "still need to assign" amounts — not to block Resolve when BOM qty is already on job.
 */
function effectiveUsableOnJob(usable: number, destroyed: number, haltQty: number): number {
  const unrecovered = Math.max(0, haltQty - destroyed);
  return Math.max(0, usable - unrecovered);
}

function warehouseBatchAvail(comp: JobComponentBreakdown, availRows: AvailRow[]): number {
  const label = comp.componentItemName || `Inventory #${comp.componentItemId}`;
  return availRows
    .filter(
      (r) =>
        r.component === label &&
        r.hasGrn &&
        !String(r.grn).includes("GRN-FREE") &&
        !String(r.grn).toLowerCase().includes("warehouse on-hand")
    )
    .reduce((s, r) => s + r.available, 0);
}

/** Warehouse batches + unbatched on-hand (excludes customer GRN-FREE / Blank PO pools). */
function warehouseStockAvail(comp: JobComponentBreakdown, availRows: AvailRow[]): number {
  const label = comp.componentItemName || `Inventory #${comp.componentItemId}`;
  const batched = warehouseBatchAvail(comp, availRows);
  const unbatched = availRows
    .filter(
      (r) =>
        r.component === label &&
        !r.hasGrn &&
        String(r.grn).toLowerCase().includes("warehouse on-hand")
    )
    .reduce((sum, r) => sum + r.available, 0);
  return batched + unbatched;
}

type FreeIssueRowActions = {
  showAssign: boolean;
  showBlankPo: boolean;
  showVendorPo: boolean;
  showReceive: boolean;
};

/**
 * Free-issue replacement CTAs — exactly two options while still short:
 *   WH > 0  → Assign Material + Create Blank PO
 *   WH = 0  → Create PO + Create Blank PO
 * If a Blank PO / vendor PO is already open, that Create button is replaced by the PO-raised chip.
 */
function freeIssueRowActions(
  c: JobComponentBreakdown,
  job: JobDetail,
  availRows: AvailRow[],
  hasHalt: boolean,
  usable: number,
  req: number
): FreeIssueRowActions {
  if (componentLineSatisfied(req, usable)) {
    return { showAssign: false, showBlankPo: false, showVendorPo: false, showReceive: false };
  }

  const isFreeIssueLine = c.availabilitySource === "customer_free_issue_grn";
  if (!isFreeIssueLine) {
    return { showAssign: false, showBlankPo: false, showVendorPo: false, showReceive: false };
  }

  // Initial free-issue receive (before resources allocated, no halt/breakage yet).
  if (!job.resources_allocated && !hasHalt) {
    return { showAssign: false, showBlankPo: false, showVendorPo: false, showReceive: true };
  }

  const stillNeed = Math.max(0, req - usable);
  if (stillNeed <= 0) {
    return { showAssign: false, showBlankPo: false, showVendorPo: false, showReceive: false };
  }

  const warehouseStock = Math.max(
    warehouseStockAvail(c, availRows),
    Number(c.warehouseAvailableQty ?? 0)
  );
  const hasWarehouse = warehouseStock > 1e-9;
  const openBlankPo = Number(c.openBlankPoQty ?? 0);
  const vendorIncoming = Number(c.incomingQuantity ?? 0);

  return {
    showAssign: hasWarehouse,
    showBlankPo: openBlankPo <= 0,
    showVendorPo: !hasWarehouse && vendorIncoming <= 0,
    showReceive: false,
  };
}

function usableStillNeeded(req: number, usable: number): number {
  return Math.max(0, req - usable);
}

/** Qty to assign now (replacement / shortfall) without double-counting open halts. */
function replacementQtyToAssign(
  req: number,
  usable: number,
  destroyed: number,
  haltQty: number
): number {
  const bomGap = usableStillNeeded(req, usable);
  const breakGap = Math.max(0, haltQty - destroyed);
  // Shop-floor break count can exceed BOM headroom (e.g. 3 broken but only 1 slot left on job).
  return Math.min(bomGap, Math.max(bomGap, breakGap));
}

type StockAssignLineContext = {
  bomRequired: number;
  onJobUsable: number;
  brokenQty: number;
  qtyToAssign: number;
};

function componentInventoryCategoryLabel(c: JobComponentBreakdown): string {
  const inv = String(c.inventoryCategory || "").trim();
  if (inv) return inv;
  const legacy = String(c.itemCategory || "").trim();
  return legacy || "—";
}

const GD_CSS = `
.gd-overlay{animation:gd-fade .22s ease-out both}
.gd-panel{animation:gd-pop .32s cubic-bezier(.22,1,.36,1) both}
.gd-closing{animation:gd-out .22s ease-in forwards;pointer-events:none}
.gd-closing .gd-panel{animation:gd-pop-out .22s ease-in forwards}
.gd-head{padding:18px 24px!important;align-items:center!important}
.gd-head h2{margin:0;font-size:20px!important;line-height:28px!important;font-weight:600!important;animation:gd-up .35s .06s ease-out both}
.gd-head h2+div{margin-top:4px!important;font-size:13px!important;line-height:20px!important;font-weight:500!important;color:rgba(255,255,255,.86)!important;animation:gd-up .35s .12s ease-out both}
.gd-body{padding:20px 24px!important}
.gd-body>*{animation:gd-up .38s ease-out both}
.gd-body>*:nth-child(2){animation-delay:.06s}
.gd-body>*:nth-child(3){animation-delay:.12s}
.gd-body>*:nth-child(n+4){animation-delay:.18s}
.gd-body h3{margin-top:0;font-size:16px!important;line-height:24px!important;font-weight:600!important;color:#1f1f1f!important}
.gd-body table th{padding-top:10px!important;padding-bottom:10px!important;font-size:12px!important;line-height:18px!important;font-weight:600!important;vertical-align:middle!important}
.gd-body table td{padding-top:12px!important;padding-bottom:12px!important;font-size:13px!important;line-height:19px!important;vertical-align:middle!important;font-variant-numeric:tabular-nums}
.gd-body table td>div{font-size:13px!important;line-height:19px!important}
.gd-body tbody tr{transition:background-color .15s}
.gd-body tbody tr:hover{background:#fdf7f7}
.gd-body table button{min-height:32px;border-radius:999px!important;font-size:12px!important}
.gd-body button,.gd-foot button{transition:transform .15s,box-shadow .15s,background-color .15s,border-color .15s}
.gd-body button:not(:disabled):active,.gd-foot button:active{transform:scale(.97)}
.gd-foot{padding:14px 24px!important}
.gd-foot button{height:38px;border-radius:999px!important;font-size:13px!important}
.gd-foot button:hover{border-color:#a00000!important;color:#a00000!important}
.gd-alloc{background:#a00000!important;box-shadow:none!important;border-radius:999px!important}
.gd-alloc:hover{background:#8a0000!important}
.gd-alloc[aria-disabled="true"]{opacity:.6}
.gd-foot button{color:#a00000!important;border-color:#a00000!important;background:#fff!important;min-width:96px}
.gd-foot button:hover{background:#a00000!important;color:#fff!important}
.gd-collapse{display:grid;grid-template-rows:0fr;opacity:0;visibility:hidden;transition:grid-template-rows .35s ease,opacity .25s ease,visibility .35s}
.gd-collapse>div{overflow:hidden;min-height:0}
.gd-collapse.gd-open{grid-template-rows:1fr;opacity:1;visibility:visible}
.gd-body>.gd-collapse{animation:none}
.gd-body>.gd-collapse:not(.gd-open){margin-top:0}
.gd-body[data-loading="true"]>*:not(.gd-skel){display:none}
.gd-shimmer{border-radius:10px;background:linear-gradient(90deg,#f0f0f0 25%,#fafafa 40%,#f0f0f0 60%);background-size:300% 100%;animation:gd-shine 1.1s linear infinite}
@keyframes gd-shine{from{background-position:100% 0}to{background-position:0 0}}
@media (prefers-reduced-motion:reduce){.gd-shimmer{animation:none}.gd-collapse{transition:none}}
@keyframes gd-fade{from{opacity:0}to{opacity:1}}
@keyframes gd-out{to{opacity:0}}
@keyframes gd-pop{from{opacity:0;transform:translateY(16px) scale(.96)}to{opacity:1;transform:none}}
@keyframes gd-pop-out{to{opacity:0;transform:translateY(16px) scale(.96)}}
@keyframes gd-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.gd-overlay,.gd-panel,.gd-head *,.gd-body>*{animation:none!important}}
`;

export const JobGrnDetailsModal: React.FC<Props> = ({
  job,
  onClose,
  onSuccess,
  onAllocate,
}) => {
  const jobId = job.id;
  const allocations = job.allocations || [];
  const components = job.component_breakdown || [];
  const lifecycle = useMemo(() => getJobLifecycleRules(job), [job]);
  const isJobCompleted = String(job.status || "").trim().toLowerCase().includes("complet");
  const isStockReservedJob =
    job.sourceType === "reserved" || lifecycle.sourceType === "reserved";
  const isClosedForMaterialActions = isJobCompleted || isStockReservedJob;
  const completedViaSkipOps =
    isJobCompleted && String(job.job_notes || "").includes("[Skip Operations]");
  /** Pure vendor subcontract only — hybrid free-issue + subcontract keeps free-issue receive/allocate UI. */
  const isFullySubcontracted =
    !!job.is_fully_subcontracted ||
    job.sourceType === "subcontract_full" ||
    lifecycle.sourceType === "subcontract_full";
  const isVendorSourcedSubcontract =
    !!lifecycle.isPureVendorSubcontract || isVendorSourcedSubcontractJob(job);
  const isFreeIssueJob = Boolean(
    job.sourceType === "free_issue" ||
      !!job.item?.free_issue ||
      !!lifecycle.customerFreeIssuePending ||
      !!lifecycle.showFreeIssueReceive ||
      !!lifecycle.freeIssueMaterialReceived
  );
  const isSubcontractGrnMode =
    !!lifecycle.isPureVendorSubcontract || (isVendorSourcedSubcontract && !isFreeIssueJob);
  /** Free-issue + subcontract: only customer FI lines are received/assigned here; rest is vendor. */
  const isSubcontractFreeIssueHybrid =
    isFreeIssueJob &&
    (isFullySubcontracted || isVendorSourcedSubcontract || lifecycle.sourceType === "subcontract_full");
  const allLinkedPos = job.job_linked_purchase_orders || job.linked_purchase_orders || [];
  const subcontractLinkedPos = allLinkedPos.filter((po) => isSubcontractLinkedPo(po));
  const linkedPos =
    isSubcontractGrnMode && subcontractLinkedPos.length > 0 ? subcontractLinkedPos : allLinkedPos;
  const linkedGrns = useMemo(() => {
    const raw = job.job_linked_grns?.length
      ? job.job_linked_grns
      : linkedPos.flatMap((po) =>
          (po.grns || []).map((g) => ({
            ...g,
            po_id: po.id,
            po_number: po.po_number,
          }))
        );
    if (!isSubcontractGrnMode) return raw;
    // Vendor subcontract view: never list customer GRN-FREE receipts from other jobs.
    return raw.filter((g) => {
      const num = String(g.grn_number || "").toUpperCase();
      const po = String(g.po_number || "");
      return po !== "Free Issue" && !num.startsWith("GRN-FREE");
    });
  }, [job.job_linked_grns, linkedPos, isSubcontractGrnMode]);
  const customerId = job.customer_id;
  const customerName = job.customer_name || null;

  const [, setLoadingAvail] = useState(true);
  const [availRows, setAvailRows] = useState<AvailRow[]>([]);
  const [activeGrnNumber, setActiveGrnNumber] = useState<string | null>(null);

  const [allocationComp, setAllocationComp] = useState<JobComponentBreakdown | null>(null);
  const [allocateWizardOpen, setAllocateWizardOpen] = useState(false);
  const [allocateWizardComponents, setAllocateWizardComponents] = useState<
    JobComponentBreakdown[] | null
  >(null);
  const [wizardAssignContext, setWizardAssignContext] = useState<
    Record<number, StockAssignLineContext>
  >({});
  const [receiveModalComp, setReceiveModalComp] = useState<JobComponentBreakdown | null>(null);
  const [resolvingBreakage, setResolvingBreakage] = useState(false);
  const [allocatingAll, setAllocatingAll] = useState(false);

  // View More / View Less toggle for "Taken from customer (Allocated on Job)" section
  const [showTakenFromCustomer, setShowTakenFromCustomer] = useState(false);
  const [gdReady, setGdReady] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setGdReady(true), 500);
    return () => window.clearTimeout(timer);
  }, []);

  const activeBreakages = useMemo(() => {
    return (job.operation_jobs || []).filter((o) => o.active_tool_breakage_block);
  }, [job.operation_jobs]);

  const hasHaltOrBreakage = useMemo(() => {
    return (
      activeBreakages.length > 0 ||
      Boolean(job.component_condition_summary?.some((s) => Number(s.destroyed || 0) > 0))
    );
  }, [activeBreakages, job.component_condition_summary]);

  // Collapsible banner for Operation Halted - auto-expand if there is an active halt
  const [bannerExpanded, setBannerExpanded] = useState(true);

  const buildStockAssignContext = (
    lines: JobComponentBreakdown[]
  ): Record<number, StockAssignLineContext> => {
    const ctx: Record<number, StockAssignLineContext> = {};
    for (const c of lines) {
      const req = Number(c.requiredQuantity || 0);
      const usable = allocatedQtyForItem(allocations, c.componentItemId);
      const destroyed = destroyedQtyForItem(allocations, c.componentItemId);
      const haltQty = pendingHaltQtyForComponent(
        activeBreakages,
        c.componentItemId,
        c.componentItemName
      );
      const brokenQty = Math.max(destroyed, haltQty);
      const qtyToAssign = replacementQtyToAssign(req, usable, destroyed, haltQty);
      ctx[c.componentItemId] = {
        bomRequired: req,
        onJobUsable: usable,
        brokenQty,
        qtyToAssign,
      };
    }
    return ctx;
  };

  const openStockAssignWizard = (scope?: JobComponentBreakdown[]) => {
    if (isClosedForMaterialActions) return;
    const lines =
      scope ??
      components.filter((c) => {
        if (isSubcontractFreeIssueHybrid && c.availabilitySource !== "customer_free_issue_grn") {
          return false;
        }
        return true;
      });
    if (!lines.length) {
      toast.error("No BOM components to assign.");
      return;
    }
    setWizardAssignContext(buildStockAssignContext(lines));
    setAllocateWizardComponents(lines);
    setAllocateWizardOpen(true);
  };

  const gdClose = (e: React.MouseEvent<HTMLElement>) => {
    const overlay = e.currentTarget.closest(".gd-overlay");
    if (!overlay) {
      onClose();
      return;
    }
    overlay.classList.add("gd-closing");
    window.setTimeout(onClose, 220);
  };

  const componentLabelByItemId = useMemo(
    () => new Map(components.map((c) => [c.componentItemId, c.componentItemName])),
    [components]
  );

  const allocatedRows = useMemo(() => {
    const scopedJobIds = new Set<number>([
      Number(jobId),
      Number((job as any).parent_job_id || 0),
      ...((job.operation_jobs || []).map((o) => Number(o.id)).filter((id) => id > 0)),
    ].filter((id) => id > 0));

    return allocations
      .filter((a) => {
        if (!isFreeIssueJob) return true;
        const gr = a.grnItem?.goodsReceipt;
        if (!gr) return true;
        const grnNumber = String(gr.grnNumber || "").toUpperCase();
        if (!grnNumber.startsWith("GRN-FREE-")) return true;
        const grJobId = Number(gr.jobId || 0);
        if (grJobId > 0) return scopedJobIds.has(grJobId);
        const poJobId = Number(
          (gr as any).purchaseOrder?.salesOrderItemJobId ||
            (gr as any).purchaseOrder?.sales_order_item_job_id ||
            0
        );
        if (poJobId > 0) return scopedJobIds.has(poJobId);
        return false;
      })
      .map((a) => {
      const isUnbatched = a.grnItemId == null && !a.grnItem;
      const grnNumber =
        a.grnItem?.goodsReceipt?.grnNumber ||
        a.grnNumber ||
        null;
      const grn = isUnbatched
        ? "Warehouse on-hand (no GRN)"
        : grnNumber ?? (a.grnItemId != null ? `GRN-Item-${a.grnItemId}` : "—");
      const allocItemId = Number(
        a.itemId ??
          a.item?.id ??
          (a.grnItem as any)?.itemId ??
          (a.grnItem as any)?.item?.id ??
          0
      );
      const inventory =
        (allocItemId > 0 ? componentLabelByItemId.get(allocItemId) : undefined) ||
        a.inventoryName ||
        (a.grnItem as any)?.item?.itemName ||
        a.item?.itemName ||
        a.grnItem?.itemDescription ||
        a.grnItem?.itemNumber ||
        "—";
      const po = isUnbatched
        ? "—"
        : a.grnItem?.goodsReceipt?.purchaseOrder?.poNumber ||
          a.poNumber ||
          "—";
      const receivedRaw =
        a.grnItem?.goodsReceipt?.createdAt ||
        a.grnItem?.goodsReceipt?.receivedDate ||
        a.receivedAt;
      const originalQty =
        Number(a.originalQuantityAllocated ?? 0) ||
        Number(a.quantityAllocated ?? a.quantity ?? 0) + Number(a.quantityDestroyed ?? 0) ||
        0;
      const receivedQty =
        Number((a.grnItem as any)?.quantityReceived ?? originalQty) || originalQty;

      const grnItemKey =
        a.grnItemId != null
          ? `grn:${a.grnItemId}`
          : isUnbatched
            ? `onhand:${a.itemId}`
            : `row:${a.id ?? grn}`;

      return {
        grnItemKey,
        grn: String(grn),
        hasGrn: !isUnbatched && grnNumber != null,
        inventory: String(inventory),
        qty: Number(a.quantityAllocated ?? a.quantity ?? 0) || 0,
        originalQty,
        receivedQty,
        qtyReused: Number(a.quantityReused || 0),
        qtyDestroyed: Number(a.quantityDestroyed || 0),
        po: po === "—" ? "" : String(po),
        receivedDate: isUnbatched
          ? "Opening / adjusted stock"
          : receivedRaw
            ? new Date(String(receivedRaw)).toLocaleDateString("en-GB")
            : "—",
      };
    });
  }, [allocations, componentLabelByItemId, isFreeIssueJob, jobId, job]);

  const groupedAllocatedRows = useMemo(() => {
    const byKey = new Map<
      string,
      {
        grnItemKey: string;
        grn: string;
        hasGrn: boolean;
        inventory: string;
        qty: number;
        originalQty: number;
        receivedQty: number;
        qtyReused: number;
        qtyDestroyed: number;
        po: string;
        receivedDate: string;
      }
    >();
    for (const row of allocatedRows) {
      const prev = byKey.get(row.grnItemKey);
      if (!prev) {
        byKey.set(row.grnItemKey, { ...row });
        continue;
      }
      prev.qty += row.qty;
      prev.originalQty += row.originalQty;
      prev.qtyReused += row.qtyReused;
      prev.qtyDestroyed += row.qtyDestroyed;
      prev.receivedQty = Math.max(prev.receivedQty, row.receivedQty);
    }
    return [...byKey.values()];
  }, [allocatedRows]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoadingAvail(true);
      try {
        const rows: AvailRow[] = [];
        const unique = new Map<number, string>();
        for (const c of components) {
          if (c.componentItemId) {
            unique.set(c.componentItemId, c.componentItemName || `Inventory #${c.componentItemId}`);
          }
        }
        for (const [id, name] of unique) {
          try {
            const data = await jobService.getAllocationOptions(jobId, id);
            const list = (data?.data ?? data?.options ?? []) as any[];
            for (const b of list) {
              const grn = b.goodsReceipt?.grnNumber || "N/A";
              const remaining = Number(b.remainingQty || 0) || 0;
              const receivedAt =
                b.goodsReceipt?.createdAt ||
                b.goodsReceipt?.created_at ||
                b.goodsReceipt?.receivedDate ||
                null;
              rows.push({
                component: name,
                grn: String(grn),
                hasGrn: grn !== "N/A",
                available: remaining,
                received: receivedAt ? new Date(receivedAt).toLocaleDateString("en-GB") : "—",
              });
            }
            const unbatched = Number(data?.unbatchedOnHand || 0);
            if (unbatched > 0) {
              rows.push({
                component: name,
                grn: "Warehouse on-hand (no GRN)",
                hasGrn: false,
                available: unbatched,
                received: "Opening / adjusted stock",
              });
            }
          } catch {
            /* skip */
          }
        }
        rows.sort((a, b) => `${a.component}${a.grn}`.localeCompare(`${b.component}${b.grn}`));
        if (!cancelled) setAvailRows(rows);
      } catch (err: any) {
        if (!cancelled) toast.error(err?.response?.data?.message || "Failed to load available GRNs");
      } finally {
        if (!cancelled) setLoadingAvail(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [jobId, components, isFreeIssueJob]);

  const allCompleted = useMemo(() => {
    if (components.length === 0) return true;
    const relevant = isSubcontractFreeIssueHybrid
      ? components.filter((c) => c.availabilitySource === "customer_free_issue_grn")
      : components;
    if (relevant.length === 0) return true;
    return relevant.every((c) => {
      const req = Number(c.requiredQuantity || 0);
      if (req <= 0) return true;
      const usable = allocatedQtyForItem(allocations, c.componentItemId);
      const destroyed = destroyedQtyForItem(allocations, c.componentItemId);
      const haltQty = pendingHaltQtyForComponent(
        activeBreakages,
        c.componentItemId,
        c.componentItemName
      );
      // Open halt for this line is never "Completed" — even if usable still shows BOM qty.
      if (haltQty > 0) return false;
      if (isClosedForMaterialActions) {
        const hist = jobComponentAllocationHistory(allocations, c.componentItemId);
        return completedJobComponentSatisfied(req, hist.used);
      }
      return componentLineSatisfied(req, effectiveUsableOnJob(usable, destroyed, haltQty));
    });
  }, [components, allocations, activeBreakages, isSubcontractFreeIssueHybrid, isClosedForMaterialActions]);

  const openPo = (comp: JobComponentBreakdown, isBlank: boolean) => {
    if (isClosedForMaterialActions) return;
    const usable = allocatedQtyForItem(allocations, comp.componentItemId);
    const destroyed = destroyedQtyForItem(allocations, comp.componentItemId);
    const haltQty = pendingHaltQtyForComponent(
      activeBreakages,
      comp.componentItemId,
      comp.componentItemName
    );
    const effective = effectiveUsableOnJob(usable, destroyed, haltQty);
    const req = Number(comp.requiredQuantity || 0);
    const fullNeed = Math.max(
      1,
      unitsStillToAssign(req, effective, destroyed) || usableStillNeeded(req, effective)
    );
    const blankOnHand = Number(comp.blankPoGrnRemainingQty ?? 0);
    const warehouseOnHand = warehouseBatchAvail(comp, availRows);
    const qty = isBlank
      ? blankOnHand > 0 && blankOnHand < fullNeed
        ? Math.max(1, fullNeed - blankOnHand)
        : fullNeed
      : warehouseOnHand > 0 && warehouseOnHand < fullNeed
        ? Math.max(1, fullNeed - warehouseOnHand)
        : fullNeed;
    openJobPurchaseOrderDraft({
      jobId,
      jobNumber: job.job_number,
      parentItemTitle: job.item_title,
      quantity: qty,
      salesOrderId: job.sales_order_id,
      is_free_issue: isBlank,
      // Only blank/customer replacement POs sync as SO additional cost — not normal warehouse POs.
      isReplacement: isBlank,
      customer_id: isBlank ? (customerId ?? null) : null,
      customer_name: isBlank ? (customerName ?? null) : null,
      shortageLines: [
        {
          componentItemId: comp.componentItemId,
          componentName: comp.componentItemName,
          quantity: qty,
          unitPrice: Number(comp.componentPrice || 0),
        },
      ],
    });
  };

  const openLinkedPoForComponent = (comp: JobComponentBreakdown) => {
    const name = String(comp.componentItemName || "").trim().toLowerCase();
    const openPos = linkedPos.filter((po) => {
      const s = String(po.status || "").toLowerCase();
      const r = String(po.receiving_status || "").toLowerCase();
      if (s.includes("cancel")) return false;
      if ((s.includes("received") || r.includes("received")) && !s.includes("partial") && !r.includes("partial")) {
        return false;
      }
      return true;
    });
    const matched =
      openPos.find((po) => {
        const label = String(po.item_label || "").trim().toLowerCase();
        return label && name && (label.includes(name) || name.includes(label));
      }) ||
      openPos[0] ||
      linkedPos[0];
    if (matched?.id) {
      window.open(`/purchase-orders/edit/${matched.id}`, "_blank", "noopener,noreferrer");
      return;
    }
    toast.error("No linked purchase order found for this component.");
  };

  /** Hide “Resources Allocated” while a tool-breakage halt is open or BOM lines are short after destroy. */
  const showResourcesAllocatedBadge = useMemo(() => {
    if (activeBreakages.length > 0) return false;
    // Hybrid FI + subcontract: receive auto-assigns — treat FI-complete as allocated.
    if (isSubcontractFreeIssueHybrid && allCompleted) return true;
    if (!job.resources_allocated) return false;
    return allCompleted;
  }, [
    job.resources_allocated,
    activeBreakages.length,
    allCompleted,
    isSubcontractFreeIssueHybrid,
  ]);

  const breakageReadyToResolve = useMemo(() => {
    if (activeBreakages.length === 0) return false;
    const relevant = isSubcontractFreeIssueHybrid
      ? components.filter((c) => c.availabilitySource === "customer_free_issue_grn")
      : components;
    return relevant.every((c) => {
      const req = Number(c.requiredQuantity || 0);
      if (req <= 0) return true;
      // Raw usable on job — do not subtract open halt qty (that created a catch-22:
      // Assign Material restores BOM coverage but Resolve never appeared).
      const usable = allocatedQtyForItem(allocations, c.componentItemId);
      return componentLineSatisfied(req, usable);
    });
  }, [activeBreakages, components, allocations, isSubcontractFreeIssueHybrid]);

  const handleResolveOperation = async () => {
    const op = activeBreakages[0];
    if (!op?.active_tool_breakage_block) return;
    if (!breakageReadyToResolve) {
      toast.error("Assign replacement stock for every BOM line before resolving the operation.");
      return;
    }
    const block = op.active_tool_breakage_block;
    setResolvingBreakage(true);
    try {
      await machinistPortalService.resolveToolBlock(op.id, {
        toolId: block.id,
        toolName: block.toolName,
        replacementNotes: "Replacement allocated via View GRN details — operation unlocked.",
        replacementItemId: block.toolItemId ?? undefined,
        replacementQuantity: 0,
      });
      toast.success("Resources allocated, operation unlocked for the machinist.");
      if (onSuccess) onSuccess();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not resolve operation");
    } finally {
      setResolvingBreakage(false);
    }
  };

  const handleLockResources = async () => {
    if (!allCompleted) {
      toast.error("Assign the full required quantity on every BOM line before allocating resources.");
      openStockAssignWizard();
      return;
    }
    if (onAllocate) {
      onClose();
      onAllocate();
      return;
    }
    setAllocatingAll(true);
    try {
      const res = await jobService.toggleResourceAllocation(jobId, true);
      toast.success(res?.message || "Resources allocated, job is ready for production.");
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to allocate resources.");
    } finally {
      setAllocatingAll(false);
    }
  };

  const customerPoolQtyForComp = (c: JobComponentBreakdown) => {
    const pool = Number(c.extraMaterialPoolQty ?? 0);
    if (pool > 0) return pool;
    const grnFree = Number(c.freeIssueGrnRemainingQty ?? 0);
    const blankPo = Number(c.blankPoGrnRemainingQty ?? 0);
    return grnFree + blankPo;
  };

  const warehouseAvailForComp = (c: JobComponentBreakdown) => {
    const fromAvailRows = warehouseStockAvail(c, availRows);
    const fromApi =
      c.warehouseAvailableQty != null ? Math.max(0, Number(c.warehouseAvailableQty) || 0) : 0;
    // Prefer the larger figure so a stale API 0 cannot hide live GRN / on-hand rows.
    return Math.max(fromApi, fromAvailRows);
  };

  const getInStockForComp = (c: JobComponentBreakdown) => {
    if (isFreeIssueJob && c.availabilitySource === "customer_free_issue_grn") {
      return customerPoolQtyForComp(c);
    }
    return warehouseAvailForComp(c);
  };

  const totalJobQty = job.ordered_qty || job.item_quantity || job.total_order || 1;

  const isStockReserved =
    lifecycle.sourceType === "reserved" ||
    job.sourceType === "reserved" ||
    String(job.item?.fulfillment_mode || (job as any).fulfillment_mode || "").toUpperCase() === "STOCK_RESERVED" ||
    String(job.job_notes || "").includes("allocated from warehouse stock") ||
    String(job.job_notes || "").includes("Job completed — reserved from warehouse") ||
    String(job.job_notes || "").includes("Fulfilled using Warehouse Stock");

  if (isStockReserved) {
    const reservedQty = Number(job.produced_qty || job.ordered_qty || totalJobQty);
    return (
      <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-150">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden">
          <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-4 border-b border-gray-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-700" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  Stock Reserved Allocation
                </h2>
                <p className="text-xs text-gray-500 font-medium">
                  JOB #{job.job_number || job.id} · SO #{job.sales_order_number || job.sales_order_id || "—"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-6 space-y-4">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4">
              <p className="text-sm font-semibold text-emerald-900">
                Fulfilled directly from warehouse stock
              </p>
              <p className="text-xs text-emerald-800 mt-1">
                Finished units were reserved directly from warehouse inventory to satisfy this order. No manufacturing routing, subcontract purchase order, or raw material goods receipt (GRN) is required.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-gray-50 rounded-xl p-3 border border-gray-200">
                <span className="text-gray-500 block">Item</span>
                <span className="font-bold text-gray-900 text-sm truncate block">{job.item_title || "Finished good"}</span>
              </div>
              <div className="bg-gray-50 rounded-xl p-3 border border-gray-200">
                <span className="text-gray-500 block">Reserved Quantity</span>
                <span className="font-bold text-emerald-700 text-sm">{reservedQty} unit(s)</span>
              </div>
            </div>
          </div>
          <div className="flex justify-end px-6 py-4 bg-gray-50 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-100 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isSubcontractGrnMode) {
    return (
      <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-150">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
          <div className="flex items-start justify-between gap-3 px-8 pt-7 pb-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
                Subcontract GRN Details
              </h2>
              <p className="text-xs sm:text-sm text-gray-500 mt-1 font-medium flex flex-wrap items-center gap-x-4">
                <span>JOB # {job.job_number || job.id}</span>
                <span>Total QTY: {totalJobQty}</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-200">
                  {isFullySubcontracted ? "Fully Subcontracted" : "Subcontracted"}
                </span>
              </p>
              <p className="text-xs text-gray-500 mt-2 max-w-xl">
                Warehouse allocate is not used for vendor-sourced subcontract quantities. Track the
                linked purchase order and received quantities below.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto min-w-0 px-4 sm:px-8 py-3 space-y-5">
            <section>
              <h3 className="text-sm sm:text-base font-bold text-gray-900 mb-2.5">Linked Items</h3>
              <div className="rounded-xl border border-gray-200 overflow-x-auto bg-white">
                {linkedPos.length === 0 ? (
                  <p className="py-8 text-center text-gray-400 text-xs px-4">
                    No purchase order linked yet. Create a subcontract PO from the job header, then receive against
                    it to generate a GRN.
                  </p>
                ) : (
                  <table className="w-full text-xs sm:text-sm">
                    <thead className="bg-white border-b border-gray-200">
                      <tr className="text-gray-500 font-semibold text-xs">
                        <th className="py-3.5 px-5 text-left font-medium">Item</th>
                        <th className="py-3.5 px-5 text-center font-medium">Required</th>
                        <th className="py-3.5 px-5 text-center font-medium">On Job</th>
                        <th className="py-3.5 px-5 text-center font-medium">In Stock</th>
                        <th className="py-3.5 px-5 text-center font-medium">PO Status</th>
                        <th className="py-3.5 px-5 text-center font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {linkedPos.map((po) => {
                        const itemLabel =
                          po.item_label ||
                          job.item_title ||
                          "Finished goods";
                        const required = Number(po.item_quantity) || totalJobQty;
                        const receivedFromGrns = linkedGrns
                          .filter((g) => Number(g.po_id) === Number(po.id))
                          .reduce((sum, g) => sum + (Number(g.quantity) || 0), 0);
                        const receivingLower = String(po.receiving_status || po.status || "").toLowerCase();
                        const fullyReceived =
                          receivingLower.includes("received") && !receivingLower.includes("partial");
                        const produced = Number(job.produced_qty) || 0;
                        const onJob = fullyReceived
                          ? required
                          : Math.min(required, Math.max(receivedFromGrns, produced));
                        const inStock = fullyReceived
                          ? required
                          : Math.min(required, receivedFromGrns || (job.inventory_posted_at ? produced : 0));
                        const complete = required > 0 && onJob >= required;
                        const poStatus = formatLinkedPurchaseOrderStatus(po);
                        const poStatusLower = poStatus.toLowerCase();
                        const poStatusClass =
                          poStatusLower.includes("received") && !poStatusLower.includes("partial")
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                            : poStatusLower.includes("partial")
                              ? "bg-amber-50 text-amber-900 border-amber-200"
                              : "bg-purple-50 text-purple-900 border-purple-200";
                        return (
                          <tr key={po.id} className="hover:bg-gray-50/60 transition-colors">
                            <td className="py-3.5 px-5 text-left">
                              <div className="font-semibold text-gray-900">{itemLabel}</div>
                              <div className="text-[10px] text-gray-400 font-medium mt-0.5">
                                {po.po_number || `PO #${po.id}`}
                              </div>
                            </td>
                            <td className="py-3.5 px-5 text-center font-medium text-gray-800">{required}</td>
                            <td className="py-3.5 px-5 text-center">
                              {complete ? (
                                <span className="font-bold text-[#15803D]">{onJob}</span>
                              ) : (
                                <span className="font-bold text-[#990000]">{onJob}</span>
                              )}
                            </td>
                            <td className="py-3.5 px-5 text-center font-medium text-gray-800">{inStock}</td>
                            <td className="py-3.5 px-5 text-center">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${poStatusClass}`}
                              >
                                {poStatus}
                              </span>
                            </td>
                            <td className="py-3.5 px-5 text-center">
                              <div className="inline-flex flex-col items-center gap-1.5">
                                {isJobCompleted && (complete || fullyReceived) ? (
                                  <span className="inline-flex items-center px-3 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                    Completed
                                  </span>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() =>
                                    window.open(`/purchase-orders/edit/${po.id}`, "_blank", "noopener,noreferrer")
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-purple-50 text-purple-900 border border-purple-200 hover:bg-purple-100"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  {po.po_number || `PO #${po.id}`}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </section>

            <section>
              <h3 className="text-sm sm:text-base font-bold text-gray-900 mb-2.5">Goods Receipts (GRN)</h3>
              <div className="rounded-xl border border-gray-200 overflow-x-auto bg-white">
                {linkedGrns.length === 0 ? (
                  <div className="py-8 px-5 text-center space-y-2">
                    <Package className="w-8 h-8 text-gray-300 mx-auto" />
                    <p className="text-xs text-gray-400">
                      No GRNs yet. Receive the linked purchase order to create a goods receipt for this subcontracted
                      job.
                    </p>
                  </div>
                ) : (
                  <table className="w-full text-xs sm:text-sm">
                    <thead className="bg-white border-b border-gray-200">
                      <tr className="text-gray-500 font-semibold text-xs">
                        <th className="py-3.5 px-5 text-left font-medium">GRN</th>
                        <th className="py-3.5 px-5 text-left font-medium">Item</th>
                        <th className="py-3.5 px-5 text-center font-medium">Qty</th>
                        <th className="py-3.5 px-5 text-center font-medium">Received</th>
                        <th className="py-3.5 px-5 text-center font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {linkedGrns.map((g) => {
                        const itemLabel =
                          g.item_label ||
                          job.item_title ||
                          "Finished goods";
                        const qty = Number(g.quantity) || totalJobQty;
                        return (
                          <tr key={g.id || g.grn_number} className="hover:bg-gray-50/60 transition-colors">
                            <td className="py-3.5 px-5 text-left font-semibold text-gray-900">
                              {g.grn_number ? (
                                <button
                                  type="button"
                                  onClick={() => setActiveGrnNumber(g.grn_number)}
                                  className="text-gray-900 hover:text-indigo-600 hover:underline font-bold text-left focus:outline-none"
                                  title="View goods receipt"
                                >
                                  {g.grn_number}
                                </button>
                              ) : (
                                `GRN #${g.id}`
                              )}
                            </td>
                            <td className="py-3.5 px-5 text-left">
                              <div className="font-medium text-gray-900">{itemLabel}</div>
                              {g.po_number ? (
                                <div className="text-[10px] text-gray-400 font-medium mt-0.5">{g.po_number}</div>
                              ) : null}
                            </td>
                            <td className="py-3.5 px-5 text-center font-semibold text-gray-800">{qty}</td>
                            <td className="py-3.5 px-5 text-center text-gray-700">
                              {g.received_date
                                ? new Date(String(g.received_date)).toLocaleDateString("en-GB")
                                : "—"}
                            </td>
                            <td className="py-3.5 px-5 text-center">
                              {g.grn_number ? (
                                <button
                                  type="button"
                                  onClick={() => setActiveGrnNumber(g.grn_number)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-900 border border-indigo-200 hover:bg-indigo-100"
                                >
                                  View GRN
                                </button>
                              ) : (
                                <span className="text-gray-400 text-xs">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          </div>

          <div className="px-8 py-4 border-t border-gray-100 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-800 hover:bg-gray-50"
            >
              Close
            </button>
          </div>
        </div>

        {activeGrnNumber && (
          <ViewGrnModal grnNumber={activeGrnNumber} onClose={() => setActiveGrnNumber(null)} />
        )}
      </div>
    );
  }

  const allocationModalTitle = isSubcontractFreeIssueHybrid
    ? "Customer Free Issue Allocation"
    : isFreeIssueJob
      ? "Customer Free Issue Allocation"
      : "Stock Allocation Details";

  const allocationScopeLabel = isSubcontractFreeIssueHybrid
    ? "Free-issue from customer · rest via subcontractor"
    : isFreeIssueJob
      ? "BOM Components only"
      : "All Components";

  return (
    <div className="gd-overlay fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-black/20 backdrop-blur-[4px]"><style>{GD_CSS}</style>
      <div
        className={`gd-panel bg-white rounded-[14px] shadow-xl ring-1 ring-black/5 w-full max-w-[min(100%,920px)] max-h-[90vh] flex flex-col overflow-hidden ${jobAllocPoppins}`}
      >
        {/* Modal Header */}
        <div
          className="gd-head relative flex items-start justify-between gap-4 px-5 sm:px-6 py-5 bg-[#A00000] shadow-[inset_0_4px_11px_4px_#0000001F] rounded-t-[14px]"
        >
          <div className="flex items-start gap-3 min-w-0 pr-10">
            <img
              src={stockAllocationIcon}
              alt=""
              className="h-9 w-9 sm:h-10 sm:w-10 shrink-0 object-contain"
            />
            <div className="min-w-0">
              <h2 className="text-[22px] sm:text-[27px] font-bold leading-tight text-white">
                {allocationModalTitle}
              </h2>
              <div
                className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] sm:text-[16px] font-semibold leading-none text-white"
              >
                <span>JOB # {job.job_number || job.id}</span>
                <span>Total QTY: {totalJobQty}</span>
                <span>{allocationScopeLabel}</span>
                {isClosedForMaterialActions && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/25 border border-emerald-200/60 px-2.5 py-1 text-xs font-bold text-white">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {isStockReservedJob
                      ? "Reserved from Stock"
                      : completedViaSkipOps
                        ? "Completed (Operations Skipped)"
                        : "Job Completed"}
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={gdClose}
            className="absolute right-4 top-4 text-white/90 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="gd-body flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4" data-loading={!gdReady}>
          {!gdReady && (
            <div className="gd-skel space-y-4" aria-hidden="true">
              <div className="gd-shimmer h-24" />
              <div className="gd-shimmer h-6 w-44" />
              <div className="gd-shimmer h-32" />
              <div className="gd-shimmer h-10" />
            </div>
          )}
          {isClosedForMaterialActions && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-start gap-2.5 text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm leading-snug">
                <p className="font-bold">
                  {isStockReservedJob
                    ? "Fulfilled from Reserved Warehouse Stock"
                    : completedViaSkipOps
                      ? "Job Completed — Operations Skipped"
                      : "Job Completed"}
                </p>
                <p className="text-emerald-800/90 mt-0.5">
                  {isStockReservedJob
                    ? "This job is reserved directly from finished-goods stock. Required BOM component quantities are shown below for reference; material assignment and purchase order creation are not required."
                    : completedViaSkipOps
                      ? "Remaining operations were skipped and finished goods were posted to inventory. Material assignment and purchase order creation are no longer required."
                      : "This job is marked complete. The table below shows how many BOM units were used, returned to the warehouse, and broken."}
                </p>
              </div>
            </div>
          )}

          {/* Operation Halted Banner — only while an active shop-floor block exists (not historical destroy rows) */}
          {!isClosedForMaterialActions && activeBreakages.length > 0 && (
            <div className="rounded-xl border border-[#FEE2E2] bg-[#FFF1F2] overflow-hidden transition-all">
              <button
                type="button"
                onClick={() => setBannerExpanded((prev) => !prev)}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#FEE2E2]/30 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-[#990000] flex-shrink-0" />
                  <span className="text-xs sm:text-sm font-bold text-[#990000]">
                    Operation Halted - Assign Replacement Material
                  </span>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-[#990000] transition-transform duration-200 ${
                    bannerExpanded ? "rotate-180" : ""
                  }`}
                />
              </button>
              {bannerExpanded && (
                <div className="px-5 pb-4 pt-1 text-xs text-[#990000]/90 border-t border-[#FEE2E2]/60 space-y-2.5">
                  <p>
                    Tool breakage or destroyed parts reported on the shop floor. Assign replacement material for each
                    BOM line below to clear the halt.
                  </p>
                  {activeBreakages.map((op, idx) => {
                    const block = op.active_tool_breakage_block;
                    return (
                      <div key={idx} className="bg-white/80 p-2.5 rounded-lg border border-[#FEE2E2] text-xs space-y-1">
                        <div className="flex items-center justify-between font-bold text-gray-900">
                          <span>{op.operation_name || `Operation #${op.id}`}</span>
                          <span className="text-[#990000] font-semibold">
                            {block?.toolName || "Tool / Material"} (Qty: {block?.brokenQuantity ?? 1})
                          </span>
                        </div>
                        {block?.notes && <p className="text-gray-600 italic">Note: {block.notes}</p>}
                      </div>
                    );
                  })}
                  {breakageReadyToResolve && (
                    <button
                      type="button"
                      disabled={resolvingBreakage}
                      onClick={() => void handleResolveOperation()}
                      className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg transition-colors shadow-sm"
                    >
                      {resolvingBreakage ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      Resolve Operation &amp; Unlock Shop Floor
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Section: BOM Components */}
          <section>
            <h3 className={`${jobAllocSectionTitle} mb-3`}>BOM Components</h3>
            <div className={jobAllocTableShell}>
              <table className="w-full min-w-[640px]">
                <thead>
                  <tr className={jobAllocTableHeadRow}>
                    <th className={jobAllocThLeft}>Component</th>
                    <th className={jobAllocThLeft}>Inventory category</th>
                    <th className={jobAllocThCenter}>Required</th>
                    {isClosedForMaterialActions ? (
                      <>
                        <th className={jobAllocThCenter}>Used</th>
                        <th className={jobAllocThCenter}>Returned</th>
                        <th className={jobAllocThCenter}>Broken</th>
                      </>
                    ) : (
                      <>
                        <th className={jobAllocThCenter}>On Job</th>
                        <th className={jobAllocThCenter}>
                          {isFreeIssueJob ? "Customer pool" : "In Stock"}
                        </th>
                      </>
                    )}
                    <th className={jobAllocThCenter}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {components.length === 0 ? (
                    <tr>
                      <td colSpan={isClosedForMaterialActions ? 7 : 6} className="py-8 text-center text-gray-400 text-xs">
                        No BOM components found for this job.
                      </td>
                    </tr>
                  ) : (
                    components.map((c) => {
                      const req = Number(c.requiredQuantity || 0);
                      const usable = allocatedQtyForItem(allocations, c.componentItemId);
                      const destroyed = destroyedQtyForItem(allocations, c.componentItemId);
                      const history = jobComponentAllocationHistory(allocations, c.componentItemId);
                      const haltQty = pendingHaltQtyForComponent(
                        activeBreakages,
                        c.componentItemId,
                        c.componentItemName
                      );
                      const haltOpCount = pendingHaltOperationCountForComponent(
                        activeBreakages,
                        c.componentItemId,
                        c.componentItemName
                      );
                      const inStock = getInStockForComp(c);
                      const isCustomerFreeIssueLine =
                        c.availabilitySource === "customer_free_issue_grn";
                      /** On free-issue + subcontract jobs, non-FI BOM is covered by the subcontractor. */
                      const vendorCoversLine = isSubcontractFreeIssueHybrid && !isCustomerFreeIssueLine;
                      const lineCovered = isClosedForMaterialActions
                        ? completedJobComponentSatisfied(req, history.used)
                        : componentLineSatisfied(req, usable);
                      // Never show green Completed while this line has an open tool-breakage halt.
                      const isComplete = !vendorCoversLine && lineCovered && haltQty === 0;
                      const awaitingHaltResolve = !vendorCoversLine && haltQty > 0 && lineCovered;
                      const stillNeeded =
                        isComplete || awaitingHaltResolve
                          ? 0
                          : replacementQtyToAssign(req, usable, destroyed, haltQty);
                      const incoming = Number(c.incomingQuantity || 0);
                      const openBlankPo = Number(c.openBlankPoQty || 0);
                      /**
                       * Allow creating a vendor PO whenever the line still needs quantity,
                       * even if warehouse stock is available (so users can procure for the job
                       * rather than consuming warehouse inventory).
                       */
                      const canCreateVendorPo =
                        !isComplete &&
                        !awaitingHaltResolve &&
                        stillNeeded > 0;
                      const rowActions = isClosedForMaterialActions || vendorCoversLine
                        ? {
                            showAssign: false,
                            showBlankPo: false,
                            showVendorPo: false,
                            showReceive: false,
                          }
                        : isFreeIssueJob && isCustomerFreeIssueLine
                          ? freeIssueRowActions(
                              c,
                              job,
                              availRows,
                              hasHaltOrBreakage,
                              usable,
                              req
                            )
                          : {
                              showAssign:
                                !isComplete &&
                                !awaitingHaltResolve &&
                                stillNeeded > 0 &&
                                inStock > 0,
                              showReassign:
                                isComplete &&
                                !showResourcesAllocatedBadge &&
                                !awaitingHaltResolve,
                              showBlankPo: false,
                              showVendorPo: canCreateVendorPo,
                              showReceive: false,
                            };

                      return (
                        <tr key={c.componentItemId} className={jobAllocBodyRow}>
                          <td className={jobAllocComponentCell}>
                            {c.componentItemName || `Item #${c.componentItemId}`}
                          </td>
                          <td className="py-3 px-3 sm:px-4 text-left align-top">
                            <div className={jobAllocCategoryLabel}>{componentInventoryCategoryLabel(c)}</div>
                            {isCustomerFreeIssueLine ? (
                              <span className="inline-flex mt-1.5 items-center px-2 py-0.5 rounded-[13px] text-[10px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                                Customer free issue
                              </span>
                            ) : vendorCoversLine ? (
                              <span
                                className="inline-flex mt-1.5 items-center px-2 py-0.5 rounded-[13px] text-[10px] font-medium bg-purple-50 text-purple-800 border border-purple-200"
                                title="Subcontractor supplies this line"
                              >
                                Subcontractor
                              </span>
                            ) : (
                              <span className={jobAllocWarehouseTag}>Warehouse stock</span>
                            )}
                          </td>
                          <td className={jobAllocNumCell}>{req}</td>
                          {isClosedForMaterialActions ? (
                            <>
                              <td className={`${jobAllocNumCell} font-semibold`}>
                                <span className={isComplete ? "font-bold text-[#1F9852]" : "font-semibold text-gray-700"}>
                                  {history.used}
                                </span>
                              </td>
                              <td className={jobAllocNumCell}>{history.returned}</td>
                              <td className={jobAllocNumCell}>
                                <span className={history.broken > 0 ? "font-semibold text-red-600" : undefined}>
                                  {history.broken}
                                </span>
                              </td>
                            </>
                          ) : (
                            <>
                          <td className={`${jobAllocNumCell} font-semibold`}>
                            {vendorCoversLine ? (
                              <span className="text-xs font-semibold text-purple-800">Vendor</span>
                            ) : isComplete ? (
                              <span className="font-bold text-[#1F9852]">{usable}</span>
                            ) : awaitingHaltResolve ? (
                              <span
                                className="font-bold text-amber-800 inline-flex items-center justify-center gap-1.5"
                                title="BOM qty is on the job — resolve the shop-floor halt to continue"
                              >
                                {usable}
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                              </span>
                            ) : (
                              <div className="inline-flex flex-col items-center gap-0.5">
                                <span className="font-bold text-[#990000] inline-flex items-center justify-center gap-1.5">
                                  {usable}
                                  {req > 0 && usable < req ? (
                                    <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626]" />
                                  ) : null}
                                </span>
                                {haltQty > 0 ? (
                                  <span
                                    className="text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 rounded px-1.5 py-0.5 text-center leading-tight"
                                    title="Halt qty is summed across operations sharing this BOM line — not always physical pieces on the floor"
                                  >
                                    {req > usable ? `${req - usable} short on job` : "Halt open"}
                                    {haltOpCount > 0
                                      ? ` · ${haltOpCount} op${haltOpCount === 1 ? "" : "s"} halted`
                                      : null}
                                  </span>
                                ) : destroyed > 0 ? (
                                  <span className="text-[10px] font-semibold text-red-600">
                                    {destroyed} destroyed
                                  </span>
                                ) : null}
                              </div>
                            )}
                          </td>
                          <td className={jobAllocNumCell}>
                            {vendorCoversLine ? (
                              <span className="text-xs text-gray-500">Via subcontract</span>
                            ) : isFreeIssueJob && isCustomerFreeIssueLine ? (
                              <>
                                <span className="block">{customerPoolQtyForComp(c)}</span>
                                <span
                                  className={`block text-[10px] font-semibold mt-0.5 ${
                                    warehouseAvailForComp(c) > 0 ? "text-blue-600" : "text-gray-400 font-normal"
                                  }`}
                                >
                                  {warehouseAvailForComp(c) > 0
                                    ? `+${warehouseAvailForComp(c)} warehouse`
                                    : "0 warehouse"}
                                </span>
                              </>
                            ) : (
                              inStock
                            )}
                          </td>
                            </>
                          )}
                          <td className="py-3 px-3 sm:px-4 text-center align-middle">
                            <div className="flex flex-wrap items-center justify-center gap-2">
                              {vendorCoversLine ? (
                                <span className="bg-purple-50 text-purple-900 border border-purple-200 text-xs font-bold px-4 py-2 rounded-[13px]">
                                  Subcontractor
                                </span>
                              ) : isComplete ? (
                                <button type="button" className={jobAllocCompletedPill}>
                                  Completed
                                </button>
                              ) : isStockReservedJob ? (
                                <button type="button" className={jobAllocCompletedPill}>
                                  Reserved
                                </button>
                              ) : isClosedForMaterialActions ? (
                                <span
                                  className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200"
                                  title={`Job was closed/completed with ${history.used} of ${req} required used`}
                                >
                                  Incomplete ({history.used}/{req})
                                </span>
                              ) : awaitingHaltResolve ? (
                                <span
                                  className="bg-amber-50 text-amber-900 border border-amber-300 text-xs font-bold px-4 py-2 rounded-lg inline-flex items-center gap-1.5"
                                  title="BOM qty is covered — use Resolve Operation above to clear the shop-floor halt"
                                >
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Replacement ready — resolve halt
                                </span>
                              ) : (
                                <>
                                  {rowActions.showAssign ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (isFreeIssueJob && isCustomerFreeIssueLine) {
                                          setAllocationComp(c);
                                        } else {
                                          openStockAssignWizard([c]);
                                        }
                                      }}
                                      className={jobAllocAssignRowBtn}
                                      title={
                                        usable > 0 && inStock > 0 && stillNeeded > 0
                                          ? "Edit GRN batch assignment for this BOM line"
                                          : "Choose GRN batches and quantities for this BOM line"
                                      }
                                    >
                                      Assign
                                    </button>
                                  ) : (rowActions as any).showReassign ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (isFreeIssueJob && isCustomerFreeIssueLine) {
                                          setAllocationComp(c);
                                        } else {
                                          openStockAssignWizard([c]);
                                        }
                                      }}
                                      className="border border-[#A00000] text-[#A00000] hover:bg-[#FFE4E4]/40 text-xs font-bold px-3 py-1.5 rounded-xl transition-colors"
                                      title="Change or reassign GRN batches for this BOM line"
                                    >
                                      Reassign
                                    </button>
                                  ) : null}
                                  {rowActions.showReceive ? (
                                    <button
                                      type="button"
                                      onClick={() => setReceiveModalComp(c)}
                                      className="bg-[#FAF5FF] hover:bg-[#F3E8FF] text-[#7B136E] border border-[#E9D5FF] text-xs font-bold px-3.5 py-2 rounded-lg transition-colors inline-flex items-center gap-1.5"
                                      title="Receive initial customer free-issue material"
                                    >
                                      <PackagePlus className="w-3.5 h-3.5" />
                                      <span>Receive</span>
                                    </button>
                                  ) : null}
                                  {rowActions.showBlankPo ? (
                                    <button
                                      type="button"
                                      onClick={() => openPo(c, true)}
                                      className={jobAllocCreatePoBtn}
                                      title="Raise Blank PO for customer replacement material"
                                    >
                                      Blank PO
                                    </button>
                                  ) : null}
                                  {rowActions.showVendorPo ? (
                                    <button
                                      type="button"
                                      onClick={() => openPo(c, false)}
                                      className={jobAllocCreatePoBtn}
                                      title="Raise vendor purchase order"
                                    >
                                      Create PO
                                    </button>
                                  ) : null}
                                  {!rowActions.showReceive &&
                                  (incoming > 0 || openBlankPo > 0) ? (
                                    <button
                                      type="button"
                                      onClick={() => openLinkedPoForComponent(c)}
                                      className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 hover:bg-amber-100 hover:border-amber-300 transition-colors cursor-pointer inline-flex items-center gap-1.5"
                                      title="Open the linked purchase order"
                                    >
                                      <ExternalLink className="w-3 h-3 shrink-0" />
                                      PO raised · {incoming > 0 ? incoming : openBlankPo} still to receive
                                    </button>
                                  ) : null}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Action Row below BOM Components */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1 pb-1">
            <button
              type="button"
              onClick={() => setShowTakenFromCustomer((prev) => !prev)}
              className={jobAllocViewMoreBtn}
            >
              {showTakenFromCustomer ? "View Less" : "View More"}
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#A00000] transition-transform duration-300 ${showTakenFromCustomer ? "rotate-180" : ""}`}
              />
            </button>

            <div>
              {isClosedForMaterialActions ? (
                <span className={jobAllocResourcesAllocatedBadge}>
                  {isStockReservedJob
                    ? "Reserved from Stock"
                    : completedViaSkipOps
                      ? "Job Completed (Operations Skipped)"
                      : "Job Completed"}
                </span>
              ) : isSubcontractFreeIssueHybrid ? (
                showResourcesAllocatedBadge ? (
                  <span className={jobAllocResourcesAllocatedBadge}>Free issue assigned</span>
                ) : activeBreakages.length > 0 ? (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 max-w-md sm:max-w-none">
                    <span className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 text-xs font-semibold px-3 py-2 rounded-xl">
                      {allCompleted
                        ? "BOM qty is on the job — resolve the shop-floor halt above."
                        : "Assign replacement qty on each short BOM line before allocating resources."}
                    </span>
                    <button
                      type="button"
                      aria-disabled="true"
                      onClick={() => toast.error("Full required qty must be on the job and the halt cleared")}
                      className={`${jobAllocAllocateBtn} gd-alloc`}
                      title="Full required qty must be on the job and the halt cleared"
                    >
                      Allocate Resources
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] text-gray-500 bg-gray-50 border border-gray-200 text-xs sm:text-sm font-semibold px-4 py-2 rounded-xl">
                    Receive free-issue above — assigned automatically
                  </span>
                )
              ) : showResourcesAllocatedBadge ? (
                <span className={jobAllocResourcesAllocatedBadge}>Resources Allocated</span>
              ) : activeBreakages.length > 0 ? (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 max-w-md sm:max-w-none">
                  <span className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 text-xs font-semibold px-3 py-2 rounded-xl">
                    {allCompleted
                      ? "BOM qty is on the job — resolve the shop-floor halt above."
                      : "Assign replacement qty on each short BOM line before allocating resources."}
                  </span>
                  <button
                    type="button"
                    aria-disabled="true"
                    onClick={() => toast.error("Full required qty must be on the job and the halt cleared")}
                    className={`${jobAllocAllocateBtn} gd-alloc`}
                    title="Full required qty must be on the job and the halt cleared"
                  >
                    Allocate Resources
                  </button>
                </div>
              ) : isFreeIssueJob ? (
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] text-gray-400 hidden sm:inline">
                    Assign required materials above to allocate
                  </span>
                  <button
                    type="button"
                    aria-disabled="true"
                    onClick={() => toast.error("Assign all required materials above to enable resource allocation")}
                    className={`${jobAllocAllocateBtn} gd-alloc`}
                    title="Assign all required materials above to enable resource allocation"
                  >
                    Allocate Resources
                  </button>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:justify-end">
                  <button
                    type="button"
                    onClick={() => openStockAssignWizard()}
                    className={jobAllocChooseStockBtn}
                    style={jobAllocChooseStockBtnStyle}
                    title={
                      allCompleted && !showResourcesAllocatedBadge
                        ? "Reassign or change GRN batches for this job"
                        : "Pick GRN batches for all BOM lines (same screen as Assign material)"
                    }
                  >
                    {allCompleted && !showResourcesAllocatedBadge ? "Reassign stock" : "Choose stock & assign"}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      if (!allCompleted) {
                        toast.error("Assign full required qty on every BOM line first");
                        return;
                      }
                      e.currentTarget.blur();
                      void handleLockResources();
                    }}
                    aria-disabled={!allCompleted}
                    disabled={allocatingAll || showResourcesAllocatedBadge}
                    className={`${jobAllocAllocateBtn} gd-alloc`}
                    title={
                      allCompleted
                        ? "Lock assignments and mark the job ready for production"
                        : "Assign full required qty on every BOM line first"
                    }
                  >
                    {allocatingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    Allocate Resources
                  </button>
                </div>
              )}
            </div>
          </div>

          {showTakenFromCustomer && <div className={jobAllocSectionDivider} />}

          {/* Collapsible Section: Taken from customer (Allocated on Job) */}
          <div className={`gd-collapse ${showTakenFromCustomer ? "gd-open" : ""}`}>
            <div>
            <section className="pt-1">
              <h3 className={`${jobAllocSectionTitle} mb-1`}>
                {isFreeIssueJob ? "Taken from customer (Allocated on Job)" : "Allocated on Job"}
              </h3>
              <p className={`${jobAllocPoppins} text-[12px] sm:text-[13px] font-medium text-[#8B8B8B] mb-3`}>
                Rows appear here after you assign GRN batches or on-hand stock and save. Empty means nothing selected yet.
              </p>
              <div className={jobAllocTableShell}>
                <table className="w-full min-w-[720px]">
                  <thead>
                    <tr className={jobAllocTableHeadRow}>
                      <th className={jobAllocThLeft}>GRN</th>
                      <th className={jobAllocThLeft}>Inventory</th>
                      <th className={`${jobAllocThCenter} text-[#1F9852]`}>Current Qty</th>
                      <th className={`${jobAllocThCenter} text-[#F19B13]`}>Reused</th>
                      <th className={`${jobAllocThCenter} text-[#A00000]`}>Destroyed</th>
                      <th className={jobAllocThCenter}>PO</th>
                      <th className={`${jobAllocThCenter} text-[#1F9852]`}>Received</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groupedAllocatedRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-0">
                          <div
                            className={`flex flex-col items-center justify-center py-10 px-4 ${jobAllocPoppins}`}
                          >
                            <div className={jobAllocEmptyIconWrap}>
                              <img src={supplySummaryIcon} alt="" className="w-[31px] h-[31px] object-contain" />
                            </div>
                            <p className="text-[12px] font-medium leading-snug text-center text-[#858585] max-w-[320px]">
                              No allocations recorded yet. Use Assign or Choose stock &amp; assign above to select GRN
                              batches.
                            </p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      groupedAllocatedRows.map((r) => (
                        <tr key={r.grnItemKey} className={jobAllocBodyRow}>
                          <td className={jobAllocComponentCell}>
                            {r.hasGrn ? (
                              <button
                                type="button"
                                onClick={() => setActiveGrnNumber(r.grn)}
                                className="text-[#474747] hover:text-[#A00000] hover:underline text-left focus:outline-none"
                              >
                                {r.grn}
                              </button>
                            ) : (
                              r.grn
                            )}
                          </td>
                          <td className={jobAllocInventoryCell}>{r.inventory}</td>
                          <td className={`${jobAllocNumCell} font-semibold text-[#1F9852]`}>
                            {r.qtyDestroyed > 0 || r.qty < r.originalQty ? (
                              <span className="text-[#A00000]">{r.qty}</span>
                            ) : (
                              r.qty
                            )}
                          </td>
                          <td className={`${jobAllocNumCell} text-[#F19B13] font-medium`}>{r.qtyReused}</td>
                          <td className={`${jobAllocNumCell} text-[#A00000] font-medium`}>{r.qtyDestroyed}</td>
                          <td className={`${jobAllocNumCell} font-semibold text-[#A00000]`}>{r.po || ""}</td>
                          <td
                            className={jobAllocNumCell}
                            title={`Received: ${r.receivedDate}`}
                          >
                            {r.receivedQty}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="gd-foot px-4 sm:px-6 py-3 border-t border-[#F0F0F0] flex items-center justify-end gap-3 bg-white">
          <button
            type="button"
            onClick={gdClose}
            className={`${jobAllocPoppins} px-5 py-2 text-sm font-semibold text-[#474747] bg-white border border-[#DEDEDE] rounded-[12px] hover:bg-[#FAFAFA] transition-colors`}
          >
            Close
          </button>
        </div>
      </div>

      {/* Sub-modals */}
      {activeGrnNumber && (
        <ViewGrnModal grnNumber={activeGrnNumber} onClose={() => setActiveGrnNumber(null)} />
      )}

      {allocateWizardOpen && (
        <JobAllocateWizardModal
          jobId={jobId}
          components={allocateWizardComponents ?? components}
          assignContextByItemId={wizardAssignContext}
          lockResourcesOnConfirm={false}
          resourcesAllocated={Boolean(job.resources_allocated)}
          title={allCompleted && !showResourcesAllocatedBadge ? "Reassign stock" : "Choose stock & assign"}
          onClose={() => {
            setAllocateWizardOpen(false);
            setAllocateWizardComponents(null);
            setWizardAssignContext({});
          }}
          onAllocated={() => {
            setAllocateWizardOpen(false);
            setAllocateWizardComponents(null);
            setWizardAssignContext({});
            onSuccess?.();
          }}
        />
      )}

      {allocationComp && (
        <JobAllocationModal
          jobId={jobId}
          itemId={allocationComp.componentItemId}
          itemName={allocationComp.componentItemName}
          requiredQty={allocationComp.requiredQuantity}
          isFreeIssueJob={isFreeIssueJob}
          destroyedQty={destroyedQtyForItem(job.allocations ?? [], allocationComp.componentItemId)}
          shopFloorBrokenQty={pendingHaltQtyForComponent(
            activeBreakages,
            allocationComp.componentItemId,
            allocationComp.componentItemName
          )}
          usableAssignedQty={allocatedQtyForItem(
            job.allocations ?? [],
            allocationComp.componentItemId
          )}
          onClose={() => setAllocationComp(null)}
          onSuccess={() => {
            setAllocationComp(null);
            if (onSuccess) onSuccess();
          }}
        />
      )}
      {receiveModalComp && (
        <ReceiveFreeIssueModal
          salesOrderItemId={Number(job.item_id || (job as any).sales_order_item_id || job.sales_order_id || 0)}
          itemTitle={job.item_title}
          orderedQty={Number(job.item_quantity ?? job.ordered_qty ?? 1) || 1}
          jobNumber={job.job_number}
          components={[receiveModalComp]}
          onClose={() => setReceiveModalComp(null)}
          onSuccess={() => {
            setReceiveModalComp(null);
            if (onSuccess) onSuccess();
          }}
        />
      )}
    </div>
  );
};
