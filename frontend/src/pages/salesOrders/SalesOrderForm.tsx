import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  X,
  Loader2,
} from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { publishEmbedFormDirty } from "../../components/extension/embedFormBridge";
import { EMBED_READY_MESSAGE, isEmbedMode, isFramedWindow } from "../../lib/embedMode";
const ExtensionCanvas = React.lazy(() => import("../../components/extension/ExtensionCanvas"));
import { UnsavedChangesGuard } from "../../components/ui/UnsavedChangesGuard";
import { useDebouncedAutosave } from "../../hooks/useDebouncedAutosave";
import { notifyAutosaved, notifyAutosavedThrottled } from "../../lib/autosaveToast";
import {
  logDatePickerDebug,
  shouldSkipClickOutsideForNativeDatePicker,
} from "../../lib/nativeDatePicker";
import { formatInvoiceSavedLocallyXeroWarning } from "../../lib/xeroUserMessages";
import { preventFormFileDrop } from "../../hooks/useFileDropzone";
import { FormInput } from "../../components/forms/FormInput";
import { QuotationHeaderTabs, type QuotationTab } from "../../components/quotations/QuotationHeaderTabs";
import { TagGate, TagGateProvider, type TargetMapper } from "../../components/workflow/TagGate";
import { refreshScreenAccess } from "../../hooks/useScreenAccess";
import { SalesOrderEmailScreen } from "./SalesOrderEmailScreen";
import { SalesOrderPreviewScreen } from "./SalesOrderPreviewScreen";
import {
  formatSalesOrderJobLabel,
  jobSalesOrderItemId,
  salesOrderLineHasCompletedJob,
} from "../../lib/salesOrderLineJobs";
import { canvasLineItemsFingerprint } from "../../lib/quotationLineItems";
import {
  ensureUniqueCanvasLineKeys,
  isPersistedSalesOrderLineKey,
  reconcileCanvasLineKeysWithSoItems,
  resolveCanvasLineIdForSave,
  resolveSalesOrderLineId,
  salesOrderLineIdAtCanvasIndex,
} from "../../lib/salesOrderLineKeys";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { salesOrderService } from "../../api/salesOrderService";
import { quotationService } from "../../api/quotationService";
import { isQuotationLineWonForSalesOrderTransfer } from "../../lib/quotationLineWon";
import { contractService } from "../../api/contractService";
import { SalesOrderEditHistoryDrawer } from "../../components/salesOrders/SalesOrderEditHistoryDrawer";
import { SalesOrderInvoiceCreatedToast } from "../../components/salesOrders/SalesOrderInvoiceCreatedToast";
import type { SalesOrderHistoryVersion } from "../../components/salesOrders/SalesOrderEditHistoryPanel";
import { api } from "../../lib/api";
import {
  computeQuotationFinancials,
  lineFieldsFromItemCost,
  resolveDiscountAmount,
  syncCalculatorLineTotals,
  alignLineTotalFromFullPrecision,
  calculatorBreakdownFromLine,
  computeCalculatorLineTotal,
  lineHasCalculatorBreakdown,
  type DiscountType,
} from "../../lib/quotationMath";
import { freeIssueCostOptionsForLine } from "../../lib/freeIssueItemCost";
import { quotationLineCatalogCostFrozen } from "../../lib/quotationLineCatalogCost";
import { hydrateQuotationLineCosts, pricingModeFromLoadedItem } from "../../lib/hydrateQuotationLineCosts";
import {
  getDefaultUseMaterialFormulaPricing,
  setDefaultUseMaterialFormulaPricingFromServer,
} from "../../lib/appPricingDefaults";
import {
  SO_HISTORY_FIELD_TUTORIAL,
  SO_HISTORY_ORDER_FIELDS,
} from "../../lib/salesOrderEditHistoryUi";
import { quotationLineCoverFields, resolveCatalogImageStoragePath } from "../../lib/itemDetailUtils";
import type { QuotationCustomerLite, QuotationLineItem } from "../../types/quotation.types";
import { inferPricingMode, resolveLineUnitPrice } from "../../types/quotation.types";
import { historySnapshotHasUsableLine, parseHistoryItemSnapshot } from "../../lib/editHistorySnapshots";
import type { SalesOrderDocumentData, SalesOrderItemDto, LinkedQuotationSummary } from "../../types/salesOrder.types";
import {
  SALES_ORDER_STATUSES,
  PAYMENT_STATUSES,
  isSalesOrderStatusCompletedLike,
} from "../../types/salesOrder.types";
import { QuotationSummaryCard } from "../../components/quotations/QuotationSummaryCard";
import {
  CreateManualItemCard,
  type DrawerItemMode,
} from "../../components/quotations/CreateManualItemCard";
import { type ShippingCostMode } from "../../lib/shippingCostMode";
import { type CertificationCostMode } from "../../lib/certificationCostMode";
import type { QuotationFile } from "../quotations/QuotationDocuments";
import { applyLineDocumentFiles, documentAlreadyAttached, lineFilesForPanel, parseLineDocuments } from "../../lib/lineDocuments";
import {
  salesOrderJobMissingDocumentMessage,
  type SalesOrderJobDocumentLineKind,
} from "../../lib/salesOrderJobLineDocuments";
import { isValidPhoneNumber } from "../../components/forms/PhoneInput";
import { CommentDrawer } from "../../components/ui/CommentDrawer";
import type { SoPreviewDocKind } from "./SalesOrderPreviewScreen";
import { SalesOrderJobsPanel } from "../../components/salesOrders/SalesOrderJobsPanel";
import { SalesOrderSummaryCard } from "../../components/salesOrders/SalesOrderSummaryCard";
import { QuotationDesignProvider } from "../../components/quotations/design/QuotationDesignProvider";
import { QuotationFormSkeleton } from "../../components/quotations/design/QuotationFormSkeleton"; /* so-change1: skeleton loader */
import { QuotationDetailsCard } from "../../components/quotations/QuotationDetailsCard";
import { QuotationBillingInfoCard } from "../../components/quotations/QuotationBillingInfoCard";
import { QuotationFileAttachmentsCard } from "../../components/quotations/QuotationFileAttachmentsCard";
import { QuotationInternalNoteCard } from "../../components/quotations/QuotationInternalNoteCard";
import { QuotationCollapsibleCardHeader } from "../../components/quotations/QuotationCollapsibleCardHeader";
import { CommentPanel } from "../../components/ui/CommentPanel";
import {
  QuotationAssociatedRecordsCard,
  type AssociatedRecordItem,
} from "../../components/quotations/QuotationAssociatedRecordsCard";
import { SalesOrderItemAssociatedRecordsCard } from "../../components/salesOrders/SalesOrderItemAssociatedRecordsCard";
import { prefetchItemTimeline } from "../../components/salesOrders/SalesOrderItemTimelinePanel"; /* change57 */
import { SalesOrderOrderAssociatedRecordsCard } from "../../components/salesOrders/SalesOrderOrderAssociatedRecordsCard";
import { QuotationCatalogItemInspector } from "../../components/quotations/QuotationCatalogItemInspector";
import { QuotationBomRoutingOverlay } from "../../components/quotations/QuotationBomRoutingOverlay";
import { isCatalogQuotationLine, usesQuotationLineInspector } from "../../lib/quotationCatalogLine";
import type { SoAssociatedRecord } from "../../components/salesOrders/SalesOrderAssociatedRecordsCard";
import { SalesOrderContractReviewPanel } from "../../components/salesOrders/SalesOrderContractReviewPanel";
import {
  salesOrderItemAllowsJobCreation,
} from "../../lib/salesOrderContractReview";
import { selectedLineCrBlocksShipment } from "../../components/salesOrders/SalesOrderSelectedLineCrBanner";
import {
  SalesOrderItemTimelinePanel,
  itemTimelineFromSoItem,
  persistItemTimeline,
  resolveDeliveryDueDate,
  resolveProductionDueDate,
  validateItemTimelineDates,
  type ItemTimeline,
} from "../../components/salesOrders/SalesOrderItemTimelinePanel";
import { ManualLinkPoModal } from "../../components/salesOrders/activity/ManualLinkPoModal";
import {
  CreateJobsSelectionModal,
  type JobSelectionLineItem,
} from "../../components/salesOrders/CreateJobsSelectionModal";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { needsSalesOrderLineMaterializePrompt } from "../../lib/manualCatalogItemFlow";
import { SalesOrderMaterializeLinePanel } from "../../components/salesOrders/SalesOrderMaterializeLinePanel";
import { TutorialChoicePopup } from "../../components/tutorial/TutorialChoicePopup";
import { useFormTutorial } from "../../components/tutorial/useFormTutorial";
import { buildHelpMap } from "../../lib/tutorials/entityForm.tutorial";
import { salesOrderFormTutorial } from "../../lib/tutorials/transactionForms.tutorial";
import {
  evaluateSalesOrderShipReadiness,
  evaluatePartialShipReadiness,
  hasAnyCompletedJob,
  jobHasShippableProduction,
  isJobAwaitingWarehouseReserve,
} from "../../lib/salesOrderShipReadiness";
import { isFinishedGoodsReservedForSalesOrder } from "../../lib/jobFinishedGoodsReservation";
import {
  resolveSalesOrderInvoices,
  sendInvoiceToXeroWithCustomerPrompt,
} from "../../lib/salesOrderInvoiceActions";
import { InvoicePreviewModal } from "../invoices/InvoicePreviewModal";
import { DespatchNoteModal } from "../../components/salesOrders/DespatchNoteModal";
import { DespatchInvoiceChargesModal } from "../../components/salesOrders/DespatchInvoiceChargesModal";
import { logDispatchSidebar } from "../../utils/shipmentFlowDebug";
import { formatSalesOrderPaymentStatus } from "../../lib/salesOrderPaymentStatus";
import { SalesOrderWarehouseStockPanel } from "../../components/salesOrders/SalesOrderWarehouseStockPanel";
import type { Invoice } from "../../types/invoice.types";
import { ShipQuantitiesModal } from "../../components/salesOrders/ShipQuantitiesModal";
import { salesOrderShipmentService } from "../../api/salesOrderShipmentService";
import { invoiceService } from "../../api/invoiceService";
import { despatchNoteService } from "../../api/despatchNoteService";

const uid = () => Math.random().toString(36).slice(2, 10);

/** Preserve explicit 0% line overrides; treat missing/negative as "inherit default markup". */
const normalizeLineMarkupPct = (value: unknown): number | null => {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
};

const resolveDefaultMarkupPct = (...candidates: unknown[]): number => {
  for (const c of candidates) {
    const n = Number(c);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
};

const parsePoc = (raw?: string | null): { fullName: string; phoneNumber?: string; email?: string }[] => {
  if (!raw) return [];
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (Array.isArray(parsed)) return parsed;
  } catch {
    /* not JSON */
  }
  return [];
};

const parseAttachments = (raw?: string | null): QuotationFile[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((f: any) =>
        typeof f === "string" ? { name: f.split("/").pop() || f, path: f } : f
      );
    }
  } catch {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((p) => ({ name: p.split("/").pop() || p, path: p }));
  }
  return [];
};

function logSoStockModal(event: string, fields: Record<string, unknown> = {}) {
  try {
    console.log(
      `[SoStockModal] ${JSON.stringify({ event, ts: new Date().toISOString(), ...fields })}`
    );
  } catch {
    console.log(`[SoStockModal] ${event}`);
  }
}

type StockReservationLine = {
  key: string;
  itemTitle: string;
  itemId: number;
  orderedQty: number;
  /** Warehouse available for this catalog item (shared pool across SO lines). */
  availableStock: number;
  reserveQty: number;
  freeIssue: boolean;
};

