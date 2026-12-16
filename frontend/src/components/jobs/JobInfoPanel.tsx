import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  Clock,
  Boxes,
  Eye,
  FileText,
  Hourglass,
  Info,
  Layers,
  Package,
  RotateCcw,
  Tag,
  Truck,
  Warehouse,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { JobDetail as JobDetailData } from "../../types/job.types";
import { jobService } from "../../api/jobService";
import { formatJobTableId, fmtJobDate, fmtJobDateTime, isProductionJobComplete } from "../../lib/jobUtils";
import { formatTimer } from "../../lib/schedulingUtils";
import { isSubcontractLinkedPo, type JobLifecycleRules } from "../../lib/jobLifecycleRules";
import { getFinishedGoodsReservedQtyFromNotes } from "../../lib/jobFinishedGoodsReservation";
import toast from "react-hot-toast";
import {
  getItemImageSrc,
  getItemPreviewSource,
  isPdfPathNormalized,
  isImagePathNormalized,
  resolveCatalogItemCoverPath,
} from "../../lib/itemDetailUtils";
import { api } from "../../lib/api";
import { PdfThumbnail } from "../shared/PdfThumbnail";
import { AuthenticatedImagePreview } from "../shared/AuthenticatedImagePreview";
import type { UnifiedJobAttachment } from "./detail/JobAttachmentsTab";
import { JobLinkedDocsModal } from "./JobLinkedDocsModal";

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

const Field: React.FC<{
  label: string;
  hint?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ label, hint, icon, children, className }) => (
  <div className={className}>
    <label className="flex items-center gap-1.5 text-[13px] font-semibold text-[#1c1c1e] mb-1.5">
      {icon ? <span className="text-[#1c1c1e] shrink-0 [&_svg]:w-[15px] [&_svg]:h-[15px]">{icon}</span> : null}
      <span>
        {label}
        {hint ? <span className="font-normal text-[#9a9aa0] text-[12px]"> {hint}</span> : null}
      </span>
    </label>
    {children}
  </div>
);

const inputClass =
  "w-full rounded-[10px] border border-[#ebebeb] bg-[#f5f5f5] px-3 py-2.5 text-[13px] text-[#6b6b70] focus:outline-none focus:ring-2 focus:ring-[#A00000]/20";

const helperGreen = "text-[11px] text-[#16a34a] mt-1 font-medium";

type NoticeTone = "green" | "amber" | "rose" | "blue" | "neutral" | "action";

const NOTICE_TONE: Record<
  NoticeTone,
  { wrap: string; icon: string; title: string; body: string }
> = {
  green: {
    wrap: "border-[#d1fae5] bg-[#f0fdf4]",
    icon: "text-[#16a34a]",
    title: "text-[#166534]",
    body: "text-[#15803d]",
  },
  amber: {
    wrap: "border-[#fde68a] bg-[#fffbeb]",
    icon: "text-[#d97706]",
    title: "text-[#92400e]",
    body: "text-[#b45309]",
  },
  rose: {
    wrap: "border-[#fecdd3] bg-[#fff1f2]",
    icon: "text-[#e11d48]",
    title: "text-[#9f1239]",
    body: "text-[#be123c]",
  },
  blue: {
    wrap: "border-[#bfdbfe] bg-[#eff6ff]",
    icon: "text-[#2563eb]",
    title: "text-[#1e40af]",
    body: "text-[#1d4ed8]",
  },
  neutral: {
    wrap: "border-[#e8e8ea] bg-[#fafafa]",
    icon: "text-[#6b6b70]",
    title: "text-[#1c1c1e]",
    body: "text-[#6b6b70]",
  },
  action: {
    wrap: "border-[#f5c2c2] bg-[#fdf4f6]",
    icon: "text-[#A00000]",
    title: "text-[#A00000]",
    body: "text-[#7a1a1a]",
  },
};

