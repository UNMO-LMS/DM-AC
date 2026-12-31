import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Settings, ExternalLink, ChevronDown, ChevronUp } from "lucide-react";
import toast from "react-hot-toast";
import { Button, Tag } from "antd"; /* change52 */
import { salesOrderService } from "../../api/salesOrderService";
import { contractService } from "../../api/contractService";
import { api } from "../../lib/api";
import type { SalesOrderItemDto, SalesOrderJob } from "../../types/salesOrder.types";
import { SalesOrderJobStockReservePanel } from "./SalesOrderJobStockReservePanel";
import { SalesOrderMaterializeLinePanel } from "./SalesOrderMaterializeLinePanel";
import { SalesOrderAddJobConfirmPanel } from "./SalesOrderAddJobConfirmPanel";
import { SalesOrderBomRoutingMissingPanel } from "./SalesOrderBomRoutingMissingPanel";
import { SalesOrderLineFgReservationsStrip } from "./SalesOrderLineFgReservationsStrip";
import {
  type ItemTimeline,
  resolveDeliveryDueDate,
  resolveProductionDueDate,
} from "./SalesOrderItemTimelinePanel";
import { isJobAwaitingWarehouseReserve } from "../../lib/salesOrderShipReadiness";
import { jobSalesOrderItemId, sortJobsBySalesOrderLineOrder } from "../../lib/salesOrderLineJobs";
import { CollapsiblePanel } from "../forms/CollapsiblePanel";
import { SalesOrderAssociatedJobsView } from "./SalesOrderAssociatedJobsView";
import { resolveSalesOrderJobStatusIcon } from "../../lib/jobStatusIcon";
import { needsSalesOrderLineMaterializePrompt } from "../../lib/manualCatalogItemFlow";
import {
  salesOrderJobMissingDocumentMessage,
  salesOrderLineNeedsSupportingDocumentForJob,
} from "../../lib/salesOrderJobLineDocuments";

interface Props {
  orderId: number;
  salesOrderId?: number;
  status: string;
  items: SalesOrderItemDto[];
  /** When set, only show jobs / add-job for this sales-order line item id. */
  selectedItemKey?: string | null;
  /** Cached deliverable timelines (same as Deliverable Timeline panel). */
  timelineDrafts?: Record<number, ItemTimeline>;
  onJobsChange?: (jobs: SalesOrderJob[]) => void;
  onOrderRefresh?: () => void | Promise<void>;
  variant?: "default" | "sidebar" | "summary";
  /** Bump to force reload after external job creation */
  refreshKey?: number;
  linkedQuotationId?: number | null;
  customerName?: string;
  /** Preloaded gates from parent (avoids duplicate fetch) */
  jobGates?: Record<
    number,
    {
      allowed: boolean;
      reason?: string;
      contractId?: number;
      status?: string;
      state?: string;
      canCreateContractReview?: boolean;
    }
  >;
  gatesLoaded?: boolean;
  isBlankSo?: boolean;
  sectionHelp?: string;
  defaultCollapsed?: boolean;
  /** Select line and scroll to File Attachments when job create requires a supporting document. */
  onRequireSupportingDocument?: (
    item: SalesOrderItemDto,
    kind: "temporary" | "manual"
  ) => void;
  onLinePromotedToManual?: (lineId: number, catalogItemId: number) => void;
}

type StockPromptState = {
  item: SalesOrderItemDto;
  availableQty: number;
  onHandQty: number;
  alreadyReserved: number;
};

type MaterializePromptState = {
  item: SalesOrderItemDto;
  /** Called after user chooses “keep temporary” (and optionally to continue a flow). */
  onContinue: () => void | Promise<void>;
};

type BomRoutingPromptState = {
  item: SalesOrderItemDto;
  message: string;
  catalogItemId: number;
  itemType?: string | null;
  missingStep?: "bom" | "routing" | null;
};

