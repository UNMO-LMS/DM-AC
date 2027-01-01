import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AlertCircle, CloudUpload, Link2 } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { isValidPhoneNumber } from "../../components/forms/PhoneInput";
import { UnsavedChangesGuard } from "../../components/ui/UnsavedChangesGuard";
import { QuotationHeaderTabs, type QuotationTab } from "../../components/quotations/QuotationHeaderTabs";
import { PurchaseOrderDetailsCard } from "../../components/purchaseOrders/PurchaseOrderDetailsCard";
import { PurchaseOrderBillingInfoCard } from "../../components/purchaseOrders/PurchaseOrderBillingInfoCard";
import { PurchaseOrderSummaryCard } from "../../components/purchaseOrders/PurchaseOrderSummaryCard";
import { PurchaseOrderInternalNotesCard } from "../../components/purchaseOrders/PurchaseOrderInternalNotesCard";
import { QuotationInternalNoteCard } from "../../components/quotations/QuotationInternalNoteCard";
import { QuotationFileAttachmentsCard } from "../../components/quotations/QuotationFileAttachmentsCard";
import { QuotationDesignProvider } from "../../components/quotations/design/QuotationDesignProvider";
import { QuotationFormSkeleton } from "../../components/quotations/design/QuotationFormSkeleton";
import { TagGate, TagGateProvider } from "../../components/workflow/TagGate";
import { refreshScreenAccess } from "../../hooks/useScreenAccess";
import { QuotationDesignContext } from "../../components/quotations/design/designContext";
import {
  PurchaseOrderCreateInventoryItemCard,
  type PurchaseOrderCreateLinePayload,
} from "../../components/purchaseOrders/PurchaseOrderCreateInventoryItemCard";
import { PurchaseOrderRequiredDocsCard } from "../../components/purchaseOrders/PurchaseOrderRequiredDocsCard";
import { PurchaseOrderLineInspector } from "../../components/purchaseOrders/PurchaseOrderLineInspector";
import { PurchaseOrderAssociatedRecordsCard } from "../../components/purchaseOrders/PurchaseOrderAssociatedRecordsCard";
import { PurchaseOrderGoodsReceiveCard } from "../../components/purchaseOrders/PurchaseOrderGoodsReceiveCard";
import { PurchaseOrderLockedBanner } from "../../components/purchaseOrders/PurchaseOrderLockedBanner";
import { GrnModal } from "../../components/goodsReceived/GrnModal";
import type { AssociatedRecordItem } from "../../components/quotations/QuotationAssociatedRecordsCard";
import { preventFormFileDrop } from "../../hooks/useFileDropzone";
import { sanitizeUserFacingRef } from "../../lib/externalAccountingRef";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { notifyAutosaved } from "../../lib/autosaveToast";
import { historySnapshotHasUsableLine, parseHistoryItemSnapshot } from "../../lib/editHistorySnapshots";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import { askConfirm } from "../../lib/askConfirm";
import { integrationService } from "../../api/integrationService";
import { goodsReceiptService } from "../../api/goodsReceiptService";
import { salesOrderService } from "../../api/salesOrderService";
import { jobService } from "../../api/jobService";
import { quotationService } from "../../api/quotationService";
import { buildJobPurchaseOrderNote, buildSubcontractOperationPoNote, buildPoVendorChangeNote, readJobShortagePoDraft, clearJobShortagePoDraft } from "../../lib/jobPurchaseOrderDraft";
import { readPlanningPoDraft, clearPlanningPoDraft } from "../../lib/planningPurchaseOrderDraft";
import { itemService } from "../../api/itemService";
import { api } from "../../lib/api";
import { resolveDiscountAmount, type DiscountType } from "../../lib/quotationMath";
import type { Vendor } from "../../types/vendor.types";
import { fetchVendorNdaEnabled } from "../../api/vendorNdaService";
import {
  isVendorPoEligible,
  VENDOR_NDA_PO_BLOCK_MESSAGE,
} from "../../lib/vendorNdaUtils";
import type { PurchaseOrderItemDto } from "../../types/purchaseOrder.types";
import { CommentDrawer } from "../../components/ui/CommentDrawer";
import type { CommentPanelHandle } from "../../components/ui/CommentPanel/types";
import { PurchaseOrderPreviewScreen } from "./PurchaseOrderPreviewScreen";
import { PurchaseOrderEmailScreen } from "./PurchaseOrderEmailScreen";
import { SendPoToXeroModal } from "./SendPoToXeroModal";
import { buildReceivingLinesFromGrnList, grnPoRejectedSoFar, normalizePoStatusLabel, type GrnModalMode } from "../../lib/grnFormUtils";
import { PurchaseOrderEditHistoryDrawer } from "../../components/purchaseOrders/PurchaseOrderEditHistoryDrawer";
import type { PurchaseOrderHistoryVersion } from "../../components/purchaseOrders/PurchaseOrderEditHistoryPanel";
import {
  PO_HISTORY_FIELD_TUTORIAL,
  PO_HISTORY_ORDER_FIELDS,
} from "../../lib/purchaseOrderEditHistoryUi";
import { TutorialChoicePopup } from "../../components/tutorial/TutorialChoicePopup";
import { useFormTutorial } from "../../components/tutorial/useFormTutorial";
import { purchaseOrderFormTutorial } from "../../lib/tutorials/transactionForms.tutorial";
import { parseRequiredDocumentation } from "../../lib/poRequiredDocumentation";
import {
  formatCatalogPoItemDescription,
  resolveItemSecondaryDescription,
  splitPoItemDescription,
} from "../../lib/catalogItemDisplay";
import {
  loadPoCatalogDescriptionsByIds,
  loadPoCatalogItemDescription,
} from "../../lib/poCatalogItemDescription";
const uid = () => Math.random().toString(36).slice(2, 10);
const PENDING_SUBCONTRACT_PO_KEY = "pendingSubcontractPoJob";
const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

const isGrnRequiredStatus = (value: string) => {
  const lower = (value || "").toLowerCase();
  return lower === "received" || lower === "partially received";
};

const DEFAULT_PO_COMPANY_ADDRESS =
  "63 Myrekirk Road, Gourdie Industrial Estate, Dundee DD2 4WB";

const parseAttachments = (attachments: any): any[] => {
  if (Array.isArray(attachments)) return attachments.map((a: any) => ({ name: a.fileName || a.name || "File", path: a.filePath || a.path || "" }));
  try {
    if (typeof attachments === "string") {
      const parsed = JSON.parse(attachments);
      if (Array.isArray(parsed)) return parsed.map((a: any) => ({ name: a.name || a.fileName || "File", path: a.path || a.filePath || "" }));
    }
  } catch { }
  return [];
};

