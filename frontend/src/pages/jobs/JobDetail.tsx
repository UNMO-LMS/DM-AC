import React, { useEffect, useMemo, useState, useRef } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  ExternalLink,
  FileText,
  Loader2,
  Package,
  Recycle,
  Save,
} from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { JobChatPanel } from "../../components/chat/JobChatPanel";
import { JobChatsTab } from "../../components/jobs/detail/JobChatsTab";
import { jobService } from "../../api/jobService";
import { JobKpiCards } from "../../components/jobs/JobKpiCards";
import { JobInfoPanel, jobToFormState, type JobFormState } from "../../components/jobs/JobInfoPanel";
import { JobTimelineTab } from "../../components/jobs/detail/JobTimelineTab";
import { JobBomTab } from "../../components/jobs/detail/JobBomTab";
import { JobFreeIssueAllocationTab } from "../../components/jobs/detail/JobFreeIssueAllocationTab";
import { JobRoutingTab } from "../../components/jobs/detail/JobRoutingTab";
import { JobCadTab } from "../../components/jobs/detail/JobCadTab";
import { JobAttachmentsTab } from "../../components/jobs/detail/JobAttachmentsTab";
import { JobCertificatesTab } from "../../components/jobs/detail/JobCertificatesTab";
import { JobDimensionalTab } from "../../components/jobs/detail/JobDimensionalTab";
import { canAccessJobDimensional } from "../../constants/jobDimensionalAccess";
import type { JobDetail as JobDetailData } from "../../types/job.types";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { isProductionJobComplete } from "../../lib/jobUtils";
import { getJobLifecycleRules, formatLinkedPurchaseOrderStatus, isSubcontractLinkedPo } from "../../lib/jobLifecycleRules";
import { isFinishedGoodsLeftInGeneralPool, getFinishedGoodsReservedQtyFromNotes } from "../../lib/jobFinishedGoodsReservation";
import {
  buildRemainingJobMaterialPoLines,
  createSubcontractJobPurchaseOrderDraft,
  openJobPurchaseOrderDraft,
  type JobShortageLine,
} from "../../lib/jobPurchaseOrderDraft";
import { JobComponentConditionModal } from "../../components/jobs/detail/JobComponentConditionModal";
import { JobGrnDetailsModal } from "../../components/jobs/detail/JobGrnDetailsModal";
import { JobReadyToAllocateModal } from "../../components/jobs/detail/JobReadyToAllocateModal";
import { downloadJobTravelerPdf } from "../../lib/jobTravelerPdf";
import { fetchJobFinalDimensionalReports } from "../../lib/jobFinalDimensionalReports";
import {
  JobTravelerInspectionReportsDialog,
  type TravelerFinalReportOption,
} from "../../components/jobs/detail/JobTravelerInspectionReportsDialog";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { ReceiveFreeIssueModal } from "../../components/jobs/detail/ReceiveFreeIssueModal";
import { SubcontractIssueMaterialsModal } from "../../components/jobs/SubcontractIssueMaterialsModal";
import { api } from "../../lib/api";
import { vendorService } from "../../api/vendorService";
import jobChatIcon from "../../assets/jobs/chat.svg";
import jobGrnDetailsIcon from "../../assets/jobs/grnDetails.svg";
import { ViewGrnModal } from "../../components/jobs/detail/ViewGrnModal";
import { SearchableVendorSelect } from "../../components/shared/SearchableVendorSelect";
import { machinistPortalService } from "../../api/machinistPortalService";
import { machineService } from "../../api/machineService";
import { ResolveMachineIssueConfirmModal } from "../../components/shared/ResolveMachineIssueConfirmModal";
import { hasHaltingMachineIssue } from "../../types/machinist.types";
import { useCurrentUser } from "../../hooks/useCurrentUser";

const PENDING_SUBCONTRACT_PO_KEY = "pendingSubcontractPoJob";

type JobTab =
  | "chats"
  | "timeline"
  | "bom"
  | "routing"
  | "cad"
  | "attachments"
  | "certificates"
  | "dimensional";

const BASE_TABS: { id: JobTab; label: string }[] = [
  { id: "attachments", label: "Attachments" },
  { id: "chats", label: "Chats" },
  { id: "certificates", label: "Certs" },
  { id: "cad", label: "3D" },
  { id: "dimensional", label: "Ballooning" },
  { id: "timeline", label: "Timeline" },
];