const SalesOrderFormScreen: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(id);

  useEffect(() => {
    if (!isEdit && searchParams.get("type") === "blank") {
      navigate("/jobs/create-stock", { replace: true });
    }
  }, [isEdit, navigate, searchParams]);
  const [isDirty, setIsDirty] = useState(false);
  const isDirtyRef = useRef(false);
  const allowDirtyRef = useRef(false);
  const [dirtyEpoch, setDirtyEpoch] = useState(0);

  const [initialLoading, setInitialLoading] = useState(true);
  const initialLoadingRef = useRef(true);
  initialLoadingRef.current = initialLoading;

  const markDirty = () => {
    if (initialLoadingRef.current || !allowDirtyRef.current) return;
    isDirtyRef.current = true;
    setIsDirty(true);
    setAutosaveFailed(false);
    soAutosaveRetryRef.current = 0;
    setDirtyEpoch((n) => n + 1);
  };

  const clearDirtyState = () => {
    allowDirtyRef.current = false;
    isDirtyRef.current = false;
    setIsDirty(false);
    window.setTimeout(() => {
      if (!initialLoadingRef.current) {
        allowDirtyRef.current = true;
      }
    }, 600);
  };

  const [saving, setSaving] = useState(false);
  const isSavingRef = useRef(false);
  /* change50: last successfully saved payload signature (quiet autosave dedupe) */
  const lastSavedSigRef = useRef<string | null>(null);
  const [autosaveFailed, setAutosaveFailed] = useState(false);
  const soAutosaveRetryRef = useRef(0);

  const [salesOrderNumber, setSalesOrderNumber] = useState("");
  const userEditedSalesOrderNumberRef = useRef(false);
  const [isBlankSo, setIsBlankSo] = useState(false);
  const [customer, setCustomer] = useState<QuotationCustomerLite | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [billingAddress, setBillingAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [pendingComments, setPendingComments] = useState<string[]>([]);
  const [pendingReactions, setPendingReactions] = useState<Record<number, string>>({}); // pendingReactions (change1)
  const [pendingFiles, setPendingFiles] = useState<Record<number, File>>({}); // change6: draft comment files
  const [soCommentsCollapsed, setSoCommentsCollapsed] = useState(true);
  const [paymentTerms, setPaymentTerms] = useState("");
  const [status, setStatus] = useState("Draft");
  const [priority, setPriority] = useState(""); // change5: default blank
  const [paymentStatus, setPaymentStatus] = useState("Unpaid");
  const [shippedStatus, setShippedStatus] = useState(""); // change4: default blank
  const [salesPerson, setSalesPerson] = useState("");
  // change7: sticky columns - no jitter + left/right ke neeche same gap
  useEffect(() => {
    const GAP = 24; // Associated Jobs / Associated Records ke neeche jagah (px) - yahan se badlo
    const TOP = 92; // header ke neeche
    const observed = new Set<HTMLElement>();
    const apply = () => {
      const wide = window.innerWidth >= 1024;
      observed.forEach((el) => {
        if (!el.isConnected) {
          observed.delete(el);
          return;
        }
        const pad = wide ? GAP + "px" : "";
        if (el.style.paddingBottom !== pad) el.style.paddingBottom = pad;
        if (!wide) {
          if (el.style.top) el.style.top = "";
          return;
        }
        const h = el.offsetHeight;
        if (!h) return;
        const z = Math.round((el.getBoundingClientRect().height / h || 1) * 1000) / 1000;
        const top = Math.round(Math.min(TOP, window.innerHeight / z - h)) + "px";
        if (el.style.top !== top) el.style.top = top;
      });
    };
    const ro = new ResizeObserver(apply);
    const attach = () => {
      let added = false;
      document
        .querySelectorAll<HTMLElement>("#quotation-form .q-left-col, #quotation-form .q-quotation-right-rail")
        .forEach((el) => {
          if (observed.has(el)) return;
          observed.add(el);
          ro.observe(el);
          added = true;
        });
      if (added) apply();
    };
    attach();
    window.addEventListener("resize", apply);
    const timer = window.setInterval(attach, 1000);
    return () => {
      window.removeEventListener("resize", apply);
      window.clearInterval(timer);
      ro.disconnect();
    };
  }, []);
  const [customerPo, setCustomerPo] = useState("");
  const [bomRoutingLineKey, setBomRoutingLineKey] = useState<string | null>(null);
  const [shippingMethod, setShippingMethod] = useState("");
  const [items, setItems] = useState<QuotationLineItem[]>([]);
  const itemsRef = useRef<QuotationLineItem[]>(items);
  itemsRef.current = items;
  const summaryQtyRecostSeqRef = useRef<Map<string, number>>(new Map());
  const [soItems, setSoItems] = useState<SalesOrderItemDto[]>([]);
  /** Last server snapshot of line items — stable index↔id mapping; not mutated by canvas sync. */
  const [apiSoItems, setApiSoItems] = useState<SalesOrderItemDto[]>([]);
  const authoritySoItems = apiSoItems.length > 0 ? apiSoItems : soItems;
  const [currencyCode, setCurrencyCode] = useState("GBP");
  const [customerTier, setCustomerTier] = useState("");
  const [pocList, setPocList] = useState<{ fullName: string; phoneNumber?: string; email?: string }[]>([]);
  const [selectedPoc, setSelectedPoc] = useState("");
  const [includeTax, setIncludeTax] = useState(true);
  const [shippingCost, setShippingCost] = useState(0);
  const [shippingCostMode, setShippingCostMode] = useState<ShippingCostMode>("per_shipment");
  const [certificationCharge, setCertificationCharge] = useState(0);
  const [certificationCostMode, setCertificationCostMode] =
    useState<CertificationCostMode>("per_item");
  const [showRightItemCard, setShowRightItemCard] = useState(false);
  const [createDrawerMode, setCreateDrawerMode] = useState<DrawerItemMode>("catalog");
  const [editingItem, setEditingItem] = useState<QuotationLineItem | null>(null);
  const [certificationTitle, setCertificationTitle] = useState("");
  const [discountEnabled, setDiscountEnabled] = useState(false);
  const [discountType, setDiscountType] = useState<DiscountType>("percent");
  const [discountValue, setDiscountValue] = useState(0);
  const [markupPct, setMarkupPct] = useState(0);
  const [files, setFiles] = useState<QuotationFile[]>([]);
  const [useMaterialFormulaPricing, setUseMaterialFormulaPricing] = useState(false);

  const [quotation, setQuotation] = useState<LinkedQuotationSummary | null>(null);
  const [linkedQuotations, setLinkedQuotations] = useState<LinkedQuotationSummary[]>([]);
  const [crJobGates, setCrJobGates] = useState<
    Record<number, { allowed: boolean; reason?: string; state?: string; canCreateContractReview?: boolean }>
  >({});
  const [crPolicy, setCrPolicy] = useState<{
    applies: boolean;
    soEditable: boolean;
    lockReason: string;
    allLinesRejected: boolean;
    anyLineApproved: boolean;
  } | null>(null);
  const [linkedJobs, setLinkedJobs] = useState<any[]>([]);
  const [linkedPOs, setLinkedPOs] = useState<any[]>([]);
  const [historyHighlight, setHistoryHighlight] = useState<{
    itemKeys: string[];
    fields: string[];
    orderFields: string[];
  } | null>(null);
  const historyHighlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const soMainColumnRef = useRef<HTMLDivElement | null>(null);

  const [showComments, setShowComments] = useState(false);
  const [showEditHistory, setShowEditHistory] = useState(false);
  const [activeTab, setActiveTab] = useState<QuotationTab>("details");
  const [invoicePreview, setInvoicePreview] = useState<{ id: number; number: string | null } | null>(null);
  const [, setSoHasInvoice] = useState(false);
  const [showDespatchNoteModal, setShowDespatchNoteModal] = useState(false);
  const [invoiceChargesDespatchNoteId, setInvoiceChargesDespatchNoteId] = useState<number | null>(
    null
  );
  const [, setShowDespatchSidebar] = useState(false);
  const [activeDespatchNoteId, setActiveDespatchNoteId] = useState<number | null>(null);
  const [showShipQuantitiesModal, setShowShipQuantitiesModal] = useState(false);
  const [despatchSidebarKey, setDespatchSidebarKey] = useState(0);
  const [invoiceSidebarKey, setInvoiceSidebarKey] = useState(0);
  /** Invoices + CoC panels only after at least one dispatch note exists on this order. */
  const [, setHasAnyDespatchNote] = useState(false);
  const [shippedLocked, setShippedLocked] = useState(false);
  const [jobsRefreshKey, setJobsRefreshKey] = useState(0);
  const openedInvoiceFromNotifRef = useRef<string | null>(null);
  const openedDespatchNoteFromNotifRef = useRef<string | null>(null);

  useEffect(() => {
    const openInvoiceParam = searchParams.get("openInvoice");
    if (!isEdit || !id || initialLoading || !openInvoiceParam) return;
    const key = `${id}:${openInvoiceParam}`;
    if (openedInvoiceFromNotifRef.current === key) return;
    const invId = Number(openInvoiceParam);
    if (!Number.isFinite(invId) || invId <= 0) return;
    openedInvoiceFromNotifRef.current = key;
    void invoiceService.getById(invId).then((inv) => {
      setInvoicePreview({ id: inv.id, number: inv.invoice_number || null });
    }).catch(() => {
      setInvoicePreview({ id: invId, number: null });
    });
    const next = new URLSearchParams(searchParams);
    next.delete("openInvoice");
    const qs = next.toString();
    navigate({ pathname: location.pathname, search: qs ? `?${qs}` : "" }, { replace: true });
  }, [isEdit, id, initialLoading, searchParams, navigate, location.pathname]);

  useEffect(() => {
    if (!isEdit || !id) {
      setHasAnyDespatchNote(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await despatchNoteService.listDespatchNotes(Number(id));
        if (!cancelled) {
          setHasAnyDespatchNote((res?.despatchNotes?.length ?? 0) > 0);
        }
      } catch {
        if (!cancelled) setHasAnyDespatchNote(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isEdit, id, despatchSidebarKey]);

  useEffect(() => {
    if (!isEdit || !id) {
      setSoHasInvoice(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { invoices, none } = await resolveSalesOrderInvoices(Number(id));
        if (cancelled) return;
        const has = !none && invoices.length > 0;
        setSoHasInvoice(has);
      } catch {
        if (!cancelled) setSoHasInvoice(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isEdit, id]);
  const [showLinkPoModal, setShowLinkPoModal] = useState(false);
  const [showJobsSelection, setShowJobsSelection] = useState(false);
  const [bulkJobMaterialize, setBulkJobMaterialize] = useState<{
    lineId: number;
    itemTitle: string;
    remainingIds: number[];
    createdSoFar: number;
  } | null>(null);
  const [jobSelectionItems, setJobSelectionItems] = useState<JobSelectionLineItem[]>([]);
  const [statusAtLoad, setStatusAtLoad] = useState<string | null>(null);
  const [salesOrderNumberAtLoad, setSalesOrderNumberAtLoad] = useState("");
  const [shippedStatusAtLoad, setShippedStatusAtLoad] = useState<string | null>(null);

  useEffect(() => {
    if (!isEdit || !id) return;
    if (location.pathname.endsWith("/email")) {
      setActiveTab((prev) => (prev !== "email" ? "email" : prev));
    } else if (location.pathname.endsWith("/preview")) {
      setActiveTab((prev) => (prev !== "preview" ? "preview" : prev));
    } else if (!location.pathname.endsWith("/email") && !location.pathname.endsWith("/preview")) {
      setActiveTab((prev) => (prev === "email" || prev === "preview" ? "details" : prev));
    }
  }, [location.pathname, isEdit, id]);

  const handleSalesOrderTabChange = useCallback(
    (tab: QuotationTab) => {
      setActiveTab(tab);
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      if (tab === "details") {
        if (isEdit && id) navigate(`/sales-orders/edit/${id}`, { replace: true });
        return;
      }
      if (!isEdit || !id) {
        setActiveTab("details");
        return;
      }
      if (tab === "history") setShowEditHistory(true);
      if (tab === "email") {
        if (isBlankSo) {
          toast.error("Email is not available for blank sales orders.");
          setActiveTab("details");
          return;
        }
        navigate(`/sales-orders/edit/${id}/email`, { replace: true });
      }
      if (tab === "preview") navigate(`/sales-orders/edit/${id}/preview`, { replace: true });
    },
    [id, isEdit, isBlankSo, navigate]
  );

  const openSoDocumentPreview = useCallback(
    (kind: SoPreviewDocKind, docId?: number | null) => {
      if (!id) return;
      const params = new URLSearchParams();
      params.set("doc", kind);
      if (docId != null && docId > 0) params.set("docId", String(docId));
      navigate(`/sales-orders/edit/${id}/preview?${params.toString()}`, { replace: false });
    },
    [id, navigate]
  );

  useEffect(() => {
    const openDnParam = searchParams.get("openDespatchNote");
    if (!isEdit || !id || initialLoading || !openDnParam) return;
    const key = `${id}:${openDnParam}`;
    if (openedDespatchNoteFromNotifRef.current === key) return;
    const dnId = Number(openDnParam);
    if (!Number.isFinite(dnId) || dnId <= 0) return;
    openedDespatchNoteFromNotifRef.current = key;
    openSoDocumentPreview("dispatch", dnId);
    const next = new URLSearchParams(searchParams);
    next.delete("openDespatchNote");
    const qs = next.toString();
    navigate({ pathname: location.pathname, search: qs ? `?${qs}` : "" }, { replace: true });
  }, [isEdit, id, initialLoading, searchParams, navigate, location.pathname, openSoDocumentPreview]);

  const contractReviewBlocksEdit = Boolean(crPolicy?.applies && !crPolicy.soEditable);
  const isOrderReadOnly =
    isSalesOrderStatusCompletedLike(statusAtLoad) ||
    isSalesOrderStatusCompletedLike(status) ||
    contractReviewBlocksEdit;

  const salesOrderNumberChanged = useMemo(
    () => salesOrderNumber.trim() !== salesOrderNumberAtLoad.trim(),
    [salesOrderNumber, salesOrderNumberAtLoad]
  );
  const canSaveSalesOrderNumberOnly = isEdit && Boolean(id) && salesOrderNumberChanged;

  const normShipKey = (s: string | null | undefined) =>
    String(s || "").toLowerCase().replace(/\s+/g, "_");

  const orderAlreadyFullyShipped = useMemo(() => {
    if (isSalesOrderStatusCompletedLike(statusAtLoad)) return true;
    const key = normShipKey(shippedStatusAtLoad || shippedStatus);
    return key === "shipped" || key === "fully_shipped" || key === "full_shipped";
  }, [shippedStatus, shippedStatusAtLoad, statusAtLoad]);

  const loadContractReviewPolicy = React.useCallback(async () => {
    if (!isEdit || !id) {
      setCrPolicy(null);
      setCrJobGates({});
      return;
    }
    try {
      const { gates, policy } = await contractService.getJobGatesForSalesOrder(Number(id));
      setCrJobGates(gates);
      setCrPolicy(policy);
    } catch {
      setCrPolicy(null);
      setCrJobGates({});
    }
  }, [isEdit, id]);

  useEffect(() => {
    void loadContractReviewPolicy();
  }, [loadContractReviewPolicy, jobsRefreshKey]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible") void loadContractReviewPolicy();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [loadContractReviewPolicy]);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [selectedLineIndex, setSelectedLineIndex] = useState<number | null>(null);
  const [lineAttachmentsRequiredKey, setLineAttachmentsRequiredKey] = useState<string | null>(null);
  const [lineAttachmentsRequiredKind, setLineAttachmentsRequiredKind] =
    useState<SalesOrderJobDocumentLineKind | null>(null);
  const [lineDocUploading, setLineDocUploading] = useState(false);
  const [timelineDrafts, setTimelineDrafts] = useState<Record<number, ItemTimeline>>({});
  const dirtyTimelineIdsRef = useRef<Set<number>>(new Set());

  const deliverableTimelinesReadyForInProgress = useMemo(() => {
    const persisted = soItems.filter(
      (s) => s.id != null && salesOrderItemAllowsJobCreation(s.id!, crJobGates)
    );
    if (!persisted.length) return false;
    return persisted.every((soLine) => {
      const lineId = soLine.id!;
      const canvas = items.find(
        (it) => resolveSalesOrderLineId(it.key, items, soItems) === lineId
      );
      return Boolean(
        resolveDeliveryDueDate(
          {
            id: lineId,
            delivery_due_date:
              (canvas as { delivery_due_date?: string | null })?.delivery_due_date ??
              soLine.delivery_due_date ??
              null,
          },
          timelineDrafts
        )
      );
    });
  }, [items, soItems, timelineDrafts, crJobGates]);

  const statusOptions = useMemo(() => {
    if (!isEdit) {
      return ["Draft", "Pending"];
    }
    const current = String(statusAtLoad || status || "").toLowerCase().replace(/[\s_]+/g, "");
    const alreadyInProgress =
      current === "inprogress" || current === "active" || current === "processing";
    let opts: string[];
    if (alreadyInProgress || current === "completed" || current === "deliver" || current === "delivered") {
      opts = SALES_ORDER_STATUSES.filter((s) => s !== "Cancelled");
    } else if (current === "cancelled" || current === "canceled") {
      opts = SALES_ORDER_STATUSES.filter((s) => s !== "Completed" && s !== "In Progress");
    } else {
      opts = [...SALES_ORDER_STATUSES];
    }
    // Issue 126: In Progress is never picked by hand — the server sets it when the first job
    // is created (Set up job / Create jobs / stock reservation).
    if (!alreadyInProgress) {
      opts = opts.filter((s) => s !== "In Progress");
    }
    const alreadyCompleted = current === "completed" || current === "deliver" || current === "delivered";
    if (!alreadyCompleted) {
      opts = opts.filter((s) => s !== "Completed");
    }
    return opts;
  }, [isEdit, statusAtLoad, status]);

  const quotationStatusOptions = useMemo(
    () => statusOptions.map((s) => ({ value: s, label: s })),
    [statusOptions]
  );

  const [receivingItem, setReceivingItem] = useState<QuotationLineItem | null>(null);
  const [receiveQty, setReceiveQty] = useState<number>(0);
  const [receiveDate, setReceiveDate] = useState<string>("");
  const [receiveBy, setReceiveBy] = useState<string>("");
  const [receiveNotes, setReceiveNotes] = useState<string>("");
  const [receivingLoading, setReceivingLoading] = useState<boolean>(false);

  const [showStockModal, setShowStockModal] = useState<boolean>(false);
  const [stockReservationLines, setStockReservationLines] = useState<StockReservationLine[]>([]);
  const [reservingStock, setReservingStock] = useState<boolean>(false);
  const pendingJobOfferRef = useRef(false);
  const pendingJobOfferArgsRef = useRef<{
    orderId: number;
    itemsSource?: SalesOrderItemDto[];
    options?: { onlyItemIds?: number[]; skipStockPrompt?: boolean };
  } | null>(null);
  const [showAddFromQuoteModal, setShowAddFromQuoteModal] = useState(false);
  const [addFromQuoteNumber, setAddFromQuoteNumber] = useState("");
  const [addingFromQuote, setAddingFromQuote] = useState(false);
  const [addFromQuoteStep, setAddFromQuoteStep] = useState<"lookup" | "pick-items">("lookup");
  const [addFromQuoteMatchId, setAddFromQuoteMatchId] = useState<number | null>(null);
  const [addFromQuoteLines, setAddFromQuoteLines] = useState<
    { id: number; item_title: string; quantity: number; price: number; total: number }[]
  >([]);
  const [addFromQuoteSelected, setAddFromQuoteSelected] = useState<Set<number>>(new Set());
  const [mergeFromQuote, setMergeFromQuote] = useState<boolean>(true);
  const [allQuotationsList, setAllQuotationsList] = useState<any[]>([]);
  const [loadingQuotationsList, setLoadingQuotationsList] = useState<boolean>(false);

  useEffect(() => {
    if (!showAddFromQuoteModal) return;
    let cancelled = false;
    (async () => {
      setLoadingQuotationsList(true);
      try {
        const list = await quotationService.getAll();
        if (!cancelled) setAllQuotationsList(list);
      } catch (err) {
        console.warn("Failed to load quotations list:", err);
      } finally {
        if (!cancelled) setLoadingQuotationsList(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showAddFromQuoteModal]);

  const filteredQuotationsList = useMemo(() => {
    if (!allQuotationsList.length) return [];
    const term = addFromQuoteNumber.trim().toLowerCase();
    const cleanTerm = term.replace(/\s+/g, "");
    const selectedCust = (customerName || "").trim().toLowerCase();

    let list = allQuotationsList.filter((q) => {
      const status = String(q.status || "").toLowerCase().trim();
      return status === "won" || status === "partially won";
    });
    if (term) {
      list = list.filter((q) => {
        const num = String(q.quotation_number || "").toLowerCase().replace(/\s+/g, "");
        const cust = String(q.customer_name || q.customerName || "").toLowerCase();
        const itemSearchText = String(q._itemSearchText || "").toLowerCase();
        const itemTitles = (q.items || [])
          .map((i: any) =>
            `${i.item_title || ""} ${i.itemTitle || ""} ${i.item_subtitle || ""} ${i.item?.itemName || ""} ${i.item?.itemId || ""}`.toLowerCase()
          )
          .join(" ");

        return (
          num.includes(cleanTerm) ||
          cust.includes(term) ||
          itemSearchText.includes(term) ||
          itemTitles.includes(term) ||
          String(q.id) === cleanTerm
        );
      });
    }

    if (selectedCust) {
      list.sort((a, b) => {
        const aCust = String(a.customer_name || a.customerName || "").toLowerCase();
        const bCust = String(b.customer_name || b.customerName || "").toLowerCase();
        const aMatch = aCust.includes(selectedCust) || selectedCust.includes(aCust);
        const bMatch = bCust.includes(selectedCust) || selectedCust.includes(bCust);
        if (aMatch && !bMatch) return -1;
        if (!aMatch && bMatch) return 1;
        return 0;
      });
    }

    return list;
  }, [allQuotationsList, addFromQuoteNumber, customerName]);

  const selectQuotationToFetchLines = async (quoteId: number) => {
    setAddingFromQuote(true);
    try {
      const full = await quotationService.getById(quoteId);
      const lines = (full.items || []).map((it: any) => {
        const qty = Number(it.quantity) || 1;
        const price = Number(it.price) || 0;
        const total = it.total != null ? Number(it.total) : price * qty;
        return {
          id: Number(it.id),
          item_title: it.item_title || it.itemTitle || "Item",
          quantity: qty,
          price,
          total,
          markup_pct: Number(it.markup_pct ?? it.markupPct ?? it.markup_percent ?? 0) || undefined,
          lead_time: it.lead_time || it.leadTime || null,
          leadTime: it.lead_time || it.leadTime || null,
        };
      });
      if (!lines.length) {
        toast.error("This quotation has no line items");
        return;
      }
      setAddFromQuoteNumber(full.quotation_number || String(full.id));
      setAddFromQuoteMatchId(full.id);
      setMarkupPct(resolveDefaultMarkupPct(markupPct, (full as any).markup_percent));
      setAddFromQuoteLines(lines);
      setAddFromQuoteSelected(new Set(lines.map((l) => l.id)));
      setAddFromQuoteStep("pick-items");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to load quotation");
    } finally {
      setAddingFromQuote(false);
    }
  };

  const mapSoItemsToCanvasLines = (soLineItems: SalesOrderItemDto[]): QuotationLineItem[] =>
    (soLineItems || []).map((it) => {
      const pricingMode = pricingModeFromLoadedItem({
        itemId: it.itemId ?? (it as any).item_id ?? null,
        is_subcontracted: Boolean(it.is_subcontracted),
        subcontract_document: (it as { subcontract_document?: string | null }).subcontract_document ?? null,
        pricing_mode: (it as { pricing_mode?: string | null }).pricing_mode ?? null,
        pricingMode: (it as { pricingMode?: string | null }).pricingMode ?? null,
        price: it.price,
        quantity: it.quantity,
        total: it.total,
        item: (it as any).item ?? null,
      });
      const cover = quotationLineCoverFields({
        itemImage: it.itemImage ?? null,
        subcontract_document: (it as any).subcontract_document ?? (it as any).subcontractDocument ?? null,
        item: (it as any).item ?? null,
      });
      const qty = Number(it.quantity) || 1;
      const storedPrice = it.price != null ? Number(it.price) : 0;
      const lineTotal =
        it.total != null && Number(it.total) > 0
          ? round2(Number(it.total))
          : round2(storedPrice * qty);
      const unitPrice = resolveLineUnitPrice({
        price: it.price,
        quantity: qty,
        total: lineTotal,
      });
      return {
        key: it.id != null && Number(it.id) > 0 ? String(it.id) : uid(),
        item_title: it.itemTitle || (it as any).item_title || "Item",
        item_subtitle:
          String(it.itemSubtitle ?? (it as { item_subtitle?: string | null }).item_subtitle ?? "").trim(),
        itemId: it.itemId ?? null,
        quantity: qty,
        price: unitPrice,
        total: lineTotal,
        is_subcontracted: pricingMode === "subcon" || Boolean(it.is_subcontracted),
        vendor_id: it.vendor_id ?? null,
        markup_pct: normalizeLineMarkupPct(it.markup_pct ?? (it as any).markupPct),
        lead_time: (it as any).lead_time || (it as any).leadTime || null,
        leadTime: (it as any).lead_time || (it as any).leadTime || null,
        pricingMode,
        isManual: pricingMode === "manual",
        isTemporary: pricingMode === "temporary",
        item:
          (it as any).item ??
          (it.itemId && pricingMode === "manual"
            ? {
              id: it.itemId,
              status: "Active",
              item_type: (it as any).item_type || "Make Sell",
            }
            : (it as any).item),
        hasBom: (it as any).hasBom ?? (it as any).has_bom ?? undefined,
        hasRouting: (it as any).hasRouting ?? (it as any).has_routing ?? undefined,
        setupCost: (it as any).setupCost ?? (it as any).setup_cost ?? undefined,
        firstOffCost: (it as any).firstOffCost ?? (it as any).first_off_cost ?? undefined,
        unitBomCost: (it as any).unitBomCost ?? (it as any).unit_bom_cost ?? undefined,
        unitRuntimeCost: (it as any).unitRuntimeCost ?? (it as any).unit_runtime_cost ?? undefined,
        bomComponents: (it as any).bomComponents || (it as any).bom_components || undefined,
        routingOperations: (it as any).routingOperations || (it as any).routing_operations || undefined,
        temp_bom: null,
        ...cover,
        free_issue: Boolean(it.free_issue),
        free_issue_eta: it.free_issue_eta ?? null,
        received_qty: Number(it.received_qty || 0),
        grn_number: it.grn_number ?? null,
        fulfillmentMode: (it as any).fulfillment_mode || it.fulfillmentMode || null,
        reserve_qty: Math.min(
          Math.max(0, Number(it.reserve_qty || 0)),
          Math.max(0, Number(it.quantity) || 0)
        ),
        free_issue_components: it.free_issue_components ?? null,
        quotation_item_id: (it as any).quotation_item_id ?? null,
        notes: it.notes || it.item_notes || "",
        item_notes: it.notes || it.item_notes || "",
        // so-attach-fix: upload hui file (subcontract_document) reload par bhi dikhe
        documents: lineFilesForPanel({
          documents: (it as any).documents,
          subcontract_document: cover.subcontract_document,
        }),
        priceTiers: [],
      };
    }) as QuotationLineItem[];

  const isLineItemReservedOrDecided = (it: any): boolean => {
    const mode = String(it?.fulfillmentMode || it?.fulfillment_mode || "").toUpperCase();
    // Orphan reserve_qty without fulfillment_mode must not skip the warehouse modal.
    return mode === "STOCK_RESERVED" || mode === "PARTIAL_STOCK" || mode === "PRODUCE_NEW";
  };

  const toStockReservationLine = (it: QuotationLineItem): StockReservationLine => {
    const currentReserve = Number(it.reserve_qty || 0);
    const availNow = Number(it.available_stock || 0);
    return {
      key: it.key,
      itemTitle: it.item_title || (it as any).itemTitle || "Item",
      itemId: it.itemId!,
      orderedQty: Number(it.quantity || 0),
      availableStock: availNow + currentReserve,
      reserveQty: currentReserve,
      freeIssue: Boolean(it.free_issue),
    };
  };

  const lineHasProductionDueForStock = useCallback(
    (item: QuotationLineItem): boolean => {
      const lineId = /^\d+$/.test(String(item.key)) ? Number(item.key) : null;
      const soLine = lineId ? soItems.find((s) => s.id === lineId) : null;
      const due = resolveProductionDueDate(
        {
          id: lineId,
          production_due_date:
            (item as any).production_due_date ?? soLine?.production_due_date ?? null,
        },
        timelineDrafts
      );
      return Boolean(due?.trim());
    },
    [soItems, timelineDrafts]
  );

  const isCanvasLineSubcontracted = useCallback((item: QuotationLineItem): boolean => {
    return Boolean(
      item.is_subcontracted ||
        item.pricingMode === "subcon" ||
        String((item as any).pricing_mode || "").toLowerCase() === "subcon"
    );
  }, []);

  /** Free-issue and subcontract lines are excluded from warehouse stock reservations. */
  const isWarehouseStockExcludedLine = useCallback(
    (item: QuotationLineItem): boolean => {
      return Boolean(item.free_issue || isCanvasLineSubcontracted(item));
    },
    [isCanvasLineSubcontracted]
  );

  /** Every warehouse-stock action requires production due on that line (row button, alert, modal). */
  const canOfferWarehouseStockForLine = useCallback(
    (item: QuotationLineItem): boolean => {
      if (isWarehouseStockExcludedLine(item)) return false;
      return lineHasProductionDueForStock(item);
    },
    [isWarehouseStockExcludedLine, lineHasProductionDueForStock]
  );

  const lineTimelineLocked = useCallback(
    (itemId: number | null | undefined) =>
      selectedLineCrBlocksShipment(crJobGates[itemId ?? 0] ?? null) ||
      salesOrderLineHasCompletedJob(itemId, linkedJobs),
    [crJobGates, linkedJobs]
  );

  const ensureTimelinePersistedForStockLine = async (itemKey: string): Promise<boolean> => {
    if (!id) return false;
    const lineId = /^\d+$/.test(itemKey) ? Number(itemKey) : null;
    if (!lineId) return true;
    if (lineTimelineLocked(lineId)) return true;
    const draft = timelineDrafts[lineId];
    if (!draft || !dirtyTimelineIdsRef.current.has(lineId)) return true;
    const errors = validateItemTimelineDates(draft);
    if (errors.length) {
      toast.error(errors[0]);
      return false;
    }
    try {
      await persistItemTimeline(Number(id), lineId, draft);
      dirtyTimelineIdsRef.current.delete(lineId);
      return true;
    } catch (timelineErr: any) {
      toast.error(
        timelineErr?.response?.data?.message ||
        timelineErr?.message ||
        "Failed to save deliverable timeline"
      );
      return false;
    }
  };

  const refreshSalesOrderAfterStockAction = async () => {
    if (!id) return;
    const orderId = Number(id);
    try {
      const updated = await salesOrderService.getById(orderId);
      if (updated?.items) {
        setSoItems(updated.items);
        setApiSoItems(updated.items);
        setItems(mapSoItemsToCanvasLines(updated.items));
      }
      const jobs = await salesOrderService.listJobs(orderId);
      setLinkedJobs(jobs);
      setJobsRefreshKey((k) => k + 1);
      if (updated?.items) {
        await hydrateItemCosts(mapSoItemsToCanvasLines(updated.items));
      }
    } catch {
      /* best-effort refresh */
    }
  };

  const remainingStockForLine = (lines: StockReservationLine[], line: StockReservationLine) => {
    const reservedByOthers = lines
      .filter((l) => l.itemId === line.itemId && l.key !== line.key)
      .reduce((sum, l) => sum + Number(l.reserveQty || 0), 0);
    return Math.max(0, Number(line.availableStock || 0) - reservedByOthers);
  };

  const stockAllocationErrors = useMemo(() => {
    const byItem = new Map<number, { title: string; warehouse: number; reserved: number }>();
    for (const line of stockReservationLines) {
      const cur = byItem.get(line.itemId) || {
        title: line.itemTitle,
        warehouse: Number(line.availableStock || 0),
        reserved: 0,
      };
      cur.reserved += Number(line.reserveQty || 0);
      cur.warehouse = Number(line.availableStock || 0);
      byItem.set(line.itemId, cur);
    }
    const errors: string[] = [];
    for (const row of byItem.values()) {
      if (row.reserved > row.warehouse) {
        errors.push(
          `${row.title}: reserved ${row.reserved} exceeds warehouse available ${row.warehouse}`
        );
      }
    }
    for (const line of stockReservationLines) {
      const remaining = remainingStockForLine(stockReservationLines, line);
      if (Number(line.reserveQty || 0) > remaining) {
        errors.push(
          `${line.itemTitle} (ordered ${line.orderedQty}): reserve ${line.reserveQty} exceeds remaining available ${remaining}`
        );
      }
      if (Number(line.reserveQty || 0) > Number(line.orderedQty || 0)) {
        errors.push(
          `${line.itemTitle}: reserve ${line.reserveQty} exceeds ordered qty ${line.orderedQty}`
        );
      }
    }
    return Array.from(new Set(errors));
  }, [stockReservationLines]);

  const shipReadiness = useMemo(
    () =>
      evaluateSalesOrderShipReadiness(
        linkedJobs || [],
        (soItems || [])
          .filter((it) => it.id != null)
          .map((it) => ({
            id: Number(it.id),
            itemTitle: it.itemTitle,
            quantity: it.quantity,
            fulfillmentMode: it.fulfillmentMode || (it as any).fulfillment_mode,
            reserve_qty: it.reserve_qty,
          }))
      ),
    [linkedJobs, soItems]
  );

  /** Line keys with at least one job — qty/price/markup/delete locked. */
  const lockedItemKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const it of soItems || []) {
      if (it.id == null) continue;
      if (it.hasJobs || (Number(it.jobCount) || 0) > 0) {
        keys.add(String(it.id));
      }
    }
    for (const j of linkedJobs || []) {
      const soiId = jobSalesOrderItemId(j);
      if (soiId != null && soiId > 0) keys.add(String(soiId));
    }
    return keys;
  }, [soItems, linkedJobs]);

  const applyHistoryHighlight = useCallback(
    (payload: { itemIds: number[]; fields: string[]; orderFields: string[] }) => {
      if (historyHighlightTimerRef.current) {
        clearTimeout(historyHighlightTimerRef.current);
      }
      const orderFields = payload.orderFields?.length
        ? payload.orderFields
        : (payload.fields || []).filter((f) => SO_HISTORY_ORDER_FIELDS.has(f));
      const itemFields = (payload.fields || []).filter((f) => !SO_HISTORY_ORDER_FIELDS.has(f));
      setHistoryHighlight({
        itemKeys: (payload.itemIds || []).map(String),
        fields: itemFields,
        orderFields,
      });
      historyHighlightTimerRef.current = setTimeout(() => setHistoryHighlight(null), 8000);
    },
    []
  );

  useEffect(() => {
    if (!historyHighlight) return;
    const scrollTo = () => {
      if (historyHighlight.orderFields?.length) {
        const tutorial = SO_HISTORY_FIELD_TUTORIAL[historyHighlight.orderFields[0]];
        if (tutorial) {
          document.querySelector(`[data-tutorial="${tutorial}"]`)?.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
          return;
        }
      }
      if (historyHighlight.itemKeys?.length) {
        const row = document.querySelector(
          `[data-so-item-key="${historyHighlight.itemKeys[0]}"]`
        );
        if (row) {
          row.scrollIntoView({ behavior: "smooth", block: "center" });
        } else {
          document.getElementById("sosec-items")?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }
      }
    };
    const t = window.setTimeout(scrollTo, 200);
    return () => window.clearTimeout(t);
  }, [historyHighlight]);

  const partialShipReadiness = useMemo(
    () =>
      evaluatePartialShipReadiness(
        linkedJobs || [],
        (soItems || [])
          .filter((it) => it.id != null)
          .map((it) => ({
            id: Number(it.id),
            itemTitle: it.itemTitle,
            quantity: it.quantity,
            fulfillmentMode: it.fulfillmentMode || (it as any).fulfillment_mode,
            reserve_qty: it.reserve_qty,
          }))
      ),
    [linkedJobs, soItems]
  );
  const canCreateDispatchNote = partialShipReadiness.canPartialShip;
  const anyJobCompleted = hasAnyCompletedJob(linkedJobs || []);
  const anyShippableProduction = (linkedJobs || []).some((j) =>
    jobHasShippableProduction({
      id: Number(j.id),
      status: j.status,
      produced_qty: j.produced_qty,
      shipped_qty: (j as { shipped_qty?: number }).shipped_qty,
      ordered_qty: j.ordered_qty ?? j.display_ordered_qty,
      total_order: j.total_order,
      warehouse_reserved_qty: j.warehouse_reserved_qty,
      sourceType: j.sourceType,
    })
  );
  const allJobsCompleted =
    (linkedJobs || []).length > 0 &&
    (linkedJobs || []).every((job) => String(job.status || "").toLowerCase().includes("complet"));
  const shippingStatusOptions = useMemo(() => {
    const current = String(shippedStatus || "Not Shipped");
    const currentKey = current.toLowerCase().replace(/[\s_]+/g, "");
    const opts = ["Not Shipped"];
    if (anyJobCompleted || canCreateDispatchNote || anyShippableProduction || currentKey.includes("partial"))
      opts.push("Partial");
    if (allJobsCompleted || currentKey === "shipped") opts.push("Shipped");
    if (!opts.some((opt) => opt.toLowerCase() === current.toLowerCase())) opts.push(current);
    return opts;
  }, [shippedStatus, anyJobCompleted, allJobsCompleted, canCreateDispatchNote, anyShippableProduction]);

  const paymentStatusSelectOptions = useMemo(
    () => PAYMENT_STATUSES.map((s) => ({ value: s, label: s })),
    []
  );

  const shippedStatusSelectOptions = useMemo(
    () => shippingStatusOptions.map((s) => ({ value: s, label: s })),
    [shippingStatusOptions]
  );

  const formatShippedLabel = (apiStatus: string) =>
    capitalize(String(apiStatus || "").replace(/_/g, " "));

  const applySalesOrderHeaderStatuses = (o: {
    status?: string | null;
    payment_status?: string | null;
    shipped_status?: string | null;
  }) => {
    if (o.payment_status) {
      setPaymentStatus(formatSalesOrderPaymentStatus(o.payment_status));
    }
    const loadedShipped = o.shipped_status
      ? capitalize(String(o.shipped_status).replace(/_/g, " "))
      : "Not Shipped";
    setShippedStatus(loadedShipped);
    setShippedStatusAtLoad(loadedShipped);
    if (String(loadedShipped).toLowerCase() === "shipped") {
      setShippedLocked(true);
    }
    if (o.status) {
      const nextStatus = resolveStatusLabelFromApi(o.status);
      setStatus(nextStatus);
      setStatusAtLoad(nextStatus);
    }
  };

  const openDespatchNote = (despatchNoteId?: number) => {
    setActiveDespatchNoteId(despatchNoteId ?? null);
    setShowDespatchNoteModal(true);
  };

  const promptInvoiceAfterShipment = async (invoice?: Invoice) => {
    setInvoiceSidebarKey((k) => k + 1);
    setDespatchSidebarKey((k) => k + 1);
    if (!invoice?.id) return;
    const invNum = invoice.invoice_number || `Invoice #${invoice.id}`;
    toast.custom(
      (t) => (
        <SalesOrderInvoiceCreatedToast
          visible={t.visible}
          invoiceNumber={invNum}
          isQueuedForXero={true}
          onViewInvoice={() => {
            toast.dismiss(t.id);
            setInvoicePreview({ id: invoice.id, number: invoice.invoice_number || null });
          }}
          onDismiss={() => toast.dismiss(t.id)}
        />
      ),
      { duration: 12000, position: "top-center" }
    );
  };

  const refreshShipmentLockState = async (orderId: number) => {
    try {
      const ctx = await salesOrderShipmentService.getContext(orderId);
      setShippedLocked(Boolean(ctx.shippedLocked));
    } catch {
      setShippedLocked(String(shippedStatus || "").toLowerCase() === "shipped");
    }
  };

  const finishInvoiceAfterShipment = async (invoice: Invoice, xeroWarning?: string) => {
    setSoHasInvoice(true);
    const needsXero =
      Boolean(xeroWarning) || (!invoice.xero_linked && !invoice.xero_invoice_id);
    if (needsXero) {
      if (xeroWarning) {
        toast.error(formatInvoiceSavedLocallyXeroWarning(xeroWarning), { duration: 10000 });
      }
      const xeroRes = await sendInvoiceToXeroWithCustomerPrompt(invoice.id);
      if (xeroRes.ok) {
        toast.success("Invoice uploaded to Xero as draft");
      }
    }
    if (isEdit && id) {
      try {
        const latestSo = await salesOrderService.getById(Number(id));
        if (latestSo?.payment_status) {
          setPaymentStatus(formatSalesOrderPaymentStatus(latestSo.payment_status));
        }
      } catch {
        /* non-fatal */
      }
    }
    await promptInvoiceAfterShipment(invoice);
  };

  const handleShipmentRecorded = async (payload: {
    despatchNoteId: number;
    shippedStatus: string;
    orderStatus?: string;
    invoice?: Invoice;
    xeroWarning?: string;
  }) => {
    setActiveDespatchNoteId(payload.despatchNoteId);
    const nextShipped = formatShippedLabel(payload.shippedStatus);
    setShippedStatus(nextShipped);
    setShippedStatusAtLoad(nextShipped);
    if (payload.orderStatus) {
      const nextStatus = resolveStatusLabelFromApi(payload.orderStatus);
      setStatus(nextStatus);
      // Shipment already persisted status on the server — keep statusAtLoad in sync so
      // quiet autosave does not treat this as a fresh move to In Progress and offer jobs.
      setStatusAtLoad(nextStatus);
    }
    clearDirtyState();
    setAutosaveFailed(false);
    setShowDespatchSidebar(true);
    pendingJobOfferRef.current = false;
    if (String(payload.shippedStatus || "").toLowerCase() === "shipped") {
      setShippedLocked(true);
    }
    if (isEdit && id) {
      void refreshShipmentLockState(Number(id));
      try {
        const latestSo = await salesOrderService.getById(Number(id));
        applySalesOrderHeaderStatuses(latestSo);
      } catch {
        /* non-fatal */
      }
    }
    setHasAnyDespatchNote(true);
    setDespatchSidebarKey((k) => k + 1);
    setInvoiceSidebarKey((k) => k + 1);

    if (payload.invoice?.id) {
      await finishInvoiceAfterShipment(payload.invoice, payload.xeroWarning);
      openSoDocumentPreview("dispatch", payload.despatchNoteId);
      return;
    }

    setInvoiceChargesDespatchNoteId(payload.despatchNoteId);
  };

  const showShipmentStatusBlockedModal = (message: string) => {
    showConfirmModal({
      title: "Cannot update shipping status",
      message,
      confirmText: "OK",
      cancelText: "Close",
      type: "warning",
      onConfirm: () => { },
    });
  };

  const handleShippedStatusChange = (next: string) => {
    if (!String(next || "").trim()) {
      setShippedStatus("");
      markDirty();
      return;
    }
    const key = String(next).toLowerCase().replace(/\s+/g, "_");
    const wantsShipAction = key === "shipped" || key === "partial" || key.includes("partial");

    if (wantsShipAction && linkedJobs.length > 0 && !partialShipReadiness.canPartialShip && !hasAnyCompletedJob(linkedJobs)) {
      showShipmentStatusBlockedModal(
        partialShipReadiness.blockers[0] ||
        "No finished units are ready to ship yet. Complete units through the final operation (or finish a job) and reserve stock before changing shipment status."
      );
      return;
    }
    if (wantsShipAction && linkedJobs.length === 0) {
      showShipmentStatusBlockedModal(
        "This sales order has no associated jobs yet. Create and complete jobs before changing shipment status."
      );
      return;
    }

    if (key === "shipped" && !shipReadiness.canShip) {
      showShipmentStatusBlockedModal(
        shipReadiness.blockers[0] || "Cannot mark as shipped until all jobs are completed and reserved."
      );
      return;
    }
    if ((key === "partial" || key.includes("partial")) && !partialShipReadiness.canPartialShip) {
      showShipmentStatusBlockedModal(
        partialShipReadiness.blockers[0] ||
        "No job lines are ready to ship yet. Complete and reserve at least one job first."
      );
      return;
    }
    if (key === "partial" || key.includes("partial")) {
      if (!isEdit || !id) {
        toast.error("Save the sales order before recording a partial shipment.");
        return;
      }
      setShowShipQuantitiesModal(true);
      return;
    }
    if (key === "shipped") {
      if (!isEdit || !id) {
        toast.error("Save the sales order before recording a shipment.");
        return;
      }
      setShowShipQuantitiesModal(true);
      return;
    }
    setShippedStatus(next);
  };


  const hydrateItemStock = async (lineItems: QuotationLineItem[]) => {
    try {
      const updated = await Promise.all(
        lineItems.map(async (it) => {
          if (!it.itemId) return it;
          try {
            const res = await api.get(`/api/inventory/check-availability?itemId=${it.itemId}&quantity=${it.quantity}`);
            if (res.data && res.data.ok) {
              return {
                ...it,
                available_stock: Number(res.data.quantityAvailable || 0),
                quantityOnHand: Number(res.data.quantityOnHand || 0),
              };
            }
          } catch {
            // ignore
          }
          return it;
        })
      );
      setItems(updated);
    } catch {
      // ignore
    }
  };

  const handleConfirmReservations = async () => {
    logSoStockModal("confirm_reservations_click", {
      salesOrderId: id,
      lineCount: stockReservationLines.length,
    });
    if (stockAllocationErrors.length > 0) {
      toast.error(stockAllocationErrors[0]);
      return;
    }
    for (const line of stockReservationLines) {
      if (Number(line.reserveQty || 0) <= 0) continue;
      const canvasLine = items.find((it) => it.key === line.key);
      if (canvasLine && !canOfferWarehouseStockForLine(canvasLine)) {
        toast.error(
          `Set Production Due Date for "${line.itemTitle}" before reserving warehouse stock.`
        );
        return;
      }
    }
    for (const line of stockReservationLines) {
      if (!(await ensureTimelinePersistedForStockLine(line.key))) return;
    }
    setReservingStock(true);
    let nextItems = [...items];
    try {
      for (const line of stockReservationLines) {
        const soiId = /^\d+$/.test(line.key) ? Number(line.key) : null;
        if (soiId) {
          const rq = Number(line.reserveQty || 0);
          const canvasLine = items.find((it) => it.key === line.key);
          const keepSubcontractRemainder =
            Boolean(
              canvasLine &&
                (canvasLine.is_subcontracted ||
                  canvasLine.pricingMode === "subcon" ||
                  String((canvasLine as any).pricing_mode || "").toLowerCase() === "subcon")
            ) &&
            rq > 0 &&
            rq < Number(line.orderedQty || 0);
          await api.post("/api/sales-orders/reserve-stock", {
            salesOrderItemId: soiId,
            quantity: line.orderedQty,
            reserveQty: rq,
            keepSubcontractRemainder,
            ...(keepSubcontractRemainder && canvasLine?.vendor_id
              ? { vendorId: Number(canvasLine.vendor_id) }
              : {}),
          });
        }
        nextItems = nextItems.map((it) => {
          if (it.key !== line.key) return it;
          const rq = Number(line.reserveQty || 0);
          const ordered = Number(line.orderedQty || 0);
          const isFullReserve = rq > 0 && rq >= ordered;
          // Only full warehouse fulfill converts off subcontract; partial keeps remainder as subcon/produce.
          const convertedOffSubcon = isFullReserve && isCanvasLineSubcontracted(it);
          return {
            ...it,
            reserve_qty: rq,
            fulfillmentMode: isFullReserve
              ? "STOCK_RESERVED"
              : rq > 0
                ? "PARTIAL_STOCK"
                : null,
            ...(convertedOffSubcon
              ? {
                  is_subcontracted: false,
                  pricingMode: "manual" as const,
                  vendor_id: null,
                  vendor_name: null,
                }
              : {}),
          };
        });
      }
      setItems(nextItems);
      toast.success("Stock reservations updated successfully!");
      setShowStockModal(false);
      const didReserveStock = stockReservationLines.some((line) => Number(line.reserveQty || 0) > 0);
      const promoteInProgress =
        isEdit &&
        didReserveStock &&
        (toApiStatus(status) === "draft" || toApiStatus(status) === "pending");
      if (promoteInProgress) {
        setStatus("In Progress");
        await performActualSave(nextItems, { quiet: true, status: "In Progress" });
        setStatusAtLoad("In Progress");
      } else {
        await performActualSave(nextItems, { quiet: true });
      }
      await refreshSalesOrderAfterStockAction();
      if (pendingJobOfferRef.current && id) {
        // Always continue to Create Jobs after stock — subcon / other lines are not in the warehouse modal.
        await resumePendingJobOffer();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update stock reservations");
    } finally {
      setReservingStock(false);
    }
  };

  const handleSkipReservations = async () => {
    logSoStockModal("skip_reservations_click", {
      salesOrderId: id,
      lineCount: stockReservationLines.length,
    });
    const nextItems = items.map((it) => {
      const isCandidate = stockReservationLines.some((l) => l.key === it.key);
      if (isCandidate) {
        return {
          ...it,
          reserve_qty: 0,
          fulfillmentMode: "PRODUCE_NEW",
        };
      }
      return it;
    });
    setItems(nextItems);
    setShowStockModal(false);
    await performActualSave(nextItems, { quiet: true });
    await refreshSalesOrderAfterStockAction();
    if (pendingJobOfferRef.current && id) {
      await resumePendingJobOffer();
    }
  };

  const handleReceiveFreeIssue = async () => {
    if (!receivingItem || !receivingItem.key) return;
    const reqQty = Number(receiveQty);
    if (reqQty <= 0) {
      toast.error("Please enter a valid quantity greater than zero.");
      return;
    }
    const maxQty = Math.max(
      0,
      Number(receivingItem.quantity || 0) -
      Number(receivingItem.reserve_qty || 0) -
      Number(receivingItem.received_qty || 0)
    );
    if (reqQty > maxQty) {
      toast.error(`You cannot receive more than the pending non-reserved quantity of ${maxQty}.`);
      return;
    }

    setReceivingLoading(true);
    try {
      const res = await api.post("/api/goods-receipts/free-issue", {
        salesOrderItemId: Number(receivingItem.key),
        quantity: reqQty,
        receivedDate: receiveDate || undefined,
        receivedBy: receiveBy || undefined,
        notes: receiveNotes || undefined,
      });

      if (res.data?.ok) {
        toast.success("Free issue material received successfully!");
        setReceivingItem(null);
        if (id) {
          const o = await salesOrderService.getById(id);
          setSoItems(o.items || []);
          setApiSoItems(o.items || []);
          setItems(mapSoItemsToCanvasLines(o.items || []));
        }
      } else {
        throw new Error(res.data?.message || "Failed to save receipt");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err.message || "Failed to receive free issue material.");
    } finally {
      setReceivingLoading(false);
    }
  };

  const { stepCount } = useFormTutorial(salesOrderFormTutorial);
  const help = useMemo(() => buildHelpMap(salesOrderFormTutorial), []);

  const resetNewForm = () => {
    const isBlank = searchParams.get("type") === "blank";
    setIsBlankSo(isBlank);
    setCustomer(null);
    setCustomerName(isBlank ? "Internal Sub-Assembly" : "");
    setCustomerPhone("");
    setCustomerEmail("");
    setBillingAddress("");
    setNotes("");
    setPendingComments([]); setPendingReactions({}); setPendingFiles({});
    setPaymentTerms(isBlank ? "Internal" : "");
    setStatus("Draft");
    setPriority("");
    setPaymentStatus(isBlank ? "Internal" : "Unpaid");
    setShippedStatus(isBlank ? "Internal" : "");
    setCustomerPo("");
    setCurrencyCode("GBP");
    setCustomerTier("");
    setSelectedPoc("");
    setPocList([]);
    setItems([]);
    setSoItems([]);
    setApiSoItems([]);
    setSelectedLineIndex(null);
    setIncludeTax(true);
    setMarkupPct(0);
    setUseMaterialFormulaPricing(getDefaultUseMaterialFormulaPricing());
    setFiles([]);
    setQuotation(null);
    setLinkedQuotations([]);
    setLinkedJobs([]);
    setLinkedPOs([]);
    setErrors({});
    setShowLinkPoModal(false);
  };

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      setInitialLoading(true);
      try {
        try {
          const res = await api.get("/api/auth/me");
          const u = res.data?.user;
          if (res.data?.appConfig?.defaultUseMaterialFormulaPricing !== undefined) {
            setDefaultUseMaterialFormulaPricingFromServer(
              Boolean(res.data.appConfig.defaultUseMaterialFormulaPricing)
            );
          }
          if (!cancelled && u && !isEdit) {
            setSalesPerson(u.fullName || u.email || "");
          }
        } catch {
          try {
            const res = await api.get("/api/dashboard-data");
            const u = res.data?.user || res.data;
            if (!cancelled && u && !isEdit) setSalesPerson(u.fullName || u.name || u.email || "");
          } catch {
            /* ignore */
          }
        }
        if (isEdit && id) {
          const o = await salesOrderService.getById(id);
          if (cancelled) return;
          if ((o as any).is_blank_so !== undefined) {
            setIsBlankSo(Boolean((o as any).is_blank_so));
          }
          const loadedSoNumber = o.sales_order_number || "";
          setSalesOrderNumber(loadedSoNumber);
          setSalesOrderNumberAtLoad(loadedSoNumber);
          setCustomerName(o.customer?.customerName || o.customer_name || "");
          const linkedCustomer =
            o.customer ||
            (o.customer_id
              ? { id: o.customer_id, customerName: o.customer_name, emailAddress: o.customer_email }
              : null);
          setCustomer(linkedCustomer as QuotationCustomerLite);
          setCustomerPhone(o.customer_phone || "");
          setCustomerEmail(o.customer_email || "");
          setBillingAddress(o.customer_address || "");
          setNotes(o.customer_notes || "");
          setPaymentTerms(o.payment_terms || "");
          const rawStatusKey = String(o.status || "")
            .toLowerCase()
            .replace(/[\s_]+/g, "");
          const loadedStatus = !o.status
            ? "Pending"
            : rawStatusKey === "inprogress" || rawStatusKey === "active" || rawStatusKey === "processing"
              ? "In Progress"
              : isSalesOrderStatusCompletedLike(o.status)
                ? "Completed"
                : capitalize(o.status);
          setStatus(loadedStatus);
          setStatusAtLoad(loadedStatus);
          setPriority(o.priority ? capitalize(o.priority) : "Medium");
          setPaymentStatus(formatSalesOrderPaymentStatus(o.payment_status));
          const loadedShipped = o.shipped_status
            ? capitalize(o.shipped_status.replace(/_/g, " "))
            : "Not Shipped";
          setShippedStatus(loadedShipped);
          setShippedStatusAtLoad(loadedShipped);
          if (String(loadedShipped).toLowerCase() === "shipped") {
            setShowDespatchSidebar(true);
            setShippedLocked(true);
          }
          void refreshShipmentLockState(Number(id));
          if (o.currency_code) setCurrencyCode(o.currency_code);
          if (o.customer_tier) setCustomerTier(o.customer_tier);
          if (o.sales_person) {
            setSalesPerson(o.sales_person);
          }
          setCustomerPo(o.customer_po || "");
          setSelectedPoc((o as any).customer_contact || (o.quotation ? (o.quotation as any).customer_contact : "") || "");
          const q = (o.quotation as any) || {};
          const hasStoredValue = (val: unknown) =>
            val !== undefined && val !== null && val !== "";
          const pickStoredNumber = (primary: unknown, fallback: unknown) => {
            // Keep intentional 0 on the SO — only fall back to quotation when SO value is absent.
            if (hasStoredValue(primary)) {
              return Number(primary) || 0;
            }
            if (hasStoredValue(fallback)) {
              return Number(fallback) || 0;
            }
            return 0;
          };
          setShippingMethod(String((o as any).shipping_method || q.shipping_method || ""));
          setIncludeTax(o.include_tax !== false);
          setShippingCost(pickStoredNumber(o.shipping_cost, q.shipping_cost));
          const loadedShippingMode = (o.shipping_cost_mode || q.shipping_cost_mode || "per_shipment") as ShippingCostMode;
          setShippingCostMode(loadedShippingMode === "overall" ? "overall" : "per_shipment");
          setCertificationCharge(pickStoredNumber(o.certifications_charge, q.certifications_charge));
          const loadedCertMode = (o.certifications_charge_mode || q.certifications_charge_mode || "overall") as CertificationCostMode;
          setCertificationCostMode(loadedCertMode === "per_item" ? "per_item" : "overall");
          setCertificationTitle(o.certifications_title || q.certifications_title || "");
          const loadedDiscountType = (o.discount_type || q.discount_type) === "percent" ? "percent" : "amount";
          const soDiscountPrimary = hasStoredValue(o.discount_value)
            ? o.discount_value
            : o.discount;
          const qDiscountFallback = hasStoredValue(q.discount_value)
            ? q.discount_value
            : q.discount;
          const loadedDiscountValue = pickStoredNumber(soDiscountPrimary, qDiscountFallback);
          setDiscountType(loadedDiscountType);
          setDiscountValue(loadedDiscountValue);
          const soHasDiscountField =
            hasStoredValue(o.discount_value) || hasStoredValue(o.discount);
          setDiscountEnabled(
            loadedDiscountValue > 0 ||
              (!soHasDiscountField && (Number(q.discount) > 0 || Number(q.discount_value) > 0))
          );
          setFiles(parseAttachments(o.attachments));
          setQuotation(o.quotation || o.linked_quotations?.[0] || null);
          setLinkedQuotations(o.linked_quotations || (o.quotation ? [o.quotation] : []));
          try {
            const jobs = await salesOrderService.listJobs(Number(id));
            setLinkedJobs(jobs?.length ? jobs : o.linked_jobs || []);
          } catch {
            setLinkedJobs(o.linked_jobs || []);
          }
          setLinkedPOs(o.linked_purchase_orders || []);
          setSoItems(o.items || []);
          setApiSoItems(o.items || []);
          const timelineSeed: Record<number, ItemTimeline> = {};
          for (const row of o.items || []) {
            if (row.id == null) continue;
            const tl = itemTimelineFromSoItem(row);
            if (
              tl.ordered_date ||
              tl.production_due_date ||
              tl.ship_by_date ||
              tl.delivery_due_date
            ) {
              timelineSeed[row.id] = tl;
            }
          }
          setTimelineDrafts(timelineSeed);
          const linkedQuote = o.quotation || o.linked_quotations?.[0] || null;
          setMarkupPct(
            resolveDefaultMarkupPct(
              (o as any).markup_percent,
              (linkedQuote as any)?.markup_percent
            )
          );

          const soLines = o.items || [];
          const lineItems = reconcileCanvasLineKeysWithSoItems(
            mapSoItemsToCanvasLines(soLines),
            soLines
          );
          const soFormulaPricing = Boolean((o as any).use_material_formula_pricing);
          setUseMaterialFormulaPricing(soFormulaPricing);
          const costed = await hydrateQuotationLineCosts(lineItems, {
            useMaterialFormulaPricing: soFormulaPricing,
            skipPricing: () => true,
          });
          setItems(costed.lines);
          hydrateItemStock(costed.lines);
          setSelectedLineIndex(null);
        } else {
          const prefetchedQuotationId = searchParams.get("quotationId");
          if (prefetchedQuotationId) {
            resetNewForm();
            try {
              const o = await quotationService.getById(prefetchedQuotationId);
              if (!cancelled) {
                setCustomerName(o.customer?.customerName || o.customer_name || "");
                const linkedCustomer =
                  o.customer ||
                  (o.customer_id
                    ? { id: o.customer_id, customerName: o.customer_name, emailAddress: o.customer_email }
                    : null);
                setCustomer(linkedCustomer as QuotationCustomerLite);
                setCustomerPhone(o.customer_phone || "");
                setCustomerEmail(o.customer_email || "");
                setSelectedPoc(o.customer_contact || "");
                setBillingAddress(o.customer_address || "");
                setPaymentTerms(o.payment_terms || "");
                setNotes("");
                setPriority(o.priority || "Medium");
                setCurrencyCode(o.currency_code || "GBP");
                setCustomerTier(o.customer_tier || "Bronze");
                setIncludeTax(Boolean(o.include_tax));
                setShippingCost(Number(o.shipping_cost) || 0);
                const qShippingMode = (o.shipping_cost_mode || "per_shipment") as ShippingCostMode;
                setShippingCostMode(qShippingMode === "overall" ? "overall" : "per_shipment");
                setCertificationCharge(Number(o.certifications_charge) || 0);
                const qCertMode = (o.certifications_charge_mode || "overall") as CertificationCostMode;
                setCertificationCostMode(qCertMode === "per_item" ? "per_item" : "overall");
                setCertificationTitle(o.certifications_title || "");
                const qDiscountType = o.discount_type === "percent" ? "percent" : "amount";
                const qDiscountValue = Number(o.discount_value) || Number(o.discount) || 0;
                setDiscountType(qDiscountType);
                setDiscountValue(qDiscountValue);
                setDiscountEnabled(qDiscountValue > 0 || Number(o.discount) > 0);
                setMarkupPct(resolveDefaultMarkupPct(o.markup_percent));
                const soFormulaFromQuote = Boolean(o.use_material_formula_pricing);
                setUseMaterialFormulaPricing(soFormulaFromQuote);
                // Customer PO on SO is independent — do not copy quotation RFQ (stored as customer_po on QT).
                setCustomerPo("");
                const prefetchedLines = (o.items || [])
                  .filter(
                    (qi: any) =>
                      qi.item_subtitle !== "__ADDITIONAL_COST__" &&
                      isQuotationLineWonForSalesOrderTransfer(qi, o.status || "") &&
                      !qi.alreadyOnSalesOrder
                  )
                  .map((qi: any) => {
                    const cover = quotationLineCoverFields({
                      itemImage: resolveCatalogImageStoragePath(qi.item) ?? qi.item?.itemImage ?? null,
                      subcontract_document: qi.subcontract_document || qi.subcontractDocument || null,
                      item: qi.item ?? null,
                    });
                    return {
                      key: uid(),
                      item_title: qi.item_title || qi.itemTitle || "",
                      item_subtitle: qi.item_subtitle || qi.itemSubtitle || "",
                      price: Number(qi.price),
                      quantity: Number(qi.quantity),
                      total: Number(qi.total ?? Number(qi.price) * Number(qi.quantity)),
                      itemId: qi.itemId ?? qi.item_id ?? null,
                      is_subcontracted: Boolean(qi.is_subcontracted),
                      vendor_id: qi.vendor_id || null,
                      ...cover,
                      markup_pct: normalizeLineMarkupPct(
                        qi.markup_pct ?? qi.markup_percent ?? o.markup_percent
                      ),
                      free_issue: Boolean(qi.free_issue),
                      free_issue_eta: qi.free_issue_eta ?? null,
                      free_issue_components: qi.free_issue_components ?? null,
                      lead_time: qi.lead_time || qi.leadTime || null,
                      leadTime: qi.lead_time || qi.leadTime || null,
                      pricingMode: pricingModeFromLoadedItem({
                        is_subcontracted: Boolean(qi.is_subcontracted),
                        subcontract_document: qi.subcontract_document || qi.subcontractDocument || null,
                        pricing_mode: qi.pricing_mode || qi.pricingMode || null,
                        itemId: qi.itemId ?? qi.item_id ?? null,
                        price: qi.price,
                        quantity: qi.quantity,
                        total: qi.total,
                      }),
                      quotation_item_id: qi.id,
                      notes: "",
                      documents: parseLineDocuments(qi.documents),
                      priceTiers: [],
                    };
                  });
                const costedPrefetch = await hydrateQuotationLineCosts(prefetchedLines, {
                  useMaterialFormulaPricing: soFormulaFromQuote,
                  skipPricing: () => true,
                });
                setItems(costedPrefetch.lines);
                const qSummary = {
                  id: o.id,
                  quotation_number: o.quotation_number,
                  status: o.status,
                  markup_percent: Number(o.markup_percent) || 0,
                  isPrimary: true,
                  created_at: (o as any).createdAt || (o as any).created_at || (o as any).quoted_date || null,
                  updated_at: (o as any).updatedAt || (o as any).updated_at || (o as any).quoted_date || (o as any).createdAt || (o as any).created_at || null,
                  createdAt: (o as any).createdAt || (o as any).created_at || (o as any).quoted_date || null,
                  updatedAt: (o as any).updatedAt || (o as any).updated_at || (o as any).quoted_date || (o as any).createdAt || (o as any).created_at || null,
                } as any;
                setQuotation(qSummary);
                setLinkedQuotations([qSummary]);
                if (o.customer?.pointsOfContact) setPocList(parsePoc(o.customer.pointsOfContact));

                const next = await salesOrderService.getNextNumber();
                userEditedSalesOrderNumberRef.current = false;
                setSalesOrderNumber(next);
              }
            } catch (err) {
              console.error("Failed to load prefetched quotation:", err);
              const next = await salesOrderService.getNextNumber();
              if (!cancelled) {
                userEditedSalesOrderNumberRef.current = false;
                setSalesOrderNumber(next);
              }
            }
          } else {
            resetNewForm();
            const next = await salesOrderService.getNextNumber();
            if (!cancelled) {
              userEditedSalesOrderNumberRef.current = false;
              setSalesOrderNumber(next);
            }
          }
        }
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Failed to load sales order.");
      } finally {
        if (!cancelled) {
          setInitialLoading(false);
          if (isEdit) {
            clearDirtyState();
          } else {
            if (searchParams.get("quotationId")) {
              markDirty();
            } else {
              clearDirtyState();
            }
          }
        }
      }
    };
    init();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const hydrateItemCosts = async (lineItems: QuotationLineItem[]) => {
    const { lines, repriced } = await hydrateQuotationLineCosts(lineItems, {
      useMaterialFormulaPricing,
      skipPricing: () => true,
    });
    setItems(lines);
    if (!initialLoadingRef.current && repriced && !useMaterialFormulaPricing) markDirty();
  };

  const customerPickRef = useRef(0);

  const clearCustomerForNewSo = () => {
    customerPickRef.current += 1;
    setCustomer(null);
    setCustomerName("");
    setCustomerPhone("");
    setCustomerEmail("");
    setBillingAddress("");
    setPaymentTerms("");
    setCurrencyCode("GBP");
    setCustomerTier("");
    setPocList([]);
    setSelectedPoc("");
    markDirty();
  };

  const selectCustomer = async (c: QuotationCustomerLite) => {
    const pick = ++customerPickRef.current;
    setCustomer(c);
    setCustomerName(c.customerName);
    setErrors((e) => ({ ...e, customer: "" }));
    try {
      const full = await salesOrderService.getCustomer(c.id);
      if (pick !== customerPickRef.current) return;
      setCustomerPhone(full.phoneNo || c.phoneNo || "");
      setCustomerEmail(full.emailAddress || c.emailAddress || "");
      setBillingAddress(full.billingAddress || full.address || c.billingAddress || c.address || "");
      setPaymentTerms(full.paymentTerms || c.paymentTerms || "");
      if ((full as any).currencyCode) setCurrencyCode((full as any).currencyCode);
      if ((full as any).customerTier) setCustomerTier((full as any).customerTier);
      const pocs = parsePoc(full.pointsOfContact);
      setPocList(pocs);
      if (pocs.length === 1 && pocs[0]) {
        setSelectedPoc(pocs[0].fullName);
        if (pocs[0].phoneNumber) setCustomerPhone(pocs[0].phoneNumber);
        if (pocs[0].email) setCustomerEmail(pocs[0].email);
      }
    } catch {
      if (pick !== customerPickRef.current) return;
      setCustomerPhone(c.phoneNo || "");
      setCustomerEmail(c.emailAddress || "");
      setBillingAddress(c.billingAddress || c.address || "");
      setPaymentTerms(c.paymentTerms || "");
      if ((c as any).currencyCode) setCurrencyCode((c as any).currencyCode);
      if ((c as any).customerTier) setCustomerTier((c as any).customerTier);
      const fallbackPocs = parsePoc(c.pointsOfContact);
      setPocList(fallbackPocs);
      if (fallbackPocs.length === 1 && fallbackPocs[0]) {
        setSelectedPoc(fallbackPocs[0].fullName);
        if (fallbackPocs[0].phoneNumber) setCustomerPhone(fallbackPocs[0].phoneNumber);
        if (fallbackPocs[0].email) setCustomerEmail(fallbackPocs[0].email);
      }
    }
  };

  const onPocChange = (name: string) => {
    setSelectedPoc(name);
    if (!name) return;
    const found = pocList.find((p) => p.fullName === name);
    if (found) {
      if (found.phoneNumber) setCustomerPhone(found.phoneNumber);
      if (found.email) setCustomerEmail(found.email);
    }
  };

  const selectedCanvasLine =
    selectedLineIndex != null && selectedLineIndex >= 0 && selectedLineIndex < items.length
      ? items[selectedLineIndex]
      : null;

  const selectedSoItemId = useMemo(() => {
    if (selectedLineIndex == null) return null;
    const canvasLine = items[selectedLineIndex];
    if (!canvasLine) return null;

    // Index-first: duplicate catalog lines must not share one SO row via a stale/copied key.
    const byAuthorityIndex = salesOrderLineIdAtCanvasIndex(
      items,
      authoritySoItems,
      selectedLineIndex
    );
    if (byAuthorityIndex != null) return byAuthorityIndex;

    const soAtIndex = soItems[selectedLineIndex];
    if (soAtIndex?.id != null && Number(soAtIndex.id) > 0) return Number(soAtIndex.id);

    // Use persisted key only when it uniquely belongs to this canvas row.
    if (isPersistedSalesOrderLineKey(canvasLine.key)) {
      const keyId = Number(canvasLine.key);
      const owners = items.filter((l) => String(l.key) === String(keyId));
      const known =
        authoritySoItems.some((s) => Number(s.id) === keyId) ||
        soItems.some((s) => Number(s.id) === keyId);
      if (known && owners.length === 1) return keyId;
    }

    return resolveSalesOrderLineId(
      canvasLine.key,
      items,
      authoritySoItems.length > 0 ? authoritySoItems : soItems
    );
  }, [selectedLineIndex, items, authoritySoItems, soItems]);

  /** Canvas row selected but not yet a persisted sales_order_items row (e.g. new duplicate line). */
  const selectedLineNeedsSave =
    selectedLineIndex != null && selectedSoItemId == null && Boolean(selectedCanvasLine);

  const selectedItemKeyForPanels =
    selectedSoItemId != null
      ? String(selectedSoItemId)
      : selectedLineNeedsSave
        ? `__pending__:${selectedLineIndex}`
        : null;

  const formatSoAssocLastModified = useCallback((raw?: string | Date | null) => {
    if (!raw) return "—";
    const d = raw instanceof Date ? raw : new Date(raw);
    if (Number.isNaN(d.getTime())) return String(raw);
    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  }, []);

  /** Associated records for quotation-style right rail (order-level or line-scoped). */
  const soAssociatedRecords = useMemo((): SoAssociatedRecord[] => {
    const rows: SoAssociatedRecord[] = [];
    for (const q of linkedQuotations || []) {
      const qAny = q as any;
      const createdAt = qAny.created_at || qAny.createdAt || qAny.quoted_date || null;
      const updatedAt = qAny.updated_at || qAny.updatedAt || qAny.quoted_date || createdAt || null;
      rows.push({
        record: q.quotation_number || `QT-${q.id}`,
        type: "Quotation",
        status: String((q as { status?: string }).status || "Linked"),
        lastModified: formatSoAssocLastModified(updatedAt),
        createdAt: createdAt ? (createdAt instanceof Date ? createdAt.toISOString() : String(createdAt)) : null,
        link: q.id ? `/quotations/edit/${q.id}` : undefined,
      });
    }
    for (const job of linkedJobs || []) {
      const jid = jobSalesOrderItemId(job);
      const jAny = job as any;
      const createdAt = jAny.created_at || jAny.createdAt || null;
      const updatedAt = jAny.updated_at || jAny.updatedAt || createdAt || null;
      const rawStatus = String(job.status || "Draft");
      const statusLower = rawStatus.toLowerCase();
      const sourceType = String(job.sourceType || "").toLowerCase();
      const jobSignals = {
        id: job.id,
        status: job.status,
        item_title: job.item_title,
        is_fully_subcontracted: job.is_fully_subcontracted,
        sourceType: job.sourceType,
        produced_qty: job.produced_qty,
        inventory_reserved_at: job.inventory_reserved_at,
        job_notes: job.job_notes,
      };
      const fgReserved =
        sourceType === "reserved" || isFinishedGoodsReservedForSalesOrder(jobSignals);
      const completedLike = fgReserved || statusLower.includes("complet");
      // Completed / FG-reserved wins over stale "Waiting for reserve" status or notes.
      const awaitingReserve =
        !completedLike &&
        !fgReserved &&
        (statusLower.includes("waiting for reserve") ||
          statusLower.includes("awaiting reserve") ||
          isJobAwaitingWarehouseReserve(jobSignals));
      const displayStatus = awaitingReserve
        ? "Waiting for reserve"
        : completedLike
          ? "Completed"
          : statusLower === "cancelled" || statusLower === "canceled"
            ? rawStatus
            : "Active";
      rows.push({
        record: formatSalesOrderJobLabel(job) || job.job_number || `JOB-${job.id}`,
        type: "Job",
        status: displayStatus,
        lastModified: formatSoAssocLastModified(updatedAt),
        createdAt: createdAt ? (createdAt instanceof Date ? createdAt.toISOString() : String(createdAt)) : null,
        link: job.id ? `/jobs/edit/${job.id}` : undefined,
        salesOrderItemId: jid != null ? Number(jid) : null,
      });
    }
    for (const po of linkedPOs || []) {
      const poAny = po as any;
      const createdAt = poAny.created_at || poAny.createdAt || poAny.createdDate || null;
      const updatedAt = poAny.updated_at || poAny.updatedAt || poAny.created_at || poAny.createdAt || createdAt || null;
      rows.push({
        record: po.po_number || `PO-${po.id}`,
        type: "Purchase Order",
        status: String(po.status || "Draft"),
        lastModified: formatSoAssocLastModified(updatedAt),
        createdAt: createdAt ? (createdAt instanceof Date ? createdAt.toISOString() : String(createdAt)) : null,
        link: po.id ? `/purchase-orders/edit/${po.id}` : undefined,
      });
    }
    return rows;
  }, [linkedQuotations, linkedJobs, linkedPOs, formatSoAssocLastModified]);

  const mapSoRecordsToQuotationCard = useCallback(
    (scoped: SoAssociatedRecord[]): AssociatedRecordItem[] =>
      scoped.map((r) => ({
        record: r.record,
        type: r.type,
        status: r.status,
        lastModified: r.lastModified ?? "—",
        createdAt: r.createdAt,
        link: r.link,
      })),
    []
  );

  const orderLevelAssociatedRecords = useMemo(
    () => mapSoRecordsToQuotationCard(soAssociatedRecords),
    [soAssociatedRecords, mapSoRecordsToQuotationCard]
  );

  const lineAssociatedRecords = useMemo(() => {
    if (selectedSoItemId == null) {
      return [];
    }
    return mapSoRecordsToQuotationCard(
      soAssociatedRecords.filter(
        (r) => Number(r.salesOrderItemId) === Number(selectedSoItemId)
      )
    );
  }, [soAssociatedRecords, selectedSoItemId, mapSoRecordsToQuotationCard]);

  const selectedLineJobLabel = useMemo(() => {
    if (selectedSoItemId == null) return null;
    const job = (linkedJobs || []).find(
      (j) => Number(jobSalesOrderItemId(j)) === Number(selectedSoItemId)
    );
    if (!job) return null;
    return formatSalesOrderJobLabel(job) || job.job_number || (job.id ? `Job #${job.id}` : null);
  }, [linkedJobs, selectedSoItemId]);

  const selectedInspectorLine = useMemo(() => {
    const line = selectedCanvasLine;
    if (!line || !usesQuotationLineInspector(line) || showRightItemCard) return null;
    return line;
  }, [selectedCanvasLine, showRightItemCard]);

  const openSoCreateItem = (mode: DrawerItemMode) => {
    clearItemSelection();
    setEditingItem(null);
    setCreateDrawerMode(mode);
    setShowRightItemCard(true);
  };

  const selectedLineCrGate = useMemo(() => {
    if (selectedSoItemId == null) return null;
    return crJobGates[selectedSoItemId] ?? null;
  }, [selectedSoItemId, crJobGates]);

  const selectedLinePartialShipReadiness = useMemo(() => {
    if (selectedSoItemId == null) return partialShipReadiness;
    const item = (soItems || []).find((it) => Number(it.id) === Number(selectedSoItemId));
    if (!item?.id) {
      return { canPartialShip: false, blockers: partialShipReadiness.blockers };
    }
    const lineJobs = (linkedJobs || []).filter(
      (j) => jobSalesOrderItemId(j) === Number(selectedSoItemId)
    );
    return evaluatePartialShipReadiness(lineJobs, [
      {
        id: Number(item.id),
        itemTitle: item.itemTitle,
        quantity: item.quantity,
        fulfillmentMode: item.fulfillmentMode || (item as any).fulfillment_mode,
        reserve_qty: item.reserve_qty,
      },
    ]);
  }, [selectedSoItemId, linkedJobs, soItems, partialShipReadiness]);

  const dispatchSidebarCanCreate =
    selectedSoItemId != null
      ? selectedLinePartialShipReadiness.canPartialShip
      : canCreateDispatchNote;

  useEffect(() => {
    if (!isEdit || !id) return;
    logDispatchSidebar("so_form_readiness", {
      salesOrderId: Number(id),
      selectedSoItemId,
      orderWideCanPartialShip: partialShipReadiness.canPartialShip,
      orderWideBlockers: partialShipReadiness.blockers,
      selectedLineCanPartialShip: selectedLinePartialShipReadiness.canPartialShip,
      selectedLineBlockers: selectedLinePartialShipReadiness.blockers,
      dispatchSidebarCanCreate,
      linkedJobSummaries: (linkedJobs || []).map((j) => ({
        id: j.id,
        job_number: j.job_number,
        status: j.status,
        sales_order_item_id: jobSalesOrderItemId(j),
        sourceType: j.sourceType,
        produced_qty: j.produced_qty,
        shipped_qty: j.shipped_qty,
        inventory_reserved_at: j.inventory_reserved_at,
      })),
    });
  }, [
    isEdit,
    id,
    selectedSoItemId,
    partialShipReadiness,
    selectedLinePartialShipReadiness,
    dispatchSidebarCanCreate,
    linkedJobs,
  ]);

  const selectedItemTitle = selectedCanvasLine?.item_title ?? "";

  /* change57 */
  const soLineIdsKey = soItems.map((s) => s.id).filter(Boolean).join(",");
  useEffect(() => {
    if (!isEdit || !id) return;
    soLineIdsKey
      .split(",")
      .filter(Boolean)
      .slice(0, 30)
      .forEach((lineId) => void prefetchItemTimeline(Number(id), Number(lineId)));
  }, [isEdit, id, soLineIdsKey]);

  const selectedLineIndexRef = useRef<number | null>(selectedLineIndex);
  selectedLineIndexRef.current = selectedLineIndex;

  const persistSelectedItemTimelineIfDirty = useCallback((): boolean => {
    if (selectedSoItemId != null && lineTimelineLocked(selectedSoItemId)) {
      dirtyTimelineIdsRef.current.delete(selectedSoItemId);
      return true;
    }
    if (!isEdit || !id || !selectedSoItemId || !dirtyTimelineIdsRef.current.has(selectedSoItemId)) {
      return true;
    }
    const draft = timelineDrafts[selectedSoItemId];
    if (!draft) return true;
    const errors = validateItemTimelineDates(draft);
    if (errors.length > 0) {
      toast.error(errors[0]);
      return false;
    }
    persistItemTimeline(Number(id), selectedSoItemId, draft)
      .then(() => dirtyTimelineIdsRef.current.delete(selectedSoItemId))
      .catch((err: any) => {
        toast.error(err?.response?.data?.message || err?.message || "Failed to save timeline.");
      });
    return true;
  }, [isEdit, id, selectedSoItemId, timelineDrafts, lineTimelineLocked]);

  const clearItemSelection = useCallback(() => {
    logDatePickerDebug("clearItemSelection called");
    if (!persistSelectedItemTimelineIfDirty()) return;
    setSelectedLineIndex(null);
  }, [persistSelectedItemTimelineIfDirty]);

  useEffect(() => {
    if (selectedLineIndex == null) return;
    const onPointerDown = (e: MouseEvent) => {
      const root = soMainColumnRef.current;
      const target = e.target as HTMLElement;
      if (!root?.contains(target)) {
        logDatePickerDebug("ignore mousedown outside main column (sidebar / OS picker)", {
          tag: target?.tagName,
        });
        return;
      }
      if (shouldSkipClickOutsideForNativeDatePicker(e)) {
        logDatePickerDebug("skip clear — native date picker session");
        return;
      }
      if (target.closest(".editable-item-row") || target.closest("[data-so-item-key]")) return;
      if (target.closest(".modal-container")) return;
      if (target.closest("[role='dialog']")) return;
      logDatePickerDebug("clear line selection from main-column mousedown", { tag: target.tagName });
      clearItemSelection();
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [selectedLineIndex, clearItemSelection]);

  const selectItemLineForSidebar = useCallback(
    (item: QuotationLineItem, lineIndex: number, options?: { toggleOff?: boolean }) => {
      if (options?.toggleOff && selectedLineIndex === lineIndex) {
        clearItemSelection();
        return;
      }
      if (!persistSelectedItemTimelineIfDirty()) return;

      const canvasKey = String(items[lineIndex]?.key ?? item.key);
      // Always resolve by row index first so duplicate Sofas keep distinct SO line ids.
      let resolvedId =
        salesOrderLineIdAtCanvasIndex(items, authoritySoItems, lineIndex) ??
        (soItems[lineIndex]?.id != null && Number(soItems[lineIndex]!.id) > 0
          ? Number(soItems[lineIndex]!.id)
          : null);

      if (resolvedId == null && isPersistedSalesOrderLineKey(canvasKey)) {
        const keyId = Number(canvasKey);
        const owners = items.filter((l) => String(l.key) === String(keyId));
        const known =
          authoritySoItems.some((s) => Number(s.id) === keyId) ||
          soItems.some((s) => Number(s.id) === keyId);
        if (known && owners.length === 1) resolvedId = keyId;
      }
      if (resolvedId == null) {
        resolvedId = resolveSalesOrderLineId(canvasKey, items, authoritySoItems);
      }

      // Never copy another row's SO id onto this canvas line (that merges duplicate products).
      const keyTakenByOther = items.some(
        (l, i) => i !== lineIndex && String(l.key) === String(resolvedId)
      );
      if (
        resolvedId != null &&
        !keyTakenByOther &&
        String(items[lineIndex]?.key) !== String(resolvedId)
      ) {
        setItems((prev) =>
          ensureUniqueCanvasLineKeys(
            prev.map((line, i) => (i === lineIndex ? { ...line, key: String(resolvedId) } : line))
          )
        );
      } else if (resolvedId != null && keyTakenByOther) {
        setItems((prev) => ensureUniqueCanvasLineKeys(prev));
      }
      if (resolvedId != null) {
        const serverRow = authoritySoItems.find((s) => s.id === resolvedId);
        if (serverRow) {
          setTimelineDrafts((prev) => {
            if (prev[resolvedId]) return prev;
            const seeded = itemTimelineFromSoItem(serverRow);
            const hasAny =
              seeded.ordered_date ||
              seeded.production_due_date ||
              seeded.ship_by_date ||
              seeded.delivery_due_date;
            if (!hasAny) return prev;
            return { ...prev, [resolvedId]: seeded };
          });
        }
      }
      setSelectedLineIndex(lineIndex);
      if (import.meta.env.DEV) {
        console.debug("[SO line select]", {
          lineIndex,
          canvasKey: item.key,
          resolvedSoItemId: resolvedId,
          price: item.price,
          soItemAtIndex: authoritySoItems[lineIndex]?.id,
        });
      }
    },
    [
      selectedLineIndex,
      items,
      authoritySoItems,
      soItems,
      clearItemSelection,
      persistSelectedItemTimelineIfDirty,
    ]
  );

  const handleItemSelect = (item: QuotationLineItem, lineIndex: number) => {
    selectItemLineForSidebar(item, lineIndex, { toggleOff: true });
  };

  const discountAmount = useMemo(() => {
    const base = computeQuotationFinancials(items, [], markupPct, false).subtotalWithMarkup;
    return discountEnabled ? resolveDiscountAmount(base, discountType, discountValue) : 0;
  }, [items, markupPct, discountEnabled, discountType, discountValue]);

  const fin = useMemo(
    () =>
      computeQuotationFinancials(items, [], markupPct, includeTax, {
        shippingCost,
        shippingCostMode,
        certificationCharge,
        certificationCostMode,
        discountAmount,
      }),
    [
      items,
      markupPct,
      includeTax,
      shippingCost,
      shippingCostMode,
      certificationCharge,
      certificationCostMode,
      discountAmount,
    ]
  );

  const buildDocData = (): SalesOrderDocumentData => ({
    salesOrderNumber,
    status,
    paymentStatus,
    shippedStatus,
    customerName,
    customerEmail,
    customerPhone,
    customerAddress: billingAddress,
    salesPerson,
    paymentTerms,
    customerPo,
    notes,
    items,
    includeTax,
  });

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!isBlankSo) {
      if (!customer) e.customer = "Select a customer.";
      if (!customerPhone.trim()) {
        e.customerPhone = "Customer phone number is required.";
      } else if (!isValidPhoneNumber(customerPhone)) {
        e.customerPhone = "Enter a valid phone number with country code and 7-15 digits.";
      }
    }
    if (!salesOrderNumber.trim()) e.salesOrderNumber = "Sales order number is required.";
    setErrors(e);
    if (Object.keys(e).length) toast.error("Please complete the required fields.");
    return Object.keys(e).length === 0;
  };

  const saveSalesOrderNumberOnly = useCallback(async () => {
    if (!isEdit || !id) return false;
    const next = salesOrderNumber.trim();
    if (!next) {
      setErrors((prev) => ({ ...prev, salesOrderNumber: "Sales order number is required." }));
      toast.error("Sales order number is required.");
      return false;
    }
    setSaving(true);
    try {
      const updated = await salesOrderService.patchSalesOrderNumber(id, next);
      const saved = updated.sales_order_number || next;
      setSalesOrderNumber(saved);
      setSalesOrderNumberAtLoad(saved);
      clearDirtyState();
      showSuccessToast("Sales order number saved");
      return true;
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || "Failed to save sales order number";
      toast.error(msg);
      if (err?.response?.status === 409) {
        setErrors((prev) => ({ ...prev, salesOrderNumber: msg }));
      }
      return false;
    } finally {
      setSaving(false);
    }
  }, [id, isEdit, salesOrderNumber]);

  const {
    state: soNumberAutosaveState,
    cancelDebounce: cancelSoNumberAutosaveDebounce,
    isSaving: soNumberAutosaveSaving,
    hasPendingWrite: soNumberAutosavePendingWrite,
  } = useDebouncedAutosave({
    value: salesOrderNumber.trim(),
    baseline: salesOrderNumberAtLoad.trim(),
    enabled: isEdit && Boolean(id) && !initialLoading,
    delayMs: 1000,
    validate: (v) => (!v ? "Sales order number is required." : null),
    save: async (v) => {
      if (!id) return;
      const updated = await salesOrderService.patchSalesOrderNumber(id, v);
      const saved = updated.sales_order_number || v;
      setSalesOrderNumber(saved);
      setSalesOrderNumberAtLoad(saved);
      clearDirtyState();
      setAutosaveFailed(false);
      notifyAutosaved("Sales order number saved automatically.", "so-number-autosave");
    },
  });

  const soNumberNeedsSave =
    !initialLoading &&
    salesOrderNumberChanged &&
    (soNumberAutosaveState === "pending" ||
      soNumberAutosaveState === "saving" ||
      soNumberAutosaveState === "error");

  const statusChangedFromLoad =
    !initialLoading &&
    statusAtLoad != null && status.trim() !== String(statusAtLoad).trim();

  const hasUnsavedChanges = !initialLoading && (isDirty || soNumberNeedsSave || statusChangedFromLoad);
  const embedMode = isEmbedMode();
  const [extensionOpen, setExtensionOpen] = useState(false);

  useEffect(() => {
    if (!embedMode && !isFramedWindow()) return;
    return publishEmbedFormDirty(() => isDirtyRef.current || soNumberNeedsSave || statusChangedFromLoad);
  }, [embedMode, soNumberNeedsSave, statusChangedFromLoad]);

  useEffect(() => {
    if ((!embedMode && !isFramedWindow()) || initialLoading) return;
    window.parent.postMessage({ type: EMBED_READY_MESSAGE }, window.location.origin);
  }, [embedMode, initialLoading]);

  const formAutosaveInFlight =
    saving ||
    soNumberAutosaveSaving ||
    soNumberAutosaveState === "saving";

  /** Create once, or retry after a failed autosave. All edit-mode fields (including status) autosave. */
  const showManualSaveButton =
    !isEdit || autosaveFailed || soNumberAutosaveState === "error";

  const toApiStatus = (s: string) => s.toLowerCase().replace(/\s+/g, "_");
  const toApiShipped = (s: string) => s.toLowerCase().replace(/\s+/g, "_");

  const isInProgressStatus = (s: string) => toApiStatus(s) === "in_progress";

  const syncSoItemsFromCanvas = (lineItems: QuotationLineItem[]) => {
    setSoItems((prev) => {
      const prevById = new Map(prev.filter((p) => p.id != null).map((p) => [p.id!, p]));
      const apiById = new Map(
        authoritySoItems.filter((p) => p.id != null).map((p) => [p.id!, p])
      );
      const consumedIds = new Set<number>();
      return lineItems
        .map((it, idx) => {
          const id = resolveCanvasLineIdForSave(lineItems, authoritySoItems, idx, consumedIds);
          if (id == null) {
            const qty = Number(it.quantity) || 1;
            const price = Number(it.price) || 0;
            return {
              itemTitle: it.item_title || (it as any).itemTitle || "Item",
              itemSubtitle: it.item_subtitle ?? undefined,
              notes: it.notes ?? null,
              quantity: qty,
              price,
              total: Number(it.total) || price * qty,
              markup_pct: it.markup_pct ?? null,
              itemId: it.itemId ?? undefined,
              is_subcontracted: it.is_subcontracted,
              vendor_id: it.vendor_id,
              free_issue: it.free_issue,
              pricingMode: it.pricingMode,
              documents: it.documents,
              subcontract_document: it.subcontract_document,
            } as SalesOrderItemDto;
          }
          const existing = prevById.get(id);
          const serverRow = apiById.get(id);
          const jobLocked = lockedItemKeys.has(String(id));
          const draft = timelineDrafts[id];
          const merged: SalesOrderItemDto = {
            ...(serverRow || existing || {}),
            id,
            itemTitle: it.item_title || (it as any).itemTitle || existing?.itemTitle || "Item",
            itemSubtitle: it.item_subtitle ?? existing?.itemSubtitle,
            notes: it.notes ?? existing?.notes ?? null,
            quantity:
              jobLocked && (serverRow || existing)
                ? Number((serverRow || existing)!.quantity) || 1
                : it.quantity,
            price:
              jobLocked && (serverRow || existing)
                ? Number((serverRow || existing)!.price)
                : it.price,
            total:
              jobLocked && (serverRow || existing)
                ? Number((serverRow || existing)!.total) ||
                Number((serverRow || existing)!.price) * Number((serverRow || existing)!.quantity)
                : it.total,
            markup_pct:
              jobLocked && (serverRow || existing)
                ? (serverRow || existing)!.markup_pct ?? null
                : it.markup_pct !== undefined
                  ? it.markup_pct
                  : (serverRow || existing)?.markup_pct ?? null,
            itemId: it.itemId ?? existing?.itemId,
            is_subcontracted: it.is_subcontracted ?? existing?.is_subcontracted,
            vendor_id: it.vendor_id ?? existing?.vendor_id,
            free_issue: it.free_issue ?? existing?.free_issue,
            free_issue_eta: it.free_issue_eta ?? existing?.free_issue_eta,
            received_qty: it.received_qty ?? existing?.received_qty,
            grn_number: it.grn_number ?? existing?.grn_number,
          };
          // so-attach-fix: job check ko taza attachments milein
          Object.assign(merged, {
            documents: it.documents ?? [],
            subcontract_document: it.subcontract_document ?? null,
            subcontractDocument: it.subcontract_document ?? null,
          });
          if (draft && !salesOrderLineHasCompletedJob(id, linkedJobs)) {
            merged.production_due_date = draft.production_due_date || null;
            merged.delivery_due_date = draft.delivery_due_date || null;
            merged.ship_by_date = draft.ship_by_date || null;
            merged.ordered_date = draft.ordered_date || null;
          }
          return merged;
        });
    });
  };

  const bomRoutingLine = useMemo(() => {
    if (!bomRoutingLineKey) return null;
    return items.find((it) => it.key === bomRoutingLineKey) ?? null;
  }, [items, bomRoutingLineKey]);

  const handleBomRoutingLinePatch = useCallback(
    (patch: Partial<QuotationLineItem>) => {
      if (!bomRoutingLineKey) return;
      const next = itemsRef.current.map((it) =>
        it.key === bomRoutingLineKey ? { ...it, ...patch } : it
      );
      itemsRef.current = next;
      setItems(next);
      syncSoItemsFromCanvas(next);
      markDirty();
    },
    [bomRoutingLineKey, markDirty]
  );

  useEffect(() => {
    if (!isEdit || !authoritySoItems.length) return;
    setItems((prev) => {
      if (!prev.length) return prev;
      const keyCounts = new Map<string, number>();
      for (const l of prev) {
        const k = String(l.key);
        keyCounts.set(k, (keyCounts.get(k) || 0) + 1);
      }
      const hasDuplicateKeys = [...keyCounts.values()].some((n) => n > 1);

      // Always split duplicate keys; then align 1:1 with SO rows when lengths match.
      if (prev.length > authoritySoItems.length) {
        return hasDuplicateKeys ? ensureUniqueCanvasLineKeys(prev) : prev;
      }
      const healed = reconcileCanvasLineKeysWithSoItems(prev, authoritySoItems);
      const changed = healed.some((l, i) => l.key !== prev[i]?.key);
      if (changed && import.meta.env.DEV) {
        console.debug(
          "[SO line keys reconciled]",
          healed.map((l, i) => ({
            index: i,
            key: l.key,
            soItemId: authoritySoItems[i]?.id,
            price: l.price,
            ship_by: authoritySoItems[i]?.ship_by_date,
          }))
        );
      }
      return changed ? healed : prev;
    });
  }, [isEdit, authoritySoItems]);

  const formatOrderStatusLabel = (raw: string | null | undefined) => {
    const n = String(raw || "")
      .toLowerCase()
      .replace(/_/g, " ")
      .trim();
    if (n === "in progress") return "In Progress";
    return n ? capitalize(n) : "Pending";
  };

  const resolveStatusLabelFromApi = (raw: string | null | undefined) => {
    if (!raw) return "Pending";
    if (isSalesOrderStatusCompletedLike(raw)) return "Completed";
    const rawStatusKey = String(raw).toLowerCase().replace(/[\s_]+/g, "");
    if (rawStatusKey === "inprogress" || rawStatusKey === "active" || rawStatusKey === "processing") {
      return "In Progress";
    }
    return formatOrderStatusLabel(raw);
  };

  const applyHistoryVersionToForm = useCallback(
    (version: SalesOrderHistoryVersion): boolean => {
      let applied = 0;
      let skippedLocked = 0;
      let skippedLegacy = 0;
      const linePatches = new Map<string, Partial<QuotationLineItem>>();
      const linesToRemove = new Set<string>();
      const linesToAdd: QuotationLineItem[] = [];

      for (const e of version.entries || []) {
        if (e.changeType === "add" && e.salesOrderItemId != null) {
          const lineKey = String(e.salesOrderItemId);
          if (lockedItemKeys.has(lineKey)) {
            skippedLocked += 1;
            continue;
          }
          linesToRemove.add(lineKey);
          applied += 1;
          continue;
        }

        if (e.changeType === "remove") {
          const lineKey = e.salesOrderItemId != null ? String(e.salesOrderItemId) : null;
          if (lineKey && lockedItemKeys.has(lineKey)) {
            skippedLocked += 1;
            continue;
          }
          const snap = parseHistoryItemSnapshot(e.oldValue);
          if (!historySnapshotHasUsableLine(snap)) {
            skippedLegacy += 1;
            continue;
          }
          const qty = Math.max(1, parseInt(String(snap!.quantity ?? 1), 10) || 1);
          const price = Number(snap!.price) || 0;
          const title =
            String(snap!.itemTitle || snap!.item_title || e.itemTitle || "Item").trim() || "Item";
          const pricingMode = inferPricingMode({
            is_subcontracted: Boolean(snap!.is_subcontracted),
            subcontract_document: (snap!.subcontract_document as string) || null,
            pricing_mode: (snap!.pricing_mode as string) || null,
          });
          linesToAdd.push(
            syncCalculatorLineTotals({
              key: uid(),
              item_title: title,
              item_subtitle: String(snap!.itemSubtitle || snap!.item_subtitle || ""),
              itemId: snap!.itemId != null ? Number(snap!.itemId) : null,
              quantity: qty,
              price,
              total: Number(snap!.total) || price * qty,
              is_subcontracted: pricingMode === "subcon" || Boolean(snap!.is_subcontracted),
              vendor_id: snap!.vendor_id != null ? Number(snap!.vendor_id) : null,
              subcontract_document: (snap!.subcontract_document as string) || null,
              pricingMode,
              markup_pct:
                snap!.markup_pct != null && snap!.markup_pct !== ""
                  ? Number(snap!.markup_pct)
                  : null,
              lead_time: (snap!.lead_time as string) || null,
              leadTime: (snap!.lead_time as string) || null,
              free_issue: Boolean(snap!.free_issue),
              free_issue_eta: (snap!.free_issue_eta as string) || null,
              free_issue_components: (snap!.free_issue_components as string) || null,
              notes: (snap!.notes as string) || "",
              item_notes: (snap!.notes as string) || "",
              documents: Array.isArray(snap!.documents) ? (snap!.documents as any) : null,
              priceTiers: Array.isArray(snap!.price_tiers) ? (snap!.price_tiers as any) : null,
              quotation_item_id:
                snap!.quotation_item_id != null ? Number(snap!.quotation_item_id) : null,
              fulfillmentMode: (snap!.fulfillment_mode as string) || null,
              reserve_qty: Number(snap!.reserve_qty || 0),
              temp_bom: null,
            } as QuotationLineItem)
          );
          applied += 1;
          continue;
        }

        if (e.changeType !== "update" || !e.fieldName) continue;
        const field = e.fieldName;
        const oldVal = e.oldValue;

        if (e.salesOrderItemId == null) {
          if (field === "shipped_status") continue;
          if (field === "currency_code" && oldVal) {
            setCurrencyCode(oldVal);
            applied += 1;
          } else if (field === "priority" && oldVal) {
            setPriority(formatOrderStatusLabel(oldVal));
            applied += 1;
          } else if (field === "status" && oldVal) {
            setStatus(formatOrderStatusLabel(oldVal));
            applied += 1;
          } else if (field === "payment_status" && oldVal) {
            setPaymentStatus(capitalize(String(oldVal).replace(/_/g, " ")));
            applied += 1;
          } else if (field === "payment_terms") {
            setPaymentTerms(oldVal || "");
            applied += 1;
          } else if (field === "customer_po") {
            setCustomerPo(oldVal || "");
            applied += 1;
          } else if (field === "sales_person" && oldVal) {
            setSalesPerson(oldVal);
            applied += 1;
          }
          continue;
        }

        const lineKey = String(e.salesOrderItemId);
        if (
          lockedItemKeys.has(lineKey) &&
          (field === "quantity" || field === "price" || field === "markup_pct")
        ) {
          skippedLocked += 1;
          continue;
        }

        const patch = linePatches.get(lineKey) || {};
        if (field === "quantity") {
          patch.quantity = Math.max(1, parseInt(String(oldVal), 10) || 1);
        } else if (field === "price") {
          patch.price = Number(oldVal) || 0;
        } else if (field === "markup_pct") {
          patch.markup_pct = oldVal != null && oldVal !== "" ? Number(oldVal) : null;
        } else if (field === "lead_time") {
          patch.lead_time = oldVal;
          patch.leadTime = oldVal;
        } else if (field === "item_title" || field === "itemTitle") {
          patch.item_title = oldVal || "Item";
        } else if (field === "item_subtitle" || field === "itemSubtitle") {
          patch.item_subtitle = oldVal || "";
        } else if (field === "notes" || field === "item_notes") {
          patch.notes = oldVal || "";
          patch.item_notes = oldVal || "";
        } else {
          continue;
        }
        linePatches.set(lineKey, patch);
        applied += 1;
      }

      if (linesToRemove.size > 0 || linePatches.size > 0 || linesToAdd.length > 0) {
        setItems((prev) => {
          let next = prev.filter((it) => !linesToRemove.has(String(it.key)));
          if (linePatches.size > 0) {
            next = next.map((it) => {
              const patch = linePatches.get(String(it.key));
              if (!patch) return it;
              return syncCalculatorLineTotals({ ...it, ...patch });
            });
          }
          if (linesToAdd.length > 0) {
            const existingFingerprints = new Set(
              next.map(
                (it) =>
                  `${String(it.item_title || "").toLowerCase()}|${it.quantity}|${Number(it.price).toFixed(2)}`
              )
            );
            for (const line of linesToAdd) {
              const fp = `${String(line.item_title || "").toLowerCase()}|${line.quantity}|${Number(line.price).toFixed(2)}`;
              if (existingFingerprints.has(fp)) continue;
              next = [...next, line];
              existingFingerprints.add(fp);
            }
          }
          syncSoItemsFromCanvas(next);
          return next;
        });
      }

      markDirty();

      if (applied === 0) {
        toast.error(
          skippedLocked > 0
            ? "Could not restore — quantity/price are locked on jobbed lines."
            : skippedLegacy > 0
              ? "This history entry has no full line snapshot (logged before restore support). Re-add the item once; future deletes will restore correctly."
              : "Nothing in this version could be applied to the form."
        );
        return false;
      }

      toast.success(
        skippedLocked > 0
          ? `Restored ${applied} change(s) to the form (some jobbed lines were skipped). Click Save Sales Order to apply.`
          : "Restored to the form. Click Save Sales Order to apply.",
        { duration: 5000, id: "so-history-restore" }
      );
      return true;
    },
    [lockedItemKeys, syncSoItemsFromCanvas]
  );

  const validateItemTimelines = async (orderId: number, lineItems: QuotationLineItem[]): Promise<string[]> => {
    const savedLines = lineItems.filter((it) => {
      if (!/^\d+$/.test(it.key)) return false;
      const itemId = Number(it.key);
      return salesOrderItemAllowsJobCreation(itemId, crJobGates);
    });
    const missing: string[] = [];
    await Promise.all(
      savedLines.map(async (it) => {
        const itemId = Number(it.key);
        const draft = timelineDrafts[itemId];
        if (draft?.delivery_due_date) return;
        if (
          resolveDeliveryDueDate(
            { id: itemId, delivery_due_date: (it as any).delivery_due_date ?? null },
            timelineDrafts
          )
        ) {
          return;
        }
        try {
          const tl = await salesOrderService.getItemTimeline(orderId, itemId);
          if (!tl?.delivery_due_date) missing.push(it.item_title || "Item");
        } catch {
          missing.push(it.item_title || "Item");
        }
      })
    );
    return missing;
  };

  const offerJobCreation = async (
    orderId: number,
    itemsSource?: SalesOrderItemDto[],
    options?: { onlyItemIds?: number[]; skipStockPrompt?: boolean }
  ) => {
  logSoStockModal("offer_jobs_entry", {
      orderId,
      skipStockPrompt: Boolean(options?.skipStockPrompt),
      onlyItemIds: options?.onlyItemIds,
    });

    if (!options?.skipStockPrompt) {
      const canvasFromSource = mapSoItemsToCanvasLines(itemsSource ?? soItems);
      const hydrated = await hydrateStockOnLines(canvasFromSource, { forceRefresh: true });
      setItems((prev) => {
        const byKey = new Map(hydrated.map((h) => [h.key, h]));
        return prev.map((p) => {
          const h = byKey.get(p.key);
          if (!h) return p;
          return {
            ...p,
            available_stock: h.available_stock,
            quantityOnHand: (h as any).quantityOnHand,
          };
        });
      });
      const onlyIds =
        options?.onlyItemIds?.length
          ? new Set(options.onlyItemIds.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0))
          : null;
      const stockBeforeJobs = hydrated.filter(
        (it) =>
          it.itemId &&
          (!onlyIds || onlyIds.has(Number(it.key))) &&
          !isWarehouseStockExcludedLine(it) &&
          Number(it.available_stock || 0) > 0 &&
          !isLineItemReservedOrDecided(it) &&
          canOfferWarehouseStockForLine(it) &&
          !salesOrderLineHasCompletedJob(it.key, linkedJobs)
      );
      logSoStockModal("offer_jobs_stock_scan", {
        orderId,
        candidateCount: stockBeforeJobs.length,
        lines: stockBeforeJobs.map((it) => ({
          key: it.key,
          itemId: it.itemId,
          available_stock: it.available_stock,
          fulfillmentMode: it.fulfillmentMode,
        })),
      });
      if (stockBeforeJobs.length > 0) {
        pendingJobOfferRef.current = true;
        pendingJobOfferArgsRef.current = {
          orderId,
          itemsSource,
          options: { ...options, skipStockPrompt: true },
        };
        setStockReservationLines(stockBeforeJobs.map(toStockReservationLine));
        setShowStockModal(true);
        return;
      }
    }

    const source = itemsSource ?? soItems;
    let jobGates = crJobGates;
    try {
      const fresh = await contractService.getJobGatesForSalesOrder(orderId);
      jobGates = fresh.gates;
      setCrJobGates(fresh.gates);
      setCrPolicy(fresh.policy);
    } catch {
      // use cached gates
    }

    const existingJobs = await salesOrderService.listJobs(orderId);
    const jobbedItemIds = new Set(
      existingJobs.map((j) => jobSalesOrderItemId(j)).filter((id): id is number => id != null && id > 0)
    );
    const onlyIds =
      options?.onlyItemIds?.length
        ? new Set(options.onlyItemIds.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0))
        : null;
    const eligible = source
      .filter((it) => it.id && !jobbedItemIds.has(it.id))
      .filter((it) => !onlyIds || onlyIds.has(Number(it.id)))
      .filter((it) => salesOrderItemAllowsJobCreation(it.id!, jobGates))
      // Never offer a line that will fail immediately — production + delivery due must already be set.
      .filter(
        (it) =>
          Boolean(resolveProductionDueDate(it, timelineDrafts)) &&
          Boolean(resolveDeliveryDueDate(it, timelineDrafts))
      )
      // Never offer a subcontract line that does not have a vendor selected yet
      .filter((it) => {
        const canvasLine = items.find((ci) => String(ci.key) === String(it.id));
        const isSubcon = Boolean(
          it.is_subcontracted ||
          String((it as any).pricing_mode || (it as any).pricingMode || "").toLowerCase() === "subcon" ||
          canvasLine?.is_subcontracted ||
          canvasLine?.pricingMode === "subcon"
        );
        if (isSubcon) {
          const hasVendor = Boolean(
            it.vendor_id ||
            (it as any).vendorId ||
            (it as any).vendor?.id ||
            canvasLine?.vendor_id
          );
          return hasVendor;
        }
        return true;
      })
      .map((it) => {
        const canvasLine = items.find((ci) => String(ci.key) === String(it.id));
        const isSubcon = Boolean(
          it.is_subcontracted ||
          String((it as any).pricing_mode || (it as any).pricingMode || "").toLowerCase() === "subcon" ||
          canvasLine?.is_subcontracted ||
          canvasLine?.pricingMode === "subcon"
        );
        const vendorId =
          it.vendor_id ||
          (it as any).vendorId ||
          (it as any).vendor?.id ||
          canvasLine?.vendor_id ||
          null;
        return {
          id: it.id!,
          item_title: it.itemTitle || (it as any).item_title || "Item",
          quantity: it.quantity,
          is_subcontracted: isSubcon,
          vendor_id: vendorId,
          production_due_date:
            resolveProductionDueDate(it, timelineDrafts) ||
            it.production_due_date ||
            (it as any).productionDueDate ||
            null,
          delivery_due_date:
            resolveDeliveryDueDate(it, timelineDrafts) ||
            it.delivery_due_date ||
            (it as any).deliveryDueDate ||
            null,
        };
      });

    if (eligible.length === 0) {
      logSoStockModal("offer_jobs_no_eligible", { orderId });
      return;
    }

    logSoStockModal("offer_jobs_modal", {
      orderId,
      eligibleCount: eligible.length,
      itemIds: eligible.map((e) => e.id),
    });
    setJobSelectionItems(eligible);
    setShowJobsSelection(true);
  };

  const resumePendingJobOffer = async () => {
    const args = pendingJobOfferArgsRef.current;
    pendingJobOfferArgsRef.current = null;
    pendingJobOfferRef.current = false;
    if (!args?.orderId) {
      logSoStockModal("resume_job_offer_skipped", { reason: "no_pending_args" });
      return;
    }
    logSoStockModal("resume_job_offer", {
      orderId: args.orderId,
      onlyItemIds: args.options?.onlyItemIds,
    });
    const refreshedOrder = id
      ? await salesOrderService.getById(Number(id)).catch(() => null)
      : null;
    await offerJobCreation(
      args.orderId,
      refreshedOrder?.items ?? args.itemsSource ?? soItems,
      { ...args.options, skipStockPrompt: true }
    );
  };

  const finishBulkJobCreate = async (orderId: number, created: number) => {
    if (created > 0) {
      toast.success(`${created} job(s) created.`);
      const jobs = await salesOrderService.listJobs(orderId);
      setLinkedJobs(jobs);
      setJobsRefreshKey((k) => k + 1);
      try {
        await refreshSalesOrderLinkage();
      } catch {
        /* ignore refresh errors */
      }
    }
    setShowJobsSelection(false);
    setJobSelectionItems([]);
    setBulkJobMaterialize(null);
  };

  const attemptCreateJobForLine = async (
    orderId: number,
    itemId: number
  ): Promise<"created" | "needs_materialize" | "failed"> => {
    const line = soItems.find((it) => it.id === itemId);
    if (line && needsSalesOrderLineMaterializePrompt(line)) {
      return "needs_materialize";
    }
    try {
      await salesOrderService.createJobForItem(orderId, itemId);
      return "created";
    } catch (err: any) {
      const errCode = err?.response?.data?.code;
      const errMsg = String(err?.response?.data?.message || "");
      const isNeedsBomRouting =
        errCode === "NEEDS_BOM_ROUTING" ||
        errCode === "MANUAL_NEEDS_TEMP_ITEM" ||
        errMsg.includes("BOM components must be defined") ||
        errMsg.includes("Routing operations must be defined") ||
        errMsg.includes("Item must be linked to a master catalog item first");

      if (errCode === "LINE_NEEDS_SUPPORTING_DOCUMENT" && line) {
        const kind =
          err?.response?.data?.lineKind === "temporary" ? "temporary" : "manual";
        focusLineSupportingDocument(line, kind);
        return "failed";
      }

      if (isNeedsBomRouting && line) {
        const isTemporary =
          !line.itemId ||
          (line as any)?.item?.status === "Draft" ||
          errCode === "MANUAL_NEEDS_TEMP_ITEM";
        if (isTemporary) return "needs_materialize";
        toast.error(errMsg || `BOM or routing missing for "${line.itemTitle || itemId}"`);
        return "failed";
      }
      toast.error(err?.response?.data?.message || `Failed to create job for line ${itemId}`);
      return "failed";
    }
  };

  const createJobsForSelectedItems = async (
    selectedItemIds: number[],
    createdSoFar = 0
  ) => {
    if (!id || selectedItemIds.length === 0) return;
    const orderId = Number(id);

    // Validate production + delivery due dates (required to convert a line into a job)
    const missingDueDateItems = soItems.filter((it) => {
      if (!it.id || !selectedItemIds.includes(it.id)) return false;
      const hasProd = Boolean(resolveProductionDueDate(it, timelineDrafts));
      const hasDelivery = Boolean(resolveDeliveryDueDate(it, timelineDrafts));
      return !hasProd || !hasDelivery;
    });

    if (missingDueDateItems.length > 0) {
      const item = missingDueDateItems[0];
      const missingProd = !resolveProductionDueDate(item, timelineDrafts);
      const missingDelivery = !resolveDeliveryDueDate(item, timelineDrafts);
      const needed =
        missingProd && missingDelivery
          ? "Production due date and delivery due date are"
          : missingProd
            ? "Production due date is"
            : "Delivery due date is";
      toast.error(
        `${needed} required for "${item.itemTitle}" before creating its job. Please set them in Deliverable Timeline.`
      );
      return;
    }

    // Validate subcontractor assignment for subcontracted items
    const missingSubcontractorItems = soItems.filter((it) => {
      if (!it.id || !selectedItemIds.includes(it.id)) return false;
      const canvasLine = items.find((ci) => String(ci.key) === String(it.id));
      const isSubcon = Boolean(
        it.is_subcontracted ||
        String((it as any).pricing_mode || (it as any).pricingMode || "").toLowerCase() === "subcon" ||
        canvasLine?.is_subcontracted ||
        canvasLine?.pricingMode === "subcon"
      );
      const hasVendor = Boolean(
        it.vendor_id ||
        (it as any).vendorId ||
        (it as any).vendor?.id ||
        canvasLine?.vendor_id
      );
      return isSubcon && !hasVendor;
    });

    if (missingSubcontractorItems.length > 0) {
      toast.error(
        `Please select a vendor for "${missingSubcontractorItems[0].itemTitle || "subcontract item"}" before creating its job.`
      );
      return;
    }

    let created = createdSoFar;
    for (let index = 0; index < selectedItemIds.length; index++) {
      const itemId = selectedItemIds[index];
      const line = soItems.find((it) => it.id === itemId);
      const outcome = await attemptCreateJobForLine(orderId, itemId);
      if (outcome === "needs_materialize" && line?.id) {
        setBulkJobMaterialize({
          lineId: line.id,
          itemTitle: line.itemTitle,
          remainingIds: selectedItemIds.slice(index),
          createdSoFar: created,
        });
        return;
      }
      if (outcome === "created") created++;
    }
    await finishBulkJobCreate(orderId, created);
  };

  const refreshSalesOrderLinkage = async () => {
    if (!id) return;
    const o = await salesOrderService.getById(id);
    const linkedQuote = o.quotation || o.linked_quotations?.[0] || null;
    setQuotation(linkedQuote);
    setLinkedQuotations(o.linked_quotations || (o.quotation ? [o.quotation] : []));
    // Prefer listJobs (effective status for warehouse-reserved) over raw linked_jobs embed.
    try {
      const jobs = await salesOrderService.listJobs(id);
      setLinkedJobs(jobs?.length ? jobs : o.linked_jobs || []);
    } catch {
      setLinkedJobs(o.linked_jobs || []);
    }
    setLinkedPOs(o.linked_purchase_orders || []);
    setMarkupPct(
      resolveDefaultMarkupPct(
        (o as any).markup_percent,
        (linkedQuote as any)?.markup_percent
      )
    );
    applySalesOrderHeaderStatuses(o);
    if (o.items) {
      setSoItems(o.items);
      setApiSoItems(o.items);
      const prevByKey = new Map((itemsRef.current || []).map((it) => [it.key, it]));
      setItems(
        mapSoItemsToCanvasLines(o.items).map((it) => {
          const prev = prevByKey.get(it.key);
          if (!prev) return it;
          return {
            ...it,
            setupCost: prev.setupCost ?? it.setupCost,
            firstOffCost: prev.firstOffCost ?? it.firstOffCost,
            unitBomCost: prev.unitBomCost ?? it.unitBomCost,
            unitRuntimeCost: prev.unitRuntimeCost ?? it.unitRuntimeCost,
            bomComponents: prev.bomComponents ?? it.bomComponents,
            routingOperations: prev.routingOperations ?? it.routingOperations,
            hasBom: prev.hasBom ?? it.hasBom,
            hasRouting: prev.hasRouting ?? it.hasRouting,
          };
        })
      );
    }
    return o;
  };

  const handleContractReviewRefresh = useCallback(async () => {
    await loadContractReviewPolicy();
    try {
      await refreshSalesOrderLinkage();
    } catch {
      /* ignore */
    }
  }, [loadContractReviewPolicy]);

  const applyOrderAfterItemAdd = async (data: any) => {
    const order = data?.salesOrder;
    if (order?.items) {
      setSoItems(order.items);
      setApiSoItems(order.items);
      setItems(
        reconcileCanvasLineKeysWithSoItems(mapSoItemsToCanvasLines(order.items), order.items)
      );
    }
    try {
      await refreshSalesOrderLinkage();
    } catch {
      /* ignore */
    }
    const jobs = await salesOrderService.listJobs(Number(id));
    setLinkedJobs(jobs);

    const workflow = data?.workflow;
    const checks: Array<{ salesOrderItemId: number; stockStatus: string; quantityAvailable: number }> =
      data?.inventoryChecks || [];
    const shortage = checks.filter((c) => c.stockStatus !== "full");
    if (shortage.length) {
      toast.error(
        `${shortage.length} added item(s) need manufacturing or procurement (insufficient / no stock).`
      );
    }

    const canvasLines = mapSoItemsToCanvasLines(order?.items || soItems || []);
    await hydrateItemStock(canvasLines);
    const newIds = new Set<number>(workflow?.newlyAddedItemIds || []);
    let stockCandidates = canvasLines.filter(
      (it) =>
        newIds.has(Number(it.key)) &&
        it.itemId &&
        !isWarehouseStockExcludedLine(it) &&
        Number(it.available_stock || 0) > 0 &&
        !isLineItemReservedOrDecided(it) &&
        canOfferWarehouseStockForLine(it)
    );
    if (stockCandidates.length > 0) {
      pendingJobOfferRef.current = true;
      pendingJobOfferArgsRef.current = {
        orderId: Number(id),
        itemsSource: order?.items || soItems,
        options: {
          onlyItemIds: workflow?.newlyAddedItemIds,
          skipStockPrompt: true,
        },
      };
      setStockReservationLines(stockCandidates.map(toStockReservationLine));
      setShowStockModal(true);
      logSoStockModal("show_modal", {
        reason: "add_from_quotation",
        candidateCount: stockCandidates.length,
      });
    } else if (workflow?.needsJobCreation) {
      await offerJobCreation(Number(id), order?.items || soItems, {
        onlyItemIds: workflow?.newlyAddedItemIds,
      });
    }
  };

  const handleAddItemsFromQuotation = async () => {
    if (!id) return;
    if (addFromQuoteStep === "lookup") {
      const raw = addFromQuoteNumber.trim();
      if (!raw) {
        toast.error("Select a quotation from the list or enter a quotation number");
        return;
      }
      setAddingFromQuote(true);
      try {
        const all = allQuotationsList.length ? allQuotationsList : await quotationService.getAll();
        const needle = raw.toLowerCase().replace(/\s+/g, "");
        const match = all.find((q) => {
          const num = String(q.quotation_number || "").toLowerCase().replace(/\s+/g, "");
          const cust = String(q.customer_name || q.customerName || "").toLowerCase();
          return num === needle || num.includes(needle) || cust.includes(needle) || String(q.id) === raw;
        });
        if (!match?.id) {
          toast.error("Quotation not found");
          return;
        }
        await selectQuotationToFetchLines(match.id);
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Failed to load quotation");
      } finally {
        setAddingFromQuote(false);
      }
      return;
    }

    if (!addFromQuoteMatchId || addFromQuoteSelected.size === 0) {
      toast.error("Select at least one item to add");
      return;
    }
    setAddingFromQuote(true);
    try {
      const data = await salesOrderService.addItemsFromQuotation(
        id,
        addFromQuoteMatchId,
        Array.from(addFromQuoteSelected),
        mergeFromQuote
      );
      showSuccessToast(data?.message || "Items added from quotation");
      setShowAddFromQuoteModal(false);
      setAddFromQuoteNumber("");
      setAddFromQuoteStep("lookup");
      setAddFromQuoteMatchId(null);
      setAddFromQuoteLines([]);
      setAddFromQuoteSelected(new Set());
      await applyOrderAfterItemAdd(data);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to add items from quotation");
    } finally {
      setAddingFromQuote(false);
    }
  };

  type SaveOverrides = { shippedStatus?: string; quiet?: boolean; status?: string };

  const performActualSave = async (finalItems: QuotationLineItem[], overrides?: SaveOverrides) => {
    const quiet = Boolean(overrides?.quiet);
    if (quiet && isSavingRef.current) return;

    const effectiveShipped = overrides?.shippedStatus ?? shippedStatus;
    const itemsFingerprintAtSave = canvasLineItemsFingerprint(finalItems);
    const effectiveShipKey = normShipKey(effectiveShipped);
    if (
      !orderAlreadyFullyShipped &&
      (effectiveShipKey === "shipped" || effectiveShipKey === "fully_shipped") &&
      !shipReadiness.canShip
    ) {
      toast.error(
        shipReadiness.blockers[0] ||
        "Cannot mark as shipped until all jobs are completed and reserved."
      );
      return;
    }
    isSavingRef.current = true;
    setSaving(true);
    try {
      const saveConsumedIds = new Set<number>();
      const itemPayload = finalItems.map((it, idx) => {
        const lineId = resolveCanvasLineIdForSave(
          finalItems,
          authoritySoItems,
          idx,
          saveConsumedIds
        );
        const soLine =
          lineId != null
            ? authoritySoItems.find((s) => s.id === lineId)
            : undefined;
        const jobLocked = lineId != null && lockedItemKeys.has(String(lineId));
        const quantity = jobLocked && soLine ? Number(soLine.quantity) || 1 : it.quantity;
        let unitPrice = jobLocked && soLine ? round2(Number(soLine.price)) : Number(it.price) || 0;
        let lineTotal =
          jobLocked && soLine
            ? round2(Number(soLine.total) || unitPrice * quantity)
            : Number(it.total) || 0;
        if (
          !jobLocked &&
          useMaterialFormulaPricing &&
          (it.pricingMode === "calculator" || inferPricingMode(it) === "calculator")
        ) {
          const raw =
            lineHasCalculatorBreakdown(it)
              ? computeCalculatorLineTotal(quantity, calculatorBreakdownFromLine(it))
              : lineTotal > 0
                ? lineTotal
                : unitPrice * quantity;
          const aligned = alignLineTotalFromFullPrecision(raw, quantity);
          unitPrice = aligned.unitPrice;
          lineTotal = aligned.total;
        } else if (!jobLocked) {
          unitPrice = round2(unitPrice);
          lineTotal = round2(lineTotal);
        }
        const lineMarkup =
          jobLocked && soLine
            ? normalizeLineMarkupPct(soLine.markup_pct ?? soLine.markupPct)
            : normalizeLineMarkupPct(it.markup_pct) ?? (markupPct > 0 ? markupPct : null);
        const timelineFromDraft =
          lineId != null && timelineDrafts[lineId] ? timelineDrafts[lineId] : null;
        return {
          ...(lineId ? { id: lineId } : {}),
          itemTitle: it.item_title || (it as any).itemTitle || "Item",
          itemSubtitle: it.item_subtitle,
          notes: it.notes || null,
          itemId: it.itemId,
          price: unitPrice,
          quantity,
          total: lineTotal,
          is_subcontracted: it.pricingMode === "subcon" || Boolean(it.is_subcontracted),
          vendor_id: it.vendor_id,
          markup_pct: lineMarkup,
          free_issue: Boolean(it.free_issue),
          free_issue_eta: it.free_issue_eta ?? null,
          received_qty: it.received_qty ?? 0,
          grn_number: it.grn_number ?? null,
          fulfillmentMode: it.fulfillmentMode ?? null,
          reserve_qty: Math.min(Math.max(0, Number(it.reserve_qty ?? 0)), quantity || 1),
          free_issue_components: it.free_issue_components ?? null,
          quotation_item_id: (it as any).quotation_item_id ?? null,
          subcontract_document: it.subcontract_document || null,
          documents: parseLineDocuments(it.documents),
          temp_bom: null,
          price_tiers: null,
          pricing_mode: it.pricingMode === "subcon" || it.is_subcontracted ? "subcon" : it.pricingMode || null,
          lead_time: (it as any).lead_time || (it as any).leadTime || null,
          leadTime: (it as any).lead_time || (it as any).leadTime || null,
          ordered_date:
            timelineFromDraft?.ordered_date ||
            (it as any).ordered_date ||
            soLine?.ordered_date ||
            null,
          production_due_date:
            timelineFromDraft?.production_due_date ||
            (it as any).production_due_date ||
            soLine?.production_due_date ||
            null,
          ship_by_date:
            timelineFromDraft?.ship_by_date ||
            (it as any).ship_by_date ||
            soLine?.ship_by_date ||
            null,
          delivery_due_date:
            timelineFromDraft?.delivery_due_date ||
            (it as any).delivery_due_date ||
            soLine?.delivery_due_date ||
            null,
        };
      });

      const payload = {
        sales_order_number: salesOrderNumber.trim(),
        is_custom_number: userEditedSalesOrderNumberRef.current,
        is_blank_so: isBlankSo,
        customer_id: isBlankSo ? (customer?.id || undefined) : customer?.id,
        customer_name: isBlankSo ? (customerName.trim() || "Internal Sub-Assembly") : customerName,
        customer_phone: customerPhone,
        customer_email: customerEmail,
        customer_address: billingAddress,
        customer_contact: selectedPoc,
        payment_terms: isBlankSo ? "Internal" : paymentTerms,
        customer_notes: notes,
        customer_po: customerPo,
        status: toApiStatus(overrides?.status ?? status),
        priority: (priority || "Medium").toLowerCase(),
        // payment_status is system-derived (dispatch + Xero); omit from save payload
        shipped_status: isBlankSo ? "internal" : toApiShipped(effectiveShipped || "Not Shipped"),
        currency_code: currencyCode,
        customer_tier: customerTier || "Bronze",
        sales_person: salesPerson,
        subtotal: round2(fin.subtotalWithMarkup),
        include_tax: includeTax,
        tax_amount: round2(fin.tax),
        total_amount: round2(fin.finalTotal),
        shipping_cost: shippingCost,
        shipping_cost_mode: shippingCostMode,
        certifications_charge: certificationCharge,
        certifications_charge_mode: certificationCostMode,
        certifications_title: certificationTitle || null,
        discount: round2(discountAmount),
        discount_type: discountType,
        discount_value: discountEnabled ? discountValue : 0,
        attachments: JSON.stringify(files),
        items: itemPayload,
        quotation_id: quotation?.id || undefined,
        use_material_formula_pricing: useMaterialFormulaPricing,
      };

      if (isEdit && id) {
        const dirtyIds = [...dirtyTimelineIdsRef.current].filter(
          (itemId) => !lineTimelineLocked(itemId)
        );
        for (const itemId of dirtyIds) {
          const draft = timelineDrafts[itemId];
          if (!draft) continue;
          const timelineErrors = validateItemTimelineDates(draft);
          if (timelineErrors.length > 0) {
            toast.error(timelineErrors[0]);
            return;
          }
        }

        // Also validate any selected-item draft that may not be marked dirty yet
        if (
          selectedSoItemId &&
          timelineDrafts[selectedSoItemId] &&
          !lineTimelineLocked(selectedSoItemId)
        ) {
          const selectedErrors = validateItemTimelineDates(timelineDrafts[selectedSoItemId]);
          if (selectedErrors.length > 0) {
            toast.error(selectedErrors[0]);
            return;
          }
        }

        /* change50: kuch change nahi hua to quiet autosave na API call kare na toast dikhaye */
        const saveSig =
          JSON.stringify(payload) +
          "|" +
          JSON.stringify(dirtyIds.map((k) => [k, timelineDrafts[k] ?? null]));
        if (quiet && dirtyIds.length === 0 && lastSavedSigRef.current === saveSig) {
          clearDirtyState();
          return;
        }
        const { salesOrder: updated, workflow, tagNotices } = await salesOrderService.update(id, payload);
        lastSavedSigRef.current = saveSig;
        for (const notice of tagNotices || []) toast(notice, { icon: "🏷️", id: notice });
        void refreshScreenAccess("sales_order", Number(id));
        try {
          for (const itemId of dirtyIds) {
            const draft = timelineDrafts[itemId];
            if (!draft) continue;
            await persistItemTimeline(Number(id), itemId, draft);
          }
          dirtyTimelineIdsRef.current.clear();
        } catch (timelineErr: any) {
          toast.error(
            timelineErr?.response?.data?.message ||
            timelineErr?.message ||
            "Sales order saved, but deliverable timeline dates failed to save."
          );
          return;
        }
        setAutosaveFailed(false);
        soAutosaveRetryRef.current = 0;
        if (!quiet) showSuccessToast("Sales Order updated");
        else notifyAutosavedThrottled("Sales order saved automatically.", "so-form-autosave"); /* change51 */
        const savedStatusLabel = resolveStatusLabelFromApi(
          updated?.status ?? overrides?.status ?? status
        );
        setStatus(savedStatusLabel);
        setStatusAtLoad(savedStatusLabel);
        if (updated?.sales_order_number) {
          setSalesOrderNumberAtLoad(updated.sales_order_number);
        }
        if (updated?.shipped_status) {
          const loadedShipped = formatShippedLabel(updated.shipped_status);
          setShippedStatus(loadedShipped);
          setShippedStatusAtLoad(loadedShipped);
        }
        if (updated?.payment_status) {
          setPaymentStatus(formatSalesOrderPaymentStatus(updated.payment_status));
        }
        if (updated?.items) {
          // Trust the server list — do not re-attach unsaved client rows (that hid missing persist).
          const prevByKey = new Map((itemsRef.current || []).map((it) => [it.key, it]));
          const canvasRows = reconcileCanvasLineKeysWithSoItems(
            mapSoItemsToCanvasLines(updated.items).map((it) => {
              const prev = prevByKey.get(it.key);
              if (!prev) return it;
              return {
                ...it,
                setupCost: prev.setupCost ?? it.setupCost,
                firstOffCost: prev.firstOffCost ?? it.firstOffCost,
                unitBomCost: prev.unitBomCost ?? it.unitBomCost,
                unitRuntimeCost: prev.unitRuntimeCost ?? it.unitRuntimeCost,
                bomComponents: prev.bomComponents ?? it.bomComponents,
                routingOperations: prev.routingOperations ?? it.routingOperations,
                hasBom: prev.hasBom ?? it.hasBom,
                hasRouting: prev.hasRouting ?? it.hasRouting,
              };
            }),
            updated.items
          );
          setApiSoItems(updated.items);
          setSoItems(updated.items);
          setItems(canvasRows);
          if (updated.items.length < finalItems.length) {
            toast.error(
              `Saved ${updated.items.length} of ${finalItems.length} line items. Re-add any missing lines and save again.`
            );
          }
        } else {
          syncSoItemsFromCanvas(finalItems);
        }

        const orderNowCompleted = isSalesOrderStatusCompletedLike(
          updated?.status ?? savedStatusLabel
        );
        if (
          orderNowCompleted ||
          canvasLineItemsFingerprint(itemsRef.current) === itemsFingerprintAtSave
        ) {
          clearDirtyState();
        } else {
          markDirty();
        }

        const previousStatus = statusAtLoad || status;
        const savedStatus = overrides?.status ?? status;
        const movingToInProgress =
          !isInProgressStatus(previousStatus) && isInProgressStatus(savedStatus);
        // Quiet autosave must never open Create Jobs / stock-for-jobs — that belongs to
        // intentional saves (status → In Progress, add items, stock modal follow-up).
        const shouldRunProductionPipeline =
          !quiet && (movingToInProgress || Boolean(workflow?.needsJobCreation));

        if (shouldRunProductionPipeline || Boolean(!quiet && workflow?.needsInventoryCheck && workflow?.newlyAddedItemIds?.length)) {
          const refreshedItems = updated?.items ?? soItems;
          if (shouldRunProductionPipeline) {
            const jobs = await salesOrderService.listJobs(Number(id));
            setLinkedJobs(jobs);
          }

          const canvasLines = updated?.items
            ? mapSoItemsToCanvasLines(updated.items)
            : mapSoItemsToCanvasLines(refreshedItems);
          await hydrateItemStock(canvasLines);

          const newIds = new Set(workflow?.newlyAddedItemIds || []);
          let stockCandidates = canvasLines.filter(
            (it) =>
              it.itemId &&
              !isWarehouseStockExcludedLine(it) &&
              Number(it.available_stock || 0) > 0 &&
              !isLineItemReservedOrDecided(it) &&
              !salesOrderLineHasCompletedJob(it.key, linkedJobs)
          );
          if (newIds.size > 0) {
            const onlyNew = stockCandidates.filter((it) => newIds.has(Number(it.key)));
            if (onlyNew.length) stockCandidates = onlyNew;
          }

          const withStock = stockCandidates.filter(
            (it) => Number(it.available_stock || 0) > 0 && canOfferWarehouseStockForLine(it)
          );
          logSoStockModal("post_save_stock_scan", {
            salesOrderId: id,
            shouldRunProductionPipeline,
            candidateCount: withStock.length,
            lines: withStock.map((it) => ({
              key: it.key,
              available_stock: it.available_stock,
            })),
          });
          if (withStock.length > 0) {
            if (shouldRunProductionPipeline) {
              pendingJobOfferRef.current = true;
              pendingJobOfferArgsRef.current = {
                orderId: Number(id),
                itemsSource: refreshedItems,
                options:
                  workflow?.needsJobCreation && newIds.size > 0
                    ? { onlyItemIds: [...newIds], skipStockPrompt: true }
                    : { skipStockPrompt: true },
              };
            }
            setStockReservationLines(withStock.map(toStockReservationLine));
            setShowStockModal(true);
            logSoStockModal("show_modal", { reason: "post_save_pipeline" });
          } else if (shouldRunProductionPipeline) {
            await offerJobCreation(
              Number(id),
              refreshedItems,
              workflow?.needsJobCreation && newIds.size > 0
                ? { onlyItemIds: [...newIds] }
                : undefined
            );
          }
        }
      } else {
        const created = await salesOrderService.create(payload);
        clearDirtyState();
        showSuccessToast("Sales Order created");
        const newId = created?.id;
        if (newId && pendingComments.length > 0) {
          // change6: reply (draft index -> asli comment id), @mention ids, file upload, thumbs
          const draftIdToReal: Record<number, number> = {};
          for (let ci = 0; ci < pendingComments.length; ci++) {
            let trimmed = pendingComments[ci].trim();
            if (!trimmed) continue;
            try {
              const mentionMatch = /<span data-mention-ids="([\d,]*)"><\/span>/.exec(trimmed);
              const mentionIds = mentionMatch
                ? mentionMatch[1].split(",").map(Number).filter((n) => n > 0)
                : [];
              trimmed = trimmed.replace(/<span data-mention-ids="[\d,]*"><\/span>/g, "");
              trimmed = trimmed.replace(/data-reply-to="draft-(\d+)"/, (whole, n) =>
                draftIdToReal[Number(n)] ? `data-reply-to="${draftIdToReal[Number(n)]}"` : whole
              );
              let attachmentPath: string | undefined;
              const draftFile = pendingFiles[ci];
              if (draftFile) {
                try {
                  const fd = new FormData();
                  fd.append("sales_order_id", String(newId));
                  fd.append("file", draftFile);
                  const up = await api.post("/api/sales-order-comments/upload", fd);
                  if (up?.data?.ok && up.data.filePath) attachmentPath = up.data.filePath;
                } catch {
                  toast.error("Comment file upload failed");
                }
              }
              const addRes = await api.post("/api/sales-order-comments/add", {
                sales_order_id: Number(newId),
                comment: trimmed,
                ...(attachmentPath ? { attachment_path: attachmentPath } : {}),
                ...(mentionIds.length ? { mentioned_user_ids: mentionIds } : {}),
              });
              const newCommentId = addRes?.data?.comment?.id;
              if (newCommentId) draftIdToReal[ci] = Number(newCommentId);
              // pendingReactions (change1): draft ke thumbs ab asli comment par lagao
              const draftEmoji = pendingReactions[ci];
              if (newCommentId && draftEmoji) {
                await api.post("/api/internal-note-reactions/add", {
                  note_id: Number(newCommentId),
                  note_type: "sales_order",
                  emoji: draftEmoji,
                });
              }
            } catch {
              /* non-blocking */
            }
          }
          setPendingComments([]); setPendingReactions({}); setPendingFiles({});
        }
        if (newId) {
          navigate(`/sales-orders/edit/${newId}`, { replace: true });
        } else {
          navigate(`/sales-orders`);
        }
      }
    } catch (err: any) {
      console.warn("[SalesOrder] Save error:", err);
      if (overrides?.quiet) {
        if (soAutosaveRetryRef.current < 2) {
          soAutosaveRetryRef.current += 1;
          window.setTimeout(() => {
            void performActualSave(itemsRef.current, { quiet: true });
          }, 2000);
        } else {
          setAutosaveFailed(true);
        }
      } else {
        toast.error(err?.response?.data?.message || "Failed to save Sales Order");
      }
    } finally {
      setSaving(false);
      isSavingRef.current = false;
    }
  };

  const checkStockReservationsAndSave = async (
    itemsList: QuotationLineItem[],
    saveOverrides?: SaveOverrides
  ) => {
    const previousStatus = statusAtLoad || status;
    const saveStatus = saveOverrides?.status ?? status;
    const movingToInProgress =
      !isInProgressStatus(previousStatus) && isInProgressStatus(saveStatus);
    const targetInProgress = isInProgressStatus(saveStatus);

    logSoStockModal("check_save_entry", {
      salesOrderId: id,
      movingToInProgress,
      targetInProgress,
      isEdit,
      quiet: Boolean(saveOverrides?.quiet),
    });

    if (!isEdit) {
      await performActualSave(itemsList, saveOverrides);
      return;
    }

    const shouldRunStockPrompt =
      movingToInProgress || (targetInProgress && !saveOverrides?.quiet);

    if (shouldRunStockPrompt) {
      await processStockReservations(itemsList, saveOverrides, {
        afterSaveOfferJobs: movingToInProgress || Boolean(saveOverrides?.status),
      });
      return;
    }

    logSoStockModal("check_save_bypass_stock", {
      salesOrderId: id,
      reason: "not_in_progress_transition",
      targetInProgress,
    });
    await performActualSave(itemsList, saveOverrides);
  };

  const hydrateStockOnLines = async (
    itemsList: QuotationLineItem[],
    opts?: { forceRefresh?: boolean }
  ): Promise<QuotationLineItem[]> => {
    return Promise.all(
      itemsList.map(async (it) => {
        if (!it.itemId) return it;
        if (
          !opts?.forceRefresh &&
          it.available_stock != null &&
          Number(it.available_stock) > 0
        ) {
          logSoStockModal("hydrate_use_cached", {
            key: it.key,
            itemId: it.itemId,
            available_stock: it.available_stock,
          });
          return it;
        }
        try {
          const res = await api.get(
            `/api/inventory/check-availability?itemId=${it.itemId}&quantity=${it.quantity}`
          );
          if (res.data?.ok) {
            const available = Number(res.data.quantityAvailable || 0);
            logSoStockModal("hydrate_fetched", {
              key: it.key,
              itemId: it.itemId,
              quantityAvailable: available,
              quantityOnHand: Number(res.data.quantityOnHand || 0),
            });
            return {
              ...it,
              available_stock: available,
              quantityOnHand: Number(res.data.quantityOnHand || 0),
            };
          }
        } catch (err) {
          logSoStockModal("hydrate_fetch_failed", { key: it.key, itemId: it.itemId });
        }
        return it;
      })
    );
  };

  const processStockReservations = async (
    itemsList: QuotationLineItem[],
    saveOverrides?: SaveOverrides,
    ctx?: { afterSaveOfferJobs?: boolean }
  ) => {
    const hydrated = await hydrateStockOnLines(itemsList, { forceRefresh: true });
    setItems(hydrated);
    const unhandledCandidates = hydrated.filter(
      (it) =>
        it.itemId &&
        !isWarehouseStockExcludedLine(it) &&
        Number(it.available_stock || 0) > 0 &&
        !isLineItemReservedOrDecided(it) &&
        canOfferWarehouseStockForLine(it)
    );

    const warehouseExcluded = hydrated.filter(
      (it) =>
        it.itemId &&
        isWarehouseStockExcludedLine(it) &&
        !salesOrderLineHasCompletedJob(it.key, linkedJobs)
    );
    const subconCandidates = unhandledCandidates.filter((it) => isCanvasLineSubcontracted(it));
    logSoStockModal("process_stock_scan", {
      salesOrderId: id,
      hydratedCount: hydrated.length,
      candidateCount: unhandledCandidates.length,
      subconCandidateCount: subconCandidates.length,
      warehouseExcludedCount: warehouseExcluded.length,
      warehouseExcluded: warehouseExcluded.map((it) => ({
        key: it.key,
        itemId: it.itemId,
        reason: "free_issue",
      })),
      lines: unhandledCandidates.map((it) => ({
        key: it.key,
        itemId: it.itemId,
        available_stock: it.available_stock,
        fulfillmentMode: it.fulfillmentMode,
        reserve_qty: it.reserve_qty,
        subcontracted: isCanvasLineSubcontracted(it),
      })),
    });
    console.log(
      `[SoStockModal:terminal] salesOrderId=${id} candidates=${unhandledCandidates.length} subcon=${subconCandidates.length} freeIssueExcluded=${warehouseExcluded.length}`
    );

    if (unhandledCandidates.length > 0) {
      pendingJobOfferRef.current = Boolean(ctx?.afterSaveOfferJobs);
      if (pendingJobOfferRef.current && id) {
        pendingJobOfferArgsRef.current = {
          orderId: Number(id),
          itemsSource: undefined,
          options: { skipStockPrompt: true },
        };
      }
      setStockReservationLines(unhandledCandidates.map(toStockReservationLine));
      setShowStockModal(true);
      logSoStockModal("show_modal", { reason: "unhandled_candidates" });
      return;
    }

    logSoStockModal("process_stock_no_modal", {
      salesOrderId: id,
      afterSaveOfferJobs: Boolean(ctx?.afterSaveOfferJobs),
      note:
        warehouseExcluded.length > 0
          ? "free_issue lines skip warehouse; use Create Jobs after save"
          : undefined,
    });
    await performActualSave(hydrated, saveOverrides);
  };

  useEffect(() => {
    if (extensionOpen) return;
    if (!isEdit || !id || !isDirty || initialLoading || isOrderReadOnly) return;
    // Moving into In Progress is only saved by the explicit flow (stock prompt Reserve / Skip,
    // or no-stock save). Autosave must not persist it behind an open or dismissed prompt.
    if (showStockModal) return;
    if (isInProgressStatus(status) && !isInProgressStatus(statusAtLoad || "")) return;
    if (!isBlankSo && !customer) return;
    if (saving || isSavingRef.current) return;
    const timer = window.setTimeout(() => {
      void performActualSave(itemsRef.current, { quiet: true });
    }, 1200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- driven by dirtyEpoch; save latest items from this render
  }, [dirtyEpoch, isDirty, isEdit, id, initialLoading, isOrderReadOnly, saving, extensionOpen, showStockModal]);

  const handleSave = async (
    statusOverride?: string,
    options?: { force?: boolean }
  ) => {
    const activeStatus = statusOverride ?? status;
    const statusDirty =
      statusAtLoad != null && activeStatus.trim() !== String(statusAtLoad).trim();
    const dirtyNow = !isEdit || isDirty || soNumberNeedsSave || statusDirty;
    if (isEdit && !options?.force && !dirtyNow) {
      return;
    }
    if (isOrderReadOnly && isEdit && id) {
      if (!canSaveSalesOrderNumberOnly) {
        return;
      }
      cancelSoNumberAutosaveDebounce();
      await saveSalesOrderNumberOnly();
      return;
    }
    if (!validate()) return;
    if (!isBlankSo && !customer) {
      toast.error("Select a customer.");
      return;
    }
    const previousStatus = statusAtLoad || status;
    const movingToInProgress =
      !isInProgressStatus(previousStatus) && isInProgressStatus(activeStatus);
    const prevKey = String(previousStatus || "").toLowerCase().replace(/[\s_]+/g, "");
    const nextKey = String(activeStatus || "").toLowerCase().replace(/[\s_]+/g, "");
    const prevInProgress = prevKey === "inprogress" || prevKey === "active" || prevKey === "processing";
    const prevCompleted = prevKey === "completed" || prevKey === "deliver" || prevKey === "delivered";
    const nextCompleted = nextKey === "completed" || nextKey === "deliver" || nextKey === "delivered";
    const prevCancelled = prevKey === "cancelled" || prevKey === "canceled";
    const nextCancelled = nextKey === "cancelled" || nextKey === "canceled";

    if (prevInProgress && nextCancelled) {
      toast.error("An In Progress sales order cannot be changed to Cancelled.");
      return;
    }
    if (prevCompleted && nextCancelled) {
      toast.error("A Completed sales order cannot be changed to Cancelled.");
      return;
    }
    if (prevCancelled && nextCompleted) {
      toast.error("A Cancelled sales order cannot be changed to Completed.");
      return;
    }
    if (prevCancelled && prevInProgress) {
      toast.error("A Cancelled sales order cannot be changed to In Progress.");
      return;
    }

    if (movingToInProgress && isEdit && id) {
      const dirtyBeforeValidate = [...dirtyTimelineIdsRef.current].filter(
        (itemId) => !lineTimelineLocked(itemId)
      );
      for (const itemId of dirtyBeforeValidate) {
        const draft = timelineDrafts[itemId];
        if (!draft) continue;
        const errors = validateItemTimelineDates(draft);
        if (errors.length > 0) {
          toast.error(errors[0]);
          return;
        }
        try {
          await persistItemTimeline(Number(id), itemId, draft);
          dirtyTimelineIdsRef.current.delete(itemId);
        } catch (err: any) {
          toast.error(err?.response?.data?.message || err?.message || "Invalid deliverable timeline dates.");
          return;
        }
      }
      const missingTimelines = await validateItemTimelines(Number(id), items);
      if (missingTimelines.length > 0) {
        toast.error(
          `Delivery due date is required for every line item before moving to In Progress. Missing: ${missingTimelines.slice(0, 3).join(", ")}${missingTimelines.length > 3 ? "…" : ""}`
        );
        return;
      }
    }

    if (!prevCompleted && nextCompleted && isEdit && id) {
      try {
        const jobs = await salesOrderService.listJobs(Number(id));
        const productionish = jobs.filter(
          (j: any) =>
            !j.job_type ||
            String(j.job_type).toLowerCase() === "production" ||
            String(j.job_type).toLowerCase() === "scheduling"
        );
        if (items.length > 0 && productionish.length === 0) {
          toast.error(
            "Cannot mark as Completed — no jobs have been created for this sales order’s items yet."
          );
          return;
        }
        const incomplete = productionish.filter(
          (j: any) => String(j.status || "").toLowerCase() !== "completed"
        );
        if (incomplete.length > 0) {
          toast.error(
            `Cannot mark as Completed — ${incomplete.length} job(s) are still incomplete.`
          );
          return;
        }
        const shipKey = String(shippedStatus || "")
          .toLowerCase()
          .replace(/\s+/g, "_");
        const fullyShipped =
          shipKey === "shipped" || shipKey === "fully_shipped" || shipKey === "full_shipped";
        if (!fullyShipped) {
          toast.error(
            "Cannot mark as Completed until every line has been dispatched. Shipping status must be Fully Shipped — use Create dispatch note for remaining quantities."
          );
          return;
        }
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Failed to validate jobs before completion.");
        return;
      }
    }

    let saveOverrides: SaveOverrides | undefined;
    if (!prevCompleted && nextCompleted && isEdit && id && shipReadiness.canShip) {
      setShowShipQuantitiesModal(true);
      return;
    }

    await checkStockReservationsAndSave(items, {
      ...saveOverrides,
      status: activeStatus,
    });
  };

  // Issue 126: the server moves the order to In Progress when its first job is created. Job
  // creation paths (jobs panel, Set up job…) don't all refresh the header, so pull the status
  // as soon as a live job shows up — otherwise a later autosave would send the stale Pending back.
  useEffect(() => {
    if (!isEdit || !id) return;
    const hasLiveJob = (linkedJobs || []).some(
      (j: any) => !["cancelled", "canceled"].includes(String(j?.status || "").toLowerCase())
    );
    if (!hasLiveJob) return;
    const cur = toApiStatus(statusAtLoad || status);
    if (cur !== "pending" && cur !== "draft") return;
    let cancelled = false;
    salesOrderService
      .getById(id)
      .then((o: any) => {
        if (cancelled || !o?.status || !isInProgressStatus(String(o.status))) return;
        const next = resolveStatusLabelFromApi(o.status);
        setStatus(next);
        setStatusAtLoad(next);
      })
      .catch(() => {
        /* ignore */
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedJobs, isEdit, id]);

  // handleStatusChange is memoised; always call the latest handleSave so it sees loaded lines
  // (a stale closure saved items=[] and deleted every SO line on Pending → In Progress).
  const handleSaveRef = useRef(handleSave);
  handleSaveRef.current = handleSave;

  const handleStatusChange = useCallback(
    (next: string) => {
      const previousLoaded = statusAtLoad || status;
      if (
        isInProgressStatus(next) &&
        !isInProgressStatus(previousLoaded) &&
        !deliverableTimelinesReadyForInProgress
      ) {
        toast.error(
          "Set delivery due date on every line item in Deliverable Timeline before moving to In Progress."
        );
        return;
      }
      setStatus(next);
      markDirty();
      const movingToInProgress =
        isEdit &&
        Boolean(id) &&
        !isInProgressStatus(previousLoaded) &&
        isInProgressStatus(next);
      if (movingToInProgress) {
        window.setTimeout(() => {
          void handleSaveRef.current(next, { force: true });
        }, 0);
      }
    },
    [id, isEdit, status, statusAtLoad, deliverableTimelinesReadyForInProgress]
  );

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSave(undefined, { force: !isEdit });
  };

  const performUnlinkQuotation = async (quotationId: number) => {
    try {
      const res = await quotationService.unlinkSalesOrder(quotationId);
      showSuccessToast(res?.message || "Quotation unlinked");
      await refreshSalesOrderLinkage();
      markDirty();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to unlink quotation");
    }
  };

  const handleSoItemsChange = (next: QuotationLineItem[], opts?: { silent?: boolean }) => {
    // Always uniquify keys first so two Sofas never share one sales_order_items id.
    let normalized = ensureUniqueCanvasLineKeys(next);
    if (isEdit && authoritySoItems.length && normalized.length === authoritySoItems.length) {
      normalized = reconcileCanvasLineKeysWithSoItems(normalized, authoritySoItems);
    }
    const removed = items.filter((old) => !normalized.some((n) => n.key === old.key));
    const jobBlocked = removed.filter((r) => lockedItemKeys.has(String(r.key)));
    if (jobBlocked.length > 0) {
      const title = jobBlocked[0].item_title || "This line";
      toast.error(`${title}: cannot remove — a job has already been created for this item.`);
      return;
    }
    const blocked = removed.filter((r) => (r as any).quotation_item_id != null);
    if (blocked.length === 0) {
      setItems(normalized);
      if (!opts?.silent) {
        syncSoItemsFromCanvas(normalized);
        markDirty();
      }
      return;
    }

    const qiId = Number((blocked[0] as any).quotation_item_id);
    const owner = linkedQuotations.find((q) =>
      (q.items || []).some((it) => Number(it.id) === qiId)
    );
    const qLabel = owner?.quotation_number || (owner ? `QT-${owner.id}` : "its quotation");

    showConfirmModal({
      title: "Item linked to quotation",
      message: `"${blocked[0].item_title}" is connected to ${qLabel}. You cannot remove it directly. Unlink ${qLabel} from this sales order to remove all items transferred from that quotation.`,
      confirmText: "Unlink quotation",
      cancelText: "Keep item",
      type: "warning",
      onConfirm: () => {
        if (owner?.id) void performUnlinkQuotation(owner.id);
        else toast.error("Could not find the linked quotation for this item.");
      },
    });
  };

  const soSectionResetKey = id || "new";
  const applySoLineManualPromotion = useCallback((lineId: number, catalogItemId: number) => {
    const lineKey = String(lineId);
    const patchRow = <T extends SalesOrderItemDto>(row: T): T =>
      Number(row.id) === Number(lineId)
        ? ({
          ...row,
          itemId: catalogItemId,
          // change50: ticket101 - temporary line ko manual mat banao
          pricing_mode:
            String((row as any).pricing_mode || (row as any).pricingMode || "").toLowerCase() === "temporary"
              ? "calculator"
              : "manual",
          pricingMode:
            String((row as any).pricing_mode || (row as any).pricingMode || "").toLowerCase() === "temporary"
              ? "calculator"
              : "manual",
        } as T)
        : row;
    setSoItems((prev) => prev.map(patchRow));
    setApiSoItems((prev) => prev.map(patchRow));
    setItems((prev) =>
      prev.map((line) => {
        if (String(line.key) !== lineKey) return line;
        const itemMeta =
          line.item && typeof line.item === "object"
            ? {
              ...line.item,
              status: "Active" as const,
              item_type: (line.item as { item_type?: string }).item_type || "Make Sell",
            }
            : { status: "Active" as const, item_type: "Make Sell" };
        // change50: ticket101
        const wasTemporary =
          String((line as any).pricingMode || "").toLowerCase() === "temporary" ||
          (line as any).isTemporary === true;
        return {
          ...line,
          itemId: catalogItemId,
          pricingMode: wasTemporary ? "calculator" : "manual",
          isManual: !wasTemporary,
          isTemporary: false,
          temporary_item_id: undefined,
          hasBom: undefined,
          hasRouting: undefined,
          item: itemMeta,
        };
      })
    );
    void (async () => {
      try {
        const cost = await quotationService.getItemCost(catalogItemId, 1, {
          useMaterialFormulaPricing,
        });
        setItems((prev) =>
          prev.map((line) => {
            if (String(line.key) !== lineKey) return line;
            return {
              ...line,
              hasBom: cost.hasBom,
              hasRouting: cost.hasRouting,
            };
          })
        );
      } catch {
        /* item may not have BOM/routing yet */
      }
    })();
  }, [useMaterialFormulaPricing]);

  const focusLineSupportingDocument = useCallback(
    (soItem: SalesOrderItemDto, kind: SalesOrderJobDocumentLineKind) => {
      const lineIndex =
        soItem.id != null
          ? soItems.findIndex((row) => Number(row.id) === Number(soItem.id))
          : -1;
      const canvasLine = lineIndex >= 0 ? items[lineIndex] : null;
      if (canvasLine && lineIndex >= 0) {
        selectItemLineForSidebar(canvasLine, lineIndex);
      }
      setLineAttachmentsRequiredKey(canvasLine ? String(canvasLine.key) : String(soItem.id ?? ""));
      setLineAttachmentsRequiredKind(kind);
      window.setTimeout(() => {
        document
          .getElementById("so-line-file-attachments")
          ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 80);
    },
    [items, soItems, selectItemLineForSidebar]
  );

  const uploadSelectedSoLineDocument = useCallback(
    async (fileList: FileList | File[]) => {
      // change52: so-attachments
      if (selectedInspectorLine == null) {
        toast.error("Select a line item before uploading.");
        return;
      }
      const files = Array.from(fileList);
      if (!files.length) return;
      setLineDocUploading(true);
      try {
        let workItems = items;
        for (const file of files) {
          const workLine = workItems.find((it) => it.key === selectedInspectorLine.key) || selectedInspectorLine;
          if (documentAlreadyAttached(parseLineDocuments(workLine.documents), file.name)) {
            toast.error(`"${file.name}" is already attached.`);
            continue;
          }
          if (!id || selectedSoItemId == null) {
            // Order / line abhi saved nahi: file upload karo, line ke documents mein rakho, Save par persist hoga.
            const form = new FormData();
            form.append("entityType", "sales_order");
            form.append("file", file);
            const up = await api.post("/api/uploads", form, {
              headers: { "Content-Type": "multipart/form-data" },
            });
            const upPath = up.data?.filePath || up.data?.path;
            if (!upPath) throw new Error("Upload failed");
            const lineKey = selectedInspectorLine.key;
            workItems = workItems.map((it) =>
              it.key === lineKey
                ? {
                    ...it,
                    ...applyLineDocumentFiles(it, [
                      ...parseLineDocuments(it.documents),
                      { name: file.name, path: upPath },
                    ]),
                  }
                : it
            );
            handleSoItemsChange(workItems);
            continue;
          }
          const res = await salesOrderService.uploadItemSupportingDocument(
            id,
            selectedSoItemId,
            file
          );
          const path = res.attachment?.filePath;
          if (!path) throw new Error("Upload failed");
          const key = selectedInspectorLine.key;
          const next = workItems.map((it) => {
            if (it.key !== key) return it;
            const documents = [
              ...parseLineDocuments(it.documents),
              { name: file.name, path },
            ];
            return { ...it, documents, subcontract_document: path };
          });
          workItems = next;
          // so-attach-fix: yahan server refresh nahi karna, woh nayi file ko list se mita deta tha
          handleSoItemsChange(next);
          toast.success(`Attached "${file.name}". You can set up the job again.`);
          setLineAttachmentsRequiredKey(null);
          setLineAttachmentsRequiredKind(null);
        }
      } catch (err: unknown) {
        const msg =
          err &&
          typeof err === "object" &&
          "response" in err &&
          (err as { response?: { data?: { message?: string } } }).response?.data?.message;
        toast.error(
          (typeof msg === "string" && msg) || (err instanceof Error ? err.message : "Upload failed.")
        );
      } finally {
        setLineDocUploading(false);
      }
    },
    [
      id,
      selectedSoItemId,
      selectedInspectorLine,
      items,
      handleSoItemsChange,
      refreshSalesOrderLinkage,
    ]
  );

  const openLineEditorDrawer = useCallback((item: QuotationLineItem) => {
    const lineIndex = items.findIndex((it) => it.key === item.key);
    if (lineIndex >= 0) {
      selectItemLineForSidebar(item, lineIndex);
    }
    setEditingItem(item);
    let itemMode: DrawerItemMode = "catalog";
    if (item.is_subcontracted || item.pricingMode === "subcon") {
      itemMode = "subcontract";
    } else if (
      String(item.item?.status || "").trim() !== "Active" &&
      ((item as any).isTemporary ||
        (item as any).temporary_item_id ||
        (item as any).pricingMode === "temporary" ||
        item.item?.status === "Draft")
    ) {
      itemMode = "temporary";
    } else if (item.pricingMode === "manual" || (item as any).isManual) {
      itemMode = "manual";
    }
    setCreateDrawerMode(itemMode);
    setShowRightItemCard(true);
  }, [items, selectItemLineForSidebar]);

  const selectedLineTimelinePanel =
    isEdit && id && selectedLineIndex != null ? (
      <section
        className="q-insp-section q-insp-section--border q-insp-section--deliverables"
        id="sosec-timeline"
        data-tutorial="sosec-timeline"
      >
        <h4 className="q-insp-section__title">Deliverables Timeline</h4>
        <fieldset disabled={isOrderReadOnly} className="min-w-0 border-0 p-0 m-0">
          <SalesOrderItemTimelinePanel
            key={selectedSoItemId ?? `pending-${selectedLineIndex ?? "none"}`}
            orderId={Number(id)}
            itemId={selectedSoItemId}
            itemTitle={selectedItemTitle}
            pendingSave={selectedLineNeedsSave}
            readOnly={
              selectedLineCrBlocksShipment(selectedLineCrGate) ||
              salesOrderLineHasCompletedJob(selectedSoItemId, linkedJobs)
            }
            readOnlyCrGate={selectedLineCrGate}
            readOnlyNotice={
              salesOrderLineHasCompletedJob(selectedSoItemId, linkedJobs) &&
                !selectedLineCrBlocksShipment(selectedLineCrGate)
                ? "This line's job is completed, so the timeline can no longer be edited."
                : null
            }
            isReservedFromStock={
              (() => {
                const activeLine = selectedCanvasLine;
                if (!activeLine) return false;
                if (isCanvasLineSubcontracted(activeLine)) return false;
                if (selectedSoItemId != null) {
                  const job = linkedJobs.find(
                    (j: any) => String(j.itemId ?? j.item?.id) === String(selectedSoItemId)
                  );
                  if (job && (job.is_fully_subcontracted || job.sourceType === "subcontract_full")) {
                    return false;
                  }
                }
                const fullyStock =
                  activeLine.fulfillmentMode === "STOCK_RESERVED" ||
                  Number(activeLine.reserve_qty || 0) >= activeLine.quantity;
                if (!fullyStock) return false;
                if (selectedSoItemId != null && lockedItemKeys.has(String(selectedSoItemId))) {
                  return false;
                }
                return true;
              })()
            }
            embedded
            draftOverride={
              selectedSoItemId && !salesOrderLineHasCompletedJob(selectedSoItemId, linkedJobs)
                ? timelineDrafts[selectedSoItemId] ?? null
                : null
            }
            onSaved={() => {
              setJobsRefreshKey((k) => k + 1);
            }}
            onDraftChange={(itemId, timeline, dirty) => {
              if (lineTimelineLocked(itemId)) return;
              setTimelineDrafts((prev) => ({ ...prev, [itemId]: timeline }));
              if (dirty) {
                dirtyTimelineIdsRef.current.add(itemId);
                markDirty();
              }
              const lineIdx = selectedLineIndexRef.current;
              setSoItems((prev) =>
                prev.map((it) =>
                  it.id === itemId
                    ? {
                      ...it,
                      production_due_date: timeline.production_due_date || null,
                      delivery_due_date: timeline.delivery_due_date || null,
                      ship_by_date: timeline.ship_by_date || null,
                      ordered_date: timeline.ordered_date || null,
                    }
                    : it
                )
              );
              if (lineIdx != null && lineIdx >= 0) {
                setItems((prev) =>
                  prev.map((it, i) =>
                    i === lineIdx
                      ? {
                        ...it,
                        production_due_date: timeline.production_due_date || null,
                        delivery_due_date: timeline.delivery_due_date || null,
                        ship_by_date: timeline.ship_by_date || null,
                        ordered_date: timeline.ordered_date || null,
                      }
                      : it
                  )
                );
              }
            }}
          />
        </fieldset>
      </section>
    ) : null;

  if (initialLoading) {
    return (
      <DashboardLayout hideHeader>
        <QuotationFormSkeleton label="Loading sales order" />
      </DashboardLayout>
    );
  }

  return (
    <TagGateProvider entityType="sales_order" entityId={isEdit && id ? Number(id) : null} mapTarget={mapSoTarget}>
    <DashboardLayout hideHeader>
      <TutorialChoicePopup stepCount={stepCount} entityLabel="creating a sales order" />
      <UnsavedChangesGuard
        isDirty={hasUnsavedChanges || soNumberAutosavePendingWrite}
        isDirtyRef={isDirtyRef}
      />
      <form
        id="sales-order-form"
        onSubmit={handleFormSubmit}
        onChangeCapture={(e) => {
          if (!e.nativeEvent.isTrusted) return;
          if (initialLoading || !allowDirtyRef.current) return;
          markDirty();
        }}
        onDragOver={preventFormFileDrop}
        onDrop={preventFormFileDrop}
      >
        <div id="quotation-form" className="w-full px-3 sm:px-6 pb-4 sm:pb-5 max-w-full overflow-x-clip">
          {/* Quotation-style SO: linkage activity bar hidden until we need it again (was Quotations | Jobs | PO). */}
          {/* {isEdit && id ? <div className="mb-4 min-w-0 max-w-full">{renderLinkageBar()}</div> : null} */}

          <QuotationHeaderTabs
            formId="sales-order-form"
            quotationNumber={salesOrderNumber}
            isEdit={Boolean(isEdit)}
            activeTab={activeTab === "history" ? "details" : activeTab}
            onTabChange={handleSalesOrderTabChange}
            editSubtitle={
              isEdit ? (
                <span>
                  Editing Sales · {salesOrderNumber || (id ? `SO-${id}` : "")}
                </span>
              ) : undefined
            }
            saveState={
              initialLoading
                ? "saved"
                : autosaveFailed || soNumberAutosaveState === "error"
                  ? "error"
                  : formAutosaveInFlight
                    ? "saving"
                    : hasUnsavedChanges || soNumberAutosaveState === "pending"
                      ? "pending"
                      : "saved"
            }
            createActionLabel="Create Sales Order"
            createTitle={isEdit ? undefined : "Create Sales Order"}
            createSubtitle="Fill in details to create a new sales order"
            saving={saving || soNumberAutosaveSaving}
            disabled={isOrderReadOnly}
          />

          {isEdit && id && Number(quotation?.id) > 0 && !embedMode ? (
            <div className="flex justify-end -mt-3 mb-4">
              <button
                type="button"
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-[#8B0000] hover:bg-[#730000] cursor-pointer"
                onClick={() => {
                  void (async () => {
                    if (hasUnsavedChanges) {
                      await handleSave();
                      if (isDirtyRef.current) return;
                    }
                    setExtensionOpen(true);
                  })();
                }}
              >
                Extension
              </button>
            </div>
          ) : null}

          {activeTab === "email" && isEdit && id && !isBlankSo ? (
            <SalesOrderEmailScreen
              salesOrderId={Number(id)}
              data={buildDocData()}
              files={files}
              onBack={() => {
                setActiveTab("details");
                navigate(`/sales-orders/edit/${id}`, { replace: true });
              }}
            />
          ) : null}

          {activeTab === "preview" && isEdit && id ? (
            <SalesOrderPreviewScreen
              salesOrderId={Number(id)}
              salesOrderNumber={salesOrderNumber}
              onConfigureDispatchDownload={(dnId) => openDespatchNote(dnId)}
              onBack={() => {
                setActiveTab("details");
                navigate(`/sales-orders/edit/${id}`, { replace: true });
              }}
            />
          ) : null}

          {activeTab === "details" || activeTab === "history" ? (
            <>
              {contractReviewBlocksEdit && crPolicy?.lockReason ? (
                <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 flex items-start gap-2">
                  <AlertCircle className="w-5 h-5 shrink-0 text-amber-700 mt-0.5" />
                  <div>
                    <p className="font-semibold m-0">Sales order is read-only</p>
                    <p className="m-0 mt-1 text-amber-900/90">{crPolicy.lockReason}</p>
                  </div>
                </div>
              ) : null}
              {quotation?.id && crPolicy?.applies && crPolicy.soEditable && crPolicy.lockReason ? (
                <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800">
                  {crPolicy.lockReason}
                </div>
              ) : null}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start w-full max-w-full">
                <div ref={soMainColumnRef} className="q-left-col min-w-0 space-y-6" id="sosec-info" data-tutorial="sosec-info">
                  {!isBlankSo ? (
                    <div id="q-missing-anchor-details" className="scroll-mt-24">
                      <TagGate sectionKey="sales_order_information" label="Details">
                      <QuotationDetailsCard
                        customer={customer}
                        customerName={customerName}
                        customerPhone={customerPhone}
                        customerEmail={customerEmail}
                        currencyCode={currencyCode}
                        paymentTerms={paymentTerms}
                        status={status}
                        salesOwner={salesPerson}
                        priority={priority}
                        pointOfContact={selectedPoc}
                        pocList={pocList}
                        isEdit={Boolean(isEdit)}
                        readOnly={isOrderReadOnly}
                        fieldErrors={errors}
                        statusOptions={quotationStatusOptions}
                        onCustomerSelect={(c) => void selectCustomer(c)}
                        onCustomerClear={isEdit ? undefined : clearCustomerForNewSo}
                        onPhoneChange={(val) => {
                          setCustomerPhone(val);
                          markDirty();
                        }}
                        onEmailChange={(val) => {
                          setCustomerEmail(val);
                          markDirty();
                        }}
                        onCurrencyChange={(val) => {
                          setCurrencyCode(val);
                          markDirty();
                        }}
                        onPaymentTermsChange={(val) => {
                          setPaymentTerms(val);
                          markDirty();
                        }}
                        onStatusChange={handleStatusChange}
                        onSalesOwnerChange={(val) => {
                          setSalesPerson(val);
                          markDirty();
                        }}
                        onPriorityChange={(val) => {
                          setPriority(val);
                          markDirty();
                        }}
                        onPointOfContactChange={(val) => {
                          onPocChange(val);
                          markDirty();
                        }}
                        detailsVariant="sales_order"
                        paymentStatus={paymentStatus}
                        paymentStatusOptions={paymentStatusSelectOptions}
                        shippedStatus={shippedStatus}
                        shippedStatusOptions={shippedStatusSelectOptions}
                        shippedLocked={shippedLocked}
                        customerPo={customerPo}
                        onCustomerPoChange={(val) => {
                          setCustomerPo(val);
                          markDirty();
                        }}
                        onShippedStatusChange={handleShippedStatusChange}
                      />
                      </TagGate>
                    </div>
                  ) : null}

                  <SalesOrderSummaryCard
                    jobsSlot={
                      <>
                        <TagGate sectionKey="sales_order_jobs" label="Jobs">
                        {showStockModal && stockReservationLines.length > 0 ? (
                          <SalesOrderWarehouseStockPanel
                            lines={stockReservationLines}
                            stockAllocationErrors={stockAllocationErrors}
                            reservingStock={reservingStock}
                            remainingStockForLine={remainingStockForLine}
                            onLineReserveChange={(key, reserveQty) => {
                              setStockReservationLines((prev) =>
                                prev.map((l) => (l.key === key ? { ...l, reserveQty } : l))
                              );
                            }}
                            onConfirm={() => void handleConfirmReservations()}
                            onSkip={() => void handleSkipReservations()}
                            onDismiss={() => {
                              // Closing without Reserve / Skip = nothing decided: undo the unsaved
                              // move to In Progress (issue 126) and drop the pending job offer.
                              setShowStockModal(false);
                              pendingJobOfferRef.current = false;
                              pendingJobOfferArgsRef.current = null;
                              if (
                                statusAtLoad &&
                                isInProgressStatus(status) &&
                                !isInProgressStatus(statusAtLoad)
                              ) {
                                setStatus(statusAtLoad);
                              }
                            }}
                          />
                        ) : null}
                        {bulkJobMaterialize && id ? (
                          <SalesOrderMaterializeLinePanel
                            orderId={Number(id)}
                            lineId={bulkJobMaterialize.lineId}
                            itemTitle={bulkJobMaterialize.itemTitle}
                            onDismiss={() => setBulkJobMaterialize(null)}
                            onMaterialized={async (result) => {
                              const { remainingIds, createdSoFar, lineId } = bulkJobMaterialize;
                              setBulkJobMaterialize(null);
                              applySoLineManualPromotion(lineId, result.itemId);
                              try {
                                await refreshSalesOrderLinkage();
                              } catch {
                                /* ignore */
                              }
                              await createJobsForSelectedItems(remainingIds.slice(1), createdSoFar);
                            }}
                            onKeptTemporary={async () => {
                              const { remainingIds, createdSoFar } = bulkJobMaterialize;
                              const orderId = Number(id);
                              const firstId = remainingIds[0];
                              setBulkJobMaterialize(null);
                              try {
                                await refreshSalesOrderLinkage();
                              } catch {
                                /* ignore */
                              }
                              let created = createdSoFar;
                              const outcome = await attemptCreateJobForLine(orderId, firstId);
                              if (outcome === "created") created++;
                              await createJobsForSelectedItems(remainingIds.slice(1), created);
                            }}
                          />
                        ) : null}
                        {showJobsSelection && jobSelectionItems.length > 0 ? (
                          <CreateJobsSelectionModal
                            embedded
                            items={jobSelectionItems}
                            onClose={() => {
                              setShowJobsSelection(false);
                              setJobSelectionItems([]);
                            }}
                            onSkip={() => {
                              setShowJobsSelection(false);
                              setJobSelectionItems([]);
                            }}
                            onConfirm={(selectedIds) => {
                              void createJobsForSelectedItems(selectedIds);
                            }}
                          />
                        ) : null}
                        <SalesOrderJobsPanel
                          key={`sosec-jobs-${soSectionResetKey}`}
                          orderId={id ? Number(id) : 0}
                          salesOrderId={id ? Number(id) : undefined}
                          status={status}
                          items={soItems}
                          selectedItemKey={selectedItemKeyForPanels}
                          timelineDrafts={timelineDrafts}
                          onJobsChange={setLinkedJobs}
                          onOrderRefresh={async () => {
                            if (id) await refreshSalesOrderLinkage();
                          }}
                          variant="summary"
                          refreshKey={jobsRefreshKey}
                          linkedQuotationId={quotation?.id ?? null}
                          customerName={customerName}
                          jobGates={crJobGates}
                          gatesLoaded={crPolicy !== null}
                          isBlankSo={isBlankSo}
                          onRequireSupportingDocument={focusLineSupportingDocument}
                          onLinePromotedToManual={applySoLineManualPromotion}
                        />
                        </TagGate>
                        {isEdit && id && !isBlankSo ? (
                          <div className="mt-4">
                            <SalesOrderContractReviewPanel
                              key={`sosec-contract-review-${soSectionResetKey}`}
                              salesOrderId={Number(id)}
                              customerName={customerName}
                              items={soItems}
                              selectedItemKey={null}
                              linkedQuotationId={quotation?.id ?? null}
                              jobGates={crJobGates}
                              onContractsChange={handleContractReviewRefresh}
                              sectionHelp={help["sosec-contract-review"]}
                              variant="card"
                            />
                          </div>
                        ) : null}
                      </>
                    }
                  >
                    <TagGate sectionKey="sales_order_items" label="Summary">
                    <QuotationSummaryCard
                      key={`sosec-summary-${soSectionResetKey}`}
                      items={items}
                      lockedItemKeys={lockedItemKeys}
                      currencyCode={currencyCode}
                      quotationStatus={status}
                      documentMarkupPct={markupPct}
                      readOnly={
                        isOrderReadOnly ||
                        status === "Completed" ||
                        status === "Cancelled" ||
                        String(shippedStatus || "").toLowerCase() === "shipped"
                      }
                      discountEnabled={discountEnabled}
                      discountType={discountType}
                      discountValue={discountValue}
                      discountAmount={discountAmount}
                      onDiscountChange={(enabled, type, val) => {
                        let nextVal = val;
                        if (enabled && type === "percent" && Number(val) > 100) {
                          toast.error("Discount cannot exceed 100%");
                          nextVal = 100;
                        }
                        setDiscountEnabled(enabled);
                        setDiscountType(type);
                        setDiscountValue(
                          type === "percent" ? Math.min(100, Math.max(0, nextVal)) : Math.max(0, nextVal)
                        );
                        markDirty();
                      }}
                      certificationCharge={certificationCharge}
                      certificationCostMode={certificationCostMode}
                      onCertificationChargeChange={(val) => {
                        setCertificationCharge(val);
                        markDirty();
                      }}
                      onCertificationCostModeChange={(mode) => {
                        setCertificationCostMode(mode);
                        markDirty();
                      }}
                      shippingCost={shippingCost}
                      shippingCostMode={shippingCostMode}
                      onShippingCostChange={(val) => {
                        setShippingCost(val);
                        markDirty();
                      }}
                      onShippingCostModeChange={(mode) => {
                        setShippingCostMode(mode);
                        markDirty();
                      }}
                      includeTax={includeTax}
                      onIncludeTaxChange={(val) => {
                        setIncludeTax(val);
                        markDirty();
                      }}
                      selectedItemKey={
                        selectedLineIndex != null && items[selectedLineIndex]
                          ? items[selectedLineIndex].key
                          : null
                      }
                      onSelectItem={(item) => {
                        setShowRightItemCard(false);
                        setEditingItem(null);
                        const lineIndex = items.findIndex((it) => it.key === item.key);
                        if (lineIndex >= 0) handleItemSelect(item, lineIndex);
                      }}
                      onOpenCreateItem={() => openSoCreateItem("catalog")}
                      onOpenCreateManualItem={() => openSoCreateItem("manual")}
                      onOpenCreateSubcontract={() => openSoCreateItem("subcontract")}
                      onOpenCreateTemporaryItem={() => openSoCreateItem("temporary")}
                      onEditItem={(item) => openLineEditorDrawer(item)}
                      onRemoveItem={(key) => {
                        if (lockedItemKeys.has(String(key))) {
                          toast.error("Cannot remove this line — a job has already been created for this item.");
                          return;
                        }
                        if (selectedItemKeyForPanels === key) clearItemSelection();
                        handleSoItemsChange(items.filter((it) => it.key !== key));
                      }}
                      onUpdateItem={(key, patch) => {
                        if (
                          lockedItemKeys.has(String(key)) &&
                          (patch.quantity !== undefined ||
                            patch.price !== undefined ||
                            patch.markup_pct !== undefined)
                        ) {
                          toast.error("This line is locked — a job has already been created for this item.");
                          return;
                        }
                        let recostTarget: { itemId: number; qty: number; line: QuotationLineItem } | null = null;
                        const next = itemsRef.current.map((it) => {
                          if (it.key !== key) return it;
                          let updated: QuotationLineItem = { ...it, ...patch };
                          const qty = Math.max(1, Number(updated.quantity) || 1);
                          if (
                            patch.quantity !== undefined &&
                            updated.itemId != null &&
                            updated.itemId > 0 &&
                            isCatalogQuotationLine(updated) &&
                            !quotationLineCatalogCostFrozen(status, updated)
                          ) {
                            const catalogItemId = updated.itemId;
                            if (lineHasCalculatorBreakdown(updated)) {
                              updated = syncCalculatorLineTotals(updated, {
                                materialFormulaPricing: useMaterialFormulaPricing,
                              });
                            }
                            recostTarget = { itemId: catalogItemId, qty, line: updated };
                          }
                          const price = Number(updated.price) || 0;
                          const markupPct = Number(updated.markup_pct) || 0;
                          const subtotal = price * qty;
                          const total = subtotal * (1 + markupPct / 100);
                          return { ...updated, total: Math.round(total * 100) / 100 };
                        });
                        handleSoItemsChange(next);
                        if (recostTarget) {
                          const { itemId, qty, line } = recostTarget;
                          const seq = (summaryQtyRecostSeqRef.current.get(key) ?? 0) + 1;
                          summaryQtyRecostSeqRef.current.set(key, seq);
                          void quotationService
                            .getItemCost(itemId, qty, {
                              ...freeIssueCostOptionsForLine(line),
                              useMaterialFormulaPricing,
                            })
                            .then((cost) => {
                              if (summaryQtyRecostSeqRef.current.get(key) !== seq) return;
                              let changed = false;
                              const recosted = itemsRef.current.map((it) => {
                                if (it.key !== key) return it;
                                if (Number(it.itemId) !== itemId || Number(it.quantity) !== qty) return it;
                                if (!isCatalogQuotationLine(it) || quotationLineCatalogCostFrozen(status, it)) {
                                  return it;
                                }
                                changed = true;
                                const priced = lineFieldsFromItemCost(cost, qty, Number(it.manualCostPerUnit) || 0);
                                const synced = syncCalculatorLineTotals(
                                  {
                                    ...it,
                                    ...priced,
                                    quantity: qty,
                                    hasBom: cost.hasBom,
                                    hasRouting: cost.hasRouting,
                                    setupCost: cost.setupCost,
                                    firstOffCost: cost.firstOffCost,
                                    unitBomCost: cost.unitBomCost,
                                    unitRuntimeCost: cost.unitRuntimeCost,
                                    bomComponents: cost.bomComponents,
                                    routingOperations: cost.routingOperations,
                                  },
                                  { materialFormulaPricing: useMaterialFormulaPricing }
                                );
                                const lineMarkup = Number(synced.markup_pct) || 0;
                                const lineTotal =
                                  Math.round(Number(synced.price || 0) * qty * (1 + lineMarkup / 100) * 100) / 100;
                                return { ...synced, total: lineTotal };
                              });
                              if (!changed) return;
                              itemsRef.current = recosted;
                              setItems(recosted);
                              syncSoItemsFromCanvas(recosted);
                            })
                            .catch(() => {});
                        }
                      }}
                    />
                    </TagGate>
                  </SalesOrderSummaryCard>

                  {/* Order reference meta card removed — status/priority live in the header rail. */}
                </div>

                <div className="space-y-6 min-w-0 q-quotation-right-rail">
                  {showRightItemCard ? (
                    <TagGate sectionKey="sales_order_items" label="Line item" chipPlacement="none">
                    <CreateManualItemCard
                      lineEntity="sales_order"
                      mode={createDrawerMode}
                      currencyCode={currencyCode}
                      useMaterialFormulaPricing={useMaterialFormulaPricing}
                      initialItem={editingItem}
                      onClose={() => {
                        setShowRightItemCard(false);
                        setEditingItem(null);
                        clearItemSelection();
                      }}
                      quotationStatus={status}
                      onAddItem={(newItem) => {
                        const next = [...items, newItem];
                        handleSoItemsChange(next);
                        setShowRightItemCard(false);
                        setEditingItem(null);
                        const lineIndex = next.length - 1;
                        window.setTimeout(() => {
                          selectItemLineForSidebar(newItem, lineIndex);
                        }, 0);
                      }}
                      onUpdateItem={(key, patch) => {
                        const next = items.map((it) => {
                          if (it.key !== key) return it;
                          const updated = { ...it, ...patch };
                          const qty = Number(updated.quantity) || 1;
                          const price = Number(updated.price) || 0;
                          const markupPct = Number(updated.markup_pct) || 0;
                          const subtotal = price * qty;
                          const total = subtotal * (1 + markupPct / 100);
                          return { ...updated, total: Math.round(total * 100) / 100 };
                        });
                        handleSoItemsChange(next);
                        setShowRightItemCard(false);
                        setEditingItem(null);
                      }}
                    />
                    </TagGate>
                  ) : selectedItemKeyForPanels ? (
                    <>
                      <TagGate sectionKey="sales_order_items" label="Line item" chipPlacement="none">
                      <div className="q-item-inspector-shell min-w-0" data-q-keep-item-selection>
                        {selectedInspectorLine ? (
                          <QuotationCatalogItemInspector
                            item={selectedInspectorLine}
                            allowPriceBreaks={false}
                            currencyCode={currencyCode}
                            quotationStatus={status}
                            useMaterialFormulaPricing={useMaterialFormulaPricing}
                            readOnly={isOrderReadOnly}
                            allowNotesWhenReadOnly={isEdit && Boolean(id)}
                            subconVendorLocked={Boolean(quotation)}
                            onClose={clearItemSelection}
                            onUpdateItem={(patch) => {
                              const key = selectedInspectorLine.key;
                              const isNotesOnlyPatch =
                                Object.keys(patch).length > 0 &&
                                Object.keys(patch).every((k) => k === "item_notes" || k === "notes");
                              const next = itemsRef.current.map((it) => {
                                if (it.key !== key) return it;
                                const updated = { ...it, ...patch };
                                const qty = Number(updated.quantity) || 1;
                                const price = Number(updated.price) || 0;
                                const lineMarkup = Number(updated.markup_pct) || 0;
                                const lineTotal = price * qty * (1 + lineMarkup / 100);
                                return { ...updated, total: Math.round(lineTotal * 100) / 100 };
                              });
                              itemsRef.current = next;
                              setItems(next);
                              syncSoItemsFromCanvas(next);
                              if (isOrderReadOnly && isNotesOnlyPatch && id) {
                                const lineIdx = next.findIndex((it) => it.key === key);
                                const targetLine = lineIdx >= 0 ? next[lineIdx] : selectedInspectorLine;
                                const soItemId = Number(
                                  (targetLine as any)?.id ||
                                    (lineIdx >= 0 ? salesOrderLineIdAtCanvasIndex(next, soItems, lineIdx) : 0) ||
                                    0
                                );
                                if (soItemId > 0) {
                                  const nextNote =
                                    (patch as any).item_notes ?? (patch as any).notes ?? null;
                                  void salesOrderService
                                    .updateItemNotes(Number(id), soItemId, nextNote)
                                    .then(() => {
                                      toast.success("Item notes saved.");
                                    })
                                    .catch((err: any) => {
                                      toast.error(
                                        err?.response?.data?.message || "Failed to save item notes"
                                      );
                                    });
                                }
                                return;
                              }
                              const isBreakdownOnly = Object.keys(patch).every((k) =>
                                [
                                  "setupCost",
                                  "firstOffCost",
                                  "unitBomCost",
                                  "unitRuntimeCost",
                                  "bomComponents",
                                  "routingOperations",
                                  "hasBom",
                                  "hasRouting",
                                ].includes(k)
                              );
                              if (!isBreakdownOnly) {
                                markDirty();
                              }
                            }}
                            onOpenBomRouting={() => setBomRoutingLineKey(selectedInspectorLine.key)}
                            afterItemDetailsSlot={selectedLineTimelinePanel}
                            linkedJobLabel={selectedLineJobLabel}
                            attachmentsAnchorId="so-line-file-attachments"
                            attachmentsRequired={
                              lineAttachmentsRequiredKey != null &&
                              String(selectedInspectorLine.key) === lineAttachmentsRequiredKey
                            }
                            attachmentsRequiredHint={
                              lineAttachmentsRequiredKind
                                ? `${salesOrderJobMissingDocumentMessage(
                                  selectedInspectorLine.item_title || "",
                                  lineAttachmentsRequiredKind
                                )} Upload a file below, then click Yes, add job again.`
                                : null
                            }
                            attachmentsUploading={lineDocUploading}
                            onLineDocumentUpload={uploadSelectedSoLineDocument}
                            onLineDocumentRemove={(index: number) => {
                              // change52: so-attachments - file hatao, Save par persist hoga
                              const lineKey = selectedInspectorLine.key;
                              const target = items.find((it) => it.key === lineKey);
                              if (!target) return;
                              const docs = parseLineDocuments(target.documents);
                              const removed = docs[index];
                              const nextItems = items.map((it) =>
                                it.key === lineKey
                                  ? {
                                      ...it,
                                      ...applyLineDocumentFiles(
                                        it,
                                        docs.filter((_, i) => i !== index)
                                      ),
                                      subcontract_document:
                                        removed && it.subcontract_document === removed.path
                                          ? null
                                          : it.subcontract_document,
                                    }
                                  : it
                              );
                              handleSoItemsChange(nextItems);
                            }}
                          />
                        ) : (
                          selectedLineTimelinePanel
                        )}
                      </div>
                      </TagGate>
                      {isEdit && id ? (
                        <SalesOrderItemAssociatedRecordsCard
                          salesOrderId={Number(id)}
                          selectedSoItemId={selectedSoItemId}
                          records={lineAssociatedRecords}
                          refreshKey={despatchSidebarKey + invoiceSidebarKey}
                          canCreateDispatch={dispatchSidebarCanCreate}
                          selectedLineCrGate={selectedLineCrGate}
                          onOpenDespatchNote={(dnId) => openSoDocumentPreview("dispatch", dnId)}
                          onOpenInvoice={(invId) => openSoDocumentPreview("invoice", invId)}
                          onOpenCoc={(certId) => openSoDocumentPreview("coc", certId)}
                          onShipmentSuccess={async (payload) => {
                            await handleShipmentRecorded(payload);
                            void refreshSalesOrderLinkage();
                          }}
                          onCocCreated={() => {
                            setDespatchSidebarKey((k) => k + 1);
                            setInvoiceSidebarKey((k) => k + 1);
                            void refreshSalesOrderLinkage();
                          }}
                        />
                      ) : (
                        <QuotationAssociatedRecordsCard
                          title="Item Associated Records"
                          useLargeTitle
                          newBadgeAllRecordTypes
                          records={lineAssociatedRecords}
                          defaultCollapsed={false}
                        />
                      )}
                    </>
                  ) : !isBlankSo ? (
                    <div className="space-y-6 q-quotation-right-stack--enter">
                      <div id="q-missing-anchor-billing" className="scroll-mt-24">
                        <TagGate sectionKey="sales_order_billing" label="Billing Info">
                        <QuotationBillingInfoCard
                          paymentTerms={paymentTerms}
                          billingAddress={billingAddress}
                          shippingMethod={shippingMethod}
                          showRfq={false}
                          readOnly={isOrderReadOnly}
                          fieldErrors={errors}
                          onPaymentTermsChange={(val) => {
                            setPaymentTerms(val);
                            markDirty();
                          }}
                          onBillingAddressChange={(val) => {
                            setBillingAddress(val);
                            markDirty();
                          }}
                          onShippingMethodChange={(val) => {
                            setShippingMethod(val);
                            markDirty();
                          }}
                        />
                        </TagGate>
                      </div>

                      <div id="q-missing-anchor-documents" className="scroll-mt-24">
                        <TagGate sectionKey="sales_order_attachments" label="File Attachments">
                        <QuotationFileAttachmentsCard
                          files={files as any}
                          readOnly={isOrderReadOnly}
                          fieldErrors={errors}
                          uploadEntityType="sales_order"
                          onFilesChange={(newFiles) => {
                            setFiles(newFiles as any);
                            markDirty();
                          }}
                        />
                        </TagGate>
                      </div>

                      <div id="q-missing-anchor-notes" className="scroll-mt-24">
                        <TagGate sectionKey="sales_order_notes" label="Internal Note">
                        <QuotationInternalNoteCard defaultCollapsed
                          note={notes}
                          readOnly={isOrderReadOnly}
                          fieldErrors={errors}
                          onNoteChange={(val) => {
                            setNotes(val);
                            markDirty();
                          }}
                        />
                        </TagGate>
                      </div>

                      {(
                        <div className="q-quotation-card">
                          <QuotationCollapsibleCardHeader
                            collapsed={soCommentsCollapsed}
                            onToggle={() => setSoCommentsCollapsed((v) => !v)}
                            ariaLabel={
                              soCommentsCollapsed ? "Expand Comments" : "Collapse Comments"
                            }
                          >
                            <h2 className="q-card-title">Comments</h2>
                          </QuotationCollapsibleCardHeader>
                          <div
                            className={`q-quotation-card__body-wrap ${
                              soCommentsCollapsed ? "q-quotation-card__body-wrap--collapsed" : ""
                            }`}
                          >
                            <div className="q-quotation-card__body-inner">
                              <div className="q-quotation-card__body">
                                <CommentPanel
                                  entityId={Number(id) || 0}
                                  entityType="sales_order"
                                  variant="sidebar"
                                  readOnly={isOrderReadOnly}
                                  draftMode={!(isEdit && id)}
                                  draftComments={pendingComments}
                                  onDraftCommentsChange={setPendingComments}
                                  draftReactions={pendingReactions}
                                  onDraftReactionsChange={setPendingReactions}
                                  richSidebar
                                  draftFiles={pendingFiles}
                                  onDraftFilesChange={setPendingFiles}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {isEdit && id ? (
                        <SalesOrderOrderAssociatedRecordsCard
                          salesOrderId={Number(id)}
                          baseRecords={orderLevelAssociatedRecords}
                          refreshKey={despatchSidebarKey + invoiceSidebarKey}
                          canCreateDispatch={dispatchSidebarCanCreate}
                          onOpenDespatchNote={(dnId) => openSoDocumentPreview("dispatch", dnId)}
                          onOpenInvoice={(invId) => openSoDocumentPreview("invoice", invId)}
                          onOpenCoc={(certId) => openSoDocumentPreview("coc", certId)}
                          onShipmentSuccess={async (payload) => {
                            await handleShipmentRecorded(payload);
                            void refreshSalesOrderLinkage();
                          }}
                          onCocCreated={() => {
                            setDespatchSidebarKey((k) => k + 1);
                            setInvoiceSidebarKey((k) => k + 1);
                            void refreshSalesOrderLinkage();
                          }}
                        />
                      ) : (
                        <QuotationAssociatedRecordsCard
                          newBadgeAllRecordTypes
                          records={orderLevelAssociatedRecords}
                        />
                      )}
                    </div>
                  ) : (
                    isEdit && id ? (
                      <SalesOrderOrderAssociatedRecordsCard
                        salesOrderId={Number(id)}
                        baseRecords={orderLevelAssociatedRecords}
                        refreshKey={despatchSidebarKey + invoiceSidebarKey}
                        canCreateDispatch={dispatchSidebarCanCreate}
                        onOpenDespatchNote={(dnId) => openSoDocumentPreview("dispatch", dnId)}
                        onOpenInvoice={(invId) => openSoDocumentPreview("invoice", invId)}
                        onOpenCoc={(certId) => openSoDocumentPreview("coc", certId)}
                        onShipmentSuccess={async (payload) => {
                          await handleShipmentRecorded(payload);
                          void refreshSalesOrderLinkage();
                        }}
                        onCocCreated={() => {
                          setDespatchSidebarKey((k) => k + 1);
                          setInvoiceSidebarKey((k) => k + 1);
                          void refreshSalesOrderLinkage();
                        }}
                      />
                    ) : (
                      <QuotationAssociatedRecordsCard
                        newBadgeAllRecordTypes
                        records={orderLevelAssociatedRecords}
                      />
                    )
                  )}

                </div>

                {isEdit ? (
                  <div
                    className="lg:col-span-2 flex items-center justify-end pt-6 border-t border-gray-200/80 mt-6"
                    data-tutorial="so-save"
                  >
                    {showManualSaveButton ? (
                      <button
                        type="submit"
                        disabled={
                          (!hasUnsavedChanges &&
                            !autosaveFailed &&
                            soNumberAutosaveState !== "error") ||
                          saving ||
                          soNumberAutosaveSaving ||
                          isOrderReadOnly
                        }
                        className="w-full sm:w-auto px-6 py-2.5 text-xs font-bold text-white bg-[#8B0000] hover:bg-[#730000] rounded-lg transition-colors cursor-pointer shadow-2xs flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {saving || soNumberAutosaveSaving ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : null}
                        <span>
                          {saving || soNumberAutosaveSaving
                            ? "Saving..."
                            : autosaveFailed || soNumberAutosaveState === "error"
                              ? "Retry Save"
                              : "Save Sales Order"}
                        </span>
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </form>

      {extensionOpen && isEdit && id && Number(quotation?.id) > 0 ? (
        <React.Suspense fallback={null}>
          <ExtensionCanvas
            open={extensionOpen}
            quotationId={Number(quotation?.id)}
            salesOrderId={Number(id)}
            onClose={() => {
              setExtensionOpen(false);
              // Canvas ke andar ki saved changes is page par bhi aa jayein.
              window.location.reload();
            }}
          />
        </React.Suspense>
      ) : null}

      {bomRoutingLine?.itemId ? (
        <QuotationBomRoutingOverlay
          line={bomRoutingLine}
          currencyCode={currencyCode}
          readOnly={isOrderReadOnly}
          useMaterialFormulaPricing={useMaterialFormulaPricing}
          onClose={() => setBomRoutingLineKey(null)}
          onApplied={handleBomRoutingLinePatch}
        />
      ) : null}

      {isEdit && id && (
        <>
          <CommentDrawer
            open={showComments}
            entityId={Number(id)}
            entityType="sales_order"
            onClose={() => setShowComments(false)}
          />
          <SalesOrderEditHistoryDrawer
            open={showEditHistory}
            salesOrderId={Number(id)}
            onClose={() => setShowEditHistory(false)}
            onHighlightFields={applyHistoryHighlight}
            onRestoreDraft={applyHistoryVersionToForm}
            lockedItemKeys={lockedItemKeys}
            readOnly={isOrderReadOnly}
          />
          {invoicePreview && (
            <InvoicePreviewModal
              invoiceId={invoicePreview.id}
              invoiceNumber={invoicePreview.number}
              onClose={() => setInvoicePreview(null)}
            />
          )}
          {showShipQuantitiesModal && isEdit && id && (
            <ShipQuantitiesModal
              isOpen={showShipQuantitiesModal}
              salesOrderId={Number(id)}
              restrictToSalesOrderItemId={selectedSoItemId}
              onClose={() => setShowShipQuantitiesModal(false)}
              onSuccess={handleShipmentRecorded}
            />
          )}
          {invoiceChargesDespatchNoteId != null && isEdit && id && (
            <DespatchInvoiceChargesModal
              isOpen
              salesOrderId={Number(id)}
              despatchNoteId={invoiceChargesDespatchNoteId}
              onClose={() => {
                const dnId = invoiceChargesDespatchNoteId;
                setInvoiceChargesDespatchNoteId(null);
                if (dnId) openSoDocumentPreview("dispatch", dnId);
              }}
              onConfirmed={async ({ invoice, xeroWarning }) => {
                const dnId = invoiceChargesDespatchNoteId;
                setInvoiceChargesDespatchNoteId(null);
                await finishInvoiceAfterShipment(invoice, xeroWarning);
                setInvoiceSidebarKey((k) => k + 1);
                setDespatchSidebarKey((k) => k + 1);
                if (dnId) openSoDocumentPreview("dispatch", dnId);
              }}
            />
          )}
          {showDespatchNoteModal && (
            <DespatchNoteModal
              isOpen={showDespatchNoteModal}
              onClose={() => setShowDespatchNoteModal(false)}
              salesOrderId={Number(id)}
              salesOrderNumber={salesOrderNumber}
              despatchNoteId={activeDespatchNoteId}
            />
          )}
          {showLinkPoModal && (
            <ManualLinkPoModal
              salesOrderId={Number(id)}
              isOpen={showLinkPoModal}
              onClose={() => setShowLinkPoModal(false)}
              onLinked={() => {
                setShowLinkPoModal(false);
                window.location.reload();
              }}
            />
          )}
          {showAddFromQuoteModal && (
            <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-gray-100 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                  <h3 className="text-lg font-bold text-[#1F192F]">
                    {addFromQuoteStep === "lookup" ? "Add items from quotation" : "Select items to add"}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddFromQuoteModal(false);
                      setAddFromQuoteStep("lookup");
                      setAddFromQuoteLines([]);
                      setAddFromQuoteSelected(new Set());
                      setAddFromQuoteMatchId(null);
                    }}
                    className="text-gray-400 hover:text-gray-700"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="px-6 py-5 space-y-4">
                  {addFromQuoteStep === "lookup" ? (
                    <>
                      <p className="text-sm text-gray-600">
                        Select a quotation from the list below or search by quotation number, customer, or item name. You can link multiple quotations to the same sales order.
                      </p>
                      <FormInput
                        label="Quotation number, customer, or item name"
                        compact
                        value={addFromQuoteNumber}
                        onChange={(e) => setAddFromQuoteNumber(e.target.value)}
                        placeholder="Type QT-00034, customer, or item name..."
                      />

                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between text-xs font-semibold text-gray-500">
                          <span>Available quotations:</span>
                          {!loadingQuotationsList && (
                            <span>{filteredQuotationsList.length} found</span>
                          )}
                        </div>

                        {loadingQuotationsList ? (
                          <div className="py-8 text-center text-sm text-gray-500 flex items-center justify-center gap-2 border border-gray-100 rounded-xl bg-gray-50">
                            <Loader2 className="w-4 h-4 animate-spin text-[#A00000]" />
                            Loading quotations…
                          </div>
                        ) : filteredQuotationsList.length === 0 ? (
                          <div className="py-6 text-center text-sm text-gray-400 border border-dashed border-gray-200 rounded-xl">
                            No matching quotations found
                          </div>
                        ) : (
                          <div className="max-h-64 overflow-y-auto space-y-2 pr-1 border border-gray-100 rounded-xl p-2 bg-gray-50/50">
                            {filteredQuotationsList.map((q) => {
                              const qCust = q.customer_name || q.customerName || "No Customer";
                              const isMatchCust =
                                customerName &&
                                qCust.toLowerCase().includes(customerName.toLowerCase().trim());
                              const total = q.total_amount ?? q.subtotal ?? 0;
                              const itemsList: any[] = q.items || [];
                              const itemNames = itemsList
                                .map((i: any) => i.item_title || i.itemTitle || i.item?.itemName)
                                .filter(Boolean);

                              return (
                                <div
                                  key={q.id}
                                  onClick={() => void selectQuotationToFetchLines(q.id)}
                                  className="p-3 bg-white border border-gray-200 rounded-xl hover:border-[#A00000] hover:shadow-sm cursor-pointer transition-all flex items-center justify-between gap-3 group"
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                      <span className="font-bold text-gray-900 group-hover:text-[#A00000] text-sm">
                                        {q.quotation_number || `QT-#${q.id}`}
                                      </span>
                                      {isMatchCust && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                          Customer Match
                                        </span>
                                      )}
                                      {q.status && (
                                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                                          {q.status}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs font-medium text-gray-700 truncate mt-0.5">{qCust}</p>
                                    {itemNames.length > 0 && (
                                      <p className="text-[11px] text-gray-500 truncate mt-0.5">
                                        <span className="font-medium text-gray-600">Items:</span>{" "}
                                        {itemNames.slice(0, 3).join(", ")}
                                        {itemNames.length > 3 ? ` +${itemNames.length - 3} more` : ""}
                                      </p>
                                    )}
                                  </div>
                                  <div className="text-right shrink-0">
                                    <span className="text-sm font-bold text-gray-900 block">
                                      £{Number(total).toLocaleString("en-GB", { minimumFractionDigits: 2 })}
                                    </span>
                                    <span className="text-[11px] font-semibold text-[#A00000] group-hover:underline">
                                      Select →
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-sm text-gray-600 m-0">
                        Select which quotation lines to add. Pricing is taken from the quotation.
                      </p>
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => {
                            if (addFromQuoteSelected.size === addFromQuoteLines.length) {
                              setAddFromQuoteSelected(new Set());
                            } else {
                              setAddFromQuoteSelected(new Set(addFromQuoteLines.map((l) => l.id)));
                            }
                          }}
                          className="text-xs font-bold text-[#A00000] hover:underline"
                        >
                          {addFromQuoteSelected.size === addFromQuoteLines.length
                            ? "Deselect all"
                            : "Select all"}
                        </button>
                        <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer">
                          <input
                            type="checkbox"
                            className="rounded text-[#A00000] focus:ring-[#A00000]"
                            checked={mergeFromQuote}
                            onChange={(e) => setMergeFromQuote(e.target.checked)}
                          />
                          Merge matching items
                        </label>
                      </div>
                      <div className="max-h-64 overflow-y-auto space-y-2 border border-gray-100 rounded-xl p-2">
                        {addFromQuoteLines.map((line) => (
                          <label
                            key={line.id}
                            className="flex items-start gap-3 px-3 py-2.5 rounded-lg hover:bg-gray-50 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              className="mt-1 rounded"
                              checked={addFromQuoteSelected.has(line.id)}
                              onChange={() => {
                                setAddFromQuoteSelected((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(line.id)) next.delete(line.id);
                                  else next.add(line.id);
                                  return next;
                                });
                              }}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-gray-900 m-0 truncate">
                                {line.item_title}
                              </p>
                              <p className="text-xs text-gray-600 m-0 mt-1">
                                Qty {line.quantity} · Unit £{Number(line.price).toFixed(2)} · Line £
                                {Number(line.total).toFixed(2)}
                              </p>
                            </div>
                          </label>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
                  {addFromQuoteStep === "pick-items" && (
                    <button
                      type="button"
                      onClick={() => setAddFromQuoteStep("lookup")}
                      className="px-4 py-2 text-sm font-semibold text-gray-600 rounded-full border border-gray-200"
                      disabled={addingFromQuote}
                    >
                      Back
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddFromQuoteModal(false);
                      setAddFromQuoteStep("lookup");
                    }}
                    className="px-4 py-2 text-sm font-semibold text-gray-600 rounded-full border border-gray-200"
                    disabled={addingFromQuote}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAddItemsFromQuotation()}
                    disabled={
                      addingFromQuote ||
                      (addFromQuoteStep === "pick-items" && addFromQuoteSelected.size === 0)
                    }
                    className="px-4 py-2 text-sm font-semibold text-white bg-[#A00000] hover:bg-[#8A0000] rounded-full disabled:opacity-60"
                  >
                    {addingFromQuote
                      ? "Working…"
                      : addFromQuoteStep === "lookup"
                        ? "Continue"
                        : `Add ${addFromQuoteSelected.size} item(s)`}
                  </button>
                </div>
              </div>
            </div>
          )}
          {/* JobContractChoiceDialog disabled — start reviews from the Contract Review panel. */}
          {receivingItem && (
            <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-gray-100 overflow-hidden transform transition-all">
                <div className="bg-gradient-to-r from-amber-500 to-amber-600 px-6 py-4 flex items-center justify-between">
                  <h3 className="text-white text-lg font-bold">Receive Free Issue Material</h3>
                  <button
                    type="button"
                    onClick={() => setReceivingItem(null)}
                    className="text-white/80 hover:text-white transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="p-4 sm:p-6 space-y-4">
                  <div>
                    <p className="text-sm font-bold text-gray-700 mb-1">Item Title</p>
                    <p className="text-sm text-gray-900 bg-gray-50 px-3 py-2 rounded-lg font-semibold border border-gray-100">{receivingItem.item_title}</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm font-bold text-gray-700 mb-1">Ordered Qty</p>
                      <p className="text-sm text-gray-900 bg-gray-50 px-3 py-2 rounded-lg font-semibold border border-gray-100">{receivingItem.quantity}</p>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-gray-700 mb-1">Received So Far</p>
                      <p className="text-sm text-gray-900 bg-gray-50 px-3 py-2 rounded-lg font-semibold border border-gray-100">{receivingItem.received_qty || 0}</p>
                    </div>
                  </div>
                  {Number(receivingItem.reserve_qty || 0) > 0 && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
                      Free-issue material applies only to the non-reserved remainder (
                      {Math.max(
                        0,
                        Number(receivingItem.quantity || 0) -
                        Number(receivingItem.reserve_qty || 0) -
                        Number(receivingItem.received_qty || 0)
                      )}{" "}
                      still pending). {receivingItem.reserve_qty} unit(s) already reserved from warehouse.
                    </p>
                  )}
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-1">Receive Quantity</label>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(
                        0,
                        Number(receivingItem.quantity || 0) -
                        Number(receivingItem.reserve_qty || 0) -
                        Number(receivingItem.received_qty || 0)
                      )}
                      value={receiveQty}
                      onChange={(e) => setReceiveQty(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-medium focus:outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-1">Receipt Date</label>
                    <input
                      type="date"
                      value={receiveDate}
                      onChange={(e) => setReceiveDate(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-medium focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-1">Received By</label>
                    <input
                      type="text"
                      value={receiveBy}
                      onChange={(e) => setReceiveBy(e.target.value)}
                      placeholder="Employee name"
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-medium focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-1">Notes</label>
                    <textarea
                      value={receiveNotes}
                      onChange={(e) => setReceiveNotes(e.target.value)}
                      rows={2}
                      placeholder="Optional receipt notes..."
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-medium focus:outline-none"
                    />
                  </div>
                </div>
                <div className="bg-gray-50 px-6 py-4 flex justify-end gap-3 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => setReceivingItem(null)}
                    className="px-4 py-2 border border-gray-200 bg-white text-gray-700 rounded-lg text-sm font-bold hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleReceiveFreeIssue}
                    disabled={receivingLoading}
                    className="px-5 py-2 bg-amber-600 text-white rounded-lg text-sm font-bold hover:bg-amber-700 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {receivingLoading ? "Processing..." : "Complete Receipt"}
                  </button>
                </div>
              </div>
            </div>
          )}

        </>
      )}
    </DashboardLayout>
    </TagGateProvider>
  );
};

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const capitalize = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);


/** The shared quotation cards name quotation sections; on a sales order each maps to its own. */
const SO_SECTION_FOR: Record<string, string | null> = {
  quotation_information: "sales_order_information",
  quotation_items: "sales_order_items",
  quotation_billing: "sales_order_billing",
  quotation_attachments: "sales_order_attachments",
  quotation_notes: "sales_order_notes",
  quotation_bom_routing: "sales_order_items",
  timeline_commercial_terms: null,
  quotation_send: null,
};
const mapSoTarget: TargetMapper = (sectionKey, fieldKey) => {
  if (!(sectionKey in SO_SECTION_FOR)) return [sectionKey, fieldKey];
  const to = SO_SECTION_FOR[sectionKey];
  return to ? [to, fieldKey] : null;
};

export const SalesOrderForm: React.FC = () => (
  <QuotationDesignProvider>
    <SalesOrderFormScreen />
  </QuotationDesignProvider>
);