const parsePoc = (str: any) => {
  if (!str) return [];
  if (Array.isArray(str)) return str;
  try {
    const p = JSON.parse(str);
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
};

const PurchaseOrderFormScreen: React.FC = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);
  const [isDirty, setIsDirty] = useState(false);
  const isDirtyRef = useRef(false);
  const allowDirtyRef = useRef(false);
  const [dirtyEpoch, setDirtyEpoch] = useState(0);
  const [autosaveFailed, setAutosaveFailed] = useState(false);

  const [initialLoading, setInitialLoading] = useState(true);
  const initialLoadingRef = useRef(true);
  initialLoadingRef.current = initialLoading;

  const savedPoFingerprintRef = useRef<string>("");

  const markDirty = () => {
    if (initialLoadingRef.current || !allowDirtyRef.current) return;
    isDirtyRef.current = true;
    setIsDirty(true);
    setAutosaveFailed(false);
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

  const commentPanelRef = useRef<CommentPanelHandle>(null);
  const [showRightItemCard, setShowRightItemCard] = useState(false);

  const [saving, setSaving] = useState(false);
  const [poNumber, setPoNumber] = useState("");
  const userEditedPoNumberRef = useRef(false);
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [vendorName, setVendorName] = useState("");
  const [vendorEmail, setVendorEmail] = useState("");
  const [vendorPhone, setVendorPhone] = useState("");
  const [status, setStatus] = useState("Draft"); // po-change2: default Draft
  const [poType, setPoType] = useState("");
  const [createdDate, setCreatedDate] = useState("");
  const [notesToVendor, setNotesToVendor] = useState("");
  const [pendingComments, setPendingComments] = useState<string[]>([]);
  const [pendingReactions, setPendingReactions] = useState<Record<number, string>>({});
  const [pendingFiles, setPendingFiles] = useState<Record<number, File>>({});
  const [requiredDocumentation, setRequiredDocumentation] = useState<string[]>([]);
  const [shipTo, setShipTo] = useState("");
  const [billTo, setBillTo] = useState("");
  const [quoteRef, setQuoteRef] = useState("");
  const [pointOfContact, setPointOfContact] = useState("");
  const [pocList, setPocList] = useState<any[]>([]);
  const [leadTimeDays, setLeadTimeDays] = useState("");

  const [currencyCode, setCurrencyCode] = useState("");
  const [priority, setPriority] = useState("");
  // po-change1: sticky columns - no jitter + left/right ke neeche same gap
  useEffect(() => {
    const GAP = 24; // columns ke neeche jagah (px) - yahan se badlo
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
        .querySelectorAll<HTMLElement>("#purchase-order-form .q-left-col, #purchase-order-form .q-quotation-right-rail")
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
  const [shippingMethod, setShippingMethod] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [vendorAddress, setVendorAddress] = useState("");
  const [vendorSpecialty, setVendorSpecialty] = useState("");
  const [files, setFiles] = useState<any[]>([]);

  const [discountEnabled, setDiscountEnabled] = useState(false);
  const [discountType, setDiscountType] = useState<DiscountType>("amount");
  const [discountValue, setDiscountValue] = useState(0);
  const [includeTax, setIncludeTax] = useState(true);
  const [shippingCost, setShippingCost] = useState(0);
  const [certificationCharge, setCertificationCharge] = useState(0);
  const [certificationTitle, setCertificationTitle] = useState("");
  const [raisedBy, setRaisedBy] = useState("");
  const [raisedByAvatarUrl, setRaisedByAvatarUrl] = useState<string | null>(null);
  const [raisedByAvatarPresetId, setRaisedByAvatarPresetId] = useState<string | null>(null);
  const [items, setItems] = useState<PurchaseOrderItemDto[]>([]);
  const itemsRef = useRef<PurchaseOrderItemDto[]>(items);
  itemsRef.current = items;
  const [showEditHistory, setShowEditHistory] = useState(false);
  const [historyHighlight, setHistoryHighlight] = useState<{
    itemKeys: string[];
    fields: string[];
    orderFields: string[];
  } | null>(null);
  const historyHighlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [linkedSO, setLinkedSO] = useState<any>(null);
  const [linkedJobId, setLinkedJobId] = useState<number | null>(null);
  const [linkedQuotation, setLinkedQuotation] = useState<any>(null);
  const [freeIssueBlocksPoProgress, setFreeIssueBlocksPoProgress] = useState(false);
  const [freeIssueExpectedDate, setFreeIssueExpectedDate] = useState<string | null>(null);
  const [vendorNdaEnabled, setVendorNdaEnabled] = useState(false);
  const [isFreeIssuePo, setIsFreeIssuePo] = useState(false);
  const [isReplacement, setIsReplacement] = useState(false);
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [customerName, setCustomerName] = useState("");

  const poSavedRef = useRef(false);
  const createdPoIdRef = useRef<number | null>(null);
  const isSavingRef = useRef(false);
  const pendingJobRollbackRef = useRef<{ orderId: number; itemId: number; jobId: number } | null>(null);

  const [grnId, setGrnId] = useState<number | null>(null);
  const [_grnStatus, setGrnStatus] = useState<string | null>(null);
  const [grnListCount, setGrnListCount] = useState(0);
  const statusAtLoadRef = useRef("");
  const grnPromptedOnLoadRef = useRef(false);
  /** When status change opens GRN modal, remember prior status so Cancel can revert. */
  const statusBeforeGrnPromptRef = useRef<string | null>(null);
  const subcontractSourceVendorRef = useRef<{
    quotationVendorName?: string | null;
    salesOrderVendorName?: string | null;
    initialPoVendorId?: number | null;
  }>({});

  const [grnModal, setGrnModal] = useState<{
    open: boolean;
    mode: GrnModalMode;
    grnId?: number | null;
  }>({ open: false, mode: "first" });
  const [grnRefreshKey, setGrnRefreshKey] = useState(0);
  const [grnExpandKey, setGrnExpandKey] = useState(0);
  const [selectedLineIndex, setSelectedLineIndex] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<QuotationTab>("details");
  const location = useLocation();

  const [showComments, setShowComments] = useState(false);
  const [showSendXero, setShowSendXero] = useState(false);
  const [sendingXero, setSendingXero] = useState(false);
  const [xeroPoId, setXeroPoId] = useState<string | null>(null);
  const [, setCommentCount] = useState(0);
  const [receivingByItem, setReceivingByItem] = useState<
    Record<
      number,
      { orderedQty: number; receivedSoFar: number; acceptedSoFar: number; pendingQty: number; rejectedSoFar: number }
    >
  >({});

  const { stepCount } = useFormTutorial(purchaseOrderFormTutorial);

  useEffect(() => {
    if (!customerId || customerName) return;
    let cancelled = false;
    quotationService
      .getCustomer(customerId)
      .then((c) => {
        if (!cancelled) {
          setCustomerName((c as any).customerName || (c as any).name || "");
        }
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [customerId, customerName]);

  useEffect(() => {
    if (!isFreeIssuePo || !customerId || customerId <= 0) return;
    let cancelled = false;
    quotationService
      .getCustomer(customerId)
      .then((c) => {
        if (cancelled) return;
        const name = (c as any).customerName || (c as any).name || "";
        if (name) setCustomerName(name);
        const email = (c as any).emailAddress || (c as any).email || "";
        const phone = (c as any).phoneNo || (c as any).phone || "";
        const address = (c as any).billingAddress || (c as any).address || "";
        if (email) setVendorEmail(email);
        if (phone) setVendorPhone((prev) => prev || phone);
        if (address) setVendorAddress(address);
        const poc = (c as any).pointsOfContact;
        if (poc && !pointOfContact) {
          try {
            const parsed = typeof poc === "string" ? JSON.parse(poc) : poc;
            if (Array.isArray(parsed) && parsed[0]?.name) {
              setPointOfContact(String(parsed[0].name));
            }
          } catch {
            /* ignore */
          }
        }
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [isFreeIssuePo, customerId]);

  const statusLower = status.toLowerCase();
  const isReceivedOrPartial = isGrnRequiredStatus(status);
  const hasAnyGrn = Boolean(grnId || grnListCount > 0);
  const pendingReceivingQty = Object.values(receivingByItem).reduce((sum, line) => sum + line.pendingQty, 0);
  /**
   * Fully received + saved as Received + at least one GRN on file.
   * Status "Received" without a GRN must stay editable so Goods Receive can be completed.
   */
  const isPoLocked =
    statusLower === "received" &&
    String(statusAtLoadRef.current || "").toLowerCase() === "received" &&
    hasAnyGrn &&
    pendingReceivingQty <= 0;
  /** After any receipt, item lines stay fixed so GRNs cannot be undermined by qty or item edits. */
  const itemsLockedAfterReceive = isPoLocked || isReceivedOrPartial || hasAnyGrn;
  const needsGrnCompletion = isReceivedOrPartial && !hasAnyGrn;
  const goodsReceiveNeedsAttention =
    !isPoLocked && isReceivedOrPartial && (needsGrnCompletion || pendingReceivingQty > 0);
  /** Customer replacement PO — no vendor, no unit price, no sales-order job line. */
  const isBlankPurchaseOrder = isFreeIssuePo || (Boolean(customerId) && !vendor);
  /** Rcvd stays for audit; Pending / Rejected columns only when non-zero. */
  const showPoReceivingCols = hasAnyGrn;

  // Once the PO is fully received and locked, Save is blocked — never keep the leave-guard dirty.
  useEffect(() => {
    if (isPoLocked) clearDirtyState();
  }, [isPoLocked]);

  /** Leave-guard / banner: locked POs are never treated as unsaved. */
  const poVendorNdaBlocked = useMemo(
    () => Boolean(vendorNdaEnabled && !isFreeIssuePo && vendor && !isVendorPoEligible(vendor)),
    [vendorNdaEnabled, isFreeIssuePo, vendor]
  );
  const vendorNdaMessage = poVendorNdaBlocked ? VENDOR_NDA_PO_BLOCK_MESSAGE : null;

  const formHasUnsavedChanges = !initialLoading && !isPoLocked && isDirty;

  useEffect(() => {
    fetchVendorNdaEnabled()
      .then(setVendorNdaEnabled)
      .catch(() => setVendorNdaEnabled(false));
  }, []);

  useEffect(() => {
    if (!vendorNdaEnabled || isFreeIssuePo) return;
    const vid = vendor?.id;
    if (!vid) return;
    let cancelled = false;
    purchaseOrderService
      .getVendor(vid)
      .then((full) => {
        if (!cancelled) setVendor((prev) => (prev ? { ...prev, ...full } : full));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh NDA fields when vendor id changes
  }, [vendorNdaEnabled, isFreeIssuePo, vendor?.id]);

  // Keep the sync ref aligned with the effective (lock-aware) dirty flag so beforeunload
  // never warns after autosave / on a fully received PO.
  if (!formHasUnsavedChanges && isDirtyRef.current) {
    isDirtyRef.current = false;
  }

  const loadReceivingInfo = async (poId: number | string, poItems: PurchaseOrderItemDto[]) => {
    try {
      const [{ receivingLines, poStatus }, grnList] = await Promise.all([
        goodsReceiptService.getPendingItems(poId),
        goodsReceiptService.listByPurchaseOrder(poId),
      ]);
      if (poStatus) {
        const normalized = normalizePoStatusLabel(poStatus);
        setStatus(normalized);
        statusAtLoadRef.current = normalized;
      }
      const fromGrns = buildReceivingLinesFromGrnList(grnList, poItems);
      const receivingMap = new Map(fromGrns.map((r) => [Number(r.poItemId), r]));
      for (const r of receivingLines ?? []) {
        const key = Number(r.poItemId);
        const grnLine = receivingMap.get(key);
        const acceptedSoFar =
          r.acceptedSoFar ?? grnLine?.acceptedSoFar ?? Math.max(0, r.orderedQty - r.pendingQty);
        const receivedSoFar = Math.max(r.receivedSoFar, grnLine?.receivedSoFar ?? 0);
        receivingMap.set(key, {
          poItemId: key,
          orderedQty: r.orderedQty,
          receivedSoFar,
          acceptedSoFar,
          pendingQty: r.pendingQty,
          rejectedSoFar: grnPoRejectedSoFar(
            receivedSoFar,
            acceptedSoFar,
            Math.max(r.rejectedSoFar ?? 0, grnLine?.rejectedSoFar ?? 0)
          ),
        });
      }
      const next: Record<
        number,
        { orderedQty: number; receivedSoFar: number; acceptedSoFar: number; pendingQty: number; rejectedSoFar: number }
      > = {};
      for (const item of poItems) {
        if (!item.id) continue;
        const line = receivingMap.get(Number(item.id));
        const ordered = Number(item.orderQuantity) || 0;
        if (line) {
          next[item.id] = {
            orderedQty: line.orderedQty,
            receivedSoFar: line.receivedSoFar,
            acceptedSoFar: line.acceptedSoFar ?? Math.max(0, line.orderedQty - line.pendingQty),
            pendingQty: line.pendingQty,
            rejectedSoFar: line.rejectedSoFar,
          };
        } else {
          next[item.id] = {
            orderedQty: ordered,
            receivedSoFar: 0,
            acceptedSoFar: 0,
            pendingQty: 0,
            rejectedSoFar: 0,
          };
        }
      }
      setReceivingByItem(next);
    } catch {
      setReceivingByItem({});
    }
  };

  const refreshGrnInfo = async (poId: number | string) => {
    const [grn, grnList] = await Promise.all([
      goodsReceiptService.getByPurchaseOrder(poId),
      goodsReceiptService.listByPurchaseOrder(poId),
    ]);
    setGrnId(grn?.id ?? null);
    setGrnStatus(grn?.status ?? null);
    setGrnListCount(grnList.length);
    return { grn, grnList };
  };

  const openGrnModal = (mode: GrnModalMode, receiptId?: number | null) => {
    if (!id) {
      toast.error("Save the Purchase Order before completing Goods Receive.");
      return;
    }
    // No GRN yet → always allow completing Goods Receive (even if status is Received).
    // Locked + GRN on file → view only.
    const finalMode: GrnModalMode = !hasAnyGrn
      ? mode === "view"
        ? "first"
        : mode
      : isPoLocked || mode === "view"
        ? "view"
        : mode;
    setSelectedLineIndex(null);
    setGrnModal({ open: true, mode: finalMode, grnId: receiptId ?? null });
  };

  const handleGrnSaved = async (result: { poStatus?: string }) => {
    if (!id) return;
    statusBeforeGrnPromptRef.current = null;
    if (result.poStatus) {
      const normalized = normalizePoStatusLabel(result.poStatus);
      setStatus(normalized);
      statusAtLoadRef.current = normalized;
    }
    await refreshGrnInfo(id);
    await loadReceivingInfo(id, items);
    setGrnRefreshKey((k) => k + 1);
    grnPromptedOnLoadRef.current = true;
    // Receiving persists PO status on the server. Clear dirty so a subsequent lock
    // (fully received) cannot trap the unsaved-changes guard with no way to Save.
    clearDirtyState();
  };

  const handleGrnModalClose = () => {
    const revertTo = statusBeforeGrnPromptRef.current;
    statusBeforeGrnPromptRef.current = null;
    setGrnModal((prev) => ({ ...prev, open: false }));
    if (revertTo == null) return;
    setStatus(revertTo);
    // Drop dirty if reverting status was the only pending change.
    window.setTimeout(() => {
      try {
        const fingerprint = JSON.stringify(buildSavePayload());
        if (fingerprint === savedPoFingerprintRef.current) {
          clearDirtyState();
        }
      } catch {
        /* ignore */
      }
    }, 0);
  };

  const handleStatusChange = async (nextStatus: string) => {
    if (isPoLocked) {
      toast.error("This purchase order is fully received and locked. No further changes are allowed.");
      return;
    }

    const isCurrentlyReceived =
      String(statusAtLoadRef.current || "").toLowerCase() === "received" ||
      String(statusAtLoadRef.current || "").toLowerCase() === "partially received" ||
      String(_grnStatus || "").toLowerCase() === "received" ||
      String(_grnStatus || "").toLowerCase() === "partially received";

    if (nextStatus === "Cancelled" && isCurrentlyReceived) {
      toast.error("Cannot cancel a purchase order that has already been received or partially received.");
      return;
    }

    if (
      freeIssueBlocksPoProgress &&
      String(status || "Draft").toLowerCase() === "draft" &&
      String(nextStatus || "").toLowerCase() !== "draft"
    ) {
      toast.error(
        `Customer free-issue material for this subcontracted job has not arrived yet${freeIssueExpectedDate ? ` (ETA: ${freeIssueExpectedDate})` : ""
        }. Keep the purchase order in Draft until a Free Issue GRN is created.`
      );
      return;
    }

    const previousStatus = status;
    setStatus(nextStatus);
    markDirty();

    if (!isGrnRequiredStatus(nextStatus)) return;

    const poId = id ? Number(id) : null;
    if (!poId) {
      toast.error("Save the Purchase Order before completing Goods Receive.");
      return;
    }

    try {
      const { grn, grnList } = await refreshGrnInfo(poId);
      const nextLower = nextStatus.toLowerCase();

      if (nextLower === "partially received" && grnList.length === 0) {
        statusBeforeGrnPromptRef.current = previousStatus;
        openGrnModal("first");
        return;
      }

      if (nextLower === "received") {
        statusBeforeGrnPromptRef.current = previousStatus;
        openGrnModal(grn ? "edit" : "first", grn?.id);
      }
    } catch {
      // Status change still applies even if GRN lookup fails.
    }
  };

  useEffect(() => {
    if (isEdit) return;
    const raw = sessionStorage.getItem(PENDING_SUBCONTRACT_PO_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as { orderId: number; itemId: number; jobId: number; saved?: boolean };
      if (!parsed.saved) pendingJobRollbackRef.current = parsed;
    } catch {
      sessionStorage.removeItem(PENDING_SUBCONTRACT_PO_KEY);
    }
  }, [isEdit]);

  useEffect(() => {
    if (!isEdit || !id || initialLoading) return;

    const openGrnParam = searchParams.get("openGrn");
    if (openGrnParam) {
      if (!isGrnRequiredStatus(status)) return;
      grnPromptedOnLoadRef.current = true;
      if (isPoLocked && hasAnyGrn) {
        openGrnModal("view", grnId);
      } else {
        openGrnModal(openGrnParam === "new" ? "new" : "first");
      }
      navigate(`/purchase-orders/edit/${id}`, { replace: true });
      return;
    }

    // Prompt Goods Receive when status requires it and none exists yet
    if (grnPromptedOnLoadRef.current) return;
    if (isPoLocked && hasAnyGrn) return;
    if (!isGrnRequiredStatus(status) || hasAnyGrn) return;

    grnPromptedOnLoadRef.current = true;
    openGrnModal("first");
  }, [isEdit, id, initialLoading, searchParams, status, grnId, grnListCount, isPoLocked, hasAnyGrn]);

  useEffect(() => {
    let cancelled = false;
    const fetchPo = async () => {
      try {
        const po = await purchaseOrderService.getById(id!);
        if (cancelled) return;
        setPoNumber(po.poNumber || "");
        setXeroPoId(po.xeroPoId || null);
        setVendor(po.vendor || null);
        setVendorName(po.vendor?.vendorName || "");
        setVendorEmail(po.vendor?.emailAddress || "");
        setVendorPhone(po.vendorPhone || po.vendor?.phoneNo || "");
        const loadedStatus = normalizePoStatusLabel(po.status || "Draft");
        setStatus(loadedStatus);
        statusAtLoadRef.current = loadedStatus;
        setPoType(po.poType || "Standard");
        setCreatedDate((po.createdDate || "").toString().split("T")[0]);
        setNotesToVendor(po.notesToVendor || "");
        setRequiredDocumentation(parseRequiredDocumentation(po.requiredDocumentation));
        setShipTo(po.shipTo || DEFAULT_PO_COMPANY_ADDRESS);
        setBillTo(po.billTo || DEFAULT_PO_COMPANY_ADDRESS);
        setQuoteRef(sanitizeUserFacingRef(po.quoteRef));
        setPointOfContact(po.pointOfContact || "");
        setLeadTimeDays(po.leadTimeDays != null ? String(po.leadTimeDays) : "");

        if (po.currencyCode) setCurrencyCode(po.currencyCode);
        if (po.priority) setPriority(po.priority);
        if (po.shippingMethod) setShippingMethod(po.shippingMethod);
        if (po.paymentTerms) setPaymentTerms(po.paymentTerms);
        if (po.vendorAddress) setVendorAddress(po.vendorAddress);
        if (po.vendorSpecialty) setVendorSpecialty(po.vendorSpecialty);

        if (po.attachments) setFiles(parseAttachments(po.attachments));
        if (po.vendor?.pointsOfContact) setPocList(parsePoc(po.vendor.pointsOfContact));

        const loadedDiscountType = po.discountType === "percent" ? "percent" : "amount";
        const loadedDiscountValue = Number(po.discountValue) || Number(po.discount) || 0;
        setDiscountType(loadedDiscountType);
        setDiscountValue(loadedDiscountValue);
        setDiscountEnabled(loadedDiscountValue > 0 || Number(po.discount) > 0);
        setIncludeTax(po.includeTax !== false);
        setShippingCost(Number(po.shippingCost) || 0);
        setCertificationCharge(Number(po.certificationsCharge) || 0);
        setCertificationTitle(po.certificationsTitle || "");
        const creatorName = po.createdByUserName || po.created_by_user_name || "";
        setRaisedBy(creatorName);
        setRaisedByAvatarUrl(po.createdByUserAvatarUrl || null);
        setRaisedByAvatarPresetId(po.createdByUserAvatarPresetId ?? null);
        setItems(
          await (async () => {
            const mapped = (po.items || []).map((it) => ({
              id: it.id,
              itemNumber: it.itemNumber || "",
              itemDescription: it.itemDescription || "",
              unitPrice: Number(it.unitPrice) || 0,
              orderQuantity: Number(it.orderQuantity) || 1,
              pieces: Number(it.pieces) || Number(it.orderQuantity) || 1,
              subtotal: Number(it.subtotal) || 0,
              itemNotes: it.itemNotes || "",
              expectedReceiveDate: it.expectedReceiveDate
                ? String(it.expectedReceiveDate).split("T")[0]
                : "",
              itemId: it.itemId ?? null,
            }));

            // Enrich name-only lines from catalog (subtitle / supplementary / notes)
            const catalogIds = [
              ...new Set(
                mapped
                  .map((it) => Number(it.itemId))
                  .filter((id) => Number.isFinite(id) && id > 0)
              ),
            ];
            if (!catalogIds.length) return mapped;

            const catalogEntries = await Promise.all(
              catalogIds.map(async (cid) => {
                try {
                  const cat = await itemService.getById(cid);
                  return [cid, cat] as const;
                } catch {
                  return [cid, null] as const;
                }
              })
            );
            const catalogById = new Map(catalogEntries);
            const poDescById = await loadPoCatalogDescriptionsByIds(
              (cid) => itemService.getById(cid),
              catalogIds
            );

            return mapped.map((it) => {
              const cat = it.itemId ? catalogById.get(Number(it.itemId)) : null;
              const itemSubtitle = String(cat?.itemSubtitle || "").trim();
              if (!cat) return { ...it, itemSubtitle };
              const cid = Number(it.itemId);
              const v2Desc = poDescById.get(cid);
              if (v2Desc) {
                return { ...it, itemSubtitle, itemDescription: v2Desc };
              }
              const parsed = splitPoItemDescription(it.itemDescription);
              const catalogDesc = resolveItemSecondaryDescription(cat);
              if (parsed.description || !catalogDesc) return { ...it, itemSubtitle };
              return {
                ...it,
                itemSubtitle,
                itemDescription: formatCatalogPoItemDescription(cat),
              };
            });
          })()
        );
        if (po.linked_sales_order_id) {
          setLinkedSO({ id: po.linked_sales_order_id, sales_order_number: po.linked_sales_order_number });
        }
        setLinkedJobId(po.linked_job_id ?? po.salesOrderItemJobId ?? null);
        const jobIdForSource = po.linked_job_id ?? po.salesOrderItemJobId ?? null;
        if (jobIdForSource) {
          try {
            const linkedJob = await jobService.getById(jobIdForSource);
            subcontractSourceVendorRef.current = {
              quotationVendorName: linkedJob.quotation_vendor_name ?? null,
              salesOrderVendorName: linkedJob.source_vendor_name ?? linkedJob.vendor_name ?? null,
              initialPoVendorId: po.vendor?.id ?? null,
            };
          } catch {
            subcontractSourceVendorRef.current = {
              initialPoVendorId: po.vendor?.id ?? null,
            };
          }
        }
        if (po.linked_quotation_id) {
          setLinkedQuotation({ id: po.linked_quotation_id, quotation_number: po.linked_quotation_number });
        }
        setFreeIssueBlocksPoProgress(!!po.free_issue_blocks_po_progress);
        setFreeIssueExpectedDate(po.free_issue_expected_date ? String(po.free_issue_expected_date).slice(0, 10) : null);
        setCustomerId(po.customerId ? Number(po.customerId) : null);
        setIsFreeIssuePo(!!po.customerId);
        setCustomerName(
          (po as any).customer_name ||
          (po as any).customer?.customerName ||
          ""
        );

        setGrnId(po.grnId || null);
        setGrnStatus(po.grnStatus || null);
        try {
          const { grnList } = await refreshGrnInfo(id!);
          if (isGrnRequiredStatus(loadedStatus) || grnList.length > 0) {
            await loadReceivingInfo(id!, (po.items || []).map((it) => ({
            id: it.id,
            itemNumber: it.itemNumber || "",
            itemDescription: it.itemDescription || "",
            unitPrice: Number(it.unitPrice) || 0,
            orderQuantity: Number(it.orderQuantity) || 1,
            pieces: Number(it.pieces) || Number(it.orderQuantity) || 1,
            subtotal: Number(it.subtotal) || 0,
          })));
          }
        } catch {
          setGrnListCount(po.grnId ? 1 : 0);
        }
      } catch (err: any) {
        console.error(err);
        toast.error("Failed to load purchase order");
        navigate("/purchase-orders");
      } finally {
        if (!cancelled) {
          setInitialLoading(false);
          clearDirtyState();
        }
      }
    };

    if (isEdit && id) {
      fetchPo();
    } else {
      (async () => {
        // Clear any leftover edit-session state when opening Create PO
        setVendor(null);
        setVendorName("");
        setVendorEmail("");
        setVendorPhone("");
        setStatus("Draft"); // po-change2: default Draft
        statusAtLoadRef.current = "Draft";
        setPoType("");
        setNotesToVendor("");
        setPendingComments([]);
        setRequiredDocumentation([]);
        setQuoteRef("");
        setPointOfContact("");
        setPocList([]);
        setLeadTimeDays("");
        setCurrencyCode("");
        setPriority("");
        setCreatedDate("");
        setShipTo("");
        setBillTo("");
        setShippingMethod("");
        setPaymentTerms("");
        setVendorAddress("");
        setVendorSpecialty("");
        setFiles([]);
        setIncludeTax(true);
        setRaisedBy("");
        setRaisedByAvatarUrl(null);
        setRaisedByAvatarPresetId(null);
        setItems([]);
        setLinkedSO(null);
        setLinkedJobId(null);
        setLinkedQuotation(null);
        setShowRightItemCard(false);
        setGrnId(null);
        setGrnStatus(null);
        setGrnListCount(0);
        setReceivingByItem({});
        setGrnModal({ open: false, mode: "first" });
        setSelectedLineIndex(null);
        setActiveTab("details");
        setShowComments(false);
        setCommentCount(0);
        poSavedRef.current = false;
        createdPoIdRef.current = null;
        isSavingRef.current = false;
        grnPromptedOnLoadRef.current = false;
        pendingJobRollbackRef.current = null;

        try {
          const res = await api.get("/api/auth/me");
          const u = res.data?.user;
          if (!cancelled && u) {
            setRaisedBy(u.fullName || u.email || "");
            setRaisedByAvatarUrl(u.profileImage || null);
            setRaisedByAvatarPresetId(u.avatarPresetId || null);
          }
        } catch {
          /* ignore */
        }

        try {
          const next = await purchaseOrderService.getNextNumber();
          if (!cancelled) {
            setPoNumber(next);
          }
        } catch {
          /* ignore */
        }

        const vendorIdParam = searchParams.get("vendor_id");
        const qJobId = searchParams.get("operation_job_id") || searchParams.get("job_id");
        const jobNumberParam = searchParams.get("job_number");
        const parentItemTitleParam = searchParams.get("parent_item_title");
        const componentNameParam = searchParams.get("component_name");
        const poTypeParam = searchParams.get("po_type");
        const isSubcontractPo =
          searchParams.get("subcontract") === "1" ||
          poTypeParam?.toLowerCase() === "subcontractor";
        // Purchase Planning links buy BOM material for the job — never a subcontract production PO,
        // even when the linked job is hybrid / has a vendor (else the GRN skips stock posting).
        const isPlanningMaterialPo = searchParams.get("planning") === "1" && !isSubcontractPo;
        const operationNameParam = searchParams.get("operation_name");
        const operationSequenceParam = searchParams.get("operation_sequence");
        const parentJobIdParam = searchParams.get("parent_job_id");
        const parentJobNumberParam = searchParams.get("parent_job_number");
        const salesOrderIdParam = searchParams.get("sales_order_id");
        const itemTitle = searchParams.get("item_title");
        const unitPrice = Number(searchParams.get("unit_price") || 0);
        const quantity = Math.max(1, Number(searchParams.get("quantity") || 1));
        const isFreeIssueParam = searchParams.get("is_free_issue") === "1";
        const isReplacementParam = searchParams.get("is_replacement") === "1";
        if (isReplacementParam) {
          setIsReplacement(true);
        }
        const customerIdParam = searchParams.get("customer_id");
        const customerNameParam = searchParams.get("customer_name");

        let resolvedJobNumber = jobNumberParam;
        let resolvedParentItemTitle = parentItemTitleParam || itemTitle;
        let isDetectedSubcontract = isSubcontractPo;

        if (isFreeIssueParam) {
          setIsFreeIssuePo(true);
        }
        const parsedCustomerId = customerIdParam ? Number(customerIdParam) : NaN;
        if (Number.isFinite(parsedCustomerId) && parsedCustomerId > 0) {
          setCustomerId(parsedCustomerId);
        }
        if (customerNameParam) {
          setCustomerName(customerNameParam);
        }

        if (isFreeIssueParam) {
          setPoType("Standard");
        } else if (poTypeParam) {
          setPoType(poTypeParam);
        } else if (isSubcontractPo) {
          setPoType("Subcontractor");
        }

        if (!cancelled && vendorIdParam && !isFreeIssueParam) {
          try {
            const v = await purchaseOrderService.getVendor(vendorIdParam);
            if (!cancelled) {
              setVendor(v);
              setVendorName(v.vendorName || (v as any).name || "");
              setVendorEmail(v.emailAddress || (v as any).email || "");
              setVendorPhone(v.phoneNo || (v as any).phone || "");
              if (v.pointsOfContact) setPocList(parsePoc(v.pointsOfContact));
            }
          } catch {
            /* ignore */
          }
        }

        if (!cancelled && salesOrderIdParam) {
          try {
            const so = await salesOrderService.getById(salesOrderIdParam);
            if (!cancelled) {
              setLinkedSO({
                id: so.id,
                sales_order_number: so.sales_order_number || `SO-${so.id}`,
              });
              if (isFreeIssueParam) {
                const soCustomerId = Number((so as any).customer_id ?? (so as any).customerId ?? 0);
                if (soCustomerId > 0 && !(Number.isFinite(parsedCustomerId) && parsedCustomerId > 0)) {
                  setCustomerId(soCustomerId);
                }
                const soCustomerName =
                  (so as any).customer_name ||
                  (so as any).customer?.customerName ||
                  (so as any).customer?.name ||
                  null;
                if (soCustomerName && !customerNameParam) {
                  setCustomerName(soCustomerName);
                }
              }
              const q = so.quotation ?? (so.quotation_id ? { id: so.quotation_id } : null);
              if (q?.id) {
                setLinkedQuotation({
                  id: q.id,
                  quotation_number: (q as { quotation_number?: string }).quotation_number,
                });
              }
            }
          } catch {
            if (!cancelled) {
              setLinkedSO({ id: Number(salesOrderIdParam), sales_order_number: `SO #${salesOrderIdParam}` });
            }
          }
        }

        if (!cancelled && qJobId) {
          setLinkedJobId(Number(qJobId));
          try {
            const linkedJob = await jobService.getById(qJobId);
            if (!cancelled) {
              resolvedJobNumber = linkedJob.job_number || resolvedJobNumber;
              resolvedParentItemTitle =
                parentItemTitleParam || linkedJob.item_title || resolvedParentItemTitle;

              isDetectedSubcontract =
                !isFreeIssueParam &&
                !isPlanningMaterialPo &&
                (isSubcontractPo ||
                  Boolean(linkedJob.is_fully_subcontracted) ||
                  (linkedJob as any).sourceType === "subcontract_full" ||
                  (linkedJob as any).sourceType === "subcontract_remaining" ||
                  (linkedJob as any).sourceType === "subcontract_operations" ||
                  Boolean(linkedJob.vendor_id));

              if (isDetectedSubcontract) {
                setPoType("Subcontractor");
              }

              if (isFreeIssueParam) {
                const jobCustomerId = Number(linkedJob.customer_id ?? 0);
                if (jobCustomerId > 0 && !(Number.isFinite(parsedCustomerId) && parsedCustomerId > 0)) {
                  setCustomerId(jobCustomerId);
                }
                if (linkedJob.customer_name && !customerNameParam) {
                  setCustomerName(linkedJob.customer_name);
                }
                if (linkedJob.sales_order_id && !salesOrderIdParam) {
                  setLinkedSO({
                    id: linkedJob.sales_order_id,
                    sales_order_number: linkedJob.sales_order_number || `SO-${linkedJob.sales_order_id}`,
                  });
                }
              }

              // Autofill vendor from the operation job when URL vendor_id is missing
              if (isDetectedSubcontract && !vendorIdParam && linkedJob.vendor_id) {
                try {
                  const v = await purchaseOrderService.getVendor(String(linkedJob.vendor_id));
                  if (!cancelled) {
                    setVendor(v);
                    setVendorName(v.vendorName || (v as any).name || "");
                    setVendorEmail(v.emailAddress || (v as any).email || "");
                    setVendorPhone(v.phoneNo || (v as any).phone || "");
                    if (v.pointsOfContact) setPocList(parsePoc(v.pointsOfContact));
                  }
                } catch {
                  /* ignore */
                }
              }
            }
          } catch {
            if (isSubcontractPo) setPoType("Subcontractor");
          }
        }

        const isSubcontractNote =
          !isFreeIssueParam &&
          !isPlanningMaterialPo &&
          (isDetectedSubcontract ||
            (componentNameParam && resolvedParentItemTitle && componentNameParam.trim().toLowerCase() === resolvedParentItemTitle.trim().toLowerCase()));

        const jobDraftNote =
          qJobId && isSubcontractPo && operationNameParam
            ? buildSubcontractOperationPoNote({
              parentJobId: parentJobIdParam || qJobId,
              parentJobNumber: parentJobNumberParam || resolvedJobNumber,
              operationName: operationNameParam || itemTitle,
              sequence: operationSequenceParam ? Number(operationSequenceParam) : null,
              itemTitle: resolvedParentItemTitle,
            })
            : qJobId
              ? buildJobPurchaseOrderNote({
                jobId: qJobId,
                jobNumber: resolvedJobNumber,
                parentItemTitle: resolvedParentItemTitle,
                componentName: componentNameParam || itemTitle,
                multipleComponents: searchParams.get("multi_shortage") === "1",
                isSubcontract: Boolean(isSubcontractNote),
              })
              : "";

        if (!cancelled && qJobId && jobDraftNote) {
          setNotesToVendor(jobDraftNote);
        }

        const shortageDraft = readJobShortagePoDraft();
        // The draft is shared across tabs, so only use it for the item this link is for.
        const storedPlanningDraft =
          searchParams.get("planning") === "1" ? readPlanningPoDraft() : null;
        const planningDraft =
          storedPlanningDraft &&
          String(storedPlanningDraft.itemId) === String(searchParams.get("item_id") ?? storedPlanningDraft.itemId)
            ? storedPlanningDraft
            : null;
        const draftLines =
          shortageDraft && String(shortageDraft.jobId) === String(qJobId)
            ? shortageDraft.lines
            : null;

        if (!cancelled && draftLines?.length) {
          try {
            const poDescByComponentId = await loadPoCatalogDescriptionsByIds(
              (cid) => itemService.getById(cid),
              draftLines.map((line) => line.componentItemId)
            );
            const poLines = await Promise.all(
              draftLines.map(async (line) => {
                let itemNumber = "";
                try {
                  const catalog = await itemService.getById(line.componentItemId);
                  itemNumber = catalog.itemId || (catalog.id != null ? `IT#${String(catalog.id).padStart(4, "0")}` : "");
                } catch {
                  itemNumber = `IT#${String(line.componentItemId).padStart(4, "0")}`;
                }
                const qty = Math.max(1, Number(line.quantity) || 1);
                const price = Number(line.unitPrice) || 0;
                const itemDescription =
                  poDescByComponentId.get(line.componentItemId) ||
                  line.componentName;
                const lineNote = buildJobPurchaseOrderNote({
                  jobId: qJobId!,
                  jobNumber: resolvedJobNumber,
                  parentItemTitle: resolvedParentItemTitle,
                  componentName: itemDescription,
                });
                return {
                  itemNumber,
                  itemDescription,
                  unitPrice: price,
                  orderQuantity: qty,
                  pieces: qty,
                  subtotal: round2(price * qty),
                  itemNotes: lineNote,
                  expectedReceiveDate: "",
                  itemId: line.componentItemId,
                };
              })
            );
            setItems(poLines);
            clearJobShortagePoDraft();
          } catch {
            /* fall through to single-line URL draft */
          }
        } else if (!cancelled && planningDraft) {
          setNotesToVendor(planningDraft.note);
          if (planningDraft.linkedSalesOrders[0]?.jobId) {
            setLinkedJobId(planningDraft.linkedSalesOrders[0].jobId);
          }
          const qty = Math.max(1, Math.ceil(planningDraft.netRequiredQty));
          const price = Number(planningDraft.unitPrice) || 0;
          try {
            const cat = await itemService.getById(planningDraft.itemId);
            const planningDesc = await loadPoCatalogItemDescription(
              (cid) => itemService.getById(cid),
              planningDraft.itemId,
              planningDraft.itemName
            );
            if (!cancelled) {
              setItems([
                {
                  itemNumber: cat.itemId || String(planningDraft.itemId),
                  itemDescription: planningDesc,
                  unitPrice: price || Number(cat.perUnitPrice) || 0,
                  orderQuantity: qty,
                  pieces: qty,
                  subtotal: round2((price || Number(cat.perUnitPrice) || 0) * qty),
                  itemNotes: planningDraft.note,
                  expectedReceiveDate: "",
                  itemId: planningDraft.itemId,
                },
              ]);
              clearPlanningPoDraft();
            }
          } catch {
            if (!cancelled) {
              setItems([
                {
                  itemNumber: String(planningDraft.itemId),
                  itemDescription: planningDraft.itemName,
                  unitPrice: price,
                  orderQuantity: qty,
                  pieces: qty,
                  subtotal: round2(price * qty),
                  itemNotes: planningDraft.note,
                  expectedReceiveDate: "",
                  itemId: planningDraft.itemId,
                },
              ]);
              clearPlanningPoDraft();
            }
          }
        } else if (!cancelled && itemTitle) {
          const subtotal = unitPrice * quantity;
          let catalogItemId: number | null = null;
          let itemNumber = "";
          // Purchase planning links pass the catalog item as item_id. Without it the PO line
          // has no catalog item, so it never counts as Incoming and its GRN posts no stock.
          const catalogItemIdParam =
            searchParams.get("catalog_item_id") ||
            (searchParams.get("planning") === "1" ? searchParams.get("item_id") : null);
          let itemDescription = itemTitle;
          if (catalogItemIdParam && /^\d+$/.test(catalogItemIdParam)) {
            catalogItemId = Number(catalogItemIdParam);
            try {
              const catalog = await itemService.getById(catalogItemId);
              itemNumber = catalog.itemId || itemNumber;
            } catch {
              /* ignore */
            }
            itemDescription = await loadPoCatalogItemDescription(
              (cid) => itemService.getById(cid),
              catalogItemId,
              itemTitle || ""
            );
          }
          setItems([
            {
              itemNumber,
              itemDescription,
              unitPrice,
              orderQuantity: quantity,
              pieces: quantity,
              subtotal,
              itemNotes: jobDraftNote || `Sourcing for Job ${resolvedJobNumber || `#${qJobId}`}`,
              expectedReceiveDate: "",
              itemId: catalogItemId,
            },
          ]);
        }

        if (!cancelled) {
          setInitialLoading(false);
          clearDirtyState();
        }
      })();
    }
    return () => { cancelled = true; };
  }, [id, isEdit, navigate, searchParams]);

  const itemsSubtotal = useMemo(() => items.reduce((s, it) => s + (Number(it.subtotal) || 0), 0), [items]);
  const discountAmount = useMemo(
    () => (discountEnabled ? resolveDiscountAmount(itemsSubtotal, discountType, discountValue) : 0),
    [discountEnabled, discountType, discountValue, itemsSubtotal]
  );
  const taxAmount = useMemo(
    () =>
      includeTax
        ? round2(Math.max(0, itemsSubtotal + shippingCost + certificationCharge - discountAmount) * 0.2)
        : 0,
    [itemsSubtotal, shippingCost, certificationCharge, discountAmount, includeTax]
  );
  const grandTotal = useMemo(() => itemsSubtotal - discountAmount + taxAmount + shippingCost + certificationCharge, [itemsSubtotal, discountAmount, taxAmount, shippingCost, certificationCharge]);

  const selectVendor = async (v: Vendor) => {
    const prevSource = subcontractSourceVendorRef.current;
    const vendorChangeNote =
      prevSource.quotationVendorName || prevSource.salesOrderVendorName
        ? buildPoVendorChangeNote({
          quotationVendorName: prevSource.quotationVendorName,
          salesOrderVendorName: prevSource.salesOrderVendorName,
          purchaseOrderVendorName: v.vendorName || (v as any).name || "",
        })
        : null;
    if (
      vendorChangeNote &&
      prevSource.initialPoVendorId != null &&
      Number(v.id) !== Number(prevSource.initialPoVendorId)
    ) {
      setNotesToVendor((prev) =>
        prev.includes(vendorChangeNote) ? prev : prev ? `${prev}\n\n${vendorChangeNote}` : vendorChangeNote
      );
    }

    try {
      const full = await purchaseOrderService.getVendor(v.id);
      setVendor({ ...v, ...full });
      setVendorName(full.vendorName || v.vendorName);
      setVendorEmail(full.emailAddress || v.emailAddress || "");
      setVendorPhone(full.phoneNo || v.phoneNo || "");
      setVendorAddress(full.address || v.address || full.billingAddress || "");
      // Keep company Bill To / Ship To defaults — do not replace with vendor address.
      if (full.paymentTerms || (v as any).paymentTerms) setPaymentTerms(full.paymentTerms || (v as any).paymentTerms || "");
      if ((full as any).currencyCode || (v as any).currencyCode) setCurrencyCode((full as any).currencyCode || (v as any).currencyCode || "GBP");
      if ((full as any).shippingMethod || (v as any).shippingMethod) setShippingMethod((full as any).shippingMethod || (v as any).shippingMethod || "");
      if ((full as any).specialty || (v as any).specialty) setVendorSpecialty((full as any).specialty || (v as any).specialty || "");

      setPocList(parsePoc(full.pointsOfContact || v.pointsOfContact));
      setPointOfContact(full.pointOfContact || "");
    } catch {
      setVendor(v);
      setVendorName(v.vendorName);
      setVendorEmail(v.emailAddress || "");
      setVendorPhone(v.phoneNo || "");
      setVendorAddress(v.address || "");
      if ((v as any).paymentTerms) setPaymentTerms((v as any).paymentTerms || "");
      if ((v as any).currencyCode) setCurrencyCode((v as any).currencyCode || "GBP");
      if ((v as any).shippingMethod) setShippingMethod((v as any).shippingMethod || "");
      if ((v as any).specialty) setVendorSpecialty((v as any).specialty || "");
      setPocList(parsePoc(v.pointsOfContact));
    }
  };

  const onPocChange = (name: string) => {
    setPointOfContact(name);
    const poc = pocList.find((p) => p.fullName === name);
    if (poc) {
      if (poc.phoneNumber) setVendorPhone(poc.phoneNumber);
      if (poc.email) setVendorEmail(poc.email);
    }
  };

  const openPoCreateItem = useCallback(() => {
    if (itemsLockedAfterReceive) return;
    setSelectedLineIndex(null);
    setShowRightItemCard(true);
  }, [itemsLockedAfterReceive]);

  const appendPoLineFromCreatePayload = useCallback(
    async (payload: PurchaseOrderCreateLinePayload) => {
      if (itemsLockedAfterReceive) return;
      const qty = payload.orderQuantity;
      const price = payload.unitPrice;
      const fallbackDesc = payload.itemDescription;
      const itemDescription =
        payload.itemId != null
          ? await loadPoCatalogItemDescription(
              (cid) => itemService.getById(cid),
              payload.itemId,
              fallbackDesc
            )
          : fallbackDesc;
      setItems((prev) => {
        const attachNote =
          payload.attachments.length > 0
            ? payload.attachments.map((f) => f.path).filter(Boolean).join("\n")
            : "";
        const nextLine = {
          key: uid(),
          itemNumber: payload.itemNumber,
          itemSubtitle: payload.itemSubtitle || "",
          itemDescription,
          unitPrice: price,
          orderQuantity: qty,
          pieces: qty,
          subtotal: round2(price * qty),
          itemId: payload.itemId,
          itemNotes: attachNote,
        } as PurchaseOrderItemDto & { key?: string };
        const next = [...prev, nextLine];
        setSelectedLineIndex(next.length - 1);
        return next;
      });
      setShowRightItemCard(false);
      markDirty();
      toast.success("Item added to purchase order.");
    },
    [itemsLockedAfterReceive, markDirty]
  );

  const refreshPoNumber = async (afterNumber?: string) => {
    try {
      const next = await purchaseOrderService.getNextNumber(afterNumber || poNumber);
      if (next) {
        userEditedPoNumberRef.current = false;
        setPoNumber(next);
      }
      return next;
    } catch {
      return null;
    }
  };

  const applyHistoryHighlight = useCallback(
    (payload: { itemIds: number[]; fields: string[]; orderFields: string[] }) => {
      if (historyHighlightTimerRef.current) {
        clearTimeout(historyHighlightTimerRef.current);
      }
      const orderFields = payload.orderFields?.length
        ? payload.orderFields
        : (payload.fields || []).filter((f) => PO_HISTORY_ORDER_FIELDS.has(f));
      const itemFields = (payload.fields || []).filter((f) => !PO_HISTORY_ORDER_FIELDS.has(f));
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
        const tutorial = PO_HISTORY_FIELD_TUTORIAL[historyHighlight.orderFields[0]];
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
          `[data-po-item-id="${historyHighlight.itemKeys[0]}"]`
        );
        if (row) {
          row.scrollIntoView({ behavior: "smooth", block: "center" });
        } else {
          document.getElementById("posec-items")?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }
      }
    };
    const t = window.setTimeout(scrollTo, 200);
    return () => window.clearTimeout(t);
  }, [historyHighlight]);

  const applyHistoryVersionToForm = useCallback(
    (version: PurchaseOrderHistoryVersion): boolean => {
      let applied = 0;
      let skippedLegacy = 0;
      const linePatches = new Map<string, Partial<PurchaseOrderItemDto>>();
      const linesToRemove = new Set<number>();
      const linesToAdd: PurchaseOrderItemDto[] = [];

      for (const e of version.entries || []) {
        if (e.changeType === "add" && e.poItemId != null) {
          linesToRemove.add(Number(e.poItemId));
          applied += 1;
          continue;
        }

        if (e.changeType === "remove") {
          const snap = parseHistoryItemSnapshot(e.oldValue);
          if (!historySnapshotHasUsableLine(snap)) {
            skippedLegacy += 1;
            continue;
          }
          const qty = Math.max(0, parseInt(String(snap!.orderQuantity ?? snap!.quantity ?? 0), 10) || 0);
          const unitPrice = Number(snap!.unitPrice ?? snap!.price) || 0;
          linesToAdd.push({
            key: uid(),
            itemNumber: String(snap!.itemNumber || "ITEM"),
            itemDescription: String(
              snap!.itemDescription || e.itemTitle || "Item"
            ),
            unitPrice,
            orderQuantity: qty || 1,
            pieces: Number(snap!.pieces) || qty || 1,
            subtotal: round2(unitPrice * (qty || 1)),
            accountingCode: (snap!.accountingCode as string) || null,
            itemNotes: (snap!.itemNotes as string) || "",
            expectedReceiveDate: snap!.expectedReceiveDate
              ? String(snap!.expectedReceiveDate).split("T")[0]
              : "",
            itemId: snap!.itemId != null ? Number(snap!.itemId) : null,
          } as PurchaseOrderItemDto & { key?: string });
          applied += 1;
          continue;
        }

        if (e.changeType !== "update" || !e.fieldName) continue;
        const field = e.fieldName;
        const oldVal = e.oldValue;

        if (e.poItemId == null) {
          if (field === "currency_code" && oldVal) {
            setCurrencyCode(oldVal);
            applied += 1;
          } else if (field === "priority" && oldVal) {
            setPriority(oldVal);
            applied += 1;
          } else if (field === "status" && oldVal) {
            setStatus(normalizePoStatusLabel(oldVal));
            applied += 1;
          } else if (field === "payment_terms") {
            setPaymentTerms(oldVal || "");
            applied += 1;
          } else if (field === "po_type" && oldVal) {
            setPoType(oldVal);
            applied += 1;
          } else if (field === "shipping_method") {
            setShippingMethod(oldVal || "");
            applied += 1;
          } else if (field === "notes_to_vendor") {
            setNotesToVendor(oldVal || "");
            applied += 1;
          } else if (field === "point_of_contact") {
            setPointOfContact(oldVal || "");
            applied += 1;
          } else if (field === "lead_time_days") {
            setLeadTimeDays(oldVal != null ? String(oldVal) : "");
            applied += 1;
          }
          continue;
        }

        const lineKey = String(e.poItemId);
        const patch = linePatches.get(lineKey) || {};
        if (field === "order_quantity") {
          const qty = Math.max(0, parseInt(String(oldVal), 10) || 0);
          patch.orderQuantity = qty;
          patch.pieces = qty;
        } else if (field === "unit_price") {
          patch.unitPrice = Number(oldVal) || 0;
        } else if (field === "item_description" && oldVal) {
          patch.itemDescription = oldVal;
        } else if (field === "item_notes") {
          patch.itemNotes = oldVal || "";
        } else if (field === "expected_receive_date") {
          patch.expectedReceiveDate = oldVal ? String(oldVal).split("T")[0] : "";
        } else {
          continue;
        }
        linePatches.set(lineKey, patch);
        applied += 1;
      }

      if (linesToRemove.size || linePatches.size || linesToAdd.length) {
        setItems((prev) => {
          let next = prev.filter((it) => !(it.id != null && linesToRemove.has(Number(it.id))));
          if (linePatches.size) {
            next = next.map((it) => {
              if (!it.id) return it;
              const patch = linePatches.get(String(it.id));
              if (!patch) return it;
              const merged = { ...it, ...patch };
              merged.subtotal = round2(Number(merged.unitPrice || 0) * Number(merged.orderQuantity || 0));
              return merged;
            });
          }
          if (linesToAdd.length) {
            const existingFingerprints = new Set(
              next.map(
                (it) =>
                  `${String(it.itemDescription || "").toLowerCase()}|${it.orderQuantity}|${Number(it.unitPrice).toFixed(2)}`
              )
            );
            for (const line of linesToAdd) {
              const fp = `${String(line.itemDescription || "").toLowerCase()}|${line.orderQuantity}|${Number(line.unitPrice).toFixed(2)}`;
              if (existingFingerprints.has(fp)) continue;
              next = [...next, line];
              existingFingerprints.add(fp);
            }
          }
          return next;
        });
      }

      if (applied > 0) {
        markDirty();
        showSuccessToast(
          `Restored ${applied} change${applied === 1 ? "" : "s"} to the form. Autosave will keep them.`
        );
        applyHistoryHighlight({
          itemIds: [
            ...[...linePatches.keys()].map(Number).filter((n) => Number.isFinite(n)),
            ...[...linesToRemove],
          ],
          fields: [
            ...new Set(
              (version.entries || [])
                .map((e) => e.fieldName)
                .filter((f): f is string => Boolean(f) && f !== "snapshot")
            ),
          ],
          orderFields: [
            ...new Set(
              (version.entries || [])
                .filter((e) => e.poItemId == null && e.fieldName)
                .map((e) => String(e.fieldName))
            ),
          ],
        });
        return true;
      }

      toast.error(
        skippedLegacy > 0
          ? "This history entry has no full line snapshot (logged before restore support). Re-add the item once; future deletes will restore correctly."
          : "Nothing to restore from this version."
      );
      return false;
    },
    [applyHistoryHighlight]
  );

  const handleSaveRef = useRef<(options?: { quiet?: boolean }) => Promise<void>>(async () => {});

  const buildSavePayload = () => {
    const latestItems = itemsRef.current;
    return {
      po_number: poNumber.trim(),
      is_custom_number: userEditedPoNumberRef.current,
      vendor_id: (isBlankPurchaseOrder || isFreeIssuePo) ? null : (vendor?.id || null),
      customer_id: customerId || null,
      created_date: createdDate || (isEdit ? createdDate : new Date().toISOString().split("T")[0]),
      status: (status || "Draft").toLowerCase(),
      receiving_status: (status || "Draft").toLowerCase(),
      po_type: (isBlankPurchaseOrder || isFreeIssuePo) && poType === "Subcontractor" ? "Standard" : poType || "Standard",
      notes_to_vendor: notesToVendor,
      required_documentation: requiredDocumentation,
      ship_to: shipTo || (isEdit ? shipTo : DEFAULT_PO_COMPANY_ADDRESS),
      bill_to: billTo || (isEdit ? billTo : DEFAULT_PO_COMPANY_ADDRESS),
      quote_ref: quoteRef,
      point_of_contact: pointOfContact,
      lead_time_days: leadTimeDays ? Number(leadTimeDays) : undefined,
      currency_code: currencyCode || "GBP",
      priority: priority || "Medium",
      shipping_method: shippingMethod,
      payment_terms: paymentTerms,
      vendor_address: vendorAddress,
      vendor_phone: vendorPhone.trim() || null,
      vendor_specialty: vendorSpecialty,
      attachments: files,
      discount: discountAmount,
      discount_type: discountType,
      discount_value: discountEnabled ? discountValue : 0,
      tax: taxAmount,
      include_tax: includeTax,
      shipping_cost: shippingCost,
      certifications_charge: certificationCharge,
      certifications_title: certificationTitle || null,
      ...(linkedSO?.id ? { sales_order_id: linkedSO.id } : {}),
      ...(linkedJobId ? { sales_order_item_job_id: linkedJobId } : {}),
      items: latestItems.map((it) => ({
        ...(it.id ? { id: it.id } : {}),
        item_number: it.itemNumber,
        item_description: it.itemDescription,
        unit_price: isBlankPurchaseOrder ? 0 : round2(it.unitPrice),
        order_quantity: it.orderQuantity,
        pieces: it.pieces || it.orderQuantity,
        subtotal: isBlankPurchaseOrder ? 0 : round2(it.subtotal),
        item_notes: it.itemNotes || "",
        expected_receive_date: it.expectedReceiveDate || null,
        add_to_calendar: Boolean(it.expectedReceiveDate),
        item_id: it.itemId ?? null,
      })),
      is_replacement: isBlankPurchaseOrder ? false : isReplacement,
    };
  };

  const runQuietAutosave = useCallback(async () => {
    if (!isEdit || !id || initialLoading || isPoLocked) return;
    if (isSavingRef.current) return;
    if (grnModal.open) return;
    if (!vendor && !(customerId && customerId > 0)) return;

    const fingerprint = JSON.stringify(buildSavePayload());
    if (fingerprint === savedPoFingerprintRef.current) {
      clearDirtyState();
      setAutosaveFailed(false);
      return;
    }

    await handleSaveRef.current({ quiet: true });
  }, [
    isEdit,
    id,
    initialLoading,
    isPoLocked,
    grnModal.open,
    vendor,
    customerId,
    poNumber,
    createdDate,
    status,
    poType,
    notesToVendor,
    requiredDocumentation,
    shipTo,
    billTo,
    quoteRef,
    pointOfContact,
    leadTimeDays,
    currencyCode,
    priority,
    shippingMethod,
    paymentTerms,
    vendorAddress,
    vendorPhone,
    vendorSpecialty,
    files,
    discountAmount,
    discountType,
    discountEnabled,
    discountValue,
    taxAmount,
    includeTax,
    shippingCost,
    certificationCharge,
    certificationTitle,
    linkedSO,
    linkedJobId,
    isReplacement,
  ]);

  const handleSave = async (options?: { quiet?: boolean }) => {
    const quiet = Boolean(options?.quiet);
    if (isSavingRef.current) return;
    if (isPoLocked) {
      if (!quiet) {
        toast.error("This purchase order is fully received and locked. No further changes are allowed.");
      }
      return;
    }
    if (isFreeIssuePo && (!customerId || customerId <= 0)) {
      if (!quiet) {
        toast.error("Customer is required for a Blank PO. Re-open from the job so the customer is linked.");
      }
      return;
    }
    if (!vendor && !customerId) {
      if (!quiet) toast.error("Select a vendor or customer.");
      return;
    }
    if (
      freeIssueBlocksPoProgress &&
      String(statusAtLoadRef.current || status || "").toLowerCase() === "draft" &&
      String(status || "Draft").toLowerCase() !== "draft"
    ) {
      if (!quiet) {
        toast.error(
          `Customer free-issue material has not arrived yet${freeIssueExpectedDate ? ` (ETA: ${freeIssueExpectedDate})` : ""
          }. Keep this subcontract purchase order in Draft until Free Issue GRN is created.`
        );
      }
      setStatus("Draft");
      return;
    }
    if (vendorPhone.trim() && !isValidPhoneNumber(vendorPhone)) {
      if (!quiet) toast.error("Enter a valid vendor phone number using digits only (7-15 digits).");
      return;
    }
    if (poVendorNdaBlocked) {
      if (!quiet) toast.error(VENDOR_NDA_PO_BLOCK_MESSAGE);
      return;
    }
    setSaving(true);
    isSavingRef.current = true;
    try {
      const payload = buildSavePayload();
      const previousStatusLower = (statusAtLoadRef.current || "").toLowerCase();
      const statusChangedToReceived =
        isGrnRequiredStatus(status) &&
        previousStatusLower !== "received" &&
        previousStatusLower !== "partially received";

      const targetId = isEdit && id ? Number(id) : createdPoIdRef.current;

      if (targetId) {
        const updated = await purchaseOrderService.update(targetId, payload);
        for (const notice of ((updated as any)?.tagNotices as string[] | undefined) || []) {
          toast(notice, { icon: "🏷️", id: notice });
        }
        void refreshScreenAccess("purchase_order", targetId);
        const updatedItems = (updated as any)?.items;
        if (Array.isArray(updatedItems) && updatedItems.length) {
          const byId = new Map(
            updatedItems
              .filter((row: any) => row?.id != null)
              .map((row: any) => [Number(row.id), row])
          );
          const usedIds = new Set<number>();
          const matchKey = (row: any) =>
            [
              String(row.itemNumber ?? row.item_number ?? "").trim().toLowerCase(),
              String(row.itemDescription ?? row.item_description ?? "").trim().toLowerCase(),
              Number(row.orderQuantity ?? row.order_quantity ?? 0),
              Number(row.unitPrice ?? row.unit_price ?? 0),
              Number(row.itemId ?? row.item_id ?? 0),
            ].join("|");
          const unusedByKey = new Map<string, any[]>();
          for (const row of updatedItems) {
            if (row?.id == null) continue;
            const key = matchKey(row);
            const list = unusedByKey.get(key) || [];
            list.push(row);
            unusedByKey.set(key, list);
          }
          const remapped = itemsRef.current.map((it) => {
            if (it.id) {
              const row = byId.get(Number(it.id));
              if (row) {
                usedIds.add(Number(row.id));
                return { ...it, id: Number(row.id) };
              }
            }
            const key = matchKey(it);
            const candidates = unusedByKey.get(key) || [];
            while (candidates.length) {
              const row = candidates.shift();
              const rowId = Number(row?.id);
              if (!rowId || usedIds.has(rowId)) continue;
              usedIds.add(rowId);
              return { ...it, id: rowId };
            }
            return it;
          });
          itemsRef.current = remapped;
          setItems(remapped);
          // Fingerprint must include remapped ids so the next save upserts instead of recreating.
          savedPoFingerprintRef.current = JSON.stringify({
            ...payload,
            items: remapped.map((it) => ({
              ...(it.id ? { id: it.id } : {}),
              item_number: it.itemNumber,
              item_description: it.itemDescription,
              unit_price: isBlankPurchaseOrder ? 0 : round2(it.unitPrice),
              order_quantity: it.orderQuantity,
              pieces: it.pieces || it.orderQuantity,
              subtotal: isBlankPurchaseOrder ? 0 : round2(it.subtotal),
              item_notes: it.itemNotes || "",
              expected_receive_date: it.expectedReceiveDate || null,
              add_to_calendar: Boolean(it.expectedReceiveDate),
              item_id: it.itemId ?? null,
            })),
          });
        } else {
          savedPoFingerprintRef.current = JSON.stringify(payload);
        }
        clearDirtyState();
        setAutosaveFailed(false);
        poSavedRef.current = true;
        const pending = pendingJobRollbackRef.current;
        if (pending) {
          sessionStorage.setItem(PENDING_SUBCONTRACT_PO_KEY, JSON.stringify({ ...pending, saved: true }));
        }
        sessionStorage.removeItem(PENDING_SUBCONTRACT_PO_KEY);
        pendingJobRollbackRef.current = null;
        statusAtLoadRef.current = status;

        if (quiet) {
          notifyAutosaved("Purchase order saved automatically.");
        } else {
          showSuccessToast("Purchase order updated");
        }
        await commentPanelRef.current?.flush();

        if (!quiet && isGrnRequiredStatus(status)) {
          const { grn } = await refreshGrnInfo(targetId);
          if (!grn) {
            openGrnModal("first");
            return;
          }
          if (statusChangedToReceived && statusLower === "received") {
            openGrnModal("view", grn.id);
            return;
          }
        }

        if (!isEdit && !quiet) {
          navigate(`/purchase-orders/edit/${targetId}`, { replace: true });
          return;
        }
      } else {
        const created = await purchaseOrderService.create(payload);
        if (created?.poNumber) {
          setPoNumber(created.poNumber);
        }
        const savedPoId = created?.id;
        if (savedPoId && pendingComments.length > 0) {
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
                  fd.append("purchase_order_id", String(savedPoId));
                  fd.append("file", draftFile);
                  const up = await api.post("/api/purchase-comment/upload", fd);
                  if (up?.data?.ok && up.data.filePath) attachmentPath = up.data.filePath;
                } catch {
                  toast.error("Comment file upload failed");
                }
              }
              const addRes: any = (
                await api.post("/api/purchase-comment/add", {
                  purchase_order_id: Number(savedPoId),
                  comment: trimmed,
                  ...(attachmentPath ? { attachment_path: attachmentPath } : {}),
                  ...(mentionIds.length ? { mentioned_user_ids: mentionIds } : {}),
                })
              ).data;
              const newCommentId = addRes?.comment?.id ?? addRes?.data?.id;
              if (newCommentId) draftIdToReal[ci] = Number(newCommentId);
              setCommentCount((c) => c + 1);
              const draftEmoji = pendingReactions[ci];
              if (newCommentId && draftEmoji) {
                await api.post("/api/internal-note-reactions/add", {
                  note_id: Number(newCommentId),
                  note_type: "purchase_order",
                  emoji: draftEmoji,
                });
              }
            } catch {
              /* non-blocking */
            }
          }
          setPendingComments([]);
          setPendingReactions({});
          setPendingFiles({});
        }
        if (savedPoId) createdPoIdRef.current = savedPoId;
        savedPoFingerprintRef.current = JSON.stringify(payload);
        clearDirtyState();
        setAutosaveFailed(false);
        poSavedRef.current = true;
        const pending = pendingJobRollbackRef.current;
        if (pending) {
          sessionStorage.setItem(PENDING_SUBCONTRACT_PO_KEY, JSON.stringify({ ...pending, saved: true }));
        }
        sessionStorage.removeItem(PENDING_SUBCONTRACT_PO_KEY);
        pendingJobRollbackRef.current = null;
        statusAtLoadRef.current = status;
        showSuccessToast("Purchase order created");

        if (savedPoId) {
          // Explicit two-step Xero prompts — never auto-push
          try {
            const vendorId = vendor?.id ? Number(vendor.id) : null;
            let vendorOkForPo = true;

            if (vendorId) {
              const presence = await integrationService.checkVendorXeroPresence(vendorId);
              if (presence?.ok && !presence.present) {
                const createVendor = await askConfirm({
                  title: "This vendor is not present in Xero",
                  message: `Do you want to create “${presence.vendorName || vendor?.vendorName || "this vendor"}” in Xero as well?`,
                  confirmText: "Yes, create vendor",
                  cancelText: "No",
                  type: "warning",
                });
                if (createVendor) {
                  const createdX = await integrationService.createVendorInXero(vendorId);
                  if (!createdX?.ok) {
                    toast.error(createdX?.error || "Failed to create vendor in Xero");
                    vendorOkForPo = false;
                  }
                } else {
                  vendorOkForPo = false;
                }
              } else if (presence?.ok && presence.present && !presence.linked) {
                const match = await integrationService.matchXeroVendor(
                  presence.vendorName || vendor?.vendorName || ""
                );
                if (match?.matches?.[0]) {
                  await integrationService.useExistingXeroVendor({
                    external_id: match.matches[0].external_id,
                    external_name: match.matches[0].external_name,
                    mrp_vendor_id: vendorId,
                  });
                }
              }
            }

            if (vendorOkForPo) {
              const wantPo = await askConfirm({
                title: "Create this Purchase Order in Xero?",
                message: "Do you want to create this purchase order in Xero as well?",
                confirmText: "Yes, create PO",
                cancelText: "Not now",
                type: "info",
              });
              if (wantPo) {
                try {
                  const connected = await purchaseOrderService.connectToXero(savedPoId);
                  if (connected?.ok) {
                    setXeroPoId(connected.xeroPoId || "linked");
                    toast.success("Purchase order connected to Xero");
                  }
                } catch (connErr: any) {
                  const data = connErr?.response?.data || {};
                  toast.error(data.error || connErr?.message || "Failed to connect PO to Xero");
                }
              }
            }
          } catch {
            /* user cancelled / xero optional */
          }
        }

        if (savedPoId && isGrnRequiredStatus(status)) {
          navigate(`/purchase-orders/edit/${savedPoId}?openGrn=first`, { replace: true });
          return;
        }

        if (savedPoId) {
          navigate(`/purchase-orders/edit/${savedPoId}`, { replace: true });
          return;
        }

        setTimeout(() => navigate(`/purchase-orders`), 0);
      }

    } catch (err: any) {
      const code = err?.response?.data?.code;
      const message = err?.response?.data?.message || "";
      if (code === "VENDOR_NDA_NOT_APPROVED") {
        if (!quiet) toast.error(VENDOR_NDA_PO_BLOCK_MESSAGE);
        return;
      }
      if (quiet) {
        console.warn("[PurchaseOrder] Quiet autosave error:", err);
        setAutosaveFailed(true);
      } else if (message.toLowerCase().includes("already exists") && !createdPoIdRef.current) {
        const next = await refreshPoNumber(poNumber);
        if (next) {
          toast.error(`PO number already in use. Suggested next number: ${next}`);
        } else {
          toast.error(message || "Failed to save purchase order.");
        }
      } else {
        setAutosaveFailed(true);
        toast.error(message || "Failed to save purchase order.");
      }
    } finally {
      setSaving(false);
      isSavingRef.current = false;
    }
  };

  handleSaveRef.current = handleSave;

  useEffect(() => {
    if (!isEdit || !id || initialLoading) return;
    try {
      savedPoFingerprintRef.current = JSON.stringify(buildSavePayload());
    } catch {
      savedPoFingerprintRef.current = "";
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- baseline snapshot after load
  }, [initialLoading, isEdit, id]);

  useEffect(() => {
    if (!isEdit || !id || !isDirty || initialLoading || isPoLocked) return;
    if (poVendorNdaBlocked) return;
    if (saving || isSavingRef.current) return;
    if (grnModal.open) return;
    if (autosaveFailed) return;
    const timer = window.setTimeout(() => {
      void runQuietAutosave();
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [
    dirtyEpoch,
    isDirty,
    isEdit,
    id,
    initialLoading,
    isPoLocked,
    saving,
    grnModal.open,
    autosaveFailed,
    poVendorNdaBlocked,
    runQuietAutosave,
  ]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSave();
  };

  const handlePickVendorForNewPo = async (v: Vendor) => {
    await selectVendor(v);
    markDirty();
  };

  const handleClearVendorForNewPo = () => {
    setVendor(null);
    setVendorName("");
    setVendorEmail("");
    setVendorPhone("");
    setVendorAddress("");
    setVendorSpecialty("");
    setPaymentTerms("");
    setShippingMethod("");
    setPocList([]);
    setPointOfContact("");
    markDirty();
  };

  useEffect(() => {
    if (location.pathname.endsWith("/email")) {
      setActiveTab((prev) => (prev !== "email" ? "email" : prev));
    } else if (location.pathname.endsWith("/preview")) {
      setActiveTab((prev) => (prev !== "preview" ? "preview" : prev));
    } else if (!location.pathname.endsWith("/email") && !location.pathname.endsWith("/preview")) {
      setActiveTab((prev) => (prev === "email" || prev === "preview" ? "details" : prev));
    }
  }, [location.pathname]);

  const handlePoTabChange = (tab: QuotationTab) => {
    if (tab === "details") {
      if (isEdit && id) navigate(`/purchase-orders/edit/${id}`, { replace: true });
      setActiveTab("details");
      return;
    }
    if (tab === "history") {
      if (!isEdit || !id) return;
      setShowEditHistory(true);
      setActiveTab("history");
      return;
    }
    if (tab === "email") {
      if (!isEdit || !id) {
        toast.error("Save the purchase order before emailing");
        return;
      }
      setActiveTab("email");
      navigate(`/purchase-orders/edit/${id}/email`, { replace: true });
      return;
    }
    if (tab === "preview") {
      if (!isEdit || !id) {
        toast.error("Save the purchase order before preview");
        return;
      }
      setActiveTab("preview");
      navigate(`/purchase-orders/edit/${id}/preview`, { replace: true });
    }
  };

  const associatedRecords = useMemo((): AssociatedRecordItem[] => {
    const rows: AssociatedRecordItem[] = [];
    if (linkedSO?.id) {
      rows.push({
        record: linkedSO.sales_order_number || `SO-${linkedSO.id}`,
        type: "Sales Order",
        status: linkedSO.status || "—",
        lastModified: linkedSO.updated_at || linkedSO.updatedAt || "",
        createdAt: linkedSO.created_at || linkedSO.createdAt || linkedSO.updated_at || linkedSO.updatedAt || null,
        link: `/sales-orders/edit/${linkedSO.id}`,
      });
    }
    if (linkedQuotation?.id) {
      rows.push({
        record: linkedQuotation.quotation_number || `QT-${linkedQuotation.id}`,
        type: "Quotation",
        status: linkedQuotation.status || "—",
        lastModified: linkedQuotation.updated_at || linkedQuotation.updatedAt || "",
        createdAt:
          linkedQuotation.created_at ||
          linkedQuotation.createdAt ||
          linkedQuotation.updated_at ||
          linkedQuotation.updatedAt ||
          null,
        link: `/quotations/edit/${linkedQuotation.id}`,
      });
    }
    if (isEdit && id && poNumber) {
      rows.push({
        record: poNumber,
        type: "Purchase Order",
        status: status || "—",
        lastModified: createdDate || "",
        createdAt: createdDate || null,
        link: `/purchase-orders/edit/${id}`,
      });
    }
    return rows;
  }, [linkedSO, linkedQuotation, isEdit, id, poNumber, status, createdDate]);

  const orderedUnitsTotal = useMemo(
    () => items.reduce((s, it) => s + (Number(it.orderQuantity) || 0), 0),
    [items]
  );
  const acceptedUnitsTotal = useMemo(
    () => Object.values(receivingByItem).reduce((s, line) => s + (line.acceptedSoFar || 0), 0),
    [receivingByItem]
  );
  const rejectedUnitsTotal = useMemo(
    () => Object.values(receivingByItem).reduce((s, line) => s + (line.rejectedSoFar || 0), 0),
    [receivingByItem]
  );
  const pendingAcceptUnitsTotal = Math.max(0, orderedUnitsTotal - acceptedUnitsTotal);
  const deliveredPercent =
    orderedUnitsTotal > 0 ? Math.min(100, (acceptedUnitsTotal / orderedUnitsTotal) * 100) : 0;

  const selectedItem =
    selectedLineIndex != null && selectedLineIndex >= 0 && selectedLineIndex < items.length
      ? items[selectedLineIndex]
      : null;
  const showRightInspector = selectedItem != null && !showRightItemCard;

  if (initialLoading) {
    return (
      <DashboardLayout hideHeader>
        <QuotationFormSkeleton label="Loading purchase order" />
      </DashboardLayout>
    );
  }

  return (
    <TagGateProvider entityType="purchase_order" entityId={isEdit && id ? Number(id) : null}>
    <DashboardLayout hideHeader>
      <TutorialChoicePopup stepCount={stepCount} entityLabel="creating a purchase order" />
      <UnsavedChangesGuard isDirty={formHasUnsavedChanges} isDirtyRef={isDirtyRef} />
      <form
        id="purchase-order-form"
        onSubmit={handleFormSubmit}
        onChangeCapture={(e) => {
          if (isPoLocked) return;
          if (!e.nativeEvent.isTrusted) return;
          if (initialLoading || !allowDirtyRef.current) return;
          const target = e.target as HTMLElement | null;
          if (target?.closest?.("[data-grn-modal]")) return;
          markDirty();
        }}
        onDragOver={preventFormFileDrop}
        onDrop={preventFormFileDrop}
      >
        <div id="quotation-form" className="w-full px-3 sm:px-6 pb-4 sm:pb-5 max-w-full overflow-x-clip">
          <QuotationHeaderTabs
            formId="purchase-order-form"
            quotationNumber={poNumber}
            isEdit={Boolean(isEdit)}
            activeTab={activeTab}
            onTabChange={handlePoTabChange}
            editSubtitle={
              isEdit ? (
                <span>
                  Editing Purchase Order · {poNumber || (id ? `PO-${id}` : "")}
                  {isPoLocked ? " · Locked" : ""}
                </span>
              ) : undefined
            }
            saveState={
              initialLoading
                ? "saved"
                : autosaveFailed
                  ? "error"
                  : saving
                    ? "saving"
                    : formHasUnsavedChanges
                      ? "pending"
                      : "saved"
            }
            createActionLabel="Create Purchase Order"
            createTitle={isEdit ? undefined : "Create Purchase Order"}
            createSubtitle="Fill in details to create a purchase order"
            saving={saving}
            disabled={isPoLocked || poVendorNdaBlocked}
          />


          {isEdit && id && xeroPoId ? (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-full px-2.5 py-1">
                <Link2 className="w-3.5 h-3.5" /> Linked to Xero
              </span>
            </div>
          ) : isEdit && id && vendor?.id ? (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-gray-700 bg-white border border-gray-200 rounded-full px-2.5 py-1 hover:bg-gray-50 disabled:opacity-50"
                disabled={sendingXero || isPoLocked}
                onClick={async () => {
                  setSendingXero(true);
                  try {
                    const res = await purchaseOrderService.connectToXero(Number(id));
                    if (res?.ok) {
                      setXeroPoId(res.xeroPoId || "linked");
                      toast.success("Purchase order sent to Xero");
                      return;
                    }
                    throw new Error(res?.error || "Send failed");
                  } catch (err: any) {
                    const code = err?.response?.data?.code;
                    if (code === "ALREADY_LINKED") {
                      setXeroPoId(err?.response?.data?.xeroPoId || "linked");
                      toast.success("Already linked to Xero");
                      return;
                    }
                    if (code === "VENDOR_NOT_LINKED") {
                      setShowSendXero(true);
                      return;
                    }
                    toast.error(err?.response?.data?.error || err?.message || "Failed to send to Xero");
                  } finally {
                    setSendingXero(false);
                  }
                }}
              >
                <CloudUpload className="w-3.5 h-3.5" /> {sendingXero ? "Sending…" : "Send to Xero"}
              </button>
            </div>
          ) : null}

          {activeTab === "email" && isEdit && id ? (
            <PurchaseOrderEmailScreen
              purchaseOrderId={Number(id)}
              vendorEmail={vendorEmail}
              vendorName={vendorName}
              poNumber={poNumber || (id ? `PO-${id}` : "")}
              onBack={() => {
                setActiveTab("details");
                navigate(`/purchase-orders/edit/${id}`, { replace: true });
              }}
              relatedFiles={files}
            />
          ) : null}

          {activeTab === "preview" && isEdit && id ? (
            <PurchaseOrderPreviewScreen
              purchaseOrderId={Number(id)}
              poNumber={poNumber || (id ? `PO-${id}` : "")}
              onBack={() => {
                setActiveTab("details");
                navigate(`/purchase-orders/edit/${id}`, { replace: true });
              }}
            />
          ) : null}

          {activeTab === "details" || activeTab === "history" ? (
            <>
              {isPoLocked ? (
                <PurchaseOrderLockedBanner
                  orderedUnits={orderedUnitsTotal}
                  acceptedUnits={acceptedUnitsTotal}
                  rejectedUnits={rejectedUnitsTotal}
                  receiptCount={grnListCount}
                  onViewReceipts={() => {
                    setGrnExpandKey((k) => k + 1);
                    document
                      .getElementById("posec-goods-receive")
                      ?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                />
              ) : null}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start w-full max-w-full">
                <div className="q-left-col min-w-0 space-y-6" id="posec-vendor" data-tutorial="posec-vendor">
                  <TagGate sectionKey="po_information" label="Details">
                  <PurchaseOrderDetailsCard
                    vendorName={isFreeIssuePo ? (customerName || vendorName) : vendorName}
                    showVendorSearch={!isEdit && !isFreeIssuePo}
                    onVendorSelect={handlePickVendorForNewPo}
                    onVendorClear={handleClearVendorForNewPo}
                    selectedVendorId={vendor?.id}
                    vendorPhone={vendorPhone}
                    vendorEmail={vendorEmail}
                    quoteRef={quoteRef}
                    currencyCode={currencyCode}
                    poType={poType}
                    status={status}
                    poNumber={poNumber}
                    priority={priority}
                    raisedBy={raisedBy}
                    raisedByAvatarUrl={raisedByAvatarUrl}
                    raisedByAvatarPresetId={raisedByAvatarPresetId}
                    pointOfContact={pointOfContact}
                    pocList={pocList}
                    vendorSpecialty={vendorSpecialty}
                    readOnly={isPoLocked}
                    fieldErrors={
                      vendorPhone.trim() && !isValidPhoneNumber(vendorPhone)
                        ? { vendorPhone: "Enter a valid phone number using digits only (7-15 digits)." }
                        : undefined
                    }
                    onPhoneChange={(val) => { setVendorPhone(val); markDirty(); }}
                    onEmailChange={(val) => { setVendorEmail(val); markDirty(); }}
                    onQuoteRefChange={(val) => { setQuoteRef(val); markDirty(); }}
                    onCurrencyChange={(val) => { setCurrencyCode(val); markDirty(); }}
                    onPoTypeChange={(val) => { setPoType(val); markDirty(); }}
                    onStatusChange={(val) => { void handleStatusChange(val); }}
                    onPriorityChange={(val) => { setPriority(val); markDirty(); }}
                    onPointOfContactChange={(val) => onPocChange(val)}
                    onVendorSpecialtyChange={(val) => { setVendorSpecialty(val); markDirty(); }}
                    vendorNdaMessage={vendorNdaMessage}
                  />
                  </TagGate>

                  {freeIssueBlocksPoProgress ? (
                    <p className="text-[12px] font-medium text-rose-700 flex items-start gap-1 m-0">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        Customer free-issue material has not arrived
                        {freeIssueExpectedDate ? ` (ETA: ${freeIssueExpectedDate})` : ""}. This subcontract PO must stay Draft until Free Issue GRN is created.
                      </span>
                    </p>
                  ) : null}

                  <TagGate sectionKey="po_items" label="Summary" id="posec-items" data-tutorial="posec-items">
                    <PurchaseOrderSummaryCard
                      items={items}
                      currencyCode={currencyCode || "GBP"}
                      readOnly={isPoLocked}
                      itemsLocked={itemsLockedAfterReceive}
                      hidePricing={isBlankPurchaseOrder}
                      selectedLineIndex={selectedLineIndex}
                      onSelectLine={setSelectedLineIndex}
                      onUpdateLine={
                        isPoLocked
                          ? undefined
                          : (idx, patch) => {
                              if (
                                itemsLockedAfterReceive &&
                                (patch.orderQuantity !== undefined ||
                                  patch.pieces !== undefined ||
                                  patch.unitPrice !== undefined)
                              ) {
                                return;
                              }
                              setItems((prev) =>
                                prev.map((p, i) => {
                                  if (i !== idx) return p;
                                  return { ...p, ...patch };
                                })
                              );
                              markDirty();
                            }
                      }
                      onRemoveLine={
                        isPoLocked || itemsLockedAfterReceive
                          ? undefined
                          : (idx) => {
                              setItems((prev) => prev.filter((_, i) => i !== idx));
                              setSelectedLineIndex((cur) =>
                                cur === idx ? null : cur != null && cur > idx ? cur - 1 : cur
                              );
                              markDirty();
                            }
                      }
                      onOpenAddItem={itemsLockedAfterReceive ? undefined : openPoCreateItem}
                      itemsSubtotal={itemsSubtotal}
                      taxAmount={taxAmount}
                      grandTotal={grandTotal}
                      discountEnabled={discountEnabled}
                      discountType={discountType}
                      discountValue={discountValue}
                      discountAmount={discountAmount}
                      onDiscountChange={(enabled, type, val) => {
                        setDiscountEnabled(enabled);
                        setDiscountType(type);
                        setDiscountValue(val);
                        markDirty();
                      }}
                      certificationCharge={certificationCharge}
                      onCertificationChargeChange={(val) => {
                        setCertificationCharge(val);
                        markDirty();
                      }}
                      shippingCost={shippingCost}
                      onShippingCostChange={(val) => {
                        setShippingCost(val);
                        markDirty();
                      }}
                      includeTax={includeTax}
                      onIncludeTaxChange={(val) => {
                        setIncludeTax(val);
                        markDirty();
                      }}
                    />
                  </TagGate>

                  <TagGate sectionKey="po_required_docs" label="Required Documentation" id="posec-required-docs" data-tutorial="posec-required-docs">
                    <PurchaseOrderRequiredDocsCard
                      defaultCollapsed={false}
                      requiredDocumentation={requiredDocumentation}
                      readOnly={isPoLocked}
                      onChange={(next) => { setRequiredDocumentation(next); markDirty(); }}
                    />
                  </TagGate>
                </div>

                <div className="min-w-0 q-quotation-right-rail space-y-4">
                  {showRightItemCard && !itemsLockedAfterReceive ? (
                    <TagGate sectionKey="po_items" label="Line item" chipPlacement="none">
                    <PurchaseOrderCreateInventoryItemCard
                      currencyCode={currencyCode || "GBP"}
                      onClose={() => setShowRightItemCard(false)}
                      onAdd={(payload) => appendPoLineFromCreatePayload(payload)}
                    />
                    </TagGate>
                  ) : showRightInspector && selectedItem ? (
                    <TagGate sectionKey="po_items" label="Line item" chipPlacement="none">
                    <PurchaseOrderLineInspector
                      item={selectedItem}
                      currencyCode={currencyCode || "GBP"}
                      readOnly={isPoLocked}
                      allowNotesWhenReadOnly={isEdit && Boolean(id) && Boolean(selectedItem.id)}
                      onSaveNotesOnly={(note) => {
                        if (!id || !selectedItem.id) return;
                        void purchaseOrderService
                          .updateItemNotes(Number(id), Number(selectedItem.id), note.trim() || null)
                          .then(() => {
                            toast.success("Item notes saved.");
                          })
                          .catch((err: any) => {
                            toast.error(err?.response?.data?.message || "Failed to save item notes");
                          });
                      }}
                      onSave={() => handleSave()}
                      qtyLocked={(() => {
                        const recv = selectedItem.id ? receivingByItem[selectedItem.id] : undefined;
                        return Boolean(
                          isPoLocked ||
                          itemsLockedAfterReceive ||
                          (showPoReceivingCols && recv != null && recv.pendingQty <= 0 && recv.receivedSoFar > 0)
                        );
                      })()}
                      priceLocked={itemsLockedAfterReceive || isPoLocked}
                      hidePricing={isBlankPurchaseOrder}
                      onClose={() => setSelectedLineIndex(null)}
                      onUpdateItem={(patch) => {
                        if (selectedLineIndex == null) return;
                        if (
                          itemsLockedAfterReceive &&
                          (patch.orderQuantity !== undefined ||
                            patch.pieces !== undefined ||
                            patch.unitPrice !== undefined)
                        ) {
                          return;
                        }
                        const isNotesOnlyPatch =
                          Object.keys(patch).length > 0 &&
                          Object.keys(patch).every((k) => k === "itemNotes");
                        setItems((prev) =>
                          prev.map((p, i) => {
                            if (i !== selectedLineIndex) return p;
                            const next = { ...p, ...patch };
                            const q = Number(next.orderQuantity) || 1;
                            const price = Number(next.unitPrice) || 0;
                            next.pieces = q;
                            next.subtotal = round2(q * price);
                            return next;
                          })
                        );
                        if (!(isPoLocked && isNotesOnlyPatch)) {
                          markDirty();
                        }
                      }}
                    />
                    </TagGate>
                  ) : (
                    <>
                      <TagGate sectionKey="po_billing" label="Billing Info">
                      <PurchaseOrderBillingInfoCard
                        paymentTerms={paymentTerms}
                        shippingMethod={shippingMethod}
                        createdDate={createdDate}
                        leadTimeDays={leadTimeDays}
                        vendorAddress={vendorAddress}
                        shipTo={shipTo}
                        billTo={billTo}
                        readOnly={isPoLocked}
                        defaultCollapsed={false}
                        onPaymentTermsChange={(val) => { setPaymentTerms(val); markDirty(); }}
                        onShippingMethodChange={(val) => { setShippingMethod(val); markDirty(); }}
                        onCreatedDateChange={(val) => { setCreatedDate(val); markDirty(); }}
                        onLeadTimeDaysChange={(val) => { setLeadTimeDays(val); markDirty(); }}
                        onVendorAddressChange={(val) => { setVendorAddress(val); markDirty(); }}
                        onShipToChange={(val) => { setShipTo(val); markDirty(); }}
                        onBillToChange={(val) => { setBillTo(val); markDirty(); }}
                      />
                      </TagGate>

                      {isEdit && id && isReceivedOrPartial ? (
                        <TagGate sectionKey="po_receiving" label="Goods Receive">
                        <div id="posec-goods-receive" className="scroll-mt-24">
<PurchaseOrderGoodsReceiveCard
                          poId={Number(id)}
                          poNumber={poNumber}
                          poStatus={status}
                          deliveredPercent={deliveredPercent}
                          orderedUnits={orderedUnitsTotal}
                          acceptedUnits={acceptedUnitsTotal}
                          rejectedUnits={rejectedUnitsTotal}
                          pendingUnits={pendingAcceptUnitsTotal}
                          canCreateGrn={
                            !isPoLocked && (needsGrnCompletion || pendingReceivingQty > 0)
                          }
                          defaultCollapsed={!goodsReceiveNeedsAttention}
                          attentionRequired={goodsReceiveNeedsAttention}
                          refreshKey={grnRefreshKey} expandKey={grnExpandKey}
                          panel={
                            grnModal.open
                              ? { open: true, mode: grnModal.mode, grnId: grnModal.grnId }
                              : { open: false }
                          }
                          onPanelChange={(next) => {
                            if (!next.open) {
                              setGrnModal((prev) => ({ ...prev, open: false }));
                              return;
                            }
                            openGrnModal(next.mode, next.grnId);
                          }}
                          onCreateGrn={() => openGrnModal(hasAnyGrn ? "new" : "first")}
                        />
</div>
                        </TagGate>
                      ) : null}

                      <TagGate sectionKey="po_attachments" label="File Attachments" id="posec-docs" data-tutorial="posec-docs" className="scroll-mt-24">
                        <QuotationFileAttachmentsCard
                          files={files}
                          readOnly={isPoLocked}
                          defaultCollapsed={false}
                          uploadEntityType="PurchaseOrder"
                          onFilesChange={(next) => {
                            setFiles(next);
                            markDirty();
                          }}
                        />
                      </TagGate>

                      <TagGate sectionKey="po_notes" label="Internal Note" id="posec-internal-note" className="scroll-mt-24">
                        <QuotationInternalNoteCard
                          note={notesToVendor}
                          readOnly={isPoLocked}
                          defaultCollapsed={true}
                          onNoteChange={(val) => {
                            setNotesToVendor(val);
                            markDirty();
                          }}
                        />
                      </TagGate>

                      <PurchaseOrderInternalNotesCard
                        ref={commentPanelRef}
                        isEdit={isEdit}
                        entityId={id ? Number(id) : undefined}
                        readOnly={isPoLocked}
                        pendingComments={pendingComments}
                        onPendingCommentsChange={setPendingComments}
                        pendingReactions={pendingReactions}
                        onPendingReactionsChange={setPendingReactions}
                        pendingFiles={pendingFiles}
                        onPendingFilesChange={setPendingFiles}
                        onCountChange={setCommentCount}
                      />

                      <PurchaseOrderAssociatedRecordsCard
                        records={associatedRecords}
                        defaultCollapsed={false}
                      />
                    </>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>


        {isEdit && id && (
          <>
            <PurchaseOrderEditHistoryDrawer
              open={showEditHistory}
              onClose={() => {
                setShowEditHistory(false);
                setActiveTab("details");
              }}
              purchaseOrderId={Number(id)}
              onHighlightFields={applyHistoryHighlight}
              onRestoreDraft={applyHistoryVersionToForm}
              restoreDisabled={isPoLocked}
            />
            <CommentDrawer open={showComments} entityId={Number(id)} entityType="purchase_order" onClose={() => setShowComments(false)} onCountChange={setCommentCount} />
            {showSendXero && vendor?.id && (
              <SendPoToXeroModal
                open={showSendXero}
                poId={Number(id)}
                vendorId={vendor.id}
                vendorName={vendor.vendorName || vendorName || "Vendor"}
                onClose={() => setShowSendXero(false)}
                onSent={(linkedId) => setXeroPoId(linkedId || "linked")}
              />
            )}
            <QuotationDesignContext.Provider value={false}>
<GrnModal
              open={grnModal.open}
              poId={Number(id)}
              poNumber={poNumber}
              poStatus={status}
              mode={grnModal.mode}
              grnId={grnModal.grnId}
              vendorName={vendorName}
              customerName={customerName}
              poType={poType}
              isBlankPo={isBlankPurchaseOrder}
              onClose={handleGrnModalClose}
              onSaved={handleGrnSaved}
            />
</QuotationDesignContext.Provider>
          </>
        )}
      </form>
    </DashboardLayout>
    </TagGateProvider>
  );
};

export const PurchaseOrderForm: React.FC = () => (
  <QuotationDesignProvider>
    <PurchaseOrderFormScreen />
  </QuotationDesignProvider>
);
