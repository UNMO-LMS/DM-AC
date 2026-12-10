import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  ClipboardCheck,
  ClipboardList,
  Package,
  Edit2,
  Truck,
  PackagePlus,
  CheckCircle2,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { ReceiveFreeIssueModal } from "./ReceiveFreeIssueModal";
import type {
  CustomerOwnedGrnPoolLine,
  JobComponentBreakdown,
  JobComponentConditionSummary,
  JobMaterialAllocation,
} from "../../../types/job.types";
import { openJobPurchaseOrderDraft } from "../../../lib/jobPurchaseOrderDraft";
import { JobAllocationModal } from "../JobAllocationModal";
import { PdfThumbnail } from "../../shared/PdfThumbnail";
import { jobService } from "../../../api/jobService";
import { catalogItemDetailPath } from "../../../lib/itemDetailUtils";

type StockTone = {
  label: string;
  /** Badge pill */
  color: string;
  dot: string;
  /** Progress fill */
  bar: string;
  /** Metrics strip background */
  strip: string;
  /** Card border accent when stressed */
  cardBorder: string;
};

const TONE_AVAILABLE: StockTone = {
  label: "Available",
  color: "bg-[#ecfdf5] text-[#047857]",
  dot: "bg-[#16a34a]",
  bar: "bg-[#34a853]",
  strip: "bg-[#f0fdf4]",
  cardBorder: "border-[#e8e8ea]",
};

const TONE_LOW: StockTone = {
  label: "Low Stock",
  color: "bg-[#fff7e8] text-[#c47a00]",
  dot: "bg-[#f5a524]",
  bar: "bg-[#f5a524]",
  strip: "bg-[#fffbeb]",
  cardBorder: "border-[#e8e8ea]",
};

const TONE_OUT: StockTone = {
  label: "Out of Stock",
  color: "bg-[#fdecec] text-[#A00000]",
  dot: "bg-[#A00000]",
  bar: "bg-[#A00000]",
  strip: "bg-[#fff5f5]",
  cardBorder: "border-[#f5c2c2]",
};