/** Soft panel notice — matches Figma vibe; no pulse/gradients. */
const Notice: React.FC<{
  tone?: NoticeTone;
  icon?: React.ReactNode;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}> = ({ tone = "neutral", icon, title, children, action }) => {
  const t = NOTICE_TONE[tone];
  return (
    <div className={`rounded-[12px] border px-3.5 py-3 ${t.wrap}`}>
      <div className="flex items-start gap-2.5">
        {icon ? <span className={`shrink-0 mt-0.5 ${t.icon}`}>{icon}</span> : null}
        <div className="min-w-0 flex-1 space-y-1">
          <p className={`text-[13px] font-semibold leading-snug ${t.title}`}>{title}</p>
          {children ? (
            <div className={`text-[12px] leading-relaxed ${t.body}`}>{children}</div>
          ) : null}
          {action ? <div className="pt-2">{action}</div> : null}
        </div>
      </div>
    </div>
  );
};

const panelBtnPrimary =
  "w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#A00000] text-white text-[13px] font-semibold hover:bg-[#8A0000] transition-colors disabled:opacity-50";

const panelBtnSecondary =
  "w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] border border-[#e5e5e7] bg-white text-[#1c1c1e] text-[13px] font-semibold hover:bg-[#fafafa] transition-colors disabled:opacity-50";

const panelBtnSuccess =
  "w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#16a34a] text-white text-[13px] font-semibold hover:bg-[#15803d] transition-colors disabled:opacity-50";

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
  return job.export_job_status || formStatus || job.status || "—";
}

function statusPillClass(label: string): string {
  const key = label.toLowerCase();
  if (key.includes("complet")) return "bg-[#D1FAE5] text-[#047857] border-[#A7F3D0]";
  if (key.includes("progress")) return "bg-[#DBEAFE] text-[#1D4ED8] border-[#BFDBFE]";
  if (key.includes("hold")) return "bg-[#EDE9FE] text-[#6D28D9] border-[#DDD6FE]";
  if (key.includes("pending")) return "bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]";
  return "bg-gray-100 text-gray-700 border-gray-200";
}

/** Plan duration display: fractional minutes → seconds (e.g. 0.5 → 30 sec). */
function formatPlanDuration(minutes: number | null | undefined): string {
  const m = Number(minutes) || 0;
  if (m <= 0) return "0 min";
  const totalSec = Math.round(m * 60);
  if (totalSec < 60) return `${totalSec} sec`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (secs === 0) return `${mins} min`;
  return `${mins} min ${secs} sec`;
}

