import React, { useEffect, useState } from "react";
import { ConfigProvider } from "antd";
import toast from "react-hot-toast";
import type { JobDetail as JobDetailData } from "../../types/job.types";
import { jobService } from "../../api/jobService";
import { formatJobTableId, isProductionJobComplete } from "../../lib/jobUtils";
import { isSubcontractLinkedPo, type JobLifecycleRules } from "../../lib/jobLifecycleRules";
import { getFinishedGoodsReservedQtyFromNotes } from "../../lib/jobFinishedGoodsReservation";
import {
  getItemImageSrc,
  getItemPreviewSource,
  isPdfPathNormalized,
  isImagePathNormalized,
  resolveCatalogItemCoverPath,
} from "../../lib/itemDetailUtils";
import { api } from "../../lib/api";
import type { UnifiedJobAttachment } from "./detail/JobAttachmentsTab";
import { JobInfoHeader } from "./info/JobInfoHeader";
import { JobInfoLinkedDocs } from "./info/JobInfoLinkedDocs";
import { JobInfoNotices } from "./info/JobInfoNotices";
import { JobInfoSubcontract } from "./info/JobInfoSubcontract";
import { JobInfoQuantities } from "./info/JobInfoQuantities";
import { JobInfoScheduling } from "./info/JobInfoScheduling";

export interface JobFormState {
  status: string;
  due_date: string;
  produced_qty: string;
  shipped_qty: string;
  job_notes: string;
  estimated_setup_time_minutes: string;
  estimated_runtime_minutes: string;
  earliest_start_date: string;
  latest_completion_date: string;
  can_split: boolean;
  material_cost_actual: string;
  labor_cost_actual: string;
}

interface Props {
  job: JobDetailData;
  form: JobFormState;
  onChange: (patch: Partial<JobFormState>) => void;
  subcontracted: boolean;
  onSubcontractToggle: (value: boolean) => void;
  onReserveClick?: () => void;
  saving?: boolean;
  readOnly?: boolean;
  lifecycle?: JobLifecycleRules;
  /** When false, linked POs never show Blank PO / customer replacement badges. */
  isFreeIssueJob?: boolean;
}

function statusDisplayLabel(
  job: JobDetailData,
  formStatus: string,
  lifecycle?: JobLifecycleRules
): string {
  if (
    lifecycle?.sourceType === "reserved" ||
    String(job.status || "").toLowerCase().includes("complet")
  ) {
    return "Completed";
  }
  return job.export_job_status || formStatus || job.status || "\u2014";
}