export const SalesOrderJobsPanel: React.FC<Props> = ({
  orderId,
  status,
  items,
  selectedItemKey = null,
  timelineDrafts,
  onJobsChange,
  onOrderRefresh,
  variant = "default",
  refreshKey = 0,
  linkedQuotationId: _linkedQuotationId = null,
  customerName: _customerName = "",
  jobGates: jobGatesProp,
  gatesLoaded: gatesLoadedProp,
  isBlankSo = false,
  sectionHelp,
  defaultCollapsed = true,
  onRequireSupportingDocument,
  onLinePromotedToManual,
}) => {
  const [jobs, setJobs] = useState<SalesOrderJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [jobsLoaded, setJobsLoaded] = useState(false);
  const [creatingFor, setCreatingFor] = useState<number | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [stockPrompt, setStockPrompt] = useState<StockPromptState | null>(null);
  const [materializePrompt, setMaterializePrompt] = useState<MaterializePromptState | null>(null);
  const [bomRoutingPrompt, setBomRoutingPrompt] = useState<BomRoutingPromptState | null>(null);
  const [addJobConfirm, setAddJobConfirm] = useState<SalesOrderItemDto | null>(null);
  const [jobGates, setJobGates] = useState<
    Record<
      number,
      {
        allowed: boolean;
        reason?: string;
        contractId?: number;
        status?: string;
        state?: string;
        canCreateContractReview?: boolean;
      }
    >
  >({});
  const [gatesLoaded, setGatesLoaded] = useState(false);

  const effectiveGates = jobGatesProp ?? jobGates;
  void gatesLoadedProp;
  void gatesLoaded;

  const isDraft = (status || "").toLowerCase() === "draft";

  const loadJobs = useCallback(async () => {
    if (!orderId) {
      setJobs([]);
      setJobsLoaded(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const list = await salesOrderService.listJobs(orderId);
      setJobs(list);
      setJobsLoaded(true);
      onJobsChange?.(list);
    } catch {
      setJobsLoaded(false);
      toast.error("Failed to load associated jobs.");
    } finally {
      setLoading(false);
    }
  }, [orderId, onJobsChange]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs, refreshKey]);

  useEffect(() => {
    if (jobGatesProp !== undefined) {
      setGatesLoaded(gatesLoadedProp ?? true);
      return;
    }
    if (!orderId) {
      setJobGates({});
      setGatesLoaded(true);
      return;
    }
    setGatesLoaded(false);
    contractService
      .getJobGatesForSalesOrder(orderId)
      .then(({ gates }) => {
        setJobGates(gates);
        setGatesLoaded(true);
      })
      .catch(() => {
        setJobGates({});
        setGatesLoaded(true);
      });
  }, [orderId, refreshKey, jobGatesProp, gatesLoadedProp]);

  const gateForItem = (item: SalesOrderItemDto) => {
    if (!item.id) return { allowed: true as const, state: "missing" as const };
    const gate = effectiveGates[item.id];
    if (gate) {
      if (!gate.allowed || gate.state === "rejected" || gate.state === "pending") {
        return {
          allowed: false as const,
          reason:
            gate.reason ||
            (gate.state === "pending"
              ? "Contract review is pending approval for this line."
              : "Contract review for this line was rejected."),
          state: gate.state,
          canCreateContractReview: gate.canCreateContractReview,
        };
      }
      return { ...gate, allowed: true as const };
    }
    return {
      allowed: true as const,
      state: "missing" as const,
      canCreateContractReview: true as const,
    };
  };

  const itemHasJob = (itemId: number) =>
    jobs.some((j) => jobSalesOrderItemId(j) === Number(itemId));

  const createJobForItem = async (
    item: SalesOrderItemDto,
    reservedK?: number,
    lotAllocations?: Array<{ lotId: number; quantity: number }>
  ) => {
    if (!item.id) return;
    let prodDueDate = resolveProductionDueDate(item, timelineDrafts);
    let deliveryDueDate = resolveDeliveryDueDate(item, timelineDrafts);
    if (!prodDueDate || !deliveryDueDate) {
      try {
        const tl = await salesOrderService.getItemTimeline(orderId, item.id);
        prodDueDate =
          prodDueDate ||
          resolveProductionDueDate(
            { id: item.id, production_due_date: tl?.production_due_date },
            timelineDrafts
          );
        deliveryDueDate =
          deliveryDueDate ||
          resolveDeliveryDueDate(
            { id: item.id, delivery_due_date: tl?.delivery_due_date },
            timelineDrafts
          );
      } catch {
        // fall through to error below
      }
    }
    if (!prodDueDate || !deliveryDueDate) {
      const needed =
        !prodDueDate && !deliveryDueDate
          ? "Production due date and delivery due date are"
          : !prodDueDate
            ? "Production due date is"
            : "Delivery due date is";
      toast.error(
        `${needed} required for "${item.itemTitle}" before creating its job.`
      );
      return;
    }

    const isSubconItem = Boolean(
      item.is_subcontracted ||
      String((item as any).pricing_mode || (item as any).pricingMode || "").toLowerCase() === "subcon"
    );
    const hasVendorItem = Boolean(item.vendor_id || (item as any).vendorId || (item as any).vendor?.id);
    if (isSubconItem && !hasVendorItem) {
      toast.error(
        `Please select a vendor for "${item.itemTitle}" in the Pricing Canvas before creating its job.`
      );
      return;
    }

    const docGate = salesOrderLineNeedsSupportingDocumentForJob(item);
    if (docGate.required && docGate.kind) {
      toast.error(salesOrderJobMissingDocumentMessage(item.itemTitle || "", docGate.kind));
      onRequireSupportingDocument?.(item, docGate.kind);
      return;
    }

    setCreatingFor(item.id);
    try {
      if (reservedK != null && reservedK > 0 && item.itemId) {
        const orderedQty = Number(item.quantity || 1);
        const keepSubcontractRemainder = isSubconItem && reservedK < orderedQty;
        const vendorId =
          item.vendor_id ||
          (item as any).vendorId ||
          (item as any).vendor?.id ||
          null;
        await api.post("/api/sales-orders/reserve-stock", {
          salesOrderItemId: item.id,
          quantity: orderedQty,
          reserveQty: reservedK,
          keepSubcontractRemainder,
          ...(keepSubcontractRemainder && vendorId ? { vendorId: Number(vendorId) } : {}),
          ...(lotAllocations?.length ? { lotAllocations } : {}),
        });
      }

      await salesOrderService.createJobForItem(orderId, item.id);
      toast.success("Item added to associated jobs.");
      await loadJobs();
    } catch (err: any) {
      const errCode = err?.response?.data?.code;
      const errMsg = String(err?.response?.data?.message || "");
      if (errCode === "LINE_NEEDS_SUPPORTING_DOCUMENT") {
        const kind =
          err?.response?.data?.lineKind === "temporary" ? "temporary" : "manual";
        toast.error(errMsg || salesOrderJobMissingDocumentMessage(item.itemTitle || "", kind));
        onRequireSupportingDocument?.(item, kind);
        return;
      }
      const isNeedsBomRouting =
        errCode === "NEEDS_BOM_ROUTING" ||
        errCode === "MANUAL_NEEDS_TEMP_ITEM" ||
        errMsg.includes("BOM components must be defined") ||
        errMsg.includes("Routing operations must be defined") ||
        errMsg.includes("Item must be linked to a master catalog item first");

      if (isNeedsBomRouting) {
        const needsMaterialize = needsSalesOrderLineMaterializePrompt({
          itemId: item.itemId,
          is_subcontracted: item.is_subcontracted,
          pricing_mode: (item as any).pricing_mode,
          pricingMode: (item as any).pricingMode,
          catalog_item_id: (item as any).catalog_item_id,
          item: item.item,
          item_subtitle: item.itemSubtitle,
        });

        if (needsMaterialize || errCode === "MANUAL_NEEDS_TEMP_ITEM") {
          setMaterializePrompt({
            item,
            onContinue: () => continueJobAddFlow(item, { skipFinalConfirm: true, keptTemporary: true }),
          });
          return;
        }

        if (isSubconItem) {
          toast.error(errMsg || "Could not create subcontract job.");
          return;
        }

        const resolvedCatalogItemId = Number(
          err?.response?.data?.catalogItemId ||
            item.itemId ||
            (item as any).catalog_item_id ||
            (item as any).item?.id ||
            0
        );
        const resolvedItemType =
          err?.response?.data?.itemType ?? (item as any).item?.item_type ?? null;
        const missingStepRaw = err?.response?.data?.missingStep;
        const missingStep: "bom" | "routing" | null =
          missingStepRaw === "bom" || missingStepRaw === "routing" ? missingStepRaw : null;

        if (resolvedCatalogItemId > 0) {
          setBomRoutingPrompt({
            item,
            message: errMsg,
            catalogItemId: resolvedCatalogItemId,
            itemType: resolvedItemType,
            missingStep,
          });
          return;
        }
      }
      toast.error(err?.response?.data?.message || "Failed to create job.");
    } finally {
      setCreatingFor(null);
      setStockPrompt(null);
    }
  };

  const continueJobAddFlow = async (item: SalesOrderItemDto, opts?: { skipFinalConfirm?: boolean; keptTemporary?: boolean }) => {
    if (!item.id) return;

    if (
      !opts?.keptTemporary &&
      needsSalesOrderLineMaterializePrompt({
        itemId: item.itemId,
        is_subcontracted: item.is_subcontracted,
        pricing_mode: (item as any).pricing_mode,
        pricingMode: (item as any).pricingMode,
        catalog_item_id: (item as any).catalog_item_id,
        item: item.item,
        item_subtitle: item.itemSubtitle,
      })
    ) {
      setMaterializePrompt({
        item,
        onContinue: () => continueJobAddFlow(item, { skipFinalConfirm: true, keptTemporary: true }),
      });
      return;
    }

    const orderedQty = Number(item.quantity || 1);
    const alreadyReserved = Math.min(
      Math.max(0, Number(item.reserve_qty || (item as any).reserveQty || 0)),
      orderedQty
    );
    const mode = String(item.fulfillmentMode || (item as any).fulfillment_mode || "").toUpperCase();
    // Only skip warehouse prompt when a real, clamped reservation exists (never trust
    // corrupt reserve_qty > ordered qty — that used to hide the reserve UI entirely).
    const alreadyDecided =
      alreadyReserved > 0 || mode === "STOCK_RESERVED" || mode === "PARTIAL_STOCK";
    const isFreeIssue = Boolean(item.free_issue || (item as any).freeIssue);
    const isSubcon = Boolean(
      item.is_subcontracted ||
        (item as any).isSubcontracted ||
        String((item as any).pricing_mode || (item as any).pricingMode || "").toLowerCase() ===
          "subcon"
    );

    // Prompt warehouse reserve when stock is available (including subcontract — user may skip to keep vendor path).
    if (item.itemId && !alreadyDecided && !isFreeIssue) {
      try {
        const res = await api.get(
          `/api/inventory/check-availability?itemId=${item.itemId}&quantity=${orderedQty}`
        );
        const availableQty = Number(res.data?.quantityAvailable || 0);
        const onHandQty = Number(res.data?.quantityOnHand || availableQty || 0);
        console.log(
          `[SoStockModal] jobs_panel_stock_check itemId=${item.id} catalogItemId=${item.itemId} available=${availableQty} subcon=${isSubcon}`
        );
        if (availableQty > 0) {
          setStockPrompt({
            item,
            availableQty,
            onHandQty,
            alreadyReserved,
          });
          return;
        }
      } catch {
        // Fall through to confirm if inventory check fails.
      }
    }

    if (opts?.skipFinalConfirm) {
      await createJobForItem(item);
      return;
    }

    setAddJobConfirm(item);
  };

  const handleAddJob = async (item: SalesOrderItemDto) => {
    if (!item.id) {
      toast.error("Save the sales order before adding jobs.");
      return;
    }
    let prodDueDate = resolveProductionDueDate(item, timelineDrafts);
    if (!prodDueDate) {
      try {
        const tl = await salesOrderService.getItemTimeline(orderId, item.id);
        prodDueDate = resolveProductionDueDate(
          { id: item.id, production_due_date: tl?.production_due_date },
          timelineDrafts
        );
      } catch {
        // fall through
      }
    }
    if (!prodDueDate) {
      toast.error(
        `Please set the Production Due Date for "${item.itemTitle}" in Deliverable Timeline before adding its job.`
      );
      return;
    }
    const gate = gateForItem(item);
    if (!gate.allowed) {
      toast.error(gate.reason || "Contract review must be approved for this line.");
      return;
    }
    if (isDraft) {
      toast.error("Change the status from Draft before adding associated jobs.");
      return;
    }
    if (itemHasJob(item.id)) {
      toast.error("A job already exists for this line item.");
      return;
    }

    if (needsSalesOrderLineMaterializePrompt(item)) {
      setMaterializePrompt({
        item,
        onContinue: () => continueJobAddFlow(item, { keptTemporary: true }),
      });
      return;
    }

    /* Contract review choice modal disabled — use Contract Review panel + Create instead. */
    await continueJobAddFlow(item);
  };

  const selectedLineId = useMemo(() => {
    if (selectedItemKey == null || selectedItemKey === "") return null;
    if (String(selectedItemKey).startsWith("__pending__:")) return null;
    const n = Number(selectedItemKey);
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [selectedItemKey]);

  const selectedLinePendingSave = Boolean(
    selectedItemKey && String(selectedItemKey).startsWith("__pending__:")
  );

  const scopedItems = useMemo(() => {
    if (selectedLinePendingSave) return [];
    if (selectedLineId == null) return items;
    return items.filter((it) => Number(it.id) === selectedLineId);
  }, [items, selectedLineId, selectedLinePendingSave]);

  const scopedJobs = useMemo(() => {
    if (selectedLinePendingSave) return [];
    const filtered =
      selectedLineId == null
        ? jobs
        : jobs.filter((j) => jobSalesOrderItemId(j) === selectedLineId);
    if (selectedLineId != null) return filtered;

    return sortJobsBySalesOrderLineOrder(filtered, items);
  }, [jobs, selectedLineId, selectedLinePendingSave, items]);

  const availableLineItems =
    !orderId || !jobsLoaded
      ? []
      : scopedItems.filter((it) => {
          if (!it.id || itemHasJob(it.id)) return false;
          const subtitle = String(it.itemSubtitle || "").trim();
          if (subtitle === "__ADDITIONAL_COST__") return false;
          return true;
        });

  const selectedLineTitle =
    selectedLineId != null
      ? scopedItems.find((it) => Number(it.id) === selectedLineId)?.itemTitle || null
      : null;

  const isSidebar = variant === "sidebar";
  const isSummary = variant === "summary";

  const itemSubtitleByJobId = useMemo(() => {
    const map: Record<number, string> = {};
    for (const job of scopedJobs) {
      const lineId = jobSalesOrderItemId(job);
      const line = items.find((it) => Number(it.id) === Number(lineId));
      const sub =
        (line?.itemSubtitle && String(line.itemSubtitle).trim()) ||
        (line as any)?.item?.part_number ||
        (line as any)?.partNo ||
        "";
      if (sub) map[job.id] = String(sub);
    }
    return map;
  }, [scopedJobs, items]);

  const [isLineItemsExpanded, setIsLineItemsExpanded] = useState(false);

  const statusPill = (jobStatus: string) => {
    const s = (jobStatus || "open").toLowerCase();
    const completed = s.includes("complete");
    return (
      <span
        className={`inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-0.5 rounded-full ${
          completed ? "bg-[#e7f7ee] text-[#1f9d55]" : "bg-gray-100 text-gray-600"
        }`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${completed ? "bg-[#1f9d55]" : "bg-gray-400"}`} />
        {jobStatus || "Open"}
      </span>
    );
  };

  const reservePill = () => (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200">
      Waiting for reserve
    </span>
  );

  const releasePill = () => (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-purple-900 border border-purple-200">
      Waiting for release
    </span>
  );

  const isJobBlank = (job: SalesOrderJob) => Boolean(isBlankSo || job.is_blank_so);

  const isJobReleased = (job: SalesOrderJob) => {
    const notesLower = String(job.job_notes || "").toLowerCase();
    return (
      notesLower.includes("general unreserved warehouse stock pool") ||
      notesLower.includes("left unreserved for this sales order") ||
      notesLower.includes("released into warehouse")
    );
  };

  const jobRowMeta = (job: SalesOrderJob) =>
    isJobAwaitingWarehouseReserve({
      id: job.id,
      status: job.status,
      item_title: job.item_title,
      is_fully_subcontracted: job.is_fully_subcontracted,
      sourceType: job.sourceType,
      produced_qty: job.produced_qty,
      inventory_reserved_at: job.inventory_reserved_at,
      job_notes: job.job_notes,
    });

  const jobAwaitingActionPill = (job: SalesOrderJob) => {
    if (isJobBlank(job)) {
      if (isJobReleased(job)) return null;
      const statusLower = String(job.status || "").toLowerCase();
      const hasProduced = Number(job.produced_qty || 0) > 0 || statusLower.includes("complet");
      return hasProduced ? releasePill() : null;
    }
    return jobRowMeta(job) ? reservePill() : null;
  };

  const visibleJobs =
    isExpanded || scopedJobs.length <= 2 ? scopedJobs : scopedJobs.slice(0, 2);

  const jobsList = (
    <>
      {loading ? (
        <div className="flex justify-center py-6">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-[#A00000]" />
        </div>
      ) : selectedLinePendingSave ? (
        <p className="text-[12px] text-[#6b6b70] py-4 text-center">
          Save the sales order to create this line item — then you can add its job.
        </p>
      ) : scopedJobs.length === 0 ? (
        <p className="text-[12px] text-[#6b6b70] py-4 text-center">
          {selectedLineId != null
            ? "No job for this line item yet."
            : "No associated jobs yet."}
        </p>
      ) : (
        <div>
          {visibleJobs.map((job) => {
            const statusIcon = resolveSalesOrderJobStatusIcon(job);
            return (
            <div
              key={job.id}
              role="link"
              tabIndex={0}
              title="Open job in new tab"
              className="flex items-center justify-between gap-2 py-2 border-b border-[#e6e4e2] last:border-b-0 cursor-pointer hover:bg-red-50/40 rounded-md px-1 -mx-1"
              onClick={() => window.open(`/jobs/edit/${job.id}`, "_blank", "noopener,noreferrer")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  window.open(`/jobs/edit/${job.id}`, "_blank", "noopener,noreferrer");
                }
              }}
            >
              <div className="min-w-0 flex items-start gap-2">
                <img
                  src={statusIcon.src}
                  alt={statusIcon.label}
                  title={statusIcon.label}
                  width={18}
                  height={18}
                  className="shrink-0 mt-0.5"
                />
                <div className="min-w-0">
                <div className="text-[12.5px] font-bold text-[#1c1c1e] truncate">
                  {job.job_number || `Job #${job.id}`}
                </div>
                {job.item_title && selectedLineId == null && (
                  <div className="text-[11px] text-[#6b6b70] truncate">{job.item_title}</div>
                )}
                {(job as any).total_operations != null && (job as any).total_operations > 0 && (
                  <div className="text-[10.5px] font-semibold text-gray-500 mt-0.5">
                    Ops: <span className="font-bold text-gray-800">{(job as any).operations_completed}/{(job as any).total_operations}</span> completed ({(job as any).operations_remaining} remaining)
                  </div>
                )}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end">
                {jobAwaitingActionPill(job) || statusPill(job.status || "Open")}
                <a
                  href={`/jobs/edit/${job.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1 rounded text-gray-400 hover:text-[#A00000]"
                  title="Open job in new tab"
                  onClick={(e) => e.stopPropagation()}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          );
          })}

          {scopedJobs.length > 2 && (
            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              className="w-full mt-2 py-1.5 px-3 flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#A00000] hover:text-[#800000] bg-gray-50 hover:bg-red-50/50 rounded-lg transition-colors border border-gray-100"
            >
              {isExpanded ? (
                <>
                  <span>Show less (2 of {scopedJobs.length})</span>
                  <ChevronUp className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  <span>Show all ({scopedJobs.length} jobs)</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          )}
        </div>
      )}
    </>
  );

  const visibleLineItems = isLineItemsExpanded || availableLineItems.length <= 2 ? availableLineItems : availableLineItems.slice(0, 2);

  const addLineItemsSection =
    availableLineItems.length > 0 ? (
      <div className="so-add-line-jobs__inner">
        <div className="so-add-line-jobs__header">
          <h2 className="q-card-title-lg so-add-line-jobs__title m-0">
            Lines without jobs ({availableLineItems.length})
          </h2>
          {availableLineItems.length > 2 && (
            <button
              type="button"
              onClick={() => setIsLineItemsExpanded(!isLineItemsExpanded)}
              className="text-[11px] font-semibold text-[#A00000] hover:text-[#800000] flex items-center gap-0.5"
            >
              {isLineItemsExpanded ? (
                <>
                  <span>Show less</span>
                  <ChevronUp className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  <span>Show all ({availableLineItems.length})</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          )}
        </div>
        <div className="so-add-line-jobs__rows">
          {visibleLineItems.map((item) => {
            const gate = gateForItem(item);
            const blocked = !gate.allowed;
            const hasProdDueDate = Boolean(resolveProductionDueDate(item, timelineDrafts));
            const hasDeliveryDueDate = Boolean(resolveDeliveryDueDate(item, timelineDrafts));
            const hasJobDates = hasProdDueDate && hasDeliveryDueDate;
            const isSubcon = Boolean(
              item.is_subcontracted ||
              String((item as any).pricing_mode || (item as any).pricingMode || "").toLowerCase() === "subcon"
            );
            const hasVendor = Boolean(item.vendor_id || (item as any).vendorId || (item as any).vendor?.id);
            const missingVendor = isSubcon && !hasVendor;

            const missingDatesLabel =
              !hasProdDueDate && !hasDeliveryDueDate
                ? "Missing Production Due & Delivery Due"
                : !hasProdDueDate
                  ? "Missing Production Due Date"
                  : "Missing Delivery Due Date";
            const stockOpen = stockPrompt?.item?.id === item.id;
            const materializeOpen = materializePrompt?.item?.id === item.id;
            const confirmOpen = addJobConfirm?.id === item.id;
            const bomRoutingOpen = bomRoutingPrompt?.item?.id === item.id;
            const rowOpen = stockOpen || materializeOpen || confirmOpen || bomRoutingOpen;
            return (
              <React.Fragment key={item.id}>
                <div
                  className={`so-add-line-jobs__row flex items-center justify-between gap-2${
                    rowOpen ? " so-add-line-jobs__row--open" : ""
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <span className="so-add-line-jobs__item-title truncate block" title={item.itemTitle}>
                      {item.itemTitle}
                    </span>
                    {materializeOpen ? (
                      <span className="text-[9px] font-medium text-[#9E0B14] block mt-0.5">
                        Choose permanent or temporary
                      </span>
                    ) : confirmOpen ? (
                      <span className="text-[9px] font-medium text-[#9E0B14] block mt-0.5">
                        Confirm job setup
                      </span>
                    ) : stockOpen ? (
                      <span className="text-[9px] font-medium text-[#9E0B14] block mt-0.5">
                        Choose warehouse or production
                      </span>
                    ) : bomRoutingOpen ? (
                      <span className="text-[9px] font-medium text-[#9E0B14] block mt-0.5">
                        Add BOM and routing on the item master
                      </span>
                    ) : blocked && gate.reason ? (
                      <span className="text-[10px] text-red-600 leading-snug block mt-0.5">{gate.reason}</span>
                    ) : missingVendor ? (
                      <span className="text-[10px] text-amber-700 font-semibold leading-snug block mt-0.5">
                        Vendor Required (Subcontract)
                      </span>
                    ) : !hasJobDates ? (
                      <span className="text-[10px] text-amber-700 font-semibold leading-snug block mt-0.5">
                        {missingDatesLabel}
                      </span>
                    ) : null}
                  </div>
                  {rowOpen ? (
                    <Tag className="m-0 shrink-0">In progress</Tag>
                  ) : (
                    <Button
                      type="primary"
                      disabled={
                        isDraft ||
                        creatingFor === item.id ||
                        Boolean(blocked) ||
                        !hasJobDates ||
                        missingVendor ||
                        Boolean(materializePrompt) ||
                        Boolean(addJobConfirm) ||
                        Boolean(bomRoutingPrompt)
                      }
                      onClick={() => handleAddJob(item)}
                      className="shrink-0"
                      title={
                        missingVendor
                          ? "Select a vendor for this subcontract item in the Pricing Canvas before creating a job"
                          : !hasJobDates
                            ? "Set production due and delivery due dates in Deliverable Timeline first"
                            : blocked
                              ? gate.reason
                              : "Finish job setup for this line"
                      }
                    >
                      {creatingFor === item.id ? "…" : "Set up job"}
                    </Button>
                  )}
                </div>
                {materializeOpen && materializePrompt?.item?.id ? (
                  <SalesOrderMaterializeLinePanel
                    embedded
                    orderId={orderId}
                    lineId={materializePrompt.item.id}
                    itemTitle={materializePrompt.item.itemTitle}
                    onDismiss={() => setMaterializePrompt(null)}
                    onMaterialized={async (result) => {
                      const row = materializePrompt.item;
                      setMaterializePrompt(null);
                      onLinePromotedToManual?.(row.id!, result.itemId);
                      try {
                        await onOrderRefresh?.();
                      } catch {
                        /* ignore */
                      }
                      const promoted: SalesOrderItemDto = {
                        ...row,
                        itemId: result.itemId,
                        pricing_mode: "manual",
                        pricingMode: "manual",
                      };
                      setBomRoutingPrompt({
                        item: promoted,
                        catalogItemId: result.itemId,
                        message:
                          "Routing operations must be defined for this item before a job can be created.",
                      });
                    }}
                    onKeptTemporary={async () => {
                      const resume = materializePrompt.onContinue;
                      setMaterializePrompt(null);
                      try {
                        await onOrderRefresh?.();
                      } catch {
                        /* ignore */
                      }
                      await resume();
                    }}
                  />
                ) : null}
                {confirmOpen && addJobConfirm?.id ? (
                  <SalesOrderAddJobConfirmPanel
                    embedded
                    itemTitle={addJobConfirm.itemTitle}
                    onCancel={() => setAddJobConfirm(null)}
                    onConfirm={() => {
                      const row = addJobConfirm;
                      setAddJobConfirm(null);
                      void createJobForItem(row);
                    }}
                  />
                ) : null}
                {bomRoutingOpen && bomRoutingPrompt?.item?.id && bomRoutingPrompt.catalogItemId > 0 ? (
                  <SalesOrderBomRoutingMissingPanel
                    embedded
                    itemTitle={bomRoutingPrompt.item.itemTitle}
                    apiMessage={bomRoutingPrompt.message}
                    catalogItemId={bomRoutingPrompt.catalogItemId}
                    itemType={bomRoutingPrompt.itemType}
                    missingStep={bomRoutingPrompt.missingStep}
                    onClose={() => setBomRoutingPrompt(null)}
                  />
                ) : null}
                {stockOpen && stockPrompt ? (
                  <SalesOrderJobStockReservePanel
                    embedded
                    itemTitle={stockPrompt.item.itemTitle}
                    catalogItemId={stockPrompt.item.itemId}
                    orderedQty={Number(stockPrompt.item.quantity || 1)}
                    availableQty={stockPrompt.availableQty}
                    onHandQty={stockPrompt.onHandQty}
                    reservedQty={stockPrompt.alreadyReserved}
                    remainderMode={
                      stockPrompt.item.is_subcontracted ||
                      String(
                        (stockPrompt.item as any).pricing_mode ||
                          (stockPrompt.item as any).pricingMode ||
                          ""
                      ).toLowerCase() === "subcon"
                        ? "subcontract"
                        : "produce"
                    }
                    onClose={() => setStockPrompt(null)}
                    onProduceNew={() => {
                      const stockItem = stockPrompt.item;
                      setStockPrompt(null);
                      void createJobForItem(stockItem, 0);
                    }}
                    onFulfillFromStock={(k, lotAllocations) => {
                      const stockItem = stockPrompt.item;
                      setStockPrompt(null);
                      void createJobForItem(stockItem, k, lotAllocations);
                    }}
                  />
                ) : null}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    ) : null;

  const inlineJobPrompts = (
    <>
      {materializePrompt?.item?.id && !availableLineItems.some((li) => li.id === materializePrompt.item.id) ? (
        <SalesOrderMaterializeLinePanel
          orderId={orderId}
          lineId={materializePrompt.item.id}
          itemTitle={materializePrompt.item.itemTitle}
          onDismiss={() => setMaterializePrompt(null)}
          onMaterialized={async (result) => {
            const row = materializePrompt.item;
            setMaterializePrompt(null);
            onLinePromotedToManual?.(row.id!, result.itemId);
            try {
              await onOrderRefresh?.();
            } catch {
              /* ignore */
            }
          }}
          onKeptTemporary={async () => {
            const resume = materializePrompt.onContinue;
            setMaterializePrompt(null);
            try {
              await onOrderRefresh?.();
            } catch {
              /* ignore */
            }
            await resume();
          }}
        />
      ) : null}
      {addJobConfirm?.id && !availableLineItems.some((li) => li.id === addJobConfirm.id) ? (
        <SalesOrderAddJobConfirmPanel
          itemTitle={addJobConfirm.itemTitle}
          onCancel={() => setAddJobConfirm(null)}
          onConfirm={() => {
            const item = addJobConfirm;
            setAddJobConfirm(null);
            void createJobForItem(item);
          }}
        />
      ) : null}
      {bomRoutingPrompt?.item?.id &&
      bomRoutingPrompt.catalogItemId > 0 &&
      !availableLineItems.some((li) => li.id === bomRoutingPrompt.item.id) ? (
        <SalesOrderBomRoutingMissingPanel
          itemTitle={bomRoutingPrompt.item.itemTitle}
          apiMessage={bomRoutingPrompt.message}
          catalogItemId={bomRoutingPrompt.catalogItemId}
          itemType={bomRoutingPrompt.itemType}
          missingStep={bomRoutingPrompt.missingStep}
          onClose={() => setBomRoutingPrompt(null)}
        />
      ) : null}
      {stockPrompt && !isSummary ? (
        <SalesOrderJobStockReservePanel
          itemTitle={stockPrompt.item.itemTitle}
          catalogItemId={stockPrompt.item.itemId}
          orderedQty={Number(stockPrompt.item.quantity || 1)}
          availableQty={stockPrompt.availableQty}
          onHandQty={stockPrompt.onHandQty}
          reservedQty={stockPrompt.alreadyReserved}
          remainderMode={
            stockPrompt.item.is_subcontracted ||
            String(
              (stockPrompt.item as any).pricing_mode ||
                (stockPrompt.item as any).pricingMode ||
                ""
            ).toLowerCase() === "subcon"
              ? "subcontract"
              : "produce"
          }
          onClose={() => setStockPrompt(null)}
          onProduceNew={() => {
            const item = stockPrompt.item;
            setStockPrompt(null);
            void createJobForItem(item, 0);
          }}
          onFulfillFromStock={(k, lotAllocations) => {
            const item = stockPrompt.item;
            setStockPrompt(null);
            void createJobForItem(item, k, lotAllocations);
          }}
        />
      ) : null}
    </>
  );

  const summaryModals = (
    <>
      {/* JobContractChoiceDialog disabled — contract reviews are started from the Contract Review panel. */}
    </>
  );

  const fgReserveLines = useMemo(
    () =>
      items.filter(
        (it) =>
          it.id &&
          (Number(it.reserve_qty || 0) > 0 ||
            String(it.fulfillmentMode || (it as any).fulfillment_mode || "").toUpperCase().includes("STOCK"))
      ),
    [items]
  );

  const warehouseLotTracking =
    fgReserveLines.length > 0 ? (
      <details className="mt-4 q-quotation-card q-quotation-card--flush">
        <summary className="cursor-pointer list-none px-3 py-2.5 flex items-center justify-between gap-2 text-[10px] font-bold text-[#6b7280] uppercase tracking-wide">
          <span>Warehouse lot tracking (optional)</span>
          <span className="font-semibold normal-case tracking-normal text-[#9ca3af]">
            {fgReserveLines.length} line{fgReserveLines.length === 1 ? "" : "s"}
          </span>
        </summary>
        <div className="space-y-2 px-3 pb-3 border-t border-[#f1f5f9]">
          {fgReserveLines.map((it) =>
            it.id ? (
              <SalesOrderLineFgReservationsStrip
                key={it.id}
                salesOrderItemId={it.id}
                lineTitle={it.itemTitle}
                compact
              />
            ) : null
          )}
        </div>
      </details>
    ) : null;

  if (isSummary) {
    return (
      <>
        <SalesOrderAssociatedJobsView
          jobs={scopedJobs}
          loading={loading}
          itemSubtitleByJobId={itemSubtitleByJobId}
          emptyMessage={
            !orderId
              ? "Save the sales order to add production jobs."
              : "No associated jobs yet."
          }
        />
        {availableLineItems.length > 0 ? (
          <div className="so-add-line-jobs q-quotation-card q-quotation-card--flush">
            {addLineItemsSection}
          </div>
        ) : null}
        {inlineJobPrompts}
        {warehouseLotTracking}
        {summaryModals}
      </>
    );
  }

  return (
    <>
      {isSidebar ? (
        <CollapsiblePanel
          id="sosec-jobs"
          dataTutorial="sosec-jobs"
          defaultCollapsed={defaultCollapsed}
          icon={<Settings className="w-4 h-4 text-[#A00000]" />}
          title={selectedLineTitle ? `${selectedLineTitle} Job` : "Associated Jobs"}
          sectionHelp={sectionHelp}
          collapsedSubtitle={`${scopedJobs.length} job${scopedJobs.length === 1 ? "" : "s"}`}
          headerActions={
            <span className="text-[11px] font-bold bg-[#f2f1ef] text-[#6b6b70] px-2 py-0.5 rounded-full shrink-0">
              {scopedJobs.length}
            </span>
          }
          bodyClassName="mt-2"
        >
          {jobsList}
          {addLineItemsSection}
          {inlineJobPrompts}
        </CollapsiblePanel>
      ) : (
        <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FDF4F6] flex items-center justify-center text-[#A00000]">
                <Settings className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-900">Associated Jobs</h3>
                <p className="text-xs text-gray-500">Production jobs linked to this order</p>
              </div>
            </div>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-gray-100 text-gray-600">
              {scopedJobs.length} job{scopedJobs.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className="p-6">
            {jobsList}
            {addLineItemsSection}
            {inlineJobPrompts}
          </div>
        </div>
      )}

      {/* JobContractChoiceDialog disabled — use Contract Review panel + Create. */}
    </>
  );
};