export const JobDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useCurrentUser();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resolvingMachineHalt, setResolvingMachineHalt] = useState<number | null>(null);
  const [machineIssueConfirmOp, setMachineIssueConfirmOp] = useState<any | null>(null);
  const [job, setJob] = useState<JobDetailData | null>(null);
  const [form, setForm] = useState<JobFormState | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [allocationHistoryOpen, setAllocationHistoryOpen] = useState(false);
  const [grnDetailsOpen, setGrnDetailsOpen] = useState(false);
  const [grnDetailsInitialComponentId, setGrnDetailsInitialComponentId] = useState<number | null>(null);
  const [readyToAllocateOpen, setReadyToAllocateOpen] = useState(false);
  const [componentConditionOpen, setComponentConditionOpen] = useState(false);
  /** After complete / at dispatch-style prompts: reusable-only + skip-to-return. */
  const [reusablePromptActive, setReusablePromptActive] = useState(false);
  const [showMaterialsPrompt, setShowMaterialsPrompt] = useState(false);
  const [pendingSubcontractAfterAllocate, setPendingSubcontractAfterAllocate] = useState(false);
  const [travelerDownloading, setTravelerDownloading] = useState(false);
  const [travelerReportsDialogOpen, setTravelerReportsDialogOpen] = useState(false);
  const [travelerReportOptions, setTravelerReportOptions] = useState<TravelerFinalReportOption[]>([]);
  const [completeModalOpen, setCompleteModalOpen] = useState(false);
  const [reserveQtyToConfirm, setReserveQtyToConfirm] = useState(1);
  const [completingReservation, setCompletingReservation] = useState(false);
  const [forceCompletingJob, setForceCompletingJob] = useState(false);
  const [receiveModalOpen, setReceiveModalOpen] = useState(false);
  const [selectVendorModalOpen, setSelectVendorModalOpen] = useState(false);
  const [vendors, setVendors] = useState<any[]>([]);
  const [selectedVendorId, setSelectedVendorId] = useState<number | null>(null);
  const [receiveCheckPromptOpen, setReceiveCheckPromptOpen] = useState(false);
  const [askNewDateOpen, setAskNewDateOpen] = useState(false);
  const [newReceivingDate, setNewReceivingDate] = useState("");
  const [extendProdDatePromptOpen, setExtendProdDatePromptOpen] = useState(false);
  const [promptCheckedRef] = useState({ checked: false });
  const [viewGrnNumber, setViewGrnNumber] = useState<string | null>(null);
  const [creatingSubcontractPo, setCreatingSubcontractPo] = useState(false);
  const [allocatingReplacement, setAllocatingReplacement] = useState(false);
  const [dimensionalDirty, setDimensionalDirty] = useState(false);
  const [moreActionDropdownOpen, setMoreActionDropdownOpen] = useState(false);
  const moreActionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (moreActionRef.current && !moreActionRef.current.contains(e.target as Node)) {
        setMoreActionDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const rawTabParam = searchParams.get("tab") || "timeline";
  /** URL alias: ?tab=dimensional (legacy) and ?tab=ballooning both open the ballooning workspace. */
  const tabParam = (
    rawTabParam === "ballooning" ? "dimensional" : rawTabParam
  ) as JobTab;

  const setTab = (tab: JobTab) => {
    const applyTab = () => {
      setDimensionalDirty(false);
      const next = new URLSearchParams(searchParams);
      if (tab === "timeline") next.delete("tab");
      else next.set("tab", tab === "dimensional" ? "ballooning" : tab);
      setSearchParams(next, { replace: true });
    };

    if (tabParam === "dimensional" && tab !== "dimensional" && dimensionalDirty) {
      showConfirmModal({
        title: "Unsaved ballooning edits",
        message: "You have unsaved changes in the balloon grid. Leave this tab and discard your edits?",
        confirmText: "Discard & Leave",
        cancelText: "Stay",
        type: "warning",
        onConfirm: applyTab,
      });
      return;
    }
    applyTab();
  };

  const load = (opts?: { quiet?: boolean }) => {
    if (!id) return;
    if (!opts?.quiet) setLoading(true);
    jobService
      .getById(id)
      .then((data) => {
        setJob(data);
        setForm(jobToFormState(data));
      })
      .catch((err) => {
        if (!opts?.quiet) toast.error(err?.response?.data?.message || "Failed to load job");
      })
      .finally(() => {
        if (!opts?.quiet) setLoading(false);
      });
  };

  const runJobTravelerPdfDownload = async (appendVersionIds?: number[]) => {
    if (!job?.id) return;
    const toastId = toast.loading("Generating PDF...");
    setTravelerDownloading(true);
    try {
      await downloadJobTravelerPdf(job.id, { appendVersionIds });
      toast.dismiss(toastId);
      toast.success("Job Traveler PDF downloaded");
    } catch (err: any) {
      toast.dismiss(toastId);
      toast.error(err?.response?.data?.message || err?.message || "Failed to generate PDF");
    } finally {
      setTravelerDownloading(false);
    }
  };

  const handleDownloadJobTraveler = async () => {
    if (!job?.id || travelerDownloading) return;
    try {
      const reports = await fetchJobFinalDimensionalReports(job.id);
      if (!reports.length) {
        await runJobTravelerPdfDownload();
        return;
      }
      setTravelerReportOptions(reports);
      setTravelerReportsDialogOpen(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Could not check inspection reports");
    }
  };

  const handleTravelerDownloadWithReports = async (versionIds: number[]) => {
    await runJobTravelerPdfDownload(versionIds);
    setTravelerReportsDialogOpen(false);
  };

  const handleTravelerDownloadWithoutReports = async () => {
    await runJobTravelerPdfDownload();
    setTravelerReportsDialogOpen(false);
  };

  useEffect(() => {
    load();
  }, [id]);

  useEffect(() => {
    if (!job) return;
    const shouldOpenHistory =
      searchParams.get("tab") === "allocation" || searchParams.get("openAllocationHistory") === "1";
    if (!shouldOpenHistory) return;
    const rules = getJobLifecycleRules(job);
    if (!rules.freeIssueMaterialReceived) return;
    setAllocationHistoryOpen(true);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("tab");
        next.delete("openAllocationHistory");
        return next;
      },
      { replace: true }
    );
  }, [job, searchParams, setSearchParams]);

  useEffect(() => {
    if (!job) return;
    if (searchParams.get("openGrn") !== "1" && searchParams.get("openGrnDetails") !== "1") return;
    // Setters live above the loading return. Calling openGrnDetails() here throws on the
    // render where the job has arrived but the page is still showing the loader, and the
    // effect does not run again after loading finishes.
    const rawComponent = Number(searchParams.get("grnComponent"));
    setGrnDetailsInitialComponentId(
      Number.isFinite(rawComponent) && rawComponent > 0 ? rawComponent : null
    );
    setGrnDetailsOpen(true);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("openGrn");
        next.delete("openGrnDetails");
        next.delete("grnComponent");
        return next;
      },
      { replace: true }
    );
  }, [job, searchParams, setSearchParams]);

  useEffect(() => {
    if (!job) return;
    const resolved =
      job.vendor_id ??
      job.item?.vendor_id ??
      job.source_vendor_id ??
      null;
    if (resolved) setSelectedVendorId(Number(resolved));
  }, [job?.id, job?.vendor_id, job?.item?.vendor_id]);

  // Pull live setup/runtime tracking while operations are active
  useEffect(() => {
    if (!id || !job?.operation_jobs?.length) return;
    const live = job.operation_jobs.some((op) =>
      ["setup_ready", "running", "paused"].includes(String(op.scheduling_status || "").toLowerCase())
    );
    if (!live) return;
    const timer = window.setInterval(() => load({ quiet: true }), 15_000);
    return () => window.clearInterval(timer);
  }, [id, job?.operation_jobs]);

  useEffect(() => {
    if (!job || !job.item?.free_issue || promptCheckedRef.checked) return;

    const alreadyReceived = (job.item.received_qty || 0) >= (job.item.quantity || 1) || !!job.resources_allocated;
    if (alreadyReceived) return;

    const isStarted = job.status === "Completed" || (job.actual_setup_seconds ?? 0) > 0 || (job.actual_runtime_seconds ?? 0) > 0;
    if (isStarted) return;

    if (job.item.free_issue_eta) {
      const todayStr = new Date().toISOString().split("T")[0];
      const etaStr = job.item.free_issue_eta.slice(0, 10);
      if (todayStr >= etaStr) {
        setReceiveCheckPromptOpen(true);
        promptCheckedRef.checked = true;
      }
    }
  }, [job]);

  const lifecycle = useMemo(() => (job ? getJobLifecycleRules(job) : null), [job]);
  const hideProductionActions =
    !!lifecycle &&
    (lifecycle.sourceType === "reserved" || lifecycle.sourceType === "subcontract_full");

  useEffect(() => {
    if (!job || !lifecycle?.showSubcontractPoBanner || lifecycle.customerFreeIssuePending) return;
    const key = `subcon-po-alert-${job.id}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    toast("Fully subcontracted job — create a purchase order to track vendor supply.", {
      duration: 7000,
      icon: "📋",
    });
  }, [job, lifecycle?.showSubcontractPoBanner, lifecycle?.customerFreeIssuePending]);

  const isStockJob = Boolean(
    (job as any)?.is_stock_job || (job as any)?.job_origin === "stock"
  );

  const isBlankJob = Boolean(
    job?.is_blank_so || isStockJob || (job as any)?.is_blank_po
  );

  const needsFgReserveForSo =
    !isBlankJob && !!job?.sales_order_id && !!lifecycle?.needsFinishedGoodsReserveForSo;

  const needsBlankSoWarehouseRelease =
    Boolean(lifecycle?.needsBlankSoWarehouseRelease ?? (
      isBlankJob &&
      (job?.status === "Completed" || Number(job?.produced_qty || 0) > 0)
    ));

  useEffect(() => {
    if (!job) return;
    if (isBlankJob) {
      if (!needsBlankSoWarehouseRelease) return;
      const key = `blank-so-release-${job.id}`;
      if (sessionStorage.getItem(key) === "dismissed") return;
      const t = window.setTimeout(() => setCompleteModalOpen(true), 400);
      return () => window.clearTimeout(t);
    }
    if (!needsFgReserveForSo) return;
    const key = `fg-reserve-reminder-${job.id}`;
    if (sessionStorage.getItem(key) === "dismissed") return;
    const t = window.setTimeout(() => setCompleteModalOpen(true), 400);
    return () => window.clearTimeout(t);
  }, [job?.id, isBlankJob, needsFgReserveForSo, needsBlankSoWarehouseRelease]);

  useEffect(() => {
    if (!completeModalOpen || !job) return;
    const produced = Number(job.produced_qty || 0);
    const alreadyReserved = getFinishedGoodsReservedQtyFromNotes(job.job_notes);
    const ordered = Number(job.ordered_qty ?? job.item?.quantity ?? 0);
    const notes = String(job.job_notes || "").toLowerCase();
    const vendorFgReady =
      notes.includes("awaiting reservation for sales order") ||
      notes.includes("completed from grn") ||
      notes.includes("completed from po receipt");
    const unitsReady =
      ordered > 0 && vendorFgReady ? Math.min(ordered, Math.max(produced, ordered)) : produced;
    const pending = Math.max(0, unitsReady - alreadyReserved);
    setReserveQtyToConfirm(pending > 0 ? pending : Math.max(1, produced || job.ordered_qty || 1));
  }, [completeModalOpen, job?.id, job?.produced_qty, job?.job_notes, job?.ordered_qty, job?.item?.quantity]);

  const inHouseFinished = Math.max(
    Number(job?.produced_qty || 0),
    Number((job as any)?.units_completed_full_routing_sequence || 0)
  );

  const hasSubcontractLink =
    Boolean(job?.item?.is_subcontracted) ||
    Boolean((job as any)?.subcontract_scope === "partial") ||
    Boolean(job?.job_notes?.includes("Subcontract PO")) ||
    Boolean(job?.job_notes?.includes("partially subcontracted")) ||
    (job?.linked_purchase_orders || []).some((p: any) => isSubcontractLinkedPo(p)) ||
    (job?.job_linked_purchase_orders || []).some((p: any) => isSubcontractLinkedPo(p));

  const isPartiallySubcontracted =
    !job?.is_fully_subcontracted &&
    inHouseFinished > 0 &&
    hasSubcontractLink;

  const isStockReservedJob = Boolean(
    lifecycle?.sourceType === "reserved" ||
      job?.sourceType === "reserved" ||
      String(job?.item?.fulfillment_mode || (job as any)?.fulfillment_mode || "").toUpperCase() === "STOCK_RESERVED" ||
      String(job?.job_notes || "").includes("allocated from warehouse stock") ||
      String(job?.job_notes || "").includes("reserved from warehouse") ||
      String(job?.job_notes || "").includes("Fulfilled using Warehouse Stock")
  );

  const isFullySubcontracted =
    !isStockReservedJob &&
    !isPartiallySubcontracted &&
    inHouseFinished <= 0 &&
    (Boolean(job?.is_fully_subcontracted) ||
      lifecycle?.sourceType === "subcontract_full" ||
      job?.sourceType === "subcontract_full");

  const hideComponentCondition =
    Boolean(lifecycle?.hideComponentCondition) || isFullySubcontracted;

  useEffect(() => {
    if (!job) return;
    if (searchParams.get("openComponentCondition") !== "1") return;
    if (hideComponentCondition) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete("openComponentCondition");
          return next;
        },
        { replace: true }
      );
      return;
    }
    setComponentConditionOpen(true);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("openComponentCondition");
        return next;
      },
      { replace: true }
    );
  }, [job, hideComponentCondition, searchParams, setSearchParams]);

  const hideBomTab = !!lifecycle?.hideBomTab;

  const showDimensionalTab = canAccessJobDimensional(user?.role);

  const visibleTabs = useMemo(() => {
    return BASE_TABS.filter((t) => {
      if (lifecycle?.hideBomTab && t.id === "bom") return false;
      if (lifecycle?.hideRoutingTab && t.id === "routing") return false;
      if (t.id === "dimensional" && !showDimensionalTab) return false;
      return true;
    });
  }, [lifecycle, showDimensionalTab]);

  useEffect(() => {
    if (tabParam === "bom" && !loading) document.getElementById("job-bom-section")?.scrollIntoView({ behavior: "smooth" });
    if (tabParam === "routing" && !loading) document.getElementById("job-ops-section")?.scrollIntoView({ behavior: "smooth" });
  }, [tabParam, loading]);

  const freeIssuePendingBlankPoLines = useMemo(() => {
    if (!job) return [];
    const isFI = Boolean(job.item?.free_issue || (job as any).free_issue || job.sourceType === "free_issue");
    if (!isFI) return [];
    const summary = job.component_condition_summary || [];
    const breakdown = job.component_breakdown || [];
    const lines: Array<{
      componentItemId: number;
      componentName: string;
      quantity: number;
      unitPrice: number;
    }> = [];
    const seen = new Set<number>();
    for (const s of summary) {
      const pending = Number(s.pendingBlankPoQty ?? 0);
      if (pending <= 0) continue;
      const itemId = Number(s.componentItemId);
      if (!itemId || seen.has(itemId)) continue;
      seen.add(itemId);
      const bom = breakdown.find((b) => b.componentItemId === itemId);
      lines.push({
        componentItemId: itemId,
        componentName: s.componentItemName || bom?.componentItemName || "Component",
        quantity: pending,
        unitPrice: 0,
      });
    }
    return lines;
  }, [job]);

  const activeTab = visibleTabs.some((t) => t.id === tabParam) ? tabParam : "timeline";

  const handleCompleteReservationDecision = async (reserveForSalesOrder: boolean) => {
    if (!id || !job) return;
    setCompletingReservation(true);
    try {
      const produced = Number(job.produced_qty || 0);
      const alreadyReserved = getFinishedGoodsReservedQtyFromNotes(job.job_notes);
      const pendingReserve = Math.max(0, produced - alreadyReserved);
      const reserveNow = Math.min(
        Math.max(1, Math.floor(Number(reserveQtyToConfirm) || 0)),
        pendingReserve > 0 ? pendingReserve : Math.max(1, produced || job.ordered_qty || 1)
      );
      const reserveTargetTotal = alreadyReserved + reserveNow;
      const res = await api.post(`/api/jobs/${id}/complete-reservation`, {
        reserveForSalesOrder,
        quantity: reserveTargetTotal,
      });
      if (res.data?.ok) {
        const delta = reserveNow;
        const item = job.item_title || "finished goods";
        // After "General Stock Pool" / "Warehouse Release", keep state clean.
        if (isBlankJob) {
          sessionStorage.removeItem(`blank-so-release-${id}`);
        } else if (reserveForSalesOrder) {
          sessionStorage.removeItem(`fg-reserve-reminder-${id}`);
        } else {
          sessionStorage.setItem(`fg-reserve-reminder-${id}`, "dismissed");
        }
        showSuccessToast(
          isBlankJob
            ? `Released ${job?.produced_qty || job?.ordered_qty || 1} × ${item} into warehouse stock`
            : reserveForSalesOrder
              ? `Reserved ${delta} × ${item} for Job ${job.job_number || `#${job.id}`} → SO #${job.sales_order_number || job.sales_order_id}`
              : res.data.message || "Finished units left in general stock pool"
        );
        setCompleteModalOpen(false);
        await load();
        try {
          const detail = await jobService.getById(id);
          const statusNorm = String(detail?.status || "")
            .toLowerCase()
            .replace(/_/g, " ")
            .trim();
          if (statusNorm !== "completed") return;
          const pending = await jobService.getPendingReusable(id);
          if (pending?.pending && !hideComponentCondition) {
            setReusablePromptActive(true);
            setComponentConditionOpen(true);
          }
        } catch {
          // non-blocking
        }
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to process job reservation");
    } finally {
      setCompletingReservation(false);
    }
  };

  const handleSave = async () => {
    if (!id || !form || !job) return;
    if (form.status === "Completed" && job.status !== "Completed") {
      showConfirmModal({
        title: "Mark job as completed?",
        message:
          "Are you sure you want to mark this job as completed and quit all remaining operations? Scheduling tasks for this job will be closed (skipped). Finished goods will be posted to inventory immediately; you can reserve them for the sales order in the next step.",
        confirmText: "Yes, complete & skip operations",
        cancelText: "No, keep active",
        type: "warning",
        onCancel: () => {
          setForm((prev) => (prev ? { ...prev, status: job.status || "Active" } : prev));
        },
        onConfirm: async () => {
          setForceCompletingJob(true);
          try {
            const res = await jobService.forceCompleteWithSkippedOperations(id);
            showSuccessToast(res?.message || "Job completed — remaining operations skipped.");
            await load();
            setCompleteModalOpen(true);
          } catch (err: any) {
            toast.error(err?.response?.data?.message || "Failed to complete job");
            setForm((prev) => (prev ? { ...prev, status: job.status || "Active" } : prev));
          } finally {
            setForceCompletingJob(false);
          }
        },
      });
      return;
    }
    setSaving(true);
    try {
      await jobService.update(id, {
        job_notes: form.job_notes,
        status: form.status,
      });
      showSuccessToast("Job saved");
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save job");
    } finally {
      setSaving(false);
    }
  };

  const openSubcontractPo = async (result: {
    poJobId?: number;
    productionJobId?: number;
    salesOrderId?: number | null;
    salesOrderItemId?: number | null;
    vendorId?: number | null;
    itemTitle?: string;
    quantity?: number;
    /** SOI base unit price — markup must not be applied again on the PO. */
    unitPrice?: number;
  }) => {
    const unifiedJobId = result.productionJobId || result.poJobId;
    if (!unifiedJobId) return;
    // Defense: never invent a Draft PO when API says remainder is zero.
    if (result.quantity != null && Number(result.quantity) <= 0) return;

    const isAlreadyFullySubcontracted =
      !!job?.is_fully_subcontracted || job?.sourceType === "subcontract_full";

    const vendorId =
      result.vendorId ??
      job?.vendor_id ??
      job?.item?.vendor_id ??
      job?.source_vendor_id ??
      null;

    if (!vendorId) {
      if (isAlreadyFullySubcontracted) {
        toast.error(
          "No subcontractor on this line. Set the vendor on the Sales Order item (from the quotation) and save, then try again."
        );
        if (job?.sales_order_id) {
          navigate(`/sales-orders/edit/${job.sales_order_id}`);
        }
        return;
      }
      toast.error("Select a vendor on this job before creating a purchase order.");
      try {
        const res = await vendorService.getAllVendors();
        setVendors(res.vendors || []);
        setSelectVendorModalOpen(true);
      } catch {
        /* ignore */
      }
      return;
    }

    const quantity = (() => {
      const fromApi = Number(result.quantity);
      if (Number.isFinite(fromApi) && fromApi > 0) return fromApi;
      const fromJob = Number(job?.subcontract_eligible_qty);
      if (Number.isFinite(fromJob) && fromJob > 0) return fromJob;
      const ordered = Number(job?.ordered_qty || job?.total_order || job?.item?.quantity || 0);
      const produced = Math.max(
        0,
        Number(job?.produced_qty || 0),
        Number(job?.units_completed_full_routing_sequence || 0)
      );
      const remainder = ordered > 0 ? Math.max(0, ordered - produced) : 0;
      if (remainder > 0) return remainder;
      return null;
    })();

    if (quantity == null || quantity <= 0) {
      toast.error("No remaining quantity to subcontract on this job.");
      return;
    }

    // Prefer explicit result price, then SOI price on the job (base unit — no markup).
    const unitPrice =
      result.unitPrice != null && Number.isFinite(Number(result.unitPrice))
        ? Number(result.unitPrice)
        : Number(job?.item_price ?? job?.item?.price ?? 0) || 0;

    sessionStorage.setItem(
      PENDING_SUBCONTRACT_PO_KEY,
      JSON.stringify({
        orderId: result.salesOrderId ?? job?.sales_order_id,
        itemId: result.salesOrderItemId ?? job?.item?.id ?? null,
        jobId: unifiedJobId,
        saved: false,
      })
    );

    setCreatingSubcontractPo(true);
    try {
      const po = await createSubcontractJobPurchaseOrderDraft({
        jobId: unifiedJobId,
        jobNumber: job?.job_number,
        parentItemTitle: result.itemTitle || job?.item_title || "Subcontract work",
        quantity,
        unitPrice,
        vendorId,
        salesOrderId: result.salesOrderId ?? job?.sales_order_id ?? null,
        catalogItemId: job?.catalog_item_id ?? null,
        itemNumber: job?.item?.itemId ?? null,
        sourceVendorId: job?.source_vendor_id ?? job?.item?.vendor_id ?? null,
        quotationVendorName: job?.quotation_vendor_name,
        salesOrderVendorName: job?.source_vendor_name ?? job?.vendor_name,
      });
      showSuccessToast(
        po.poNumber ? `Draft PO ${po.poNumber} created` : "Draft purchase order created"
      );
      navigate(`/purchase-orders/edit/${po.id}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to create purchase order");
    } finally {
      setCreatingSubcontractPo(false);
    }
  };

  const finalizeSubcontract = async (issueMaterials: boolean, explicitVendorId?: number | null) => {
    if (!id || !job) return;
    const resolvedVendorId = explicitVendorId !== undefined ? explicitVendorId : (job.vendor_id ?? selectedVendorId ?? null);

    const customerFreeIssue = Boolean(
      job.item?.free_issue || job.sourceType === "free_issue" || (job as any).free_issue
    );

    if (issueMaterials && !customerFreeIssue && !job.resources_allocated) {
      setShowMaterialsPrompt(false);
      sessionStorage.setItem(
        "pendingSubcontractAfterAllocate",
        JSON.stringify({ jobId: id, vendorId: resolvedVendorId ?? null })
      );
      setPendingSubcontractAfterAllocate(true);
      toast("Assign full BOM quantities in Stock Allocation, then confirm allocation to finish subcontracting.", {
        duration: 6000,
      });
      setGrnDetailsOpen(true);
      return;
    }

    try {
      const result = await jobService.toggleSubcontract(id, true, resolvedVendorId ?? null, {
        issueMaterials,
        scope: "full",
      });
      showSuccessToast(result?.message || "Job marked as subcontracted");
      setShowMaterialsPrompt(false);
      setPendingSubcontractAfterAllocate(false);
      sessionStorage.removeItem("pendingSubcontractAfterAllocate");
      // Only create a Draft PO when there is a true remainder to outsource.
      if (Number(result?.quantity) > 0) {
        await openSubcontractPo(result);
      }
      load();
    } catch (err: any) {
      setShowMaterialsPrompt(false);
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to subcontract. If units are already finished on the machine, complete the operation there first."
      );
    }
  };

  const handleSubcontractToggle = async (value: boolean, explicitVendorId?: number | null) => {
    if (!id || !job) return;
    if (!value) {
      try {
        await jobService.toggleSubcontract(id, false);
        showSuccessToast("Subcontract removed");
        load();
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Failed to update subcontract status");
      }
      return;
    }

    showConfirmModal({
      title: "Subcontract this job?",
      message:
        "Do you really want to subcontract this job? The same job will be updated to subcontracted status (no new job will be created). All remaining operations will be stopped.",
      confirmText: "Yes, subcontract",
      cancelText: "Cancel",
      type: "warning",
      onConfirm: () => {
        const customerFreeIssue = Boolean(
          job.item?.free_issue || job.sourceType === "free_issue" || (job as any).free_issue
        );
        if (customerFreeIssue) {
          void finalizeSubcontract(false, explicitVendorId);
          return;
        }
        setShowMaterialsPrompt(true);
      },
    });
  };

  const handleOpenSubcontractFlow = async (value: boolean) => {
    if (!id || !job) return;
    if (!value) {
      await handleSubcontractToggle(false);
      return;
    }
    const existingVendor =
      job.vendor_id ??
      job.item?.vendor_id ??
      selectedVendorId ??
      job.source_vendor_id ??
      null;
    if (!existingVendor) {
      try {
        const res = await vendorService.getAllVendors();
        setVendors(res.vendors || []);
        setSelectVendorModalOpen(true);
      } catch {
        toast.error("Failed to load subcontractors");
      }
      return;
    }
    if (!job.vendor_id && existingVendor) {
      setSelectedVendorId(Number(existingVendor));
    }
    await handleSubcontractToggle(true);
  };

  const handleToggleResourceAllocation = () => {
    if (!id || !job) return;
    const allocating = !job.resources_allocated;

    if (allocating) {
      const breakdown = job.component_breakdown || [];
      const materialLines = breakdown.map((c) => {
        const selected = (job.allocations || [])
          .filter((a) => Number(a.itemId) === c.componentItemId)
          .reduce((sum, a) => sum + Number(a.quantityAllocated ?? a.quantity ?? 0), 0);
        return {
          id: c.componentItemId,
          name: c.componentItemName || `Item #${c.componentItemId}`,
          required: Number(c.requiredQuantity || 0),
          selected,
        };
      });
      const shortLines = materialLines.filter((l) => l.required > 0 && l.selected + 1e-9 < l.required);
      if (shortLines.length > 0) {
        toast.error(
          "Assign the full BOM quantity in Stock Allocation Details (choose GRN batches or warehouse stock) before confirming."
        );
        setGrnDetailsOpen(true);
        return;
      }

      setReadyToAllocateOpen(true);
      return;
    }

    showConfirmModal({
      title: "Unallocate Resources?",
      message: "This releases reserved inventory back to stock and clears GRN allocations for this job.",
      confirmText: "Unallocate",
      cancelText: "Cancel",
      type: "info",
      onConfirm: async () => {
        try {
          const res = await jobService.toggleResourceAllocation(id, false);
          showSuccessToast(res?.message || "Resources unallocated");
          load();
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Resource allocation failed.");
        }
      },
    });
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-full p-12">
          <Loader2 className="w-10 h-10 text-[#A00000] animate-spin" />
        </div>
      </DashboardLayout>
    );
  }

  if (!job || !form) {
    return (
      <DashboardLayout>
        <div className="p-12 text-center text-gray-500">Job not found.</div>
      </DashboardLayout>
    );
  }

  const jobComplete = isProductionJobComplete(job);

  const hasComponentShortage = (() => {
    if (hideProductionActions) return false;
    if (job.component_breakdown?.length) {
      return job.component_breakdown.some((c) => !c.isAvailable || Number(c.shortage || 0) > 0);
    }
    return job.all_components_in_stock === false;
  })();

  const selectedQtyOnJob = (componentItemId: number) =>
    (job.allocations || [])
      .filter((a) => Number(a.itemId) === componentItemId)
      .reduce((sum, a) => sum + Number(a.quantityAllocated ?? a.quantity ?? 0), 0);

  /** Customer free-issue line only — not company warehouse material sent to a subcontractor. */
  const isFreeIssueJob = Boolean(
    job.sourceType === "free_issue" ||
      !!job.item?.free_issue ||
      !!(job as any).free_issue
  );

  const showBomMaterialAlert =
    !hideBomTab && !job.resources_allocated && hasComponentShortage && !jobComplete;

  const openGrnDetails = (componentItemId?: number) => {
    setGrnDetailsInitialComponentId(componentItemId ?? null);
    setGrnDetailsOpen(true);
  };

  const linkedPos = job.job_linked_purchase_orders || job.linked_purchase_orders || [];

  const shortageComponents = (job.component_breakdown || []).filter(
    (c) => !c.isAvailable && Number(c.shortage || 0) > 0
  );

  /** BOM lines still short on the job after Assign Material (and not already covered by an open PO). */
  const remainingMaterialPoLines = buildRemainingJobMaterialPoLines(job);

  const handleOpenStandardShortagePo = (explicitLines?: JobShortageLine[]) => {
    // Prefer remaining-after-assign qty; warehouse "shortage" alone would still include assigned lines.
    const lines =
      explicitLines && explicitLines.length > 0
        ? explicitLines
        : remainingMaterialPoLines.length > 0
          ? remainingMaterialPoLines
          : shortageComponents.map((comp) => ({
              componentItemId: comp.componentItemId,
              componentName: comp.componentItemName,
              quantity: Math.max(1, Number(comp.shortage || 0)),
              unitPrice: Number(comp.componentPrice || 0),
            }));
    if (!lines.length) {
      toast("No remaining materials to order — assign from stock or all lines are covered.", {
        icon: "ℹ️",
      });
      return;
    }
    const proceed = () => {
      openJobPurchaseOrderDraft({
        jobId: job.id,
        jobNumber: job.job_number,
        parentItemTitle: job.item_title,
        quantity: Math.max(1, Number(lines[0].quantity || 1)),
        unitPrice: Number(lines[0].unitPrice || 0),
        salesOrderId: job.sales_order_id,
        shortageLines: lines,
      });
    };
    const vendorLinkedPos = linkedPos.filter(
      (p: any) => !p.is_blank_po && p.po_number !== "Free Issue" && !p.is_free_issue
    );
    if (vendorLinkedPos.length > 0) {
      showConfirmModal({
        title: "Purchase Order Already Exists",
        message: `There are already ${vendorLinkedPos.length} purchase order(s) linked to this job. Create another draft PO for missing BOM components?`,
        confirmText: "Yes, Create PO",
        cancelText: "Cancel",
        type: "warning",
        onConfirm: proceed,
      });
    } else {
      proceed();
    }
  };
  const primaryLinkedPo =
    (isFullySubcontracted || isFreeIssueJob)
      ? linkedPos.find((p: any) => !p.is_blank_po && !p.customer_name && !p.customer_id && ((isFullySubcontracted || lifecycle?.sourceType === "subcontract_full") ? isSubcontractLinkedPo(p) : true)) || null
      : linkedPos[0] || null;
  const linkedGrns =
    job.job_linked_grns ||
    linkedPos.flatMap((po) =>
      (po.grns || []).map((g) => ({
        ...g,
        po_id: po.id,
        po_number: po.po_number,
      }))
    );

  const freeIssueGrnLinks = isFreeIssueJob
    ? linkedGrns.filter(
        (g) =>
          g.po_number === "Free Issue" ||
          String(g.grn_number || "").startsWith("GRN-FREE")
      )
    : [];

  const handleCreatePurchaseOrder = () => {
    if (lifecycle?.sourceType === "subcontract_full" || job.is_fully_subcontracted) {
      void openSubcontractPo({
        productionJobId: job.id,
        poJobId: job.id,
        salesOrderId: job.sales_order_id,
        salesOrderItemId: job.item?.id ?? null,
        vendorId: job.vendor_id ?? job.item?.vendor_id ?? null,
        itemTitle: job.item_title || "Subcontract work",
        quantity:
          Number(job.subcontract_eligible_qty) > 0
            ? Number(job.subcontract_eligible_qty)
            : Number(job.ordered_qty) > 0
            ? Number(job.ordered_qty)
            : Math.max(1, Number(job.total_order || job.item?.quantity || 1)),
        unitPrice: Number(job.item_price ?? job.item?.price ?? 0) || 0,
      });
      return;
    }

    if (isFreeIssueJob) {
      if (freeIssuePendingBlankPoLines.length > 0) {
        handleBannerOpenBlankPo();
        return;
      }
      if (primaryUnreceivedBlankPo) {
        window.open(`/purchase-orders/edit/${primaryUnreceivedBlankPo.id}`, "_blank", "noopener,noreferrer");
        return;
      }

      // Check if there are non-free-issue components or warehouse materials that need a vendor PO
      const candidateLines =
        remainingMaterialPoLines.length > 0
          ? remainingMaterialPoLines
          : shortageComponents.map((comp) => ({
              componentItemId: comp.componentItemId,
              componentName: comp.componentItemName,
              quantity: Math.max(1, Number(comp.shortage || 0)),
              unitPrice: Number(comp.componentPrice || 0),
            }));

      const vendorShortageLines = candidateLines.filter((line) => {
        const comp = (job.component_breakdown || []).find(
          (c) => Number(c.componentItemId) === Number(line.componentItemId)
        );
        return comp?.availabilitySource !== "customer_free_issue_grn";
      });

      if (vendorShortageLines.length > 0) {
        handleOpenStandardShortagePo(vendorShortageLines);
        return;
      }

      const freeIssueMaterialOnHand = Boolean(
        lifecycle?.freeIssueMaterialReceived ||
          job.resources_allocated ||
          !lifecycle?.showFreeIssueReceive
      );
      if (freeIssueMaterialOnHand) {
        toast(
          "Customer free-issue material is already received on this job. A Blank PO is only needed when replacement material is logged (Component Condition).",
          { icon: "ℹ️" }
        );
        return;
      }
      const freeIssueLines = (job.component_breakdown || []).map((comp) => ({
        componentItemId: comp.componentItemId,
        componentName: comp.componentItemName || `Component #${comp.componentItemId}`,
        quantity: Math.max(1, Number(comp.requiredQuantity || 1)),
        unitPrice: 0,
      }));
      openJobPurchaseOrderDraft({
        jobId: job.id,
        jobNumber: job.job_number,
        parentItemTitle: job.item_title,
        quantity: freeIssueLines[0]?.quantity || Math.max(1, Number(job.ordered_qty || 1)),
        unitPrice: 0,
        salesOrderId: job.sales_order_id,
        is_free_issue: true,
        customer_id: job.customer_id ?? null,
        customer_name: job.customer_name ?? null,
        shortageLines: freeIssueLines.length > 0 ? freeIssueLines : undefined,
      });
      return;
    }

    if (shortageComponents.length > 0 || remainingMaterialPoLines.length > 0) {
      handleOpenStandardShortagePo();
      return;
    }

    toast(
      "No remaining materials to order. Assign from warehouse stock, or use Create PO on a BOM line that still needs qty.",
      { icon: "ℹ️" }
    );
  };

  const toolBreakageOps = (job.operation_jobs || []).filter((op: any) => {
    const block = op.active_tool_breakage_block;
    if (block?.isBlocked || block?.reason === "material_shortage") return true;
    const alert = op.active_tool_breakage_alert;
    // Halted destroy that was stored as alert with continuedRunning=false
    if (alert && alert.continuedRunning === false) return true;
    return false;
  });

  const machineHaltOps = (job.operation_jobs || []).filter(
    (op: any) =>
      hasHaltingMachineIssue(op.active_machine_issues, op.active_machine_issue || null) ||
      Boolean(op.machine_active_breakdown)
  );

  const freeIssueContinuedDestructionOps = (job.operation_jobs || []).filter(
    (op: any) => op.active_tool_breakage_alert?.continuedRunning === true
  );

  const handleResolveMachineHalt = async (op: any) => {
    const assignmentId = Number(op.assignment_id ?? op.assignmentId ?? op.id);
    const machineId = op.machine_id != null ? Number(op.machine_id) : null;
    const issue =
      op.machine_active_breakdown ||
      (Array.isArray(op.active_machine_issues)
        ? op.active_machine_issues.find((i: any) => i?.status === "open")
        : null) ||
      (op.active_machine_issue?.status === "open" ? op.active_machine_issue : null);
    const resolveKey = machineId || assignmentId;
    if (!resolveKey) {
      toast.error("Could not find the machine / scheduling assignment for this operation.");
      return;
    }
    setResolvingMachineHalt(resolveKey);
    const userName = user?.fullName || (user as any)?.name || "Admin";
    try {
      if (machineId) {
        await machineService.resolveBreakdown(machineId, {
          resolutionNotes: `Machine issue resolved by ${userName} from Job Details.`,
        });
      } else {
        await machinistPortalService.resolveIssue(assignmentId, {
          issueId: issue?.id,
          resolutionNotes: `Machine issue resolved by ${userName} from Job Details.`,
        });
      }
      toast.success("Machine issue resolved.");
      setMachineIssueConfirmOp(null);
      load({ quiet: true });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to resolve machine issue");
    } finally {
      setResolvingMachineHalt(null);
    }
  };

  const linkedBlankPos = linkedPos.filter(
    (po: any) =>
      po.is_blank_po &&
      Boolean(job.item?.free_issue || (job as any).free_issue || job.sourceType === "free_issue")
  );
  const freeIssueMaterialOnHand = Boolean(
    lifecycle?.freeIssueMaterialReceived ||
      job.resources_allocated ||
      !lifecycle?.showFreeIssueReceive
  );
  const unreceivedBlankPos = linkedBlankPos.filter((po: any) => {
    const recv = String(po.receiving_status || po.status || "").toLowerCase();
    if (recv === "received" || recv === "partially received") return false;
    if (freeIssueMaterialOnHand && freeIssuePendingBlankPoLines.length === 0) return false;
    return true;
  });
  const primaryUnreceivedBlankPo = unreceivedBlankPos[0] || null;

  const handleBannerOpenBlankPo = () => {
    if (freeIssuePendingBlankPoLines.length > 0) {
      openJobPurchaseOrderDraft({
        jobId: job.id,
        jobNumber: job.job_number,
        parentItemTitle: job.item_title,
        quantity: Math.max(1, Number(freeIssuePendingBlankPoLines[0].quantity || 1)),
        salesOrderId: job.sales_order_id,
        is_free_issue: true,
        customer_id: job.customer_id ?? null,
        customer_name: job.customer_name ?? null,
        shortageLines: freeIssuePendingBlankPoLines,
      });
      return;
    }
    if (primaryUnreceivedBlankPo) {
      window.open(`/purchase-orders/edit/${primaryUnreceivedBlankPo.id}`, "_blank", "noopener,noreferrer");
      return;
    }
    if (!hideComponentCondition) {
      setComponentConditionOpen(true);
    }
  };

  const freeIssueBomComponents = job.component_breakdown || [];
  const freeIssueMaterialShortfall = freeIssueBomComponents.some(
    (c: any) => Number(c.shortage ?? 0) > 0
  );
  const freeIssueDestroyedReported = (job.component_condition_summary || []).some(
    (s: any) => Number(s.destroyed ?? 0) > 0 || Number(s.pendingBlankPoQty ?? 0) > 0
  );

  const freeIssueReplacementReady = (job.component_breakdown || []).some(
    (c: any) => Number(c.replacementReceivedPendingAllocation ?? 0) > 0
  );

  const freeIssueAwaitingReplacementStock =
    Boolean(job.resources_allocated) &&
    Boolean(freeIssueDestroyedReported) &&
    freeIssueBomComponents.some((c: any) => {
      const pool = Number(c.extraMaterialPoolQty ?? 0);
      const allocatable = Number(c.replacementReceivedPendingAllocation ?? 0);
      const shortage = Number(c.shortage ?? 0);
      const pendingBlankPo = Number(c.pendingBlankPoQty ?? 0);
      return (shortage > 0 || pendingBlankPo > 0) && pool <= 0 && allocatable <= 0;
    });

  const showAllocationHistory = isFreeIssueJob && !!lifecycle?.freeIssueMaterialReceived;

  const freeIssueContinuedWithDestruction =
    isFreeIssueJob &&
    toolBreakageOps.length === 0 &&
    !freeIssueReplacementReady &&
    !lifecycle?.showFreeIssueReceive &&
    freeIssueMaterialShortfall &&
    freeIssueContinuedDestructionOps.length > 0;

  /** Destroyed material logged, but no live continuedRunning alert and no shop-floor halt on ops. */
  const freeIssueDestroyedLoggedNoHalt =
    isFreeIssueJob &&
    toolBreakageOps.length === 0 &&
    freeIssueContinuedDestructionOps.length === 0 &&
    !freeIssueReplacementReady &&
    !lifecycle?.showFreeIssueReceive &&
    freeIssueDestroyedReported &&
    freeIssueMaterialShortfall;

  const handleAllocateFreeIssueReplacement = async (componentItemId?: number) => {
    const componentsToAlloc = (job.component_breakdown || []).filter((c: any) => {
      if (componentItemId != null && c.componentItemId !== componentItemId) return false;
      return Number(c.replacementReceivedPendingAllocation ?? 0) > 0;
    });

    if (componentsToAlloc.length === 0) {
      if (toolBreakageOps.length > 0) {
        openGrnDetails();
        return;
      }
      toast.error("No replacement stock is ready to allocate. Receive the Blank PO first.");
      return;
    }

    setAllocatingReplacement(true);
    try {
      const res = await jobService.allocateFreeIssueReplacement(job.id, {
        replacements: componentsToAlloc
          .map((c: any) => {
            const quantityToAdd = Number(c.replacementReceivedPendingAllocation ?? 0);
            if (quantityToAdd <= 0) return null;
            return {
              componentItemId: c.componentItemId,
              quantityToAdd,
            };
          })
          .filter(Boolean) as Array<{ componentItemId: number; quantityToAdd: number }>,
      });
      toast.success(res.message || "Replacement allocated — operation unlocked.");
      load();
    } catch (err: any) {
      const msg = err?.response?.data?.message || "Failed to allocate replacement";
      if (toolBreakageOps.length > 0) {
        toast.error(`${msg} Open View GRN details to assign replacement stock.`);
        openGrnDetails();
      } else {
        toast.error(msg);
      }
    } finally {
      setAllocatingReplacement(false);
    }
  };

  const isAllocated = !!job.resources_allocated;
  const bomUsableSatisfied = (job.component_breakdown || []).every((c: any) => {
    const req = Number(c.requiredQuantity || 0);
    if (req <= 0) return true;
    return selectedQtyOnJob(c.componentItemId) >= req;
  });
  const materialHaltBlocksAllocatedUi = toolBreakageOps.length > 0;
  // FI receive may set resources_allocated before warehouse/PO lines are on the job —
  // only show the green Allocated badge when the full BOM is covered (or no open halt).
  const showResourcesAllocatedUi =
    isAllocated && bomUsableSatisfied && !materialHaltBlocksAllocatedUi;

  const stockStatus = isAllocated
    ? "Allocated"
    : lifecycle?.sourceType === "subcontract_full"
    ? "Subcontracted"
    : lifecycle?.sourceType === "reserved"
    ? "Reserved"
    : hasComponentShortage
    ? "Awaiting Stock"
    : job.status || "In Stock";

  const customerBaseName = isStockJob
    ? job.customer_name || "Stock job"
    : job.customer_name ||
      (job.customer_id ? `ABS-${job.customer_id}` : `ABS-${job.id}`);

  const customerDisplayText = `${customerBaseName} (${stockStatus})`;

  const soRaw =
    job.sales_order_number ||
    (job.sales_order_id ? String(job.sales_order_id) : null);
  const soDisplayNumber = soRaw
    ? soRaw.startsWith("SO-")
      ? soRaw
      : `SO-${soRaw}`
    : null;

  const renderPrimaryActionButton = () => {
    if (isStockReservedJob) {
      return (
        <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-emerald-700 text-white shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-white" />
          <span>Reserved from Stock</span>
        </span>
      );
    }

    if (needsBlankSoWarehouseRelease) {
      return (
        <button
          type="button"
          onClick={() => setCompleteModalOpen(true)}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-purple-600 text-white hover:bg-purple-700 shadow-xs transition-colors"
          title="Release finished sub-assembly units into warehouse inventory"
        >
          <Package className="w-4 h-4" />
          <span>Release into Warehouse</span>
        </button>
      );
    }

    // Fully subcontracted (vendor-sourced): no warehouse Allocate Resources — PO / GRN flow only.
    const skipWarehouseAllocate =
      !!lifecycle?.hideAllocate ||
      !!lifecycle?.isPureVendorSubcontract ||
      (isFullySubcontracted && !isFreeIssueJob);

    // 1. Allocated state: Green pill badge indicating Resources Allocated
    if (!skipWarehouseAllocate && showResourcesAllocatedUi) {
      return (
        <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-[#1E7E34] text-white shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-white" />
          <span>Resources Allocated</span>
        </span>
      );
    }

    if (!skipWarehouseAllocate && isAllocated && materialHaltBlocksAllocatedUi) {
      return (
        <span
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-amber-50 border border-amber-300 text-amber-900 shadow-xs"
          title="Open GRN Details to assign replacement material"
        >
          <AlertTriangle className="w-4 h-4" />
          <span>Replacement material required</span>
        </span>
      );
    }

    // Allocate Resources header button removed — use GRN Details for assign / allocate flow.

    const renderLinkedPoPill = () => {
      const subcontractFreeIssue =
        isFreeIssueJob &&
        (isFullySubcontracted || lifecycle?.sourceType === "subcontract_full");
      const po = subcontractFreeIssue
        ? linkedPos.find((linked: any) => !linked.is_blank_po && !linked.customer_name && !linked.customer_id && isSubcontractLinkedPo(linked)) || null
        : primaryLinkedPo;
      if (!po || jobComplete) return null;
      const poStatus = formatLinkedPurchaseOrderStatus(po);
      const poLabel = po.po_number || `PO #${po.id}`;
      const statusLower = poStatus.toLowerCase();
      const pillClass = statusLower.includes("received") && !statusLower.includes("partial")
        ? "bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100"
        : statusLower.includes("partial")
          ? "bg-amber-50 border-amber-200 text-amber-950 hover:bg-amber-100"
          : "bg-purple-100 border-purple-200 text-purple-900 hover:bg-purple-200";
      const iconClass = statusLower.includes("received") && !statusLower.includes("partial")
        ? "text-emerald-800"
        : statusLower.includes("partial")
          ? "text-amber-800"
          : "text-purple-900";
      return (
        <button
          type="button"
          onClick={() => {
            if (po?.id) {
              window.open(`/purchase-orders/edit/${po.id}`, "_blank", "noopener,noreferrer");
            }
          }}
          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold border shadow-xs transition-colors ${pillClass}`}
          title={`View ${poLabel} (${poStatus})`}
        >
          <Package className={`w-4 h-4 ${iconClass}`} />
          <span>
            {poLabel} · {poStatus}
          </span>
        </button>
      );
    };

    // Free Issue receive (simple + hybrid) — same header tag button; keep visible even with a linked PO.
    if (
      !jobComplete &&
      (lifecycle?.showFreeIssueReceive || lifecycle?.customerFreeIssuePending)
    ) {
      return (
        <div className="inline-flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setReceiveModalOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-[#A00000] text-white hover:bg-[#8A0000] shadow-xs transition-colors"
            title={
              lifecycle.freeIssueExpectedDate
                ? `Receive customer free-issue material (ETA ${lifecycle.freeIssueExpectedDate})`
                : "Receive customer free-issue material"
            }
          >
            <Package className="w-4 h-4 text-white" />
            <span>Receive Material</span>
          </button>
          {renderLinkedPoPill()}
        </div>
      );
    }

    // Reserve for SO (e.g. vendor units after hybrid subcontract) — show alongside PO status.
    const linkedPoPill = renderLinkedPoPill();
    if (needsFgReserveForSo) {
      return (
        <div className="inline-flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setCompleteModalOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs transition-colors"
            title="Lock finished goods to this sales order so dispatch can ship them"
          >
            <Package className="w-4 h-4" />
            <span>Reserve for {soDisplayNumber || "sales order"}</span>
          </button>
          {linkedPoPill}
        </div>
      );
    }
    if (linkedPoPill) return linkedPoPill;

    // Banner already has Create Purchase Order for fully subcontracted jobs — avoid a duplicate header CTA.
    if (lifecycle?.showSubcontractPoBanner) {
      return null;
    }

    const candidateShortageLines =
      remainingMaterialPoLines.length > 0
        ? remainingMaterialPoLines
        : shortageComponents.map((comp) => ({
            componentItemId: comp.componentItemId,
            componentName: comp.componentItemName,
            quantity: Math.max(1, Number(comp.shortage || 0)),
            unitPrice: Number(comp.componentPrice || 0),
          }));

    const hasVendorShortage = candidateShortageLines.some((line) => {
      const comp = (job.component_breakdown || []).find(
        (c) => Number(c.componentItemId) === Number(line.componentItemId)
      );
      return comp?.availabilitySource !== "customer_free_issue_grn";
    });

    // Free-issue: never show generic Create PO when Blank PO / replacement flow already covers the need (unless vendor shortages remain).
    if (isFreeIssueJob && !hasVendorShortage) {
      const blankPoCovers =
        linkedBlankPos.length > 0 ||
        freeIssuePendingBlankPoLines.length > 0 ||
        freeIssueReplacementReady ||
        toolBreakageOps.length > 0 ||
        freeIssueDestroyedReported;
      if (blankPoCovers) {
        if (freeIssueReplacementReady || toolBreakageOps.length > 0) {
          return (
            <button
              type="button"
              onClick={() => openGrnDetails()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-amber-50 border border-amber-300 text-amber-950 hover:bg-amber-100 shadow-xs transition-colors"
              title="Open GRN Details to assign or confirm replacement material"
            >
              <AlertTriangle className="w-4 h-4" />
              <span>GRN Details — replacement</span>
            </button>
          );
        }
        return null;
      }
    }

    // 5. Create PO only while the job still needs a subcontract order or has material shortage (never after completion or full reserve).
    // Pure vendor subcontract uses the banner; hybrid free-issue+subcon uses banner after FI received.
    if (jobComplete || isFullySubcontracted || isStockReservedJob) {
      return null;
    }

    const hasRemainingMaterialToOrder =
      remainingMaterialPoLines.length > 0 || shortageComponents.length > 0;
    const isSubconNeedingPo =
      job.is_fully_subcontracted || lifecycle?.sourceType === "subcontract_full";

    if (!hasRemainingMaterialToOrder && !isSubconNeedingPo) {
      return null;
    }

    return (
      <button
        type="button"
        onClick={handleCreatePurchaseOrder}
        disabled={creatingSubcontractPo}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-[#A00000] text-white hover:bg-[#8A0000] shadow-xs transition-colors disabled:opacity-60"
      >
        {creatingSubcontractPo ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-white" />
            <span>Creating PO…</span>
          </>
        ) : (
          <span>Create PO</span>
        )}
      </button>
    );
  };

  return (
    <DashboardLayout>
      <div className="job-detail-page p-4 sm:p-6 md:p-8 w-full min-w-0 max-w-[1600px] mx-auto space-y-6 pb-10">
        {/* change60 */}
        {/* Top card: back link, customer/SO, actions, KPI metrics */}
        <div className="job-detail-top-card space-y-4">
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => navigate("/jobs")}
              className="job-detail-back-link inline-flex items-center gap-1.5 self-start hover:underline"
            >
              <ArrowLeft className="w-4 h-4 text-[#A00000]" />
              <span>Back to Jobs</span>
            </button>

            {(isFullySubcontracted || isPartiallySubcontracted || isFreeIssueJob) && (
              <div className="flex flex-wrap items-center gap-2">
                {isFullySubcontracted && (
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold bg-[#FAF5FF] text-[#7E22CE] border border-[#E9D5FF]">
                    <Package className="w-3.5 h-3.5 text-[#7E22CE]" />
                    <span>Fully Subcontracted</span>
                  </span>
                )}
                {isPartiallySubcontracted && (
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold bg-[#FAF5FF] text-[#7E22CE] border border-[#E9D5FF]">
                    <Package className="w-3.5 h-3.5 text-[#7E22CE]" />
                    <span>Partially Subcontracted</span>
                  </span>
                )}
                {isFreeIssueJob && (
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                    Free Issue
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {/* Left: Customer and Sale Order */}
            <div>
              <div className="job-detail-meta-row">
                <span className="job-detail-meta-label">
                  {isStockJob ? "Job type:" : "Customer:"}
                </span>
                <span className="job-detail-meta-value">{customerDisplayText}</span>
              </div>
              {!isStockJob ? (
                <div className="job-detail-meta-row mt-1 flex items-center gap-1.5">
                  <span className="job-detail-meta-label">Sale Order:</span>
                  {job.sales_order_id ? (
                    <a
                      href={`/sales-orders/edit/${job.sales_order_id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="job-detail-meta-value hover:text-[#A00000] inline-flex items-center gap-1 hover:underline"
                    >
                      <span>{soDisplayNumber || `SO-${job.sales_order_id}`}</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#A00000]" />
                    </a>
                  ) : (
                    <span className="job-detail-meta-value">{soDisplayNumber || "—"}</span>
                  )}
                </div>
              ) : null}
            </div>

            {/* Right: Chat, GRN Details, primary status, More Actions, Save */}
            <div className="flex items-center gap-2.5 flex-wrap justify-end">
              <button
                type="button"
                onClick={() => setChatOpen(true)}
                title="Job Chat"
                className="job-detail-btn-chat"
              >
                <img src={jobChatIcon} alt="" className="w-6 h-6" aria-hidden />
              </button>


              <div className="relative" ref={moreActionRef}>
                <button
                  type="button"
                  onClick={() => setMoreActionDropdownOpen((prev) => !prev)}
                  className="job-detail-btn-more"
                >
                  <span>More Actions</span>
                  {moreActionDropdownOpen ? (
                    <ChevronUp className="w-4 h-4 shrink-0" aria-hidden />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0" aria-hidden />
                  )}
                </button>

                {moreActionDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl border border-gray-100 shadow-xl py-2 z-50 animate-in fade-in zoom-in-95 duration-100">
                    {needsBlankSoWarehouseRelease && (
                      <button
                        type="button"
                        onClick={() => {
                          setMoreActionDropdownOpen(false);
                          setCompleteModalOpen(true);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm font-semibold text-purple-800 hover:bg-purple-50 flex items-center gap-3 transition-colors border-b border-gray-100"
                      >
                        <Package className="w-4 h-4 text-purple-700 shrink-0" />
                        <span>Release into Warehouse</span>
                      </button>
                    )}
                    {needsFgReserveForSo && (
                      <button
                        type="button"
                        onClick={() => {
                          setMoreActionDropdownOpen(false);
                          setCompleteModalOpen(true);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 flex items-center gap-3 transition-colors border-b border-gray-100"
                      >
                        <Package className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span>Reserve finished goods for SO</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={travelerDownloading}
                      onClick={() => {
                        setMoreActionDropdownOpen(false);
                        void handleDownloadJobTraveler();
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-50 flex items-center gap-3 transition-colors disabled:opacity-60"
                    >
                      <FileText className="w-4 h-4 text-[#990000] shrink-0" />
                      <span>Job Traveler</span>
                    </button>
                    {!hideComponentCondition && (
                      <button
                        type="button"
                        onClick={() => {
                          setMoreActionDropdownOpen(false);
                          setComponentConditionOpen(true);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-50 flex items-center gap-3 transition-colors"
                      >
                        <Recycle className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Component Condition</span>
                      </button>
                    )}
                    {showAllocationHistory && (
                      <button
                        type="button"
                        onClick={() => {
                          setMoreActionDropdownOpen(false);
                          setAllocationHistoryOpen(true);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-50 flex items-center gap-3 transition-colors"
                      >
                        <ClipboardList className="w-4 h-4 text-orange-600 shrink-0" />
                        <span>Allocation History</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Save */}
              {!jobComplete && (
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving || forceCompletingJob}
                  title="Save Changes"
                  className="w-10 h-10 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 flex items-center justify-center text-[#990000] disabled:opacity-50 shadow-2xs transition-colors"
                >
                  {saving || forceCompletingJob ? (
                    <Loader2 className="w-5 h-5 animate-spin text-[#990000]" />
                  ) : (
                    <Save className="w-5 h-5 text-[#990000]" />
                  )}
                </button>
              )}
            </div>
          </div>

          {/* change58 */}
          <JobTimelineTab job={job} variant="strip" />
          <JobKpiCards job={job} />
        </div>

        {isStockReservedJob && (
          <div className="rounded-2xl border border-emerald-300 bg-emerald-50/90 px-5 py-4 flex items-center gap-3.5 shadow-xs">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5 text-emerald-700" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-emerald-950">
                Fulfilled Directly from Warehouse Stock
              </p>
              <p className="text-xs text-emerald-800 mt-0.5">
                This item has been allocated directly from warehouse inventory to fulfill the Sales Order. No manufacturing routing, subcontract purchase order, or raw material procurement is required.
              </p>
            </div>
          </div>
        )}

      {lifecycle?.showSubcontractPoBanner && !lifecycle.customerFreeIssuePending && !jobComplete && (
        <div className="rounded-2xl border-2 border-purple-400 bg-purple-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3 justify-between shadow-sm shadow-purple-200/60">
          <div>
            <p className="text-sm font-black text-purple-950">Create purchase order</p>
            <p className="text-xs text-purple-900 mt-1">
              Track vendor supply for this fully subcontracted job — PO → receive → GRN → reserve for the sales order.
            </p>
          </div>
          <button
            type="button"
            disabled={creatingSubcontractPo}
            onClick={() =>
              void openSubcontractPo({
                productionJobId: job.id,
                poJobId: job.id,
                salesOrderId: job.sales_order_id,
                salesOrderItemId: job.item?.id ?? null,
                vendorId: job.vendor_id ?? job.item?.vendor_id ?? null,
                itemTitle: job.item_title || "Subcontract work",
                quantity:
                  Number(job.subcontract_eligible_qty) > 0
            ? Number(job.subcontract_eligible_qty)
            : Number(job.ordered_qty) > 0
                    ? Number(job.ordered_qty)
                    : Math.max(1, Number(job.total_order || job.item?.quantity || 1)),
                unitPrice: Number(job.item_price ?? job.item?.price ?? 0) || 0,
              })
            }
            className="shrink-0 px-4 py-2 rounded-xl bg-purple-700 text-white text-xs font-bold hover:bg-purple-800 disabled:opacity-60"
          >
            {creatingSubcontractPo ? "Creating…" : "Create Purchase Order"}
          </button>
        </div>
      )}

      {lifecycle?.showSubcontractPoTracking && primaryLinkedPo && (
        <div className="rounded-2xl border border-sky-200 bg-sky-50/90 px-4 py-3 text-sm text-sky-950">
          <p className="font-bold text-xs uppercase tracking-wide text-sky-800">Subcontract supply in progress</p>
          <p className="text-xs mt-1">
            {primaryLinkedPo.po_number || `PO #${primaryLinkedPo.id}`} —{" "}
            <span className="font-semibold">
              {primaryLinkedPo.receiving_status || primaryLinkedPo.status || "Open"}
            </span>
            {linkedGrns.length > 0
              ? `. ${linkedGrns.length} goods receipt(s) logged — job completes when the PO is fully received.`
              : ". Receive against the PO to create a GRN."}
          </p>
        </div>
      )}

        {freeIssueContinuedWithDestruction && (
          <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-black text-amber-950">
                  Customer material destroyed — operation is still running
                </p>
                <p className="text-xs text-amber-900 mt-1 leading-relaxed">
                  {freeIssueContinuedDestructionOps.map((op: any) => {
                    const alert = op.active_tool_breakage_alert;
                    return (
                      <span key={op.id} className="block">
                        {op.operation_name || `Operation #${op.id}`}:{" "}
                        <strong>
                          {alert?.toolName || "Material"} (qty {alert?.brokenQuantity || 1})
                        </strong>{" "}
                        — machinist chose to continue. Blank PO is optional now; material will be required before
                        runtime starts.
                      </span>
                    );
                  })}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAllocationHistoryOpen(true)}
                className="px-4 py-2 rounded-xl bg-white border border-amber-300 text-amber-950 text-xs font-bold hover:bg-amber-100"
              >
                Allocation History
              </button>
              {freeIssuePendingBlankPoLines.length > 0 ? (
                <button
                  type="button"
                  onClick={handleBannerOpenBlankPo}
                  className="px-4 py-2 rounded-xl bg-[#A00000] hover:bg-[#8A0E1A] text-white text-xs font-bold"
                >
                  Open Blank PO
                  {freeIssuePendingBlankPoLines.length === 1
                    ? ` (${freeIssuePendingBlankPoLines[0].quantity}× ${freeIssuePendingBlankPoLines[0].componentName})`
                    : ` (${freeIssuePendingBlankPoLines.length} items)`}
                </button>
              ) : primaryUnreceivedBlankPo ? (
                <a
                  href={`/purchase-orders/edit/${primaryUnreceivedBlankPo.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-[#A00000] hover:bg-[#8A0E1A] text-white text-xs font-bold"
                >
                  Open Blank PO {primaryUnreceivedBlankPo.po_number || `#${primaryUnreceivedBlankPo.id}`}
                </a>
              ) : !hideComponentCondition ? (
                <button
                  type="button"
                  onClick={() => setComponentConditionOpen(true)}
                  className="px-4 py-2 rounded-xl bg-white border border-amber-300 text-amber-950 text-xs font-bold hover:bg-amber-100"
                >
                  Component Condition
                </button>
              ) : null}
            </div>
          </div>
        )}

        {freeIssueDestroyedLoggedNoHalt && (
          <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-black text-amber-950">
                  Customer material destroyed — replacement needed
                </p>
                <p className="text-xs text-amber-900 mt-1 leading-relaxed">
                  {freeIssuePendingBlankPoLines.length > 0
                    ? `Create or open Blank PO for: ${freeIssuePendingBlankPoLines
                        .map((l) => `${l.quantity}× ${l.componentName}`)
                        .join(", ")}.`
                    : primaryUnreceivedBlankPo
                      ? `Blank PO ${primaryUnreceivedBlankPo.po_number || `#${primaryUnreceivedBlankPo.id}`} is open — receive it on GRN; replacement will auto-assign to the job.`
                      : linkedBlankPos.length > 0
                        ? "Blank PO replacement is linked to this job. Open GRN Details to confirm allocation after receive."
                        : "Destroyed material has been logged. Create a Blank PO from Component Condition, or assign replacement from the customer pool in GRN Details."}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAllocationHistoryOpen(true)}
                className="px-4 py-2 rounded-xl bg-white border border-amber-300 text-amber-950 text-xs font-bold hover:bg-amber-100"
              >
                Allocation History
              </button>
              {freeIssuePendingBlankPoLines.length > 0 ? (
                <button
                  type="button"
                  onClick={handleBannerOpenBlankPo}
                  className="px-4 py-2 rounded-xl bg-[#A00000] hover:bg-[#8A0E1A] text-white text-xs font-bold"
                >
                  Open Blank PO
                </button>
              ) : primaryUnreceivedBlankPo ? (
                <a
                  href={`/purchase-orders/edit/${primaryUnreceivedBlankPo.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-[#A00000] hover:bg-[#8A0E1A] text-white text-xs font-bold"
                >
                  Open Blank PO {primaryUnreceivedBlankPo.po_number || `#${primaryUnreceivedBlankPo.id}`}
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => openGrnDetails()}
                  className="px-4 py-2 rounded-xl bg-white border border-amber-300 text-amber-950 text-xs font-bold hover:bg-amber-100"
                >
                  GRN Details
                </button>
              )}
            </div>
          </div>
        )}

        {toolBreakageOps.length > 0 && (
          <div className="rounded-2xl border-2 border-rose-300 bg-rose-50 p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-black text-rose-900">Operation halted — replacement required</p>
                <p className="text-xs text-rose-800 mt-1 leading-relaxed">
                  {toolBreakageOps.map((op: any) => {
                    const block = op.active_tool_breakage_block;
                    let shortageText = `${block?.toolName || "Tool"} (qty ${block?.brokenQuantity || 1})`;
                    if (block?.shortageItems?.length > 0) {
                      shortageText = block.shortageItems
                        .map((si: any) => `${si.quantity}x ${si.componentName}`)
                        .join(", ");
                    }
                    return (
                      <span key={op.id} className="block">
                        {op.operation_name || `Operation #${op.id}`}: <strong>{shortageText}</strong> — operation
                        locked on shop floor.
                      </span>
                    );
                  })}
                </p>
                <p className="text-xs text-rose-700 mt-1.5 font-medium">
                  Use GRN Details to assign replacement material and unlock the operation.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openGrnDetails()}
                className="px-4 py-2 rounded-xl bg-white border border-rose-300 text-rose-950 text-xs font-bold hover:bg-rose-100"
              >
                GRN Details
              </button>
            </div>
          </div>
        )}

        {machineHaltOps.length > 0 && (
          <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <div className="flex items-start gap-3 min-w-0">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-sm font-black text-red-950">Machine Issue — shown on machine</p>
                <p className="text-xs text-red-900 mt-1 leading-relaxed space-y-1">
                  {machineHaltOps.map((op: any) => {
                    const issue =
                      op.machine_active_breakdown ||
                      (Array.isArray(op.active_machine_issues)
                        ? op.active_machine_issues.find((i: any) => i?.status === "open")
                        : null) ||
                      (op.active_machine_issue?.status === "open" ? op.active_machine_issue : null);
                    const sev =
                      issue?.severity === "quality"
                        ? "Quality Alert"
                        : issue?.severity === "warning"
                          ? "Warning"
                          : issue?.operationHalted
                            ? "Machine Broken"
                            : "Machine Down";
                    return (
                      <span key={op.id} className="block">
                        {op.machine_name || op.operation_name || `Operation #${op.id}`}:{" "}
                        <strong>
                          {sev} — {issue?.title || "Machine Issue"}
                        </strong>
                        {issue?.description ? (
                          <span className="text-red-800"> — {issue.description}</span>
                        ) : (
                          <span> — resolve on the machine to clear.</span>
                        )}
                      </span>
                    );
                  })}
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:items-end gap-2 shrink-0">
              {(() => {
                const seen = new Set<string>();
                return machineHaltOps.filter((op: any) => {
                  const key = String(op.machine_id || op.assignment_id || op.id);
                  if (seen.has(key)) return false;
                  seen.add(key);
                  return true;
                });
              })().map((op: any) => {
                const resolveKey = Number(op.machine_id || op.assignment_id || op.id);
                const busy = resolvingMachineHalt === resolveKey;
                return (
                  <button
                    key={`resolve-halt-${op.machine_id || op.id}`}
                    type="button"
                    disabled={busy || resolvingMachineHalt != null}
                    onClick={() => setMachineIssueConfirmOp(op)}
                    className="px-4 py-2.5 rounded-xl bg-[#A00000] hover:bg-[#8A0000] disabled:opacity-50 text-white text-xs font-bold shadow-sm inline-flex items-center gap-1.5"
                  >
                    {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    Resolve Machine Issue
                    {op.machine_name ? ` · ${op.machine_name}` : ""}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {isFreeIssueJob && freeIssueAwaitingReplacementStock && toolBreakageOps.length === 0 && (
          <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-black text-amber-950">Replacement required — no extra material in pool</p>
                <p className="text-xs text-amber-900 mt-1 leading-relaxed">
                  Destroyed material still needs replacement, but there are 0 pcs in the customer GRN-FREE / Blank PO
                  pools. Receive the Blank PO on GRN first — allocation is blocked until stock exists.
                </p>
              </div>
            </div>
          </div>
        )}

        {isFreeIssueJob && freeIssueReplacementReady && toolBreakageOps.length === 0 && (
          <div className="rounded-2xl border-2 border-blue-300 bg-blue-50 p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-black text-blue-950">Replacement received — allocate to job</p>
                <p className="text-xs text-blue-900 mt-1 leading-relaxed">
                  Blank PO replacement is on the GRN and ready to allocate. Required before runtime if material was
                  destroyed during setup.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAllocationHistoryOpen(true)}
                className="px-4 py-2 rounded-xl bg-white border border-blue-300 text-blue-950 text-xs font-bold hover:bg-blue-100"
              >
                Allocation History
              </button>
              <button
                type="button"
                disabled={allocatingReplacement}
                onClick={() => handleAllocateFreeIssueReplacement()}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60 inline-flex items-center gap-2"
              >
                {allocatingReplacement ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Allocate Replacement
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-col xl:flex-row gap-6 items-start">
          <div className="w-full xl:w-[440px] shrink-0">
            <JobInfoPanel
              job={job}
              form={form}
              onChange={(patch) => setForm((f) => (f ? { ...f, ...patch } : f))}
              subcontracted={isFullySubcontracted || isPartiallySubcontracted}
              onSubcontractToggle={handleOpenSubcontractFlow}
              onReserveClick={() => setCompleteModalOpen(true)}
              saving={saving}
              readOnly={jobComplete || !!lifecycle?.lockStatus}
              lifecycle={lifecycle || undefined}
              isFreeIssueJob={isFreeIssueJob}
            />
          </div>

          <div className="job-right-card flex-1 min-w-0 max-w-full bg-white rounded-[24px] border border-gray-100 shadow-sm p-4 sm:p-5 sticky top-6 self-start">
            <div className="job-actions-row flex items-center justify-end gap-2.5 flex-wrap">
              {!isStockReservedJob && (
                <button
                  type="button"
                  onClick={() => openGrnDetails()}
                  className="job-detail-btn-grn"
                >
                  <img src={jobGrnDetailsIcon} alt="" className="w-4 h-4 shrink-0" aria-hidden />
                  <span>GRN Details</span>
                </button>
              )}

              {/* Dynamic primary status / PO badge */}
              {renderPrimaryActionButton()}
              {!hideComponentCondition && (
                <button
                  type="button"
                  onClick={() => setComponentConditionOpen(true)}
                  className="job-detail-btn-grn"
                >
                  <span>Component Condition</span>
                </button>
              )}
            </div>
            <div className="job-tabs-bar sticky top-0 z-30 bg-white/95 backdrop-blur-sm -mt-4 sm:-mt-5 -mx-4 sm:-mx-5 px-4 sm:px-5 pt-4 pb-3.5 mb-6 border-b border-gray-100 rounded-t-[24px] flex max-w-full overflow-x-auto custom-scrollbar gap-2 shrink-0 shadow-2xs">
              {visibleTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTab(tab.id)}
                  className={`job-tab ${activeTab === tab.id ? "job-tab--active" : ""} px-4 py-2 rounded-full text-sm font-semibold transition-colors shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 ${activeTab === tab.id
                    ? "bg-[#A00000] text-white shadow-sm"
                    : tab.id === "bom" && showBomMaterialAlert
                      ? "text-gray-700 hover:bg-gray-100"
                      : "text-gray-600 hover:bg-gray-100"
                    }`}
                >
                  <span>{tab.label}</span>
                  {tab.id === "bom" && showBomMaterialAlert ? (
                    <AlertTriangle
                      className={`w-3.5 h-3.5 shrink-0 animate-warning-blink ${
                        activeTab === tab.id ? "text-white" : "text-[#A00000]"
                      }`}
                      aria-hidden
                    />
                  ) : null}
                </button>
              ))}
            </div>

            <div key={activeTab} className="animate-[tabFade_150ms_ease]">
              {activeTab === "timeline" && <JobTimelineTab job={job} />}
              {activeTab === "chats" && (
                <JobChatsTab jobId={job.id} operations={job.operation_jobs || []} paused={chatOpen} />
              )}
              {activeTab === "cad" && <JobCadTab jobId={job.id} />}
              {activeTab === "attachments" && (
                <JobAttachmentsTab
                  jobId={job.id}
                  catalogItemId={job.catalog_item_id}
                  salesOrderId={job.sales_order_id}
                  salesOrderItemId={job.item_id}
                />
              )}
              {activeTab === "certificates" && (
                <JobCertificatesTab
                  jobId={job.id}
                  catalogItemId={job.catalog_item_id}
                />
              )}
              {activeTab === "dimensional" && showDimensionalTab && (
                <JobDimensionalTab
                  jobId={job.id}
                  jobLabel={job.job_number ? `Job ${job.job_number}` : `Job #${job.id}`}
                  jobNumber={job.job_number || String(job.id)}
                  itemCode={job.item?.itemId || job.item_title || "Item"}
                  catalogItemId={
                    job.catalog_item_id != null
                      ? Number(job.catalog_item_id)
                      : job.item?.itemId != null
                        ? Number(job.item.itemId)
                        : null
                  }
                  onDirtyChange={setDimensionalDirty}
                  onRequestClose={() => setTab("timeline")}
                />
              )}
            </div>
          </div>
        </div>

              {!hideBomTab && (
          <div id="job-bom-section" className="job-bom-section">
                <JobBomTab
                  materialAlert={showBomMaterialAlert}
                  jobId={job.id}
                  jobNumber={job.job_number}
                  components={job.component_breakdown || []}
                  catalogItemId={job.catalog_item_id}
                  salesOrderId={job.sales_order_id}
                  salesOrderItemId={job.item_id}
                  jobStatus={job.status}
                  itemTitle={job.item_title}
                  onAllocated={() => load()}
                  isFreeIssueJob={isFreeIssueJob}
                  customerName={job.customer_name}
                  customerId={job.customer_id}
                  freeIssueGrns={freeIssueGrnLinks}
                  freeIssueEta={job.item?.free_issue_eta ?? null}
                  conditionSummary={job.component_condition_summary || []}
                  linkedBlankPos={linkedBlankPos}
                  onAllocateReplacement={(componentItemId) =>
                    handleAllocateFreeIssueReplacement(componentItemId)
                  }
                  allocatingReplacement={allocatingReplacement}
                  onOpenGrnDetails={(componentItemId) => openGrnDetails(componentItemId)}
                  allocations={job.allocations || []}
                />
          </div>
              )}

          {!lifecycle?.hideRoutingTab && (
          <div id="job-ops-section" className="job-ops-section">
            <h3 className="job-ops-title">Operations</h3>
                <JobRoutingTab
                  jobId={job.id}
                  parentJobNumber={job.job_number}
                  salesOrderId={job.sales_order_id}
                  routingOperations={job.routing_operations || []}
                  operationJobs={job.operation_jobs || []}
                  hasRouting={job.has_routing}

                  jobStatus={job.status}
                  freeIssue={!!(job.job_notes?.includes("Free Issue") || job.status === "Waiting for Free Issue Material")}
                  orderedQty={Number(job.item_quantity ?? job.ordered_qty ?? 1) || 1}
                  itemTitle={job.item_title}
                  vendorId={job.vendor_id}
                  onJobsRefresh={load}
                  onOpenGrnDetails={() => openGrnDetails()}
                />
          </div>
              )}
      </div>

      {chatOpen && (
        <div className="fixed inset-0 z-[70] flex">
          <div className="flex-1 bg-black/30" onClick={() => setChatOpen(false)} />
          <div className="w-full max-w-md h-full shadow-2xl">
            <JobChatPanel jobId={job.id} title={`Job ${job.job_number || job.id} · Chat`} onClose={() => setChatOpen(false)} />
          </div>
        </div>
      )}

      {allocationHistoryOpen && showAllocationHistory && (
        <div className="fixed inset-0 z-[70] flex">
          <div className="flex-1 bg-black/55 backdrop-blur-sm" onClick={() => setAllocationHistoryOpen(false)} />
          <div className="w-full max-w-2xl h-full shadow-2xl">
            <JobFreeIssueAllocationTab
              variant="sidebar"
              tracker={job.free_issue_allocation_tracker}
              onAllocateReplacement={(componentItemId) =>
                handleAllocateFreeIssueReplacement(componentItemId)
              }
              allocatingReplacement={allocatingReplacement}
              onClose={() => setAllocationHistoryOpen(false)}
            />
          </div>
        </div>
      )}

      {componentConditionOpen && job && !hideComponentCondition && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
            <JobComponentConditionModal
              job={job}
              initialMode={reusablePromptActive ? "reusable" : undefined}
              reusableEligibleOnly={reusablePromptActive}
              allowSkip={reusablePromptActive}
              skipLabel="Skip — return all to stock"
              onClose={() => {
                setComponentConditionOpen(false);
                setReusablePromptActive(false);
              }}
              onSuccess={() => {
                setComponentConditionOpen(false);
                setReusablePromptActive(false);
                load();
              }}
              onOpenGrnDetails={() => {
                setComponentConditionOpen(false);
                setReusablePromptActive(false);
                load();
                openGrnDetails();
              }}
              onNavigateToRouting={() => {
                setComponentConditionOpen(false);
                setReusablePromptActive(false);
                openGrnDetails();
              }}
            />
          </div>
        </div>
      )}

      {readyToAllocateOpen && job && (
        <JobReadyToAllocateModal
          jobLabel={job.job_number ? `Job #${job.job_number}` : `Job #${job.id}`}
          lines={(job.component_breakdown || []).map((c) => {
            const selected = (job.allocations || [])
              .filter((a) => Number(a.itemId) === c.componentItemId)
              .reduce((sum, a) => sum + Number(a.quantityAllocated ?? a.quantity ?? 0), 0);
            return {
              id: c.componentItemId,
              name: c.componentItemName || `Item #${c.componentItemId}`,
              required: Number(c.requiredQuantity || 0),
              selected,
            };
          })}
          totalQty={(job.component_breakdown || []).reduce((sum, c) => {
            const selected = (job.allocations || [])
              .filter((a) => Number(a.itemId) === c.componentItemId)
              .reduce((s, a) => s + Number(a.quantityAllocated ?? a.quantity ?? 0), 0);
            return sum + selected;
          }, 0)}
          onClose={() => setReadyToAllocateOpen(false)}
          onOpenGrnDetails={() => {
            setReadyToAllocateOpen(false);
            setGrnDetailsOpen(true);
          }}
          onConfirm={async () => {
            if (!id) return;
            try {
              const res = await jobService.toggleResourceAllocation(id, true);
              showSuccessToast(res?.message || "Resources allocated — stock deducted.");
              setReadyToAllocateOpen(false);
              const pendingRaw = sessionStorage.getItem("pendingSubcontractAfterAllocate");
              sessionStorage.removeItem("pendingSubcontractAfterAllocate");
              if (pendingRaw || pendingSubcontractAfterAllocate) {
                try {
                  const parsedPending = (() => { try { return pendingRaw ? JSON.parse(pendingRaw) : null; } catch { return null; } })();
                  const pendingVendorId = parsedPending?.vendorId ?? job.vendor_id ?? selectedVendorId ?? null;
                  const result = await jobService.toggleSubcontract(id, true, pendingVendorId, {
                    issueMaterials: true,
                    scope: "full",
                  });
                  showSuccessToast(result?.message || "Job marked as subcontracted");
                  setPendingSubcontractAfterAllocate(false);
                  if (Number(result?.quantity) > 0) {
                    await openSubcontractPo(result);
                  }
                  return;
                } catch (err: any) {
                  toast.error(err?.response?.data?.message || "Failed to subcontract after allocation");
                }
              }
              load();
              setTab("routing");
            } catch (err: any) {
              toast.error(err?.response?.data?.message || "Resource allocation failed.");
            }
          }}
        />
      )}

      {grnDetailsOpen && (
        <JobGrnDetailsModal
          job={job}
          initialComponentItemId={grnDetailsInitialComponentId}
          onClose={() => {
            setGrnDetailsOpen(false);
            setGrnDetailsInitialComponentId(null);
          }}
          onSuccess={() => load()}
          onAllocate={() => {
            setGrnDetailsOpen(false);
            setGrnDetailsInitialComponentId(null);
            handleToggleResourceAllocation();
          }}
        />
      )}

      {receiveModalOpen && job && (
        <ReceiveFreeIssueModal
          salesOrderItemId={Number(job.item_id || job.sales_order_item_id || job.sales_order_id || 0)}
          itemTitle={job.item_title}
          orderedQty={Number(job.item_quantity ?? job.ordered_qty ?? 1) || 1}
          jobNumber={job.job_number}
          components={(job.component_breakdown || []).filter((c) => {
            if (c.availabilitySource === "warehouse") return false;
            const raw = (job.item as any)?.free_issue_components;
            if (raw) {
              try {
                const ids = JSON.parse(raw);
                if (Array.isArray(ids) && ids.length > 0) {
                  return ids.map(Number).includes(c.componentItemId);
                }
              } catch {}
            }
            return true;
          })}
          onClose={() => setReceiveModalOpen(false)}
          onSuccess={() => {
            setReceiveModalOpen(false);
            load();
          }}
        />
      )}

      {showMaterialsPrompt && (
        <SubcontractIssueMaterialsModal
          jobTitle={job.item_title || undefined}
          resourcesAlreadyAllocated={!!job.resources_allocated}
          onCancel={() => setShowMaterialsPrompt(false)}
          onConfirm={async (issueMaterials) => {
            try {
              await finalizeSubcontract(issueMaterials);
            } catch (err: any) {
              toast.error(err?.response?.data?.message || "Failed to subcontract job");
            }
          }}
        />
      )}

      {completeModalOpen && (
        <div className="fixed inset-0 z-[100] bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-gray-100 overflow-hidden">
            {isBlankJob ? (
              <>
                <div className="px-6 py-5 border-b border-gray-100 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-purple-50 border border-purple-200 flex items-center justify-center shrink-0">
                    <Package className="w-5 h-5 text-purple-600" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">Release into Warehouse</h3>
                    <p className="text-xs text-gray-500">
                      Job #{job?.job_number ? job.job_number.replace(/^#/, "") : job?.id}
                      {job?.sales_order_number || job?.sales_order_id
                        ? ` • ${job?.is_blank_so ? "Blank SO" : "SO"} #${String(job?.sales_order_number || job?.sales_order_id || "").replace(/^#/, "")}`
                        : ""}
                    </p>
                  </div>
                </div>
                <div className="px-6 py-5 space-y-3">
                  <p className="text-sm text-gray-700 leading-relaxed">
                    This job is for an internal sub-assembly. Release the produced units directly into general warehouse inventory stock?
                  </p>
                  <div className="rounded-xl border border-purple-100 bg-purple-50/70 px-3.5 py-3 text-xs text-purple-950 space-y-1">
                    <div className="flex justify-between gap-3">
                      <span className="text-purple-800">Item</span>
                      <span className="font-extrabold text-right">{job?.item_title || "Finished goods"}</span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-purple-800">Produced Quantity</span>
                      <span className="font-extrabold">
                        {job?.produced_qty || job?.ordered_qty || 1} unit(s)
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-purple-800">Destination</span>
                      <span className="font-extrabold text-purple-700">General Warehouse Stock</span>
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 leading-relaxed">
                    Releasing into warehouse updates inventory levels so this component is available for parent assemblies and internal consumption.
                  </p>
                </div>
                <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex flex-col sm:flex-row justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (job?.id) {
                        sessionStorage.setItem(`blank-so-release-${job.id}`, "dismissed");
                      }
                      setCompleteModalOpen(false);
                    }}
                    disabled={completingReservation}
                    className="px-4 py-2.5 rounded-xl border border-transparent text-xs font-bold text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition-colors disabled:opacity-50"
                  >
                    Later
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCompleteReservationDecision(false)}
                    disabled={completingReservation}
                    className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-sm shadow-purple-200 transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
                  >
                    {completingReservation ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Package className="w-3.5 h-3.5" />}
                    Release into Warehouse
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="px-6 py-5 border-b border-gray-100 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                    <Package className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">
                      {job && isFinishedGoodsLeftInGeneralPool(job)
                        ? "Reserve from General Stock"
                        : "Job Completion Stock Reservation"}
                    </h3>
                    <p className="text-xs text-gray-500">Job #{job?.job_number ? job.job_number.replace(/^#/, '') : job?.id}</p>
                  </div>
                </div>
                <div className="px-6 py-5 space-y-3">
                  <p className="text-sm text-gray-700 leading-relaxed">
                    {job && isFinishedGoodsLeftInGeneralPool(job)
                      ? "These finished units are in the general stock pool. Reserve them for this sales order now?"
                      : job?.inventory_posted_at && !job?.inventory_reserved_at
                        ? "Finished goods are already in inventory from this completion. Reserve them for this sales order?"
                        : "Reserve finished goods for this sales order?"}
                  </p>
                  <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 px-3.5 py-3 text-xs text-emerald-950 space-y-1">
                    <div className="flex justify-between gap-3">
                      <span className="text-emerald-800">Item</span>
                      <span className="font-extrabold text-right">{job?.item_title || "Finished goods"}</span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-emerald-800">Produced</span>
                      <span className="font-extrabold">
                        {job?.produced_qty || job?.ordered_qty || 1} unit(s)
                      </span>
                    </div>
                    {(() => {
                      const produced = Number(job?.produced_qty || 0);
                      const reserved = getFinishedGoodsReservedQtyFromNotes(job?.job_notes);
                      const pending = Math.max(0, produced - reserved);
                      return (
                        <>
                          {reserved > 0 ? (
                            <div className="flex justify-between gap-3">
                              <span className="text-emerald-800">Already reserved</span>
                              <span className="font-extrabold">{reserved} unit(s)</span>
                            </div>
                          ) : null}
                          <div className="flex justify-between gap-3 items-center">
                            <span className="text-emerald-800">To reserve now</span>
                            <input
                              type="number"
                              min={1}
                              max={Math.max(1, pending > 0 ? pending : produced || 1)}
                              value={reserveQtyToConfirm}
                              onChange={(e) =>
                                setReserveQtyToConfirm(
                                  Math.max(1, Math.floor(Number(e.target.value) || 1))
                                )
                              }
                              className="w-20 text-right font-extrabold border border-emerald-200 rounded-lg px-2 py-1"
                            />
                          </div>
                          {pending > 0 ? (
                            <p className="text-[11px] text-emerald-800/80">
                              {pending} unit(s) finished and not yet reserved for this order.
                            </p>
                          ) : null}
                        </>
                      );
                    })()}
                    <div className="flex justify-between gap-3">
                      <span className="text-emerald-800">Job</span>
                      <span className="font-extrabold">
                        #{job?.job_number ? job.job_number.replace(/^#/, '') : job?.id}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-emerald-800">Sales Order</span>
                      <span className="font-extrabold">
                        #{String(job?.sales_order_number || job?.sales_order_id || '').replace(/^#/, '')}
                      </span>
                    </div>
                  </div>
                  {job && isFinishedGoodsLeftInGeneralPool(job) ? (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2 leading-relaxed">
                      Units stay available to other orders until you reserve. Reserving locks them to this sales order until shipping.
                    </p>
                  ) : lifecycle?.sourceType === "subcontract_full" ? (
                    Number(job?.produced_qty || 0) > 0 ||
                    String(job?.job_notes || "").toLowerCase().includes("vendor goods received") ||
                    String(job?.job_notes || "").toLowerCase().includes("awaiting reservation for sales order") ||
                    String(job?.job_notes || "").toLowerCase().includes("completed from grn") ||
                    String(job?.job_notes || "").toLowerCase().includes("completed from po receipt") ? (
                      <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2 leading-relaxed">
                        Vendor goods are already received into stock. Reserving locks them to this sales order until shipping.
                      </p>
                    ) : (
                      <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2 leading-relaxed">
                        Confirm the subcontract purchase order is fully received (GRN). If the PO is already Received, reserving will lock those units to this sales order.
                      </p>
                    )
                  ) : (
                    <p className="text-xs text-gray-500 leading-relaxed">
                      <span className="font-semibold text-emerald-800">YES:</span> Locks these finished units to this order (Reserved — waiting for dispatch).<br />
                      <span className="font-semibold text-gray-700">NO:</span> Leaves them in the general unreserved stock pool for other orders.
                    </p>
                  )}
                </div>
                <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex flex-col sm:flex-row justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (job?.id) {
                        sessionStorage.setItem(`fg-reserve-reminder-${job.id}`, "dismissed");
                      }
                      setCompleteModalOpen(false);
                    }}
                    disabled={completingReservation}
                    className="px-4 py-2.5 rounded-xl border border-transparent text-xs font-bold text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  {!(job && isFinishedGoodsLeftInGeneralPool(job)) ? (
                    <button
                      type="button"
                      onClick={() => handleCompleteReservationDecision(false)}
                      disabled={completingReservation}
                      className="px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100 transition-colors disabled:opacity-50"
                    >
                      No, General Stock Pool
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => handleCompleteReservationDecision(true)}
                    disabled={completingReservation}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors shadow-sm disabled:opacity-50"
                  >
                    {completingReservation ? "Processing..." : `Yes, Reserve for SO-#${job?.sales_order_number || job?.sales_order_id}`}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {selectVendorModalOpen && (
        <div className="fixed inset-0 z-[120] bg-black/45 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl w-full sm:max-w-lg border border-gray-100 flex flex-col max-h-[min(92dvh,720px)]">
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-gray-100 flex items-center gap-3 shrink-0">
              <div className="w-10 h-10 rounded-full bg-indigo-50 border border-indigo-200 flex items-center justify-center shrink-0">
                <Package className="w-5 h-5 text-indigo-600" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-bold text-gray-900">Select Subcontractor</h3>
                <p className="text-xs text-gray-500">
                  Choose a vendor before subcontracting this job. Fully subcontracted jobs from a
                  quotation should already have a vendor on the Sales Order line.
                </p>
              </div>
            </div>
            <div className="px-4 sm:px-6 py-5 flex-1 overflow-y-auto overflow-x-hidden min-h-[200px]">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
                Subcontractor (Vendor)
              </label>
              <SearchableVendorSelect
                vendors={vendors}
                value={selectedVendorId}
                onChange={(vId) => setSelectedVendorId(vId)}
                placeholder="Choose vendor..."
                dropdownPortal
                allowClear={false}
              />
            </div>
            <div className="px-4 sm:px-6 py-4 bg-gray-50 border-t border-gray-100 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSelectVendorModalOpen(false)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedVendorId}
                onClick={async () => {
                  if (!selectedVendorId || !id) return;
                  try {
                    const chosenVendorId = selectedVendorId;
                    await jobService.update(id, { vendor_id: chosenVendorId });
                    if (job) job.vendor_id = chosenVendorId;
                    setSelectVendorModalOpen(false);
                    await handleSubcontractToggle(true, chosenVendorId);
                  } catch (err: any) {
                    toast.error(err?.response?.data?.message || "Failed to assign vendor");
                  }
                }}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors shadow-sm disabled:opacity-50"
              >
                Assign Vendor & Proceed
              </button>
            </div>
          </div>
        </div>
      )}

      {receiveModalOpen && job && (
        <ReceiveFreeIssueModal
          salesOrderItemId={job.item_id || (job as any).sales_order_item_id || Number(job.id)}
          itemTitle={job.item_title}
          orderedQty={Math.max(
            0,
            Number(job.ordered_qty || 0) ||
            Math.max(
              0,
              Number(job.total_order || job.item?.quantity || 0) -
              Number(job.item?.reserve_qty || 0)
            ) ||
            1
          )}
          jobNumber={job.job_number || (job.id ? `Job ${job.id}` : "")}
          components={job.component_breakdown || []}
          onClose={() => setReceiveModalOpen(false)}
          onSuccess={async (result) => {
            setReceiveModalOpen(false);
            const shortageLines = Array.isArray(result?.shortageLines) ? result.shortageLines : [];
            // Only prompt Blank PO for true free-issue shortage lines (ignore subcontractor-covered BOM).
            const freeIssueShortage = shortageLines.filter((line: any) => {
              const id = Number(line.componentItemId || line.itemId || 0);
              if (!id) return Number(line.quantity || 0) > 0;
              const comp = (job.component_breakdown || []).find(
                (c) => Number(c.componentItemId) === id
              );
              if (!comp) return Number(line.quantity || 0) > 0;
              return comp.availabilitySource === "customer_free_issue_grn";
            });
            if (freeIssueShortage.length > 0 && isFreeIssueJob) {
              const shortQty = freeIssueShortage.reduce(
                (sum: number, l: any) => sum + Number(l.quantity || 0),
                0
              );
              showConfirmModal({
                title: "Create Blank PO for Free Issue Shortage?",
                message: `Customer free-issue material is still short by ${shortQty} unit${shortQty === 1 ? "" : "s"} across ${freeIssueShortage.length} component${freeIssueShortage.length === 1 ? "" : "s"}. Create a blank purchase order for the missing quantities?`,
                confirmText: "Create Blank PO",
                cancelText: "Not Now",
                type: "warning",
                onConfirm: () => {
                  openJobPurchaseOrderDraft({
                    jobId: job.id,
                    jobNumber: job.job_number || String(job.id),
                    parentItemTitle: job.item_title,
                    salesOrderId: job.sales_order_id,
                    quantity: Math.max(1, Number(freeIssueShortage[0].quantity || 1)),
                    is_free_issue: true,
                    customer_id: job.customer_id ?? null,
                    customer_name: job.customer_name ?? null,
                    shortageLines: freeIssueShortage,
                  });
                },
              });
            }
            // Auto-post a note with actual vs expected date
            try {
              const today = new Date();
              const actualDate = today.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
              const eta = job.item?.free_issue_eta?.slice(0, 10);
              let timingLabel = "";
              if (eta) {
                const todayStr = today.toISOString().split("T")[0];
                const etaDate = new Date(eta);
                const etaFormatted = etaDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
                if (todayStr < eta) {
                  timingLabel = ` (Earlier) — was expected on ${etaFormatted}`;
                } else if (todayStr > eta) {
                  timingLabel = ` (Late) — was expected on ${etaFormatted}`;
                } else {
                  timingLabel = ` (On time) — expected on ${etaFormatted}`;
                }
              }
              const noteText = `Received item on ${actualDate}${timingLabel}.`;
              await api.post(`/api/jobs/${id}/comments`, { text: noteText, isSystemNote: true });
            } catch {
              // Note posting failure is non-critical — do not block UI
            }
            load();
          }}
        />
      )}


      {receiveCheckPromptOpen && job && (
        <div className="fixed inset-0 z-[120] bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-gray-100 overflow-hidden">
            <div className="px-6 py-5 border-b border-gray-100 flex items-center gap-3 bg-amber-50">
              <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                <Package className="w-5 h-5 text-amber-700" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900">Material Received?</h3>
                <p className="text-xs text-gray-500">Free Issue material receipt check</p>
              </div>
            </div>
            <div className="px-6 py-5 space-y-3">
              <p className="text-sm text-gray-700 leading-relaxed">
                Today is the scheduled receipt date or later for the Free Issue material:
              </p>
              <div className="bg-gray-50 p-3 rounded-xl border border-gray-100 text-xs text-gray-600">
                <p className="font-semibold text-gray-800">{job.item_title || "Free Issue Material"}</p>
                <p className="mt-1">Expected date: <span className="font-bold">{job.item?.free_issue_eta?.slice(0, 10)}</span></p>
              </div>
              <p className="text-sm font-bold text-gray-900">Have you received these materials?</p>
            </div>
            <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setReceiveCheckPromptOpen(false);
                  setAskNewDateOpen(true);
                }}
                className="px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100 transition-colors"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => {
                  setReceiveCheckPromptOpen(false);
                  setReceiveModalOpen(true);
                }}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors shadow-sm"
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      )}

      {askNewDateOpen && job && (
        <div className="fixed inset-0 z-[120] bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-gray-100 overflow-hidden">
            <div className="px-6 py-5 border-b border-gray-100 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-indigo-50 flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5 text-indigo-600" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900">New Material Receive Date</h3>
                <p className="text-xs text-gray-500">Update expected material receipt timeline</p>
              </div>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase tracking-wide">
                  New expected receipt date
                </label>
                <input
                  type="date"
                  value={newReceivingDate}
                  onChange={(e) => setNewReceivingDate(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAskNewDateOpen(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!newReceivingDate}
                onClick={async () => {
                  if (!newReceivingDate) return;
                  const newDateObj = new Date(newReceivingDate);
                  const prodDateObj = job.due_date ? new Date(job.due_date.slice(0, 10)) : null;

                  if (prodDateObj && newDateObj.getTime() > prodDateObj.getTime()) {
                    setAskNewDateOpen(false);
                    setExtendProdDatePromptOpen(true);
                  } else {
                    try {
                      await jobService.update(job.id, { free_issue_eta: newReceivingDate });
                      toast.success("Expected receipt date updated.");
                      setAskNewDateOpen(false);
                      load();
                    } catch (err: any) {
                      toast.error(err?.response?.data?.message || "Failed to update date");
                    }
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors shadow-sm disabled:opacity-50"
              >
                Update Date
              </button>
            </div>
          </div>
        </div>
      )}

      {extendProdDatePromptOpen && job && (
        <div className="fixed inset-0 z-[120] bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-gray-100 overflow-hidden">
            <div className="px-6 py-5 border-b border-gray-100 flex items-center gap-3 bg-orange-50">
              <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-orange-700" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900 text-orange-950">Extend Production Date?</h3>
                <p className="text-xs text-orange-700">Receipt date exceeds production due date</p>
              </div>
            </div>
            <div className="px-6 py-5 space-y-3 text-sm text-gray-700">
              <p>
                The new receiving date (<span className="font-bold text-gray-900">{newReceivingDate}</span>) is later than the current Job Production Due Date (<span className="font-bold text-gray-900">{job.due_date?.slice(0, 10)}</span>).
              </p>
              <p>
                Would you like to extend the Production Completion Date to match the receiving date, or go back to select a previous date?
              </p>
            </div>
            <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex flex-col sm:flex-row justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setExtendProdDatePromptOpen(false);
                  setAskNewDateOpen(true);
                }}
                className="px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100 transition-colors"
              >
                Go Back / Select Previous
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await jobService.update(job.id, {
                      free_issue_eta: newReceivingDate,
                      due_date: newReceivingDate,
                    });
                    toast.success("Expected receipt and job production dates updated.");
                    setExtendProdDatePromptOpen(false);
                    load();
                  } catch (err: any) {
                    toast.error(err?.response?.data?.message || "Failed to update dates");
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700 transition-colors shadow-sm"
              >
                Extend Production Date
              </button>
            </div>
          </div>
        </div>
      )}

      {viewGrnNumber && (
        <ViewGrnModal grnNumber={viewGrnNumber} onClose={() => setViewGrnNumber(null)} />
      )}

      <JobTravelerInspectionReportsDialog
        open={travelerReportsDialogOpen}
        jobNumber={job?.job_number || String(job?.id ?? "")}
        reports={travelerReportOptions}
        downloading={travelerDownloading}
        onClose={() => setTravelerReportsDialogOpen(false)}
        onDownloadWith={(ids) => void handleTravelerDownloadWithReports(ids)}
        onDownloadWithout={() => void handleTravelerDownloadWithoutReports()}
      />

      <ResolveMachineIssueConfirmModal
        open={Boolean(machineIssueConfirmOp)}
        submitting={resolvingMachineHalt != null}
        issueTitle={
          machineIssueConfirmOp?.machine_active_breakdown?.title ||
          machineIssueConfirmOp?.active_machine_issue?.title ||
          null
        }
        onNo={() => setMachineIssueConfirmOp(null)}
        onYes={() => {
          if (machineIssueConfirmOp) void handleResolveMachineHalt(machineIssueConfirmOp);
        }}
      />
    </DashboardLayout>
  );
};