function formatTrackedDuration(
  seconds?: number | null,
  minutes?: number | null
): string {
  if ((seconds ?? 0) > 0) return formatTimer(seconds || 0);
  if ((minutes ?? 0) > 0) return formatTimer((minutes || 0) * 60);
  return "—";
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
  const [linkedDocsModal, setLinkedDocsModal] = useState<"po" | "grn" | null>(null);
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
      : job.item_subtitle || "—";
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

  const handleOpenImageInNewTab = () => {
    if (!activeImageUrl) return;
    window.open(activeImageUrl, "_blank", "noopener,noreferrer");
  };

  const statusLabel = statusDisplayLabel(job, form.status, lifecycle);
  const primaryPo = linkedPurchaseOrders[0];
  const primaryGrn = linkedGrns[0];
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
  const poCount = linkedPurchaseOrders.length;
  const grnCount = linkedGrns.length;
  const poExtraBadge = poCount > 1 ? poCount - 1 : 0;
  const grnExtraBadge = grnCount > 1 ? grnCount - 1 : 0;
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

  return (
    <div className="job-info-card bg-white rounded-[20px] border border-[#e8e8ea] shadow-sm p-5 space-y-4">
      {/* —— Figma block 1: image + title / Job ID / Status —— */}
      <div className="flex gap-4 items-start">
        <div
          className={`relative shrink-0 w-[108px] h-[108px] rounded-[14px] bg-[#ececee] overflow-hidden flex items-center justify-center group ${
            activeImageUrl ? "cursor-pointer" : ""
          }`}
          onClick={activeImageUrl ? handleOpenImageInNewTab : undefined}
          role={activeImageUrl ? "button" : undefined}
          tabIndex={activeImageUrl ? 0 : undefined}
          onKeyDown={(e) => {
            if (activeImageUrl && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              handleOpenImageInNewTab();
            }
          }}
          title={activeImageUrl ? "Click to open full preview in new tab" : "Item image"}
        >
          {imageSrc ? (
            coverIsPdf ? (
              <PdfThumbnail url={imageSrc} height={108} fit="cover" className="w-full h-full" />
            ) : (
              <AuthenticatedImagePreview
                url={imageSrc}
                title={job.item_title || "Item"}
                fit="cover"
                compact
                className="w-full h-full"
              />
            )
          ) : primaryAtt ? (
            primaryAtt.previewKind === "pdf" || isPdfPathNormalized(primaryAtt.url) ? (
              <PdfThumbnail url={primaryAtt.url} height={108} fit="cover" className="w-full h-full" />
            ) : primaryAtt.previewKind === "image" ||
              isImagePathNormalized(primaryAtt.url) ||
              isImagePathNormalized(primaryAtt.thumbUrl) ? (
              <AuthenticatedImagePreview
                url={primaryAtt.thumbUrl || primaryAtt.url}
                title={primaryAtt.label}
                fit="cover"
                compact
                className="w-full h-full"
              />
            ) : (
              <Package className="w-9 h-9 text-gray-300" />
            )
          ) : (
            <Package className="w-9 h-9 text-gray-300" />
          )}
          {activeImageUrl ? (
            <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <Eye className="w-5 h-5 text-white" />
            </div>
          ) : null}
        </div>

        <div className="min-w-0 flex-1 pt-0.5 space-y-2.5">
          {targetItemId ? (
            <Link
              to={`/items/view/${targetItemId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="block text-[22px] leading-7 font-bold text-[#1c1c1e] truncate hover:text-[#A00000]"
              title={`View ${sku}`}
            >
              {itemDisplayTitle}
            </Link>
          ) : (
            <h2 className="text-[22px] leading-7 font-bold text-[#1c1c1e] truncate">
              {itemDisplayTitle}
            </h2>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-[#8a8a90]">Job ID:</span>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#fde8e8] text-[#A00000] text-[13px] font-semibold">
              {formatJobTableId(job)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-[#8a8a90]">Status:</span>
            {statusLocked ? (
              <span
                className={`inline-flex items-center gap-1.5 pl-2 pr-2 py-1 rounded-full border text-[13px] font-semibold ${statusPillClass(
                  statusLabel
                )}`}
              >
                {statusLabel.toLowerCase().includes("complet") ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : null}
                {statusLabel}
                <ChevronDown className="w-3.5 h-3.5 opacity-60" />
              </span>
            ) : (
              <div className="relative inline-flex">
                <select
                  value={form.status}
                  onChange={(e) => onChange({ status: e.target.value })}
                  className={`appearance-none pl-2.5 pr-7 py-1 rounded-full border text-[13px] font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 ${statusPillClass(
                    form.status
                  )}`}
                >
                  <option value="Active">Active</option>
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                  <option value="On Hold">On Hold</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 opacity-70" />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* —— Figma: PO | GRN side-by-side — numbers are direct links —— */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="min-w-0">
          <p className="text-[12px] text-[#8a8a90] mb-1.5">Linked Purchase Orders</p>
          {primaryPo ? (
            <div className="space-y-1.5">
              <div
                role="button"
                tabIndex={0}
                onClick={() => setLinkedDocsModal("po")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setLinkedDocsModal("po");
                  }
                }}
                className="w-full inline-flex items-center gap-1.5 min-h-[36px] pl-2.5 pr-1.5 py-1.5 rounded-full border border-[#f5c2c2] bg-[#fdecec] text-[#A00000] text-[12px] font-semibold hover:bg-[#fbdada] transition-colors text-left cursor-pointer"
                title="View linked purchase orders"
              >
                <Tag className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate flex-1 min-w-0">
                  <a
                    href={`/purchase-orders/edit/${primaryPo.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="hover:underline underline-offset-2"
                    title={`Open ${primaryPo.po_number || `PO #${primaryPo.id}`}`}
                  >
                    {primaryPo.po_number || `PO #${primaryPo.id}`}
                  </a>
                  {primaryPo.receiving_status || primaryPo.status
                    ? ` - ${primaryPo.receiving_status || primaryPo.status}`
                    : ""}
                </span>
                {poExtraBadge > 0 ? (
                  <span className="shrink-0 inline-flex items-center justify-center min-w-[22px] h-[22px] px-1 rounded-full bg-[#A00000] text-white text-[10px] font-bold">
                    +{poExtraBadge}
                  </span>
                ) : null}
              </div>
              {isFreeIssueJob && (primaryPo as any).is_blank_po ? (
                <div className="flex flex-wrap gap-1.5">
                  <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#A00000] text-white">
                    Blank PO
                  </span>
                  {String(primaryPo.receiving_status || primaryPo.status || "").toLowerCase() ===
                  "received" ? (
                    <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                      Replacement received
                    </span>
                  ) : (
                    <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900">
                      Awaiting receive
                    </span>
                  )}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="rounded-full border border-dashed border-gray-200 bg-[#fafafa] px-3 py-2 text-[12px] text-gray-400">
              None linked
            </div>
          )}
        </div>

        <div className="min-w-0">
          <p className="text-[12px] text-[#8a8a90] mb-1.5">Linked Good Received Notes</p>
          {primaryGrn ? (
            <div
              role="button"
              tabIndex={0}
              onClick={() => setLinkedDocsModal("grn")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setLinkedDocsModal("grn");
                }
              }}
              className="w-full inline-flex items-center gap-1.5 min-h-[36px] pl-2.5 pr-1.5 py-1.5 rounded-full border border-[#b7e4c7] bg-[#ecfdf5] text-[#047857] text-[12px] font-semibold hover:bg-[#d1fae5] transition-colors text-left cursor-pointer"
              title="View linked goods receipts"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate flex-1 min-w-0">
                <a
                  href={`/goods-received/edit/${primaryGrn.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="hover:underline underline-offset-2"
                  title={`Open ${primaryGrn.grn_number || `GRN #${primaryGrn.id}`}`}
                >
                  {primaryGrn.grn_number || `GRN #${primaryGrn.id}`}
                </a>
                {primaryGrn.po_number ? `- ${primaryGrn.po_number}` : ""}
              </span>
              {grnExtraBadge > 0 ? (
                <span className="shrink-0 inline-flex items-center justify-center min-w-[22px] h-[22px] px-1 rounded-full bg-[#059669] text-white text-[10px] font-bold">
                  +{grnExtraBadge}
                </span>
              ) : null}
            </div>
          ) : (
            <div className="rounded-full border border-dashed border-gray-200 bg-[#fafafa] px-3 py-2 text-[12px] text-gray-400">
              None linked
            </div>
          )}
        </div>
      </div>

      {linkedDocsModal === "po" ? (
        <JobLinkedDocsModal
          mode="po"
          salesOrderLabel={salesOrderLabel}
          purchaseOrders={linkedPurchaseOrders}
          onClose={() => setLinkedDocsModal(null)}
        />
      ) : null}
      {linkedDocsModal === "grn" ? (
        <JobLinkedDocsModal
          mode="grn"
          salesOrderLabel={salesOrderLabel}
          grns={linkedGrns}
          onClose={() => setLinkedDocsModal(null)}
        />
      ) : null}

      {jobComplete && (
        <div className="flex items-start gap-2 text-[13px] text-[#16a34a] leading-snug">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>This job is complete and read-only. Status and assignments cannot be changed.</span>
        </div>
      )}

      {isFreeIssueReceived && (
        <div className="flex items-start gap-2 text-[13px] text-[#2563eb] leading-snug">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Free Issue Material Received</span>
        </div>
      )}

      {lifecycle?.lockStatus && (
        <div className="flex items-start gap-2 text-[13px] text-[#16a34a] leading-snug">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Status locked — reserved from warehouse (no production run).</span>
        </div>
      )}

      {lifecycle?.sourceType === "subcontract_full" && lifecycle.showSubcontractPoBanner && (
        <Notice
          tone="action"
          icon={<AlertCircle className="w-4 h-4" />}
          title="Action needed — Create Purchase Order"
        >
          This subcontracted job needs a purchase order. Use the{" "}
          <span className="font-semibold">Create Purchase Order</span> button in the banner above to create a Draft
          PO.
          {lifecycle.customerFreeIssuePending
            ? " Keep it in Draft until customer free-issue material is received."
            : ""}
        </Notice>
      )}
      {lifecycle?.customerFreeIssuePending && (
        <Notice
          tone="rose"
          icon={<AlertCircle className="w-4 h-4" />}
          title="Customer free-issue material"
        >
          Material is sourced from the customer
          {lifecycle.freeIssueExpectedDate ? ` (ETA: ${lifecycle.freeIssueExpectedDate})` : ""}. Use the{" "}
          <span className="font-semibold">Receive Material</span> button above — Create Purchase Order unlocks after
          that.
        </Notice>
      )}
      {lifecycle?.freeIssueMaterialReceived && lifecycle?.sourceType === "subcontract_full" && (
        <Notice
          tone="green"
          icon={<CheckCircle2 className="w-4 h-4" />}
          title="Customer free-issue received"
        >
          Material is in the warehouse and resources are allocated. Subcontract purchase order can now progress past
          Draft.
        </Notice>
      )}
      {isFullySubcontractJob &&
        !lifecycle?.showSubcontractPoBanner &&
        linkedPurchaseOrders.length > 0 && (
          <Notice
            tone="neutral"
            icon={<Info className="w-4 h-4" />}
            title={`Fully Subcontracted Job — ${
              linkedPurchaseOrders[0].po_number || `PO #${linkedPurchaseOrders[0].id}`
            }`}
          >
            {lifecycle?.customerFreeIssuePending
              ? "Linked PO must stay Draft until customer free-issue material arrives."
              : "Linked purchase order is ready for this subcontracted job."}
          </Notice>
        )}

      {isPartiallySubcontractJob &&
        linkedPurchaseOrders.length > 0 && (
          <Notice
            tone="neutral"
            icon={<Info className="w-4 h-4" />}
            title={`Partially Subcontracted Job — ${
              linkedPurchaseOrders[0].po_number || `PO #${linkedPurchaseOrders[0].id}`
            }`}
          >
            {`${inHouseProduced} unit(s) produced in-house. Remaining units are tracked via subcontract PO.`}
          </Notice>
        )}

      {Boolean(job.is_blank_so || (job as any).is_blank_po) &&
        Boolean(
          lifecycle?.needsBlankSoWarehouseRelease ??
            (job.status === "Completed" || Number(job.produced_qty || 0) > 0)
        ) && (
          <Notice
            tone="action"
            icon={<Package className="w-4 h-4" />}
            title="Ready to release into warehouse"
            action={
              onReserveClick ? (
                <button type="button" onClick={onReserveClick} className={panelBtnPrimary}>
                  <Package className="w-4 h-4" />
                  Release into Warehouse
                </button>
              ) : null
            }
          >
            Internal sub-assembly manufacturing is complete. Release finished units into warehouse stock pool so they
            can be consumed by parent assemblies.
          </Notice>
        )}

      {!job.is_blank_so && !(job as any).is_blank_po && lifecycle?.showAwaitingReserve && (
        <Notice
          tone="amber"
          icon={<AlertCircle className="w-4 h-4" />}
          title="Awaiting reservation for sales order"
          action={
            onReserveClick ? (
              <button type="button" onClick={onReserveClick} className={panelBtnSuccess}>
                <Package className="w-4 h-4" />
                Reserve resources
              </button>
            ) : null
          }
        >
          Finished goods are in stock (vendor receipt or skip-operations completion). Reserve them for{" "}
          <span className="font-semibold">SO #{job.sales_order_number || job.sales_order_id || "—"}</span> so shipping
          can deduct against this order.
        </Notice>
      )}

      {/* —— Figma block 2: Subcontract + fields —— */}
      {(showSubcontractToggle ||
        (subcontracted && !jobComplete && !lifecycle?.hideConvertToInternal) ||
        (subcontracted && lifecycle?.hideConvertToInternal)) && (
        <div className="pt-1">
          {showSubcontractToggle && (
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#ececee]">
              <div className="min-w-0">
                <p className="text-[15px] font-bold text-[#1c1c1e]">Subcontract This Job</p>
                <p className="text-[12px] text-[#8a8a90] mt-0.5">
                  Outsource to vendor. Hides internal BOM and Routing
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={false}
                onClick={() => onSubcontractToggle(true)}
                className="relative w-12 h-7 rounded-full transition-colors shrink-0 bg-[#d1d1d6]"
              >
                <span className="absolute top-0.5 left-0.5 w-6 h-6 bg-white rounded-full shadow-sm transition-transform" />
              </button>
            </div>
          )}

          {subcontracted && !jobComplete && !lifecycle?.hideConvertToInternal && (
            <div className="space-y-3 pb-4 border-b border-[#ececee]">
              <Notice
                tone="neutral"
                icon={<Info className="w-4 h-4" />}
                title="Subcontracted job"
                action={
                  <button
                    type="button"
                    onClick={handleConvert}
                    disabled={converting}
                    className={panelBtnSecondary}
                  >
                    <RotateCcw className={`w-4 h-4 ${converting ? "animate-spin" : ""}`} />
                    Convert to Internal Production
                  </button>
                }
              >
                Linked Purchase Order status drives completion. Convert back only if you need in-house production
                again.
              </Notice>
            </div>
          )}

          {subcontracted && isPartiallySubcontractJob && (
            <div className="mb-4">
              <Notice tone="neutral" icon={<Info className="w-4 h-4" />} title="Partially subcontracted">
                {`${inHouseProduced} unit(s) produced in-house. Remaining balance outsourced to vendor.`}
              </Notice>
            </div>
          )}

          {subcontracted && isFullySubcontractJob && lifecycle?.hideConvertToInternal && (
            <div className="mb-4">
              <Notice tone="neutral" icon={<Info className="w-4 h-4" />} title="Fully subcontracted">
                This job stays with the vendor. Internal production conversion is not available.
              </Notice>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-x-3 gap-y-3.5 pt-1">
        <Field label="Due Date" icon={<Calendar />}>
          <input type="text" readOnly value={fmtJobDate(form.due_date || job.due_date)} className={inputClass} />
        </Field>
        <Field label="Warehouse Stock" icon={<Warehouse />}>
          <input type="text" readOnly value={String(warehouseStockValue)} className={inputClass} />
          {lifecycle?.showAwaitingReserve ? (
            <p className="text-[11px] text-amber-700 mt-1 font-medium">
              Awaiting reservation for SO #{job.sales_order_number || job.sales_order_id}
            </p>
          ) : lifecycle?.showReservedForSo ||
            lifecycle?.onHandShowsReservedOnly ||
            (reservedQty || 0) > 0 ? (
            <p className={helperGreen}>
              ({reservedQty || job.produced_qty || job.item?.reserve_qty || job.qty_reserved || 0} Reserved for this
              Job)
            </p>
          ) : (
            (job.item?.reserve_qty || job.qty_reserved || 0) > 0 && (
              <p className="text-[11px] text-amber-700 mt-1 font-medium">
                ({job.item?.reserve_qty ?? job.qty_reserved} Reserved for this Job)
              </p>
            )
          )}
        </Field>
        <Field label="Total Order" icon={<FileText />}>
          <input
            type="text"
            readOnly
            value={String(job.total_order ?? job.item?.quantity ?? 0)}
            className={inputClass}
          />
        </Field>
        <Field label="To Produce" icon={<Layers />}>
          <input
            type="text"
            readOnly
            value={String(
              isHybridSubcontract
                ? primaryPoReceived
                  ? 0
                  : subcontractPoQty
                : job.required_to_produce !== undefined
                  ? Math.max(0, Number(job.required_to_produce) - Number(job.produced_qty ?? 0))
                  : Math.max(0, Number(job.ordered_qty ?? 0) - Number(job.produced_qty ?? 0))
            )}
            data-orig={String(
              job.required_to_produce !== undefined
                ? job.required_to_produce
                : Math.max(0, Number(job.ordered_qty ?? 0) - Number(job.produced_qty ?? 0))
            )}
            className={inputClass}
          />
        </Field>
      </div>

      {lifecycle?.showAllocationSummary ||
      (job.item?.reserve_qty !== undefined && job.item.reserve_qty > 0) ||
      job.item?.fulfillment_mode === "STOCK_RESERVED" ? (
        <div className="rounded-[12px] border border-[#e8e8ea] bg-[#fafafa] px-3.5 py-3 space-y-2 text-[12px] text-[#1c1c1e]">
          <p className="text-[13px] font-semibold text-[#1c1c1e]">Allocation Summary</p>
          <div className="flex justify-between gap-3 text-[#6b6b70]">
            <span>Reserved from Warehouse</span>
            <span className="font-semibold text-[#1c1c1e]">{reservedQty} units</span>
          </div>
          <div className="flex justify-between gap-3 text-[#6b6b70]">
            <span>To Produce / Manufacture</span>
            <span className="font-semibold text-[#1c1c1e]">
              {lifecycle?.sourceType === "reserved" ? 0 : produceQty} units
            </span>
          </div>
          <div className="flex justify-between gap-3 border-t border-[#ececee] pt-2 text-[13px]">
            <span className="font-semibold text-[#1c1c1e]">Total Order Qty</span>
            <span className="font-bold text-[#1c1c1e]">
              {job.total_order ?? job.item?.quantity ?? 0} units
            </span>
          </div>
        </div>
      ) : null}

      <Field label="Production Notes" icon={<FileText />}>
        <textarea
          value={form.job_notes}
          onChange={(e) => onChange({ job_notes: e.target.value })}
          readOnly={jobComplete}
          rows={3}
          className={`${inputClass} resize-y min-h-[80px] ${jobComplete ? "opacity-90" : ""}`}
          placeholder="Manufacturing notes..."
        />
      </Field>

      <div className="grid grid-cols-2 gap-x-3 gap-y-3.5">
        <Field label={produceLabel} icon={<Boxes />}>
          <input
            type="text"
            readOnly
            value={String(
              isHybridSubcontract
                ? inHouseProducedQty
                : isFullySubcontractJob && !primaryPoReceived
                  ? subcontractPoQty > 0
                    ? subcontractPoQty
                    : job.produced_qty ?? 0
                  : job.produced_qty ?? 0
            )}
            className={inputClass}
          />
          {isHybridSubcontract && lifecycle?.showReservedForSo && !lifecycle?.showAwaitingReserve && (
            <p className={helperGreen}>
              In-house units reserved for SO #{job.sales_order_number || job.sales_order_id}
            </p>
          )}
          {isHybridSubcontract && lifecycle?.showAwaitingReserve && (
            <p className="text-[11px] text-amber-700 mt-1 font-medium leading-snug">
              In-house units reserved — vendor receipt still needs reserve for SO #
              {job.sales_order_number || job.sales_order_id}
            </p>
          )}
          {!isHybridSubcontract && lifecycle?.showAwaitingReserve && (
            <p className="text-[11px] text-amber-700 mt-1 font-medium leading-snug">
              Received from vendor — awaiting reserve for SO #{job.sales_order_number || job.sales_order_id}
            </p>
          )}
          {!isHybridSubcontract && lifecycle?.showReservedForSo && (
            <p className={helperGreen}>Reserved for SO #{job.sales_order_number || job.sales_order_id}</p>
          )}
          {isFullySubcontractJob && !isHybridSubcontract && !primaryPoReceived && primaryPo && (
            <p className="text-[11px] text-amber-700 mt-1 font-medium leading-snug">
              Awaiting vendor receipt ({primaryPo.po_number || `PO #${primaryPo.id}`})
            </p>
          )}
        </Field>
        {isHybridSubcontract ? (
          <Field label="Sub-Con Qty" icon={<Boxes />}>
            <input type="text" readOnly value={String(subcontractPoQty)} className={inputClass} />
            {primaryPo && !primaryPoReceived ? (
              <p className="text-[11px] text-amber-700 mt-1 font-medium leading-snug">
                Not received yet — {primaryPo.po_number || `PO #${primaryPo.id}`} (
                {String(primaryPo.status || "Draft")})
              </p>
            ) : primaryPoReceived && lifecycle?.showAwaitingReserve ? (
              <p className="text-[11px] text-amber-700 mt-1 font-medium leading-snug">
                Received from vendor — use Reserve for SO above to lock the remaining units
              </p>
            ) : primaryPoReceived ? (
              <p className={helperGreen}>Received from vendor</p>
            ) : !primaryPo ? (
              <p className="text-[11px] text-amber-700 mt-1 font-medium leading-snug">
                Pending purchase order — {subcontractPoQty} units to subcontract
              </p>
            ) : null}
          </Field>
        ) : !isStockJob ? (
          <Field label="Shipped" icon={<Truck />}>
            <input type="text" readOnly value={String(job.shipped_qty ?? 0)} className={inputClass} />
          </Field>
        ) : null}
      </div>
      {isHybridSubcontract && !isStockJob ? (
        <Field label="Shipped" icon={<Truck />}>
          <input type="text" readOnly value={String(job.shipped_qty ?? 0)} className={inputClass} />
        </Field>
      ) : null}
      {!isStockJob && job.inventory_shipped_at ? (
        <Field label="Shipped at" icon={<Truck />}>
          <input type="text" readOnly value={fmtJobDateTime(job.inventory_shipped_at)} className={inputClass} />
        </Field>
      ) : null}

      {/* —— Figma block 3: Scheduling Information —— */}
      {!hideScheduling &&
        !job.is_fully_subcontracted &&
        lifecycle?.sourceType !== "subcontract_full" &&
        lifecycle?.sourceType !== "reserved" &&
        job.sourceType !== "reserved" &&
        job.item?.fulfillment_mode !== "STOCK_RESERVED" && (
          <div className="rounded-[14px] border border-[#e5e5e7] bg-white p-4 space-y-3.5">
            <p className="text-[15px] font-bold text-[#1c1c1e]">
              Scheduling Information
              {lifecycle?.sourceType === "reserved_partial" ? (
                <span className="font-normal text-[#8a8a90] text-[12px]">
                  {" "}
                  (for {produceQty} units to produce)
                </span>
              ) : null}
            </p>
            <div className="grid grid-cols-2 gap-x-3 gap-y-3.5">
              <Field label="Setup Time" hint="(plan)" icon={<Clock />}>
                <input
                  type="text"
                  readOnly
                  value={formatPlanDuration(
                    job.total_setup_time_minutes ?? job.estimated_setup_time_minutes
                  )}
                  className={inputClass}
                />
              </Field>
              <Field label="Runtime" hint="(plan)" icon={<Hourglass />}>
                <input
                  type="text"
                  readOnly
                  value={formatPlanDuration(
                    job.total_runtime_minutes ?? job.estimated_runtime_minutes
                  )}
                  className={inputClass}
                />
              </Field>
              <Field label="Setup Time" hint="(Tracked)" icon={<Clock />}>
                <input
                  type="text"
                  readOnly
                  value={formatTrackedDuration(job.actual_setup_seconds, job.actual_setup_minutes)}
                  className={inputClass}
                />
              </Field>
              <Field label="Runtime" hint="(Tracked)" icon={<Hourglass />}>
                <input
                  type="text"
                  readOnly
                  value={formatTrackedDuration(job.actual_runtime_seconds, job.actual_runtime_minutes)}
                  className={inputClass}
                />
              </Field>
              <Field label="Start Date" icon={<Calendar />}>
                <input
                  type="text"
                  readOnly
                  value={fmtJobDate(job.earliest_start_date)}
                  className={inputClass}
                />
              </Field>
              <Field label="Completion Date" icon={<CalendarCheck />}>
                <input
                  type="text"
                  readOnly
                  value={fmtJobDate(job.latest_completion_date)}
                  className={inputClass}
                />
              </Field>
            </div>
            <label
              className={`flex items-center gap-2.5 text-[13px] text-[#6b6b70] ${
                jobComplete ? "opacity-60" : "cursor-pointer"
              }`}
            >
              <input
                type="checkbox"
                checked={form.can_split}
                disabled={jobComplete}
                onChange={(e) => onChange({ can_split: e.target.checked })}
                className="w-4 h-4 rounded border-gray-300 text-[#A00000] focus:ring-[#A00000]"
              />
              Allow splitting this job across multiple machines
            </label>
          </div>
        )}
    </div>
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