/** Truncated title with Figma-style hover tooltip (only when overflow). */
const BomComponentName: React.FC<{ name: string }> = ({ name }) => {
  const textRef = useRef<HTMLParagraphElement>(null);
  const [truncated, setTruncated] = useState(false);

  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    const check = () => setTruncated(el.scrollWidth > el.clientWidth + 1);
    check();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
    ro?.observe(el);
    window.addEventListener("resize", check);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", check);
    };
  }, [name]);

  return (
    <div className="relative group/name min-w-0">
      <p
        ref={textRef}
        className="font-bold text-[#1c1c1e] text-[14px] leading-snug truncate cursor-default"
      >
        {name}
      </p>
      {truncated ? (
        <div
          role="tooltip"
          className="pointer-events-none absolute left-0 top-full z-30 mt-2 max-w-[min(320px,70vw)] opacity-0 invisible group-hover/name:opacity-100 group-hover/name:visible transition-opacity duration-150"
        >
          <div className="relative rounded-lg border border-[#e5e5e7] bg-white px-3 py-2 shadow-md">
            <span className="absolute -top-1.5 left-6 w-2.5 h-2.5 rotate-45 border-l border-t border-[#e5e5e7] bg-white" />
            <p className="relative text-[11px] font-semibold tracking-wide text-[#6b6b70] uppercase leading-snug break-words">
              {name}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
};

interface LinkedBlankPo {
  id: number;
  po_number?: string;
  status?: string;
  receiving_status?: string | null;
  is_blank_po?: boolean;
}

interface FreeIssueGrnLink {
  id?: number;
  grn_number?: string;
  received_date?: string | null;
  po_number?: string | null;
}

interface Props {
  jobId: number | string;
  jobNumber?: string | null;
  components: JobComponentBreakdown[];
  catalogItemId?: number | null;
  salesOrderId?: number | null;
  salesOrderItemId?: number | null;
  jobStatus?: string | null;
  itemTitle?: string | null;
  onAllocated?: () => void;
  isFreeIssueJob?: boolean;
  customerName?: string | null;
  freeIssueGrns?: FreeIssueGrnLink[];
  freeIssueEta?: string | null;
  conditionSummary?: JobComponentConditionSummary[];
  linkedBlankPos?: LinkedBlankPo[];
  customerId?: number | null;
  onAllocateReplacement?: (componentItemId: number) => void | Promise<void>;
  allocatingReplacement?: boolean;
  onOpenGrnDetails?: (componentItemId: number) => void;
  allocations?: JobMaterialAllocation[];
}

const warehouseStockStatus = (comp: JobComponentBreakdown): StockTone => {
  const required = Number(comp.requiredQuantity || 0);
  const shortage = Number(comp.shortage || 0);
  const warehouse = Math.max(0, Number(comp.warehouseAvailableQty ?? 0));

  if (comp.isAvailable && shortage <= 0) return TONE_AVAILABLE;
  if (warehouse <= 0 || (required > 0 && shortage >= required)) return { ...TONE_OUT };
  return { ...TONE_LOW };
};

function pendingReplacementQty(comp: JobComponentBreakdown): number {
  return Number(comp.replacementReceivedPendingAllocation ?? 0);
}

function extraMaterialPoolQty(comp: JobComponentBreakdown): number {
  if (comp.extraMaterialPoolQty != null) return Number(comp.extraMaterialPoolQty);
  const fromBreakdown = (comp.customerOwnedGrnPool || []).reduce(
    (sum, line) => sum + Number(line.remainingQty || 0),
    0
  );
  if (fromBreakdown > 0) return fromBreakdown;
  return Number(comp.blankPoGrnRemainingQty ?? 0) + Number(comp.freeIssueGrnRemainingQty ?? 0);
}

function CustomerGrnPoolBreakdown({
  lines,
  className = "mt-2 space-y-1 text-[10px] text-slate-600",
}: {
  lines?: CustomerOwnedGrnPoolLine[];
  className?: string;
}) {
  if (!lines?.length) return null;
  return (
    <ul className={className}>
      {lines.map((line) => (
        <li key={line.grnItemId}>
          <span className="font-semibold text-slate-800">{line.grnNumber}</span>
          {line.source === "blank_po_replacement" && line.poNumber ? (
            <span className="text-blue-700"> · {line.poNumber}</span>
          ) : null}
          <span>
            {" "}
            — {line.remainingQty} unallocated / {line.receivedQty} received
            {line.source === "blank_po_replacement" ? " (Blank PO replacement)" : " (initial GRN-FREE)"}
          </span>
        </li>
      ))}
    </ul>
  );
}

const freeIssueStockStatus = (comp: JobComponentBreakdown, destroyedQty = 0): StockTone => {
  const onJob = Number(comp.availableQuantity ?? 0);
  const required = Number(comp.requiredQuantity || 0);
  const received =
    Number(comp.freeIssueGrnReceivedQty ?? comp.availableQuantity ?? 0) +
    Number(comp.blankPoGrnReceivedQty ?? 0);

  if (onJob >= required && required > 0) return { ...TONE_AVAILABLE };
  if (destroyedQty > 0 || (received >= required && onJob < required)) {
    return { ...TONE_LOW, label: "Low Stock" };
  }
  if (received > 0) {
    return { ...TONE_LOW, label: "Partially received" };
  }
  return { ...TONE_OUT, label: "Awaiting customer GRN" };
};

export const JobBomTab: React.FC<Props> = ({
  jobId,
  jobNumber,
  components,
  catalogItemId,
  salesOrderId,
  salesOrderItemId,
  jobStatus,
  itemTitle,
  onAllocated,
  isFreeIssueJob = false,
  customerName,
  freeIssueGrns = [],
  freeIssueEta,
  conditionSummary = [],
  linkedBlankPos = [],
  customerId,
  onAllocateReplacement,
  allocatingReplacement = false,
  onOpenGrnDetails,
  allocations = [],
}) => {
  const [allocationComp, setAllocationComp] = useState<JobComponentBreakdown | null>(null);
  const [receiveModalOpen, setReceiveModalOpen] = useState(false);
  const [allocatingItemId, setAllocatingItemId] = useState<number | null>(null);

  const replacementTags = useMemo(() => {
    if (!isFreeIssueJob) return [];
    const tags: Array<{ key: string; label: string; className: string }> = [];
    let totalDestroyed = 0;
    let awaitingBlankPo = 0;
    let replacementReceived = 0;

    for (const comp of components) {
      const cond = conditionSummary.find((s) => s.componentItemId === comp.componentItemId);
      const destroyed = Number(cond?.destroyed ?? 0);
      const pending = Number(comp.pendingBlankPoQty ?? cond?.pendingBlankPoQty ?? 0);
      const receivedPending = pendingReplacementQty(comp);
      totalDestroyed += destroyed;
      if (pending > 0 && receivedPending <= 0) awaitingBlankPo += pending;
      if (receivedPending > 0) {
        replacementReceived += receivedPending;
      }
    }

    const blankPos = linkedBlankPos.filter((p) => p.is_blank_po);
    const raisedNotReceived = blankPos.filter(
      (p) => String(p.receiving_status || p.status || "").toLowerCase() !== "received"
    );
    const receivedBlankPos = blankPos.filter(
      (p) => String(p.receiving_status || p.status || "").toLowerCase() === "received"
    );

    if (totalDestroyed > 0) {
      tags.push({
        key: "destroyed",
        label: `${totalDestroyed} destroyed`,
        className: "bg-[#fdecec] text-[#A00000] border-[#f5c6c6]",
      });
    }
    if (awaitingBlankPo > 0 && raisedNotReceived.length === 0) {
      tags.push({
        key: "awaiting-po",
        label: `Awaiting Blank PO (${awaitingBlankPo})`,
        className: "bg-amber-50 text-amber-900 border-amber-200",
      });
    }
    if (raisedNotReceived.length > 0) {
      tags.push({
        key: "po-raised",
        label: `Blank PO raised — awaiting receive (${raisedNotReceived.map((p) => p.po_number || `#${p.id}`).join(", ")})`,
        className: "bg-orange-50 text-orange-900 border-orange-200",
      });
    }
    if (receivedBlankPos.length > 0 && replacementReceived > 0) {
      tags.push({
        key: "received",
        label: `Replacement received — allocate to job (${replacementReceived})`,
        className: "bg-blue-50 text-blue-900 border-blue-200",
      });
    }
    return tags;
  }, [isFreeIssueJob, components, conditionSummary, linkedBlankPos]);

  const handleAllocateReplacement = async (comp: JobComponentBreakdown, _destroyedQty: number) => {
    if (onAllocateReplacement) {
      await onAllocateReplacement(comp.componentItemId);
      return;
    }
    const pending = pendingReplacementQty(comp);
    const quantityToAdd = pending;
    if (quantityToAdd <= 0) {
      toast.error("No extra customer material is available to allocate. Receive Blank PO or GRN-FREE stock first.");
      return;
    }
    setAllocatingItemId(comp.componentItemId);
    try {
      const res = await jobService.allocateFreeIssueReplacement(jobId, {
        componentItemId: comp.componentItemId,
        quantityToAdd,
      });
      toast.success(res.message || "Replacement allocated to job.");
      onAllocated?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to allocate replacement");
    } finally {
      setAllocatingItemId(null);
    }
  };

  const openBlankPoForComponent = (comp: JobComponentBreakdown, qty: number) => {
    openJobPurchaseOrderDraft({
      jobId,
      jobNumber,
      parentItemTitle: itemTitle,
      quantity: Math.max(1, qty),
      salesOrderId,
      is_free_issue: true,
      customer_id: customerId ?? null,
      customer_name: customerName ?? null,
      shortageLines: [
        {
          componentItemId: comp.componentItemId,
          componentName: comp.componentItemName,
          quantity: Math.max(1, qty),
          unitPrice: Number(comp.componentPrice || 0),
        },
      ],
    });
  };

  const handleReceiveFreeIssueInJob = () => {
    if (!salesOrderItemId) {
      toast.error("Sales Order line item ID not found");
      return;
    }
    setReceiveModalOpen(true);
  };

  const needsInitialCustomerGrn =
    isFreeIssueJob &&
    components.some((c) => {
      const received = Number(c.freeIssueGrnReceivedQty ?? 0);
      const required = Number(c.requiredQuantity || 0);
      return received < required;
    });

  const openPurchaseOrderDraft = (comp: JobComponentBreakdown) => {
    openJobPurchaseOrderDraft({
      jobId,
      jobNumber,
      parentItemTitle: itemTitle,
      componentName: comp.componentItemName,
      quantity: Math.max(1, Number(comp.shortage || 0)),
      unitPrice: Number(comp.componentPrice || 0),
      salesOrderId,
      shortageLines: [
        {
          componentItemId: comp.componentItemId,
          componentName: comp.componentItemName,
          quantity: Math.max(1, Number(comp.shortage || 0)),
          unitPrice: Number(comp.componentPrice || 0),
        },
      ],
    });
  };

  const freeIssueBanner = (
    <div className="bg-[#fafafa] border border-[#e8e8ea] rounded-[16px] p-4 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[10px] bg-[#fdecec] text-[#A00000] flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-[13px] font-bold text-[#1c1c1e]">Customer Free Issue Material</h4>
              <p className="text-[12px] text-[#6b6b70]">
                You can source this material from <strong>GRN-FREE</strong> receipts (from customer) or use{" "}
                <strong>warehouse stock/vendor POs</strong>.
              </p>
            </div>
          </div>
          {freeIssueEta ? (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 inline-block">
              Customer ETA: <span className="font-bold">{freeIssueEta.slice(0, 10)}</span>
            </p>
          ) : null}
          {replacementTags.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {replacementTags.map((tag) => (
                <span
                  key={tag.key}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${tag.className}`}
                >
                  {tag.key === "received" ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : tag.key === "destroyed" ? (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  ) : (
                    <PackagePlus className="w-3.5 h-3.5" />
                  )}
                  {tag.label}
                </span>
              ))}
            </div>
          ) : null}
        </div>
        {needsInitialCustomerGrn && (
          <button
            type="button"
            onClick={handleReceiveFreeIssueInJob}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors shadow-sm shrink-0 flex items-center gap-1.5"
          >
            <Package className="w-4 h-4" />
            Receive Customer GRN
          </button>
        )}
      </div>

      {freeIssueGrns.length > 0 ? (
        <div className="bg-white/80 border border-[#f5c6c6] rounded-xl p-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#8A0000] mb-2 flex items-center gap-1.5">
            <ClipboardList className="w-3.5 h-3.5" />
            Customer GRN receipts (this job only)
          </p>
          <div className="flex flex-wrap gap-2">
            {freeIssueGrns.map((g) => (
              <Link
                to={`/goods-received/edit/${g.id}`}
                key={g.id ?? g.grn_number}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-full px-3 py-1 hover:bg-emerald-100 hover:border-emerald-300 transition-colors"
                title="Open this GRN"
              >
                {g.grn_number || `GRN #${g.id}`}
                {g.received_date ? <span className="text-emerald-700/70">· {g.received_date}</span> : null}
              </Link>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-xs text-slate-600 bg-white/70 border border-slate-200 rounded-lg px-3 py-2">
          No customer free-issue GRN has been recorded yet. Use <strong>Receive Customer GRN</strong> when material arrives.
        </p>
      )}
    </div>
  );

  if (!components.length) {
    return (
      <div className="space-y-4">
        {isFreeIssueJob && freeIssueBanner}
        {!isFreeIssueJob && jobStatus === "Waiting for Free Issue Material" && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 shadow-xs">
            <div>
              <h4 className="text-sm font-bold text-amber-900 flex items-center gap-1.5">
                <Package className="w-4 h-4 text-amber-600" />
                <span>Waiting for Free Issue Customer Material</span>
              </h4>
              <p className="text-xs text-amber-700 mt-1">
                Customer goods have not been received yet. Once the client delivers the materials, click{" "}
                <strong>Receive Free Issue Material</strong> to log receipt. Alternatively, you can allocate material from your own warehouse stock below.
              </p>
            </div>
            <button
              type="button"
              onClick={handleReceiveFreeIssueInJob}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors shadow-sm shrink-0 flex items-center gap-1.5"
            >
              <Package className="w-4 h-4" />
              Receive Free Issue Material
            </button>
          </div>
        )}
        <div className="text-center py-12 text-gray-500">
          <Package className="w-10 h-10 mx-auto mb-3 text-gray-300" />
          <p className="font-medium">No BOM components</p>
          <p className="text-sm mt-1">
            {catalogItemId ? "This item has no bill of materials defined." : "Link this job to a catalog item to view BOM."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {isFreeIssueJob ? (
        freeIssueBanner
      ) : jobStatus === "Waiting for Free Issue Material" ? (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 shadow-xs">
          <div>
            <h4 className="text-sm font-bold text-amber-900 flex items-center gap-1.5">
              <Package className="w-4 h-4 text-amber-600" />
              <span>Waiting for Free Issue Customer Material</span>
            </h4>
            <p className="text-xs text-amber-700 mt-1">
              Customer goods have not been received yet. Once the client delivers the materials, click{" "}
              <strong>Receive Free Issue Material</strong> to log receipt. Alternatively, you can allocate material from your own warehouse stock below.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReceiveFreeIssueInJob}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors shadow-sm shrink-0 flex items-center gap-1.5"
          >
            <Package className="w-4 h-4" />
            Receive Free Issue Material
          </button>
        </div>
      ) : null}

      <div>
        <h3 className="text-[17px] font-bold text-[#1c1c1e]">
          {isFreeIssueJob ? "Customer-supplied BOM components" : "BOM Components"}
        </h3>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {components.map((comp) => {
          const condRow = conditionSummary.find((s) => s.componentItemId === comp.componentItemId);
          const destroyedQty = Number(condRow?.destroyed ?? 0);
          const pendingBlankPoQty = Number(
            comp.pendingBlankPoQty ?? condRow?.pendingBlankPoQty ?? 0
          );
          const blankPoGrnRemaining = Number(comp.blankPoGrnRemainingQty ?? 0);
          const freeIssueGrnPoolRemaining = Number(comp.freeIssueGrnRemainingQty ?? 0);
          const extraPoolQty = extraMaterialPoolQty(comp);
          const replacementReceivedQty = pendingReplacementQty(comp);
          const status = isFreeIssueJob ? freeIssueStockStatus(comp, destroyedQty) : warehouseStockStatus(comp);
          const blankPoReceivedQty = Number(comp.blankPoGrnReceivedQty ?? 0);
          const receivedQty = Number(comp.freeIssueGrnReceivedQty ?? 0) + blankPoReceivedQty;
          const onJobQty = Number(comp.availableQuantity ?? 0);
          const shortageQty = Number(comp.shortage ?? 0);
          const selectedOnJob = allocations
            .filter((a) => Number(a.itemId) === comp.componentItemId)
            .reduce((s, a) => s + Number(a.quantityAllocated ?? a.quantity ?? 0), 0);
          const stockInWarehouse = Math.max(0, Number(comp.warehouseAvailableQty ?? 0));
          const warehouseAvail = Number(comp.warehouseAvailableQty ?? 0);
          const openBlankPoQty = Number(comp.openBlankPoQty ?? 0);
          const vendorIncoming = Number(comp.incomingQuantity ?? 0);
          const blankPoRaisedNotReceived =
            openBlankPoQty > 0 ||
            linkedBlankPos.some(
              (p) =>
                p.is_blank_po &&
                String(p.receiving_status || p.status || "").toLowerCase() !== "received"
            );
          const stillNeedReplacement =
            isFreeIssueJob && (shortageQty > 0 || destroyedQty > 0) && onJobQty < Number(comp.requiredQuantity || 0);
          const stillNeedQty = Math.max(
            shortageQty,
            pendingBlankPoQty,
            Math.max(0, Number(comp.requiredQuantity || 0) - onJobQty)
          );
          // WH > 0 → Assign + Create Blank PO; WH = 0 → Create PO + Create Blank PO
          const showAssignMaterial =
            isFreeIssueJob && stillNeedReplacement && warehouseAvail > 0;
          const showCreateVendorPo =
            isFreeIssueJob && stillNeedReplacement && warehouseAvail <= 0 && vendorIncoming <= 0;
          const requiredQty = Number(comp.requiredQuantity || 0);
          const isJobCompleted = String(jobStatus || "").trim().toLowerCase() === "completed";
          const blankReceiptCoversGap =
            requiredQty > 0 && onJobQty + blankPoReceivedQty + blankPoGrnRemaining >= requiredQty;
          const showCreateBlankPo =
            !isJobCompleted &&
            isFreeIssueJob &&
            stillNeedReplacement &&
            !blankPoRaisedNotReceived &&
            !blankReceiptCoversGap;
          const canAllocateReplacement =
            !isJobCompleted && isFreeIssueJob && replacementReceivedQty > 0;
          const awaitingReplacement =
            isFreeIssueJob && shortageQty > 0 && destroyedQty > 0 && !canAllocateReplacement;
          const isMissing = isFreeIssueJob
            ? (destroyedQty > 0 || shortageQty > 0 || (onJobQty < Number(comp.requiredQuantity || 0) && Number(comp.requiredQuantity || 0) > 0))
            : (!comp.isAvailable || shortageQty > 0);
          const currentProgressQty = isFreeIssueJob
            ? onJobQty
            : selectedOnJob > 0
              ? selectedOnJob
              : stockInWarehouse;
          const pct =
            comp.requiredQuantity > 0
              ? Math.min(
                100,
                Math.round(
                  (currentProgressQty / comp.requiredQuantity) * 100
                )
              )
              : 100;

          const midLabel = isFreeIssueJob ? "Received" : "In stock";
          const midValue = isFreeIssueJob ? receivedQty : stockInWarehouse;
          const rightLabel = isFreeIssueJob ? "On job / Short" : "Selected / Short";
          const rightValue = isFreeIssueJob
            ? `${onJobQty} / ${shortageQty}`
            : `${selectedOnJob} / ${shortageQty}`;

          return (
            <div
              key={comp.componentItemId}
              className={`bg-white border rounded-[16px] p-4 shadow-sm hover:shadow-md transition-all relative ${
                isMissing ? status.cardBorder : "border-[#e8e8ea]"
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-[12px] bg-[#ececee] flex items-center justify-center shrink-0 overflow-hidden">
                  {comp.itemImage ? (
                    <>
                      {comp.itemImage.toLowerCase().endsWith(".pdf") ? (
                        <div
                          className="w-full h-full relative group z-10 hover:z-50 cursor-pointer"
                          onClick={() => window.open(comp.itemImage || undefined, "_blank")}
                        >
                          <PdfThumbnail url={comp.itemImage} />
                        </div>
                      ) : (
                        <img
                          src={comp.itemImage}
                          alt={comp.componentItemName}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </>
                  ) : (
                    <Package className="w-5 h-5 text-gray-400" />
                  )}
                </div>
                <div className="flex-1 min-w-0 pt-0.5">
                  <BomComponentName name={comp.componentItemName} />
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${status.color}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${status.dot}`} />
                    {status.label}
                  </span>
                  {catalogItemId && (
                    <div className="flex items-center gap-0.5">
                      {!isJobCompleted && !comp.isAvailable && Number(comp.shortage || 0) > 0 ? (
                        <button
                          type="button"
                          onClick={() => openPurchaseOrderDraft(comp)}
                          className="text-[#A00000] hover:text-[#8A0E1A] hover:bg-red-50 p-1.5 rounded-lg transition-colors text-xs font-semibold"
                          title="Create Purchase Order"
                        >
                          PO
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          if (onOpenGrnDetails) {
                            onOpenGrnDetails(comp.componentItemId);
                          } else {
                            setAllocationComp(comp);
                          }
                        }}
                        className="text-gray-400 hover:text-[#A00000] hover:bg-red-50 p-1.5 rounded-lg transition-colors"
                        title="View GRN details and allocate batches"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <Link
                        to={catalogItemDetailPath(comp.componentItemId, {
                          itemCategory: comp.itemCategory,
                          inventoryCategory: comp.inventoryCategory,
                          parentCatalogItemId: comp.parentItemId,
                        })}
                        className="text-gray-400 hover:text-[#A00000] hover:bg-red-50 p-1.5 rounded-lg transition-colors"
                        title="View item"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  )}
                </div>
              </div>

              {/* Figma metrics strip */}
              <div
                className={`mt-3.5 grid grid-cols-3 rounded-[12px] overflow-hidden ${status.strip}`}
              >
                <div className="px-3 py-2.5 border-r border-black/5">
                  <div className="flex items-center gap-1 text-[11px] text-[#6b6b70] mb-1">
                    <ClipboardList className="w-3 h-3 shrink-0" />
                    <span>Required</span>
                  </div>
                  <p className="text-[13px] font-bold text-[#1c1c1e]">{comp.requiredQuantity} pcs</p>
                </div>
                <div className="px-3 py-2.5 border-r border-black/5">
                  <div className="flex items-center gap-1 text-[11px] text-[#6b6b70] mb-1">
                    <Package className="w-3 h-3 shrink-0" />
                    <span>{midLabel}</span>
                  </div>
                  <p
                    className={`text-[13px] font-bold ${
                      isFreeIssueJob && receivedQty === 0 ? "text-[#9a9aa0]" : "text-[#1c1c1e]"
                    }`}
                  >
                    {midValue} pcs
                  </p>
                  {isFreeIssueJob && receivedQty > Number(comp.requiredQuantity || 0) ? (
                    <p className="text-[10px] text-amber-700 mt-0.5">
                      Over-received — only {comp.requiredQuantity} required
                    </p>
                  ) : null}
                </div>
                <div className="px-3 py-2.5">
                  <div className="flex items-center gap-1 text-[11px] text-[#6b6b70] mb-1">
                    <ClipboardCheck className="w-3 h-3 shrink-0" />
                    <span className="truncate">{rightLabel}</span>
                  </div>
                  <p
                    className={`text-[13px] font-bold ${
                      shortageQty > 0 ? "text-[#A00000]" : "text-[#1c1c1e]"
                    }`}
                  >
                    {rightValue}
                  </p>
                </div>
              </div>

              {isFreeIssueJob && destroyedQty > 0 ? (
                <p className="text-[11px] text-[#A00000] mt-2 font-medium">
                  {destroyedQty} destroyed
                  {canAllocateReplacement
                    ? " — extra material available in customer pool"
                    : awaitingReplacement
                      ? blankPoRaisedNotReceived
                        ? " — Blank PO raised, awaiting customer delivery / GRN receive"
                        : extraPoolQty <= 0
                          ? " — awaiting replacement stock (0 pcs in pool)"
                          : " — awaiting Blank PO from customer"
                      : " — replacement recorded"}
                </p>
              ) : null}

              {isFreeIssueJob ? (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-800">
                  <p className="font-bold text-slate-900">Extra material available</p>
                  <div className="mt-1 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <p>
                      <span className="text-slate-500">Pool (unallocated):</span>{" "}
                      <strong>{extraPoolQty} pcs</strong>
                      {extraPoolQty > 0 ? (
                        <span className="block text-[10px] text-slate-500 mt-0.5">
                          GRN-FREE pool {freeIssueGrnPoolRemaining} · Blank PO GRN pool {blankPoGrnRemaining}
                        </span>
                      ) : (
                        <span className="block text-[10px] text-slate-500 mt-0.5">No unallocated stock in customer pools</span>
                      )}
                      <CustomerGrnPoolBreakdown lines={comp.customerOwnedGrnPool} />
                    </p>
                    <p>
                      <span className="text-slate-500">Allocated on job:</span>{" "}
                      <strong>{onJobQty} pcs</strong>
                    </p>
                    <p>
                      <span className="text-slate-500">Allocatable now:</span>{" "}
                      <strong>{replacementReceivedQty} pcs</strong>
                    </p>
                  </div>
                </div>
              ) : null}

              {isFreeIssueJob && canAllocateReplacement ? (
                <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl bg-blue-50 border border-blue-200 px-3 py-2.5">
                  <div className="flex-1 text-xs text-blue-900">
                    <strong>Replacement ready:</strong> {replacementReceivedQty} pcs from customer pool
                    <span className="block text-[11px] mt-0.5 text-blue-800">
                      {extraPoolQty} pcs unallocated ({freeIssueGrnPoolRemaining} initial GRN-FREE · {blankPoGrnRemaining} Blank PO GRN).
                      Allocate to restore on-job quantity and unlock the operation.
                    </span>
                    <CustomerGrnPoolBreakdown
                      lines={comp.customerOwnedGrnPool}
                      className="mt-1.5 space-y-0.5 text-[10px] text-blue-800"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAllocateReplacement(comp, destroyedQty)}
                    disabled={allocatingItemId === comp.componentItemId || allocatingReplacement}
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl disabled:opacity-50"
                  >
                    {allocatingItemId === comp.componentItemId || allocatingReplacement ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    Allocate to Job
                  </button>
                </div>
              ) : null}

              {!isJobCompleted && isFreeIssueJob && (showAssignMaterial || showCreateVendorPo || showCreateBlankPo) && !canAllocateReplacement ? (
                <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5">
                  <div className="flex-1 text-xs text-amber-900">
                    <strong>Replacement needed</strong> for {stillNeedQty} piece(s).
                    <span className="block text-[11px] mt-0.5 text-amber-800">
                      {warehouseAvail > 0
                        ? "Warehouse has stock — Assign, or raise a Blank PO for customer replacement."
                        : "No warehouse stock — Create a vendor PO, or raise a Blank PO for customer replacement."}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {showAssignMaterial ? (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenGrnDetails
                            ? onOpenGrnDetails(comp.componentItemId)
                            : handleAllocateReplacement(comp, destroyedQty)
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Assign Material
                      </button>
                    ) : null}
                    {showCreateVendorPo ? (
                      <button
                        type="button"
                        onClick={() => openPurchaseOrderDraft(comp)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl"
                      >
                        <PackagePlus className="w-3.5 h-3.5" />
                        Create PO
                      </button>
                    ) : null}
                    {showCreateBlankPo ? (
                      <button
                        type="button"
                        onClick={() => openBlankPoForComponent(comp, stillNeedQty)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#A00000] hover:bg-[#8A0000] text-white text-xs font-bold rounded-xl"
                      >
                        <PackagePlus className="w-3.5 h-3.5" />
                        Create Blank PO
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {isFreeIssueJob && awaitingReplacement && blankPoRaisedNotReceived ? (
                <p className="text-[11px] text-orange-800 mt-2 font-medium bg-orange-50 border border-orange-200 rounded-lg px-3 py-2">
                  Blank PO raised — receive the customer replacement on the linked PO, then it will auto-allocate onto the job.
                </p>
              ) : null}

              {isFreeIssueJob && !canAllocateReplacement && !showCreateBlankPo && !showAssignMaterial && !showCreateVendorPo && Number(comp.freeIssueGrnRemainingQty) > 0 ? (
                <p className="text-[11px] text-emerald-700 mt-2 font-medium">
                  {comp.freeIssueGrnRemainingQty} in customer-owned GRN pool (unallocated on this job)
                </p>
              ) : null}

              <div className="mt-3.5 flex items-center gap-3">
                <div className="flex-1 h-2 bg-[#ececee] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${status.bar}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenGrnDetails) {
                      onOpenGrnDetails(comp.componentItemId);
                    } else {
                      setAllocationComp(comp);
                    }
                  }}
                  className="text-[#A00000] hover:text-[#8A0E1A] hover:translate-x-0.5 transition-all p-0.5 shrink-0"
                  title="View GRN allocation details"
                >
                  <ArrowRight className="w-4 h-4" strokeWidth={2.5} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {allocationComp && (
        <JobAllocationModal
          jobId={jobId}
          itemId={allocationComp.componentItemId}
          itemName={allocationComp.componentItemName}
          requiredQty={allocationComp.requiredQuantity}
          isFreeIssueJob={isFreeIssueJob}
          destroyedQty={allocations
            .filter((a) => Number(a.itemId) === allocationComp.componentItemId)
            .reduce((sum, a) => sum + Number(a.quantityDestroyed ?? 0), 0)}
          usableAssignedQty={allocations
            .filter((a) => Number(a.itemId) === allocationComp.componentItemId)
            .reduce((sum, a) => sum + Number(a.quantityAllocated ?? a.quantity ?? 0), 0)}
          onClose={() => setAllocationComp(null)}
          onSuccess={() => {
            setAllocationComp(null);
            if (onAllocated) onAllocated();
          }}
        />
      )}

      {receiveModalOpen && salesOrderItemId && (
        <ReceiveFreeIssueModal
          salesOrderItemId={salesOrderItemId}
          itemTitle={itemTitle}
          orderedQty={components?.[0]?.requiredQuantity || 1}
          jobNumber={jobNumber}
          components={components}
          onClose={() => setReceiveModalOpen(false)}
          onSuccess={() => {
            setReceiveModalOpen(false);
            if (onAllocated) onAllocated();
          }}
        />
      )}
    </div>
  );
};