export const JobInfoPanel: React.FC<Props> = ({
  job,
  form,
  onChange,
  subcontracted,
  onSubcontractToggle,
  onReserveClick,
  readOnly = false,
  lifecycle,
  isFreeIssueJob = false,
}) => {
  const [converting, setConverting] = useState(false);
  const [primaryAtt, setPrimaryAtt] = useState<UnifiedJobAttachment | null>(null);
  const [catalogItemFallback, setCatalogItemFallback] = useState<any | null>(null);

  useEffect(() => {
    if (!job.id) return;
    let cancelled = false;
    api
      .get(`/api/jobs/${job.id}/attachments`)
      .then((res) => {
        if (cancelled) return;
        const list = (res.data?.attachments || []) as UnifiedJobAttachment[];
        const pk = res.data?.primaryKey || list.find((a) => a.isPrimary)?.key || null;
        const active = list.find((a) => a.key === pk) || list.find((a) => a.isPrimary) || list[0] || null;
        setPrimaryAtt(active);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [job.id]);

  useEffect(() => {
    let cancelled = false;
    const resolvedId =
      job.catalog_item_id ||
      (job.item as any)?.catalog_item_id ||
      (job.item as any)?.itemId;

    if (resolvedId) {
      api
        .get(`/api/items/${resolvedId}`)
        .then((res) => {
          if (!cancelled && res.data) {
            setCatalogItemFallback(res.data?.item || res.data);
          }
        })
        .catch(() => {});
    } else if (job.item_title) {
      api
        .get(`/api/items?search=${encodeURIComponent(job.item_title)}`)
        .then((res) => {
          if (cancelled) return;
          const items = Array.isArray(res.data) ? res.data : res.data?.items || [];
          const match = items.find(
            (it: any) =>
              String(it.itemName || "").trim().toLowerCase() ===
              String(job.item_title || "").trim().toLowerCase()
          );
          if (match) {
            setCatalogItemFallback(match);
          }
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [job.id, job.catalog_item_id, (job.item as any)?.itemId, job.item_title]);

  const jobComplete = readOnly || isProductionJobComplete(job);
  const isStockJob = Boolean(
    (job as { is_stock_job?: boolean }).is_stock_job ||
      (job as { job_origin?: string }).job_origin === "stock"
  );
  const showSubcontractToggle =
    !isStockJob &&
    !subcontracted &&
    !jobComplete &&
    !lifecycle?.hideSubcontractToggle &&
    (job.subcontract_toggle_available ?? true);
  const inHouseProduced = Math.max(
    Number(job.produced_qty || 0),
    Number((job as any).units_completed_full_routing_sequence || 0)
  );

  const hasSubcontractLink =
    subcontracted ||
    Boolean(job.item?.is_subcontracted) ||
    Boolean((job as any).subcontract_scope === "partial") ||
    Boolean(job.job_notes?.includes("Subcontract PO")) ||
    Boolean(job.job_notes?.includes("partially subcontracted")) ||
    (job.linked_purchase_orders || []).some((po: any) => isSubcontractLinkedPo(po)) ||
    (job.job_linked_purchase_orders || []).some((po: any) => isSubcontractLinkedPo(po));

  const isPartiallySubcontractJob =
    !job.is_fully_subcontracted &&
    inHouseProduced > 0 &&
    hasSubcontractLink;

  const isFullySubcontractJob =
    !isPartiallySubcontractJob &&
    inHouseProduced <= 0 &&
    (lifecycle?.sourceType === "subcontract_full" || Boolean(job.is_fully_subcontracted));
  const rawLinkedPurchaseOrders = job.job_linked_purchase_orders || job.linked_purchase_orders || [];
  const linkedPurchaseOrders = isFullySubcontractJob
    ? rawLinkedPurchaseOrders.filter(
        (po: any) => isSubcontractLinkedPo(po) || Boolean(po.is_blank_po)
      )
    : rawLinkedPurchaseOrders;
  const allowedPoIds = new Set(linkedPurchaseOrders.map((po) => Number(po.id)));
  const rawLinkedGrns =
    job.job_linked_grns ||
    linkedPurchaseOrders.flatMap((po) =>
      (po.grns || []).map((g) => ({
        ...g,
        po_id: po.id,
        po_number: po.po_number,
      }))
    );
  const linkedGrns = isFullySubcontractJob
    ? rawLinkedGrns.filter(
        (g: any) =>
          (g.po_id != null && allowedPoIds.has(Number(g.po_id))) ||
          g.po_number === "Free Issue" ||
          String(g.grn_number || "").startsWith("GRN-FREE")
      )
    : rawLinkedGrns;
  const statusLocked = jobComplete || !!lifecycle?.lockStatus;
  const hideScheduling = !!lifecycle?.hideSchedulingFields;
  const reservedQty = (() => {
    const fromSoLine = Number(job.item?.reserve_qty || 0);
    if (fromSoLine > 0) return fromSoLine;
    if (Number(job.reservedQtyForJob || 0) > 0) return Number(job.reservedQtyForJob);
    if (lifecycle?.showReservedForSo) return Number(job.produced_qty || job.ordered_qty || 0);
    if (lifecycle?.sourceType === "reserved") return Number(job.total_order ?? job.item?.quantity ?? 0);
    return 0;
  })();
  const produceQty =
    job.produceQty ??
    job.ordered_qty ??
    Math.max(0, Number(job.total_order ?? job.item?.quantity ?? 0) - reservedQty);

  const handleConvert = async () => {
    if (!job.id) return;
    setConverting(true);
    try {
      await jobService.convertToProduction(job.id);
      toast.success("Job converted to internal production");
      window.location.reload();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to convert job");
    } finally {
      setConverting(false);
    }
  };

  const itemDisplayTitle =
    job.item_title ||
    catalogItemFallback?.itemName ||
    (job as any).catalog_item?.itemName ||
    (job as any).catalog_item?.itemTitle ||
    "Untitled Item";

  const sku = job.catalog_item_id
    ? `IT#${String(job.catalog_item_id).padStart(4, "0")}`
    : catalogItemFallback?.id
      ? `IT#${String(catalogItemFallback.id).padStart(4, "0")}`
      : job.item_subtitle || "\u2014";
  const targetItemId =
    job.catalog_item_id ||
    (job.item as any)?.catalog_item_id ||
    (job.item as any)?.itemId ||
    catalogItemFallback?.id ||
    job.item_id;
  const catalogForCover =
    (job as any).catalog_item || catalogItemFallback || (job.item as any)?.item || job.item;
  const imageSrc =
    resolveCatalogItemCoverPath(catalogForCover) ||
    getItemPreviewSource(catalogForCover) ||
    getItemImageSrc((job as any).item_image) ||
    getItemImageSrc((job as any).itemImage || (job.item as any)?.itemImage) ||
    getItemPreviewSource({ attachments: (job.item as any)?.documents });
  const coverIsPdf =
    Boolean(imageSrc) &&
    (isPdfPathNormalized(imageSrc) ||
      (!isImagePathNormalized(imageSrc) && Boolean(imageSrc)));
  const activeImageUrl = imageSrc || primaryAtt?.url || primaryAtt?.thumbUrl || null;

  const isFreeIssue = Boolean(
    isFreeIssueJob ||
      job.item?.free_issue ||
      (job as any).free_issue ||
      job.sourceType === "free_issue" ||
      lifecycle?.sourceType === "free_issue"
  );
  const isFreeIssueReceived =
    isFreeIssue &&
    (Boolean(lifecycle?.freeIssueMaterialReceived) ||
      Number(job.item?.received_qty || 0) >= Math.max(1, Number(job.item?.quantity || 1)) ||
      Boolean((job as any).free_issue_received) ||
      Boolean(job.resources_allocated) ||
      (job.job_linked_grns || []).some(
        (g: any) =>
          g.po_number === "Free Issue" || String(g.grn_number || "").startsWith("GRN-FREE")
      ));

  const statusLabel = statusDisplayLabel(job, form.status, lifecycle);
  const primaryPo = linkedPurchaseOrders[0];
  const primaryPoReceived = primaryPo
    ? (() => {
        const r = String(primaryPo.receiving_status || primaryPo.status || "").toLowerCase();
        return r.includes("received") && !r.includes("partial");
      })()
    : false;
  const inHouseProducedQty = Math.max(
    0,
    Number(job.units_completed_full_routing_sequence ?? 0),
    getFinishedGoodsReservedQtyFromNotes(job.job_notes),
    !primaryPoReceived ? Number(job.produced_qty ?? 0) : 0
  );
  const totalOrderForSubcon = Number(job.total_order ?? job.item?.quantity ?? job.ordered_qty ?? 0);
  const fallbackSubconEligible = Math.max(
    0,
    Number(job.subcontract_eligible_qty ?? 0) ||
      Math.max(0, (produceQty > 0 ? produceQty : totalOrderForSubcon) - inHouseProducedQty)
  );
  const subcontractPoQty =
    Number(primaryPo?.item_quantity ?? 0) > 0
      ? Number(primaryPo.item_quantity)
      : fallbackSubconEligible;
  const isHybridSubcontract =
    (isPartiallySubcontractJob || (isFullySubcontractJob && inHouseProducedQty > 0)) &&
    subcontractPoQty > 0;
  const warehouseStockValue = job.on_hand ?? job.qty_available ?? 0;
  const salesOrderLabel = job.sales_order_number
    ? `SO# ${job.sales_order_number}`
    : job.sales_order_id
      ? `SO# ${job.sales_order_id}`
      : null;

  const produceLabel =
    isHybridSubcontract
      ? "In-house produced"
      : lifecycle?.sourceType === "subcontract_full" || job.is_fully_subcontracted
        ? "Sub-Con Qty"
        : lifecycle?.sourceType === "reserved"
          ? "Stock Allocated"
          : "Produce";

  const isSubcontractedOrder = Boolean(
    isFullySubcontractJob ||
      isPartiallySubcontractJob ||
      subcontracted ||
      job.item?.is_subcontracted ||
      job.sourceType === "subcontract_full" ||
      lifecycle?.sourceType === "subcontract_full"
  );
  const vendorGoodsReceived =
    Number(job.produced_qty || 0) > 0 ||
    primaryPoReceived ||
    linkedGrns.some(
      (g: any) =>
        String(g.po_number || "") !== "Free Issue" &&
        !String(g.grn_number || "").startsWith("GRN-FREE")
    );
  const allowCompleteInStatusDropdown = !isSubcontractedOrder || vendorGoodsReceived;

  return (
    <ConfigProvider theme={{ token: { colorPrimary: "#a00000", colorInfo: "#1677ff" } }}>
    <div className="job-info-card bg-white rounded-lg border border-[#e8e8e8] shadow-sm p-[18px] space-y-3.5">
      <JobInfoHeader
        title={itemDisplayTitle}
        sku={sku}
        jobCode={formatJobTableId(job)}
        targetItemId={targetItemId}
        imageSrc={imageSrc}
        coverIsPdf={coverIsPdf}
        imageAlt={job.item_title || "Item"}
        primaryAtt={primaryAtt}
        activeImageUrl={activeImageUrl}
        statusLocked={statusLocked}
        statusLabel={statusLabel}
        status={form.status}
        allowComplete={allowCompleteInStatusDropdown}
        onStatusChange={(status) => onChange({ status })}
      />
      <JobInfoLinkedDocs
        purchaseOrders={linkedPurchaseOrders}
        grns={linkedGrns}
        salesOrderLabel={salesOrderLabel}
        isFreeIssueJob={isFreeIssueJob}
      />
      <JobInfoNotices
        {...{ job, lifecycle, jobComplete, isFreeIssueReceived, isFullySubcontractJob, isPartiallySubcontractJob, linkedPurchaseOrders, inHouseProduced, onReserveClick }}
      />
      <JobInfoSubcontract
        {...{ showSubcontractToggle, subcontracted, jobComplete, lifecycle, isPartiallySubcontractJob, isFullySubcontractJob, inHouseProduced, converting, onSubcontractToggle }}
        onConvert={handleConvert}
      />
      <JobInfoQuantities
        {...{ job, form, onChange, lifecycle, jobComplete, isStockJob, isHybridSubcontract, isFullySubcontractJob, primaryPo, primaryPoReceived, subcontractPoQty, inHouseProducedQty, reservedQty, produceQty, warehouseStockValue, produceLabel }}
      />
      <JobInfoScheduling {...{ job, form, onChange, lifecycle, jobComplete, hideScheduling, produceQty }} />
    </div>
    </ConfigProvider>
  );
};

export function jobToFormState(job: JobDetailData): JobFormState {
  return {
    status: job.status || "Active",
    due_date: job.due_date ? job.due_date.slice(0, 10) : "",
    produced_qty: String(job.produced_qty ?? 0),
    shipped_qty: String(job.shipped_qty ?? 0),
    job_notes: job.job_notes || "",
    estimated_setup_time_minutes: String(job.estimated_setup_time_minutes ?? job.total_setup_time_minutes ?? ""),
    estimated_runtime_minutes: String(job.estimated_runtime_minutes ?? job.total_runtime_minutes ?? ""),
    earliest_start_date: job.earliest_start_date ? job.earliest_start_date.slice(0, 10) : "",
    latest_completion_date: job.latest_completion_date ? job.latest_completion_date.slice(0, 10) : "",
    can_split: !!job.can_split,
    material_cost_actual: job.materialCostActual || "0",
    labor_cost_actual: job.laborCostActual || "0",
  };
}
