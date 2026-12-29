import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  History,
  MessageSquare,
  RotateCcw,
  Loader2,
} from "lucide-react";
import toast, { Toaster } from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { UnsavedChangesGuard } from "../../components/ui/UnsavedChangesGuard";
import { preventFormFileDrop } from "../../hooks/useFileDropzone";
import { QuotationCustomerSearchCombobox } from "../../components/forms/PartySearchCombobox";
import { isValidPhoneNumber } from "../../components/forms/PhoneInput";
import { TagField, TagGate, TagGateProvider, gateState, targetAccess } from "../../components/workflow/TagGate";
import { refreshScreenAccess, useScreenAccess } from "../../hooks/useScreenAccess";
import { useSectionUnlock } from "../../hooks/useSectionUnlock";
import { useSectionSequence } from "../../hooks/useSectionSequence";
import { useSectionAccess } from "../../hooks/useSectionAccess";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { notifyQuotationAutosaved } from "../../lib/autosaveToast";
import {
  logDatePickerDebug,
  shouldSkipClickOutsideForNativeDatePicker,
} from "../../lib/nativeDatePicker";

import { FormTextarea } from "../../components/forms/FormTextarea";
import type { QuotationFile } from "./QuotationDocuments";
import type { CommentPanelHandle } from "../../components/ui/CommentPanel/types";
import { quotationService } from "../../api/quotationService";
import { api } from "../../lib/api";
import { computeQuotationFinancials, formatMoney, lineFieldsFromItemCost, lineHasCalculatorBreakdown, refreshPriceTierUnitPrices, resolveDiscountAmount, resolveLineRawTotal, syncCalculatorLineTotals, type DiscountType } from "../../lib/quotationMath";
import { normalizeShippingCostMode, type ShippingCostMode } from "../../lib/shippingCostMode";
import {
  normalizeCertificationCostMode,
  type CertificationCostMode,
} from "../../lib/certificationCostMode";
import { hydrateQuotationLineCosts, pricingModeFromLoadedItem } from "../../lib/hydrateQuotationLineCosts";
import {
  quotationLineCatalogCostFrozen,
  quotationUsesLiveCatalogCosts,
} from "../../lib/quotationLineCatalogCost";
import {
  quotationStatusRequiringSubconVendor,
  subconVendorBlockMessage,
} from "../../lib/quotationSubconVendorValidation";
import { freeIssueCostOptionsForLine } from "../../lib/freeIssueItemCost";
import { askConfirm } from "../../lib/askConfirm";
import {
  getDefaultUseMaterialFormulaPricing,
  setDefaultUseMaterialFormulaPricingFromServer,
} from "../../lib/appPricingDefaults";
import { historySnapshotHasUsableLine, parseHistoryItemSnapshot } from "../../lib/editHistorySnapshots";
import type {
  AdditionalCost,
  QuotationCustomerLite,
  QuotationItemPricingMode,
  QuotationLineItem,
} from "../../types/quotation.types";
import { resolveCatalogImageStoragePath, previewCatalogFromItem, normalizeQuotationLineSubcontractDocument, quotationLineHasSupportingDocument } from "../../lib/itemDetailUtils";
import {
  inferPricingMode,
  INITIAL_QUOTATION_STATUSES,
  QUOTATION_STATUSES,
} from "../../types/quotation.types";
import {
  canvasLineItemsFingerprint,
  getPersistedQuotationItemId,
  hasUnpersistedQuotationLines,
  mergeQuotationLineItemIdsFromBulkSave,
  quotationItemIdsForLineKeys,
} from "../../lib/quotationLineItems";
import { QuotationSalesOrderPromptPanel } from "../../components/quotations/QuotationSalesOrderPromptPanel";
import { QuotationPartialWonItemsPanel } from "../../components/quotations/QuotationPartialWonItemsPanel";
import { QuotationPartiallyWonWorkflow } from "../../components/quotations/QuotationPartiallyWonWorkflow";
import { salesOrderService } from "../../api/salesOrderService";
import { promptMaterializeQuotationTemporaryItems, mapQuotationApiLinesForMaterializePrompt } from "../../lib/manualCatalogItemFlow";
import { sanitizeQuotationLineSubtitle } from "../../lib/temporaryCatalogItemNotes";
import {
  applyAcceptedPriceBreaks,
  buildSelectedTierIndexes,
  initialPriceBreakSelection,
  PriceBreakAcceptModal,
  togglePriceBreakSelection,
} from "./PriceBreakAcceptModal";
import {
  getManualItemsMissingDocs,
  getManualItemsMissingPrice,
  getItemsMissingLeadTime,
  getSubconItemsMissingVendor,
} from "./ItemRowTags";
import {
  applyLineDocumentFiles,
  documentAlreadyAttached,
  parseLineDocuments,
} from "../../lib/lineDocuments";
import { parseLinePriceTiers } from "../../lib/linePriceTiers";
import { quotationPriceBreakValidationMessage } from "../../lib/quotationPriceBreakValidation";
import { CommentDrawer } from "../../components/ui/CommentDrawer";
import { QuotationEditHistoryDrawer } from "../../components/quotations/QuotationEditHistoryDrawer";
import type { QuotationHistoryVersion } from "../../components/quotations/QuotationEditHistoryPanel";
import {
  orderHistoryHighlightClass,
  Q_HISTORY_FIELD_TUTORIAL,
  Q_HISTORY_ORDER_FIELDS,
} from "../../lib/quotationEditHistoryUi";
import { QuotationEmailScreen } from "./QuotationEmailScreen";
import { QuotationPreviewScreen } from "./QuotationPreviewScreen";
import { type QuotationDocumentData } from "./QuotationDocument";
import { CustomerActivityBar } from "../../components/quotations/activity/CustomerActivityBar";
import { ManualLinkSoModal } from "../../components/quotations/activity/ManualLinkSoModal";
import { TutorialChoicePopup } from "../../components/tutorial/TutorialChoicePopup";
import { useFormTutorial } from "../../components/tutorial/useFormTutorial";
import { buildHelpMap } from "../../lib/tutorials/entityForm.tutorial";
import { quotationFormTutorial } from "../../lib/tutorials/transactionForms.tutorial";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { customerEmblemOf } from "../../lib/tableConfig";
import {
  QuotationMissingFieldsModal,
  type MissingFieldItem,
} from "../../components/quotations/QuotationMissingFieldsModal";
import { QuotationHeaderTabs, type QuotationTab } from "../../components/quotations/QuotationHeaderTabs";
import { formatQuotationLastModifiedDate } from "../../components/quotations/quotationFieldUtils";
import { QuotationDetailsCard } from "../../components/quotations/QuotationDetailsCard";
import { QuotationSummaryCard } from "../../components/quotations/QuotationSummaryCard";
import { QuotationCatalogItemInspector } from "../../components/quotations/QuotationCatalogItemInspector";
import { QuotationBomRoutingOverlay } from "../../components/quotations/QuotationBomRoutingOverlay";
import { loadQuotationExtensionLink } from "../../components/extension/loadQuotationExtensionGraph";
import { publishEmbedFormDirty } from "../../components/extension/embedFormBridge";
import { EMBED_READY_MESSAGE, isEmbedMode, isFramedWindow } from "../../lib/embedMode";

const ExtensionCanvas = React.lazy(() => import("../../components/extension/ExtensionCanvas"));
import { isCatalogQuotationLine, usesQuotationLineInspector } from "../../lib/quotationCatalogLine";
import { CreateManualItemDrawer } from "../../components/quotations/CreateManualItemDrawer";
import { CreateManualItemCard, type DrawerItemMode } from "../../components/quotations/CreateManualItemCard";
import { QuotationBillingInfoCard } from "../../components/quotations/QuotationBillingInfoCard";
import { QuotationDeliverablesTimelineCard } from "../../components/quotations/QuotationDeliverablesTimelineCard";
import { QuotationFileAttachmentsCard } from "../../components/quotations/QuotationFileAttachmentsCard";
import { CommentPanel } from "../../components/ui/CommentPanel";
import { QuotationCollapsibleCardHeader } from "../../components/quotations/QuotationCollapsibleCardHeader";
import { QuotationInternalNoteCard } from "../../components/quotations/QuotationInternalNoteCard";
import { QuotationAssociatedRecordsCard } from "../../components/quotations/QuotationAssociatedRecordsCard";
import { QuotationDesignProvider } from "../../components/quotations/design/QuotationDesignProvider";
import { StickyWhenFits } from "../../components/quotations/design/StickyWhenFits";
import { QuotationFormSkeleton } from "../../components/quotations/design/QuotationFormSkeleton";

const ADDITIONAL_COST_SENTINEL = "__ADDITIONAL_COST__";
const PROMPT_CREATE_SO_KEY = "quotationPromptCreateSO";

const readPromptCreateSo = (): string | null => {
  try {
    return sessionStorage.getItem(PROMPT_CREATE_SO_KEY);
  } catch {
    return null;
  }
};
const clearPromptCreateSo = () => {
  try {
    sessionStorage.removeItem(PROMPT_CREATE_SO_KEY);
  } catch {
    /* storage blocked - ignore */
  }
};
const queuePromptCreateSo = (savedId: number | string) => {
  try {
    sessionStorage.setItem(PROMPT_CREATE_SO_KEY, String(savedId));
  } catch {
    /* storage blocked - ignore */
  }
};
/** Debug logger for the quotation -> sales order flow. Silent in production builds. */
const qoSoDebug = (...args: unknown[]) => {
  if (import.meta.env.DEV) console.log(...args);
};

const QUOTATION_SECTION_LABELS: Record<string, string> = {
  quotation_information: "Quotation Information",
  timeline_commercial_terms: "Timeline & Commercial Terms",
  quotation_items: "Quotation Items",
};

const uid = () => Math.random().toString(36).slice(2, 10);
const roundMoney = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

type ItemSaveRow = {
  id?: number;
  item_title: string;
  item_subtitle: string;
  item_id: number | null;
  quantity: number;
  price: number;
  total: number;
  is_subcontracted: boolean;
  vendor_id: number | null;
  markup_pct?: number | null;
  lead_time?: string | null;
  subcontract_document?: string | null;
  pricing_mode?: QuotationItemPricingMode | null;
  free_issue?: boolean;
  free_issue_eta?: string | null;
  free_issue_components?: string | null;
  temp_bom?: QuotationLineItem["temp_bom"];
  isWon?: boolean;
  notes?: string | null;
  documents?: { name: string; path: string }[] | null;
  price_tiers?: { minQty: number; unitPrice: number }[] | null;
};

/** Sync calculator totals + price-break tiers before persisting (matches grid / PDF engine). */
const prepareLineItemsForSave = (lineItems: QuotationLineItem[]): QuotationLineItem[] =>
  lineItems.map((it) => {
    if (inferPricingMode(it) !== "calculator") return it;
    return refreshPriceTierUnitPrices(syncCalculatorLineTotals(it));
  });

const isQuotationProductLine = (it: QuotationLineItem) =>
  !it.item_subtitle || it.item_subtitle !== ADDITIONAL_COST_SENTINEL;

/** When promoting Partially Won → Won, mark every product line as won (skip additional-cost rows). */
const promoteAllPartialLinesToWon = (lineItems: QuotationLineItem[]): QuotationLineItem[] =>
  lineItems.map((it) => (isQuotationProductLine(it) ? { ...it, isWon: true } : it));

const quotationDateForPayload = (value: string): string | undefined => {
  const trimmed = String(value || "").trim();
  return trimmed ? trimmed : undefined;
};

const buildItemSavePayload = (
  lineItems: QuotationLineItem[],
  additionalCosts: AdditionalCost[]
): ItemSaveRow[] => [
    ...lineItems.map((it) => {
      const rawTotal = resolveLineRawTotal(it);
      const qty = Number(it.quantity) || 1;
      return {
        id: it.quotationItemId != null ? Number(it.quotationItemId) : undefined,
        item_title: it.item_title,
        item_subtitle: it.item_subtitle,
        item_id: it.itemId,
        quantity: it.quantity,
        price: roundMoney(qty > 0 ? rawTotal / qty : Number(it.price) || 0),
        total: roundMoney(rawTotal),
        is_subcontracted: inferPricingMode(it) === "subcon" || Boolean(it.is_subcontracted),
        vendor_id: it.vendor_id,
        markup_pct: it.markup_pct ?? null,
        lead_time: it.lead_time || it.leadTime || "Standard",
        subcontract_document: normalizeQuotationLineSubcontractDocument(it.subcontract_document, {
          itemImage: it.itemImage,
          ...(it.previewCatalog ?? {}),
        }),
        pricing_mode: inferPricingMode(it),
        free_issue: it.free_issue ?? false,
        free_issue_eta: it.free_issue_eta ?? null,
        free_issue_components: it.free_issue_components ?? null,
        temp_bom: null,
        isWon: it.isWon !== false,
        notes: (it as any).item_notes ?? (it as any).notes ?? null,
        documents: parseLineDocuments(it.documents),
        price_tiers: parseLinePriceTiers(it.priceTiers),
      };
    }),
    ...additionalCosts.map((c) => ({
      item_title: c.name,
      item_subtitle: ADDITIONAL_COST_SENTINEL,
      item_id: null,
      quantity: 1,
      price: roundMoney(c.amount),
      total: roundMoney(c.amount),
      is_subcontracted: false,
      vendor_id: null,
      lead_time: "Standard",
      pricing_mode: "calculator" as const,
    })),
  ];

const serializeItemSavePayload = (payload: ItemSaveRow[]) => JSON.stringify(payload);

const parsePoc = (raw?: string | null): { fullName: string; phoneNumber?: string; email?: string }[] => {
  if (!raw) return [];
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((p) => ({
        fullName: String(p?.fullName || p?.name || "").trim(),
        phoneNumber: p?.phoneNumber || p?.phone || undefined,
        email: p?.email || undefined,
      }))
      .filter((p) => p.fullName);
  } catch {
    return [];
  }
};

const resolvePocSelection = (
  pocList: { fullName: string; phoneNumber?: string; email?: string }[],
  savedContact?: string | null,
  phone?: string | null,
  email?: string | null
): string => {
  if (savedContact && pocList.some((p) => p.fullName === savedContact)) return savedContact;
  const match = pocList.find(
    (p) =>
      (phone && p.phoneNumber && p.phoneNumber === phone) ||
      (email && p.email && p.email.toLowerCase() === String(email).toLowerCase())
  );
  return match?.fullName || "";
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

const normalizeUploadPath = (path: string): string => {
  if (path.startsWith("http") || path.startsWith("/")) return path;
  return `/uploads/${path.replace(/^uploads\//, "")}`;
};

const CustomerAvatarWithFallback: React.FC<{ path?: string | null; name: string; keyword?: string | null }> = ({
  path,
  name,
  keyword,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const emblem = customerEmblemOf({ customerName: name, industry: keyword });
  const ppSrc = path ? encodeURI(normalizeUploadPath(path)) : null;

  useEffect(() => {
    setImgFailed(false);
  }, [path]);

  if (ppSrc && !imgFailed) {
    return (
      <img
        src={ppSrc}
        alt={name}
        className="w-full h-full object-cover"
        onError={() => setImgFailed(true)}
      />
    );
  }
  return <span className="text-[11px] font-bold tracking-tight">{emblem}</span>;
};

const QuotationFormScreen: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const isEdit = Boolean(id);
  const [isDirty, setIsDirty] = useState(false);
  const isDirtyRef = useRef(false);
  const skipDirtyRef = useRef(false);
  const allowDirtyRef = useRef(false);
  const [dirtyEpoch, setDirtyEpoch] = useState(0);
  const createdQuotationIdRef = useRef<number | null>(null);
  const [createdQuotationId, setCreatedQuotationId] = useState<number | null>(null);
  const pendingRejectionCommentRef = useRef<string | null>(null);
  const commentPanelRef = useRef<CommentPanelHandle>(null);
  const userChangedStatusRef = useRef(false);
  const savedItemsSnapshotRef = useRef<string>(serializeItemSavePayload([]));

  const [initialLoading, setInitialLoading] = useState(true);
  const initialLoadingRef = useRef(true);
  initialLoadingRef.current = initialLoading;

  const markDirty = () => {
    if (initialLoadingRef.current || skipDirtyRef.current || !allowDirtyRef.current) return;
    isDirtyRef.current = true;
    setIsDirty(true);
    setAutosaveFailed(false);
    autosaveRetryCountRef.current = 0;
    setDirtyEpoch((n) => n + 1);
  };

  const clearDirtyState = (lockInitialWindow = false) => {
    isDirtyRef.current = false;
    setIsDirty(false);
    if (!lockInitialWindow) {
      skipDirtyRef.current = false;
      if (!initialLoadingRef.current) {
        allowDirtyRef.current = true;
      }
      return;
    }
    skipDirtyRef.current = true;
    allowDirtyRef.current = false;
    isDirtyRef.current = false;
    setIsDirty(false);
    window.setTimeout(() => {
      skipDirtyRef.current = false;
      if (!initialLoadingRef.current) {
        allowDirtyRef.current = true;
      }
    }, 600);
  };

  const [saving, setSaving] = useState(false);
  const [autosaveFailed, setAutosaveFailed] = useState(false);
  const autosaveRetryCountRef = useRef(0);
  const isSavingRef = useRef(false);
  const pendingAutosaveRef = useRef(false);
  const runQuietAutosaveRef = useRef<() => Promise<void>>(async () => { });

  // header / info
  const [quotationNumber, setQuotationNumber] = useState("");
  const userEditedQuotationNumberRef = useRef(false);
  const [customer, setCustomer] = useState<QuotationCustomerLite | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [billingAddress, setBillingAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [pendingComments, setPendingComments] = useState<string[]>([]);
  const [pendingReactions, setPendingReactions] = useState<Record<number, string>>({}); // pendingReactions (change2)
  const [quoCommentsCollapsed, setQuoCommentsCollapsed] = useState(true);
  const [pendingFiles, setPendingFiles] = useState<Record<number, File>>({}); // pendingFiles (change3)
  const [paymentTerms, setPaymentTerms] = useState("");
  const [status, setStatus] = useState(id ? "" : "Draft"); /* change12: default Draft status */
  const [rejectionModalOpen, setRejectionModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [partialWonLinePickerOpen, setPartialWonLinePickerOpen] = useState(false);
  const partialWonSectionRef = useRef<HTMLDivElement>(null);
  const [partialWonPickerBusy, setPartialWonPickerBusy] = useState(false);
  const [lineDocUploading, setLineDocUploading] = useState(false);
  const [missingFieldsModalOpen, setMissingFieldsModalOpen] = useState(false);
  const [missingFieldsList, setMissingFieldsList] = useState<MissingFieldItem[]>([]);
  const [showMissingAlerts, setShowMissingAlerts] = useState(false);
  const [isCompletelyLocked, setIsCompletelyLocked] = useState(false);
  const previousStatusRef = useRef(status);
  const missingTargetStatusRef = useRef("won");
  const forceSaveWonRef = useRef(false);
  // change47: "Proceed anyway" ko yaad rahe ke user ne Won chahi thi ya Partially Won
  const missingFieldsTargetRef = useRef<"won" | "partially won">("won");
  const handleSaveRef = useRef<(overrideStatus?: string) => Promise<void>>(async () => { });
  const [selectedWonLineKeys, setSelectedWonLineKeys] = useState<Record<string, boolean>>({});
  const [priceBreakModalOpen, setPriceBreakModalOpen] = useState(false);
  const [priceBreakInline, setPriceBreakInline] = useState(false);
  /** When set, the price-break modal only lists these lines (Accept-items path). */
  const [priceBreakModalItems, setPriceBreakModalItems] = useState<QuotationLineItem[] | null>(null);
  const skipNextPriceBreakPromptRef = useRef(false);
  const [priceBreakSelection, setPriceBreakSelection] = useState<Record<string, boolean>>({});
  const resolvePriceBreakRef = useRef<((value: Record<string, number[]> | null) => void) | null>(null);
  const resolveWonStateCallbackRef = useRef<((value: Record<string, boolean> | null) => void) | null>(null);
  const hasConfirmedWonLinesRef = useRef(false);
  const wonModalPurposeRef = useRef<"initial_partial" | "partial_to_won" | "save_flow" | null>(null);
  const [priority, setPriority] = useState("");
  const [quotationType, setQuotationType] = useState("calculator");
  const [currencyCode, setCurrencyCode] = useState("");
  const [customerTier, setCustomerTier] = useState("");
  const [lastModifiedBy, setLastModifiedBy] = useState("");
  const [lastModifiedDateLabel, setLastModifiedDateLabel] = useState("");
  const [shippingMethod, setShippingMethod] = useState("");
  const [salesPerson, setSalesPerson] = useState("");
  const [salesPersonAvatarUrl, setSalesPersonAvatarUrl] = useState<string | null>(null);
  const [salesPersonAvatarPresetId, setSalesPersonAvatarPresetId] = useState<string | null>(null);
  const [customerPo, setCustomerPo] = useState("");
  const [leadTime, setLeadTime] = useState("");
  const [quotedDate, setQuotedDate] = useState("");
  // change8: sticky columns (chhota column upar chipka rahe; screen se lamba ho to apne end par chipke)
  useEffect(() => {
    const observed = new Set<HTMLElement>();
    const apply = () => {
      observed.forEach((el) => {
        if (!el.isConnected) {
          observed.delete(el);
          return;
        }
        const z = el.getBoundingClientRect().height / el.offsetHeight || 1; /* change9: #quotation-form zoom */ el.style.top = Math.min(92, (window.innerHeight - 16) / z - el.offsetHeight) + "px";
      });
    };
    const ro = new ResizeObserver(apply);
    const attach = () => {
      document
        .querySelectorAll<HTMLElement>("#quotation-form .q-left-col, #quotation-form .q-quotation-right-rail")
        .forEach((el) => {
          if (observed.has(el)) return;
          observed.add(el);
          ro.observe(el);
        });
      apply();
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
  const [expirationDate, setExpirationDate] = useState("");
  const expirationDateRef = useRef(expirationDate);
  expirationDateRef.current = expirationDate;

  const applyTimelineFieldsFromSaveResponse = (qm: Record<string, unknown> | null | undefined) => {
    if (!qm) return;
    const rawExp = qm.expiration_date ?? qm.expirationDate;
    if (rawExp !== undefined) {
      setExpirationDate(String(rawExp || "").split("T")[0]);
    }
  };
  const [lowPriorityDate, setLowPriorityDate] = useState("");
  const [moderatePriorityDate, setModeratePriorityDate] = useState("");
  const [highPriorityDate, setHighPriorityDate] = useState("");
  const [pocList, setPocList] = useState<{ fullName: string; phoneNumber?: string; email?: string }[]>([]);
  const [selectedPoc, setSelectedPoc] = useState("");


  // Modern UI Tabs & Drawers
  const [activeTab, setActiveTab] = useState<QuotationTab>("details");

  useEffect(() => {
    if (!isEdit || !id) return;
    if (location.pathname.endsWith("/email")) setActiveTab("email");
    else if (location.pathname.endsWith("/preview")) setActiveTab("preview");
    else if (!location.pathname.endsWith("/email") && !location.pathname.endsWith("/preview")) {
      setActiveTab((prev) => (prev === "email" || prev === "preview" ? "details" : prev));
    }
  }, [location.pathname, isEdit, id]);

  const handleQuotationTabChange = useCallback(
    (tab: QuotationTab) => {
      setActiveTab(tab);
      if (tab === "details") {
        if (isEdit && id) navigate(`/quotations/edit/${id}`, { replace: true });
        return;
      }
      if (!isEdit || !id) {
        setActiveTab("details");
        return;
      }
      if (tab === "history") setShowEditHistory(true);
      if (tab === "email") navigate(`/quotations/edit/${id}/email`, { replace: true });
      if (tab === "preview") navigate(`/quotations/edit/${id}/preview`, { replace: true });
    },
    [id, isEdit, navigate]
  );
  const [createDrawerOpen, setCreateDrawerOpen] = useState(false);
  const [showRightItemCard, setShowRightItemCard] = useState(false);
  const [bomRoutingLineKey, setBomRoutingLineKey] = useState<string | null>(null);
  const [createDrawerMode, setCreateDrawerMode] = useState<DrawerItemMode>("manual");
  const [editingItem, setEditingItem] = useState<QuotationLineItem | null>(null);

  // items
  const [items, setItems] = useState<QuotationLineItem[]>([]);
  const itemsRef = useRef<QuotationLineItem[]>(items);
  itemsRef.current = items;
  const summaryQtyRecostSeqRef = useRef<Map<string, number>>(new Map());
  const [selectedItemKey, setSelectedItemKey] = useState<string | null>(null);
  // Add Item ke baad naye item ki key - card band hote hi isay open kar dete hain
  const pendingOpenItemKeyRef = useRef<string | null>(null);
  const [lineDocumentShareRequest, setLineDocumentShareRequest] = useState<{
    token: number;
    sourceKey: string;
    files: { name: string; path: string }[];
  } | null>(null);
  const [selectedItemTitle, setSelectedItemTitle] = useState("");
  const [additionalCosts, setAdditionalCosts] = useState<AdditionalCost[]>([]);
  const [markupPct, setMarkupPct] = useState(0);
  /** New quotes use server default (auth/me); legacy loaded quotes keep stored flag until upgrade. */
  const [useMaterialFormulaPricing, setUseMaterialFormulaPricing] = useState(false);
  const [formulaUpgradeBusy, setFormulaUpgradeBusy] = useState(false);
  const [includeTax, setIncludeTax] = useState(false);
  const [shippingCost, setShippingCost] = useState(0);
  const [shippingCostMode, setShippingCostMode] = useState<ShippingCostMode>("per_shipment");
  const [shippingEnabled, setShippingEnabled] = useState(false);
  const [certificationCharge, setCertificationCharge] = useState(0);
  const [certificationCostMode, setCertificationCostMode] =
    useState<CertificationCostMode>("per_item");
  const [certificationTitle, setCertificationTitle] = useState("");
  const [discountEnabled, setDiscountEnabled] = useState(false);
  const [discountType, setDiscountType] = useState<DiscountType>("amount");
  const [discountValue, setDiscountValue] = useState(0);
  const [files, setFiles] = useState<QuotationFile[]>([]);

  // linkage
  const [salesOrder, setSalesOrder] = useState<any>(null);
  const [extensionOpen, setExtensionOpen] = useState(false);
  const [extensionSalesOrderId, setExtensionSalesOrderId] = useState<number | null>(null);
  const [quotationReloadKey, setQuotationReloadKey] = useState(0);
  const extensionOpenRef = useRef(false);
  extensionOpenRef.current = extensionOpen;
  const embedMode = isEmbedMode();
  const [linkedJobs, setLinkedJobs] = useState<any[]>([]);
  const [linkedPOs, setLinkedPOs] = useState<any[]>([]);
  const [associatedRecordsRefresh, setAssociatedRecordsRefresh] = useState(0);

  const soStatusLower = String(salesOrder?.status || "").toLowerCase().replace(/[\s_-]+/g, "");
  const linkedSoCompleted =
    !!salesOrder &&
    (soStatusLower === "completed" ||
      soStatusLower === "deliver" ||
      soStatusLower === "delivered" ||
      String(salesOrder?.shipped_status || "").toLowerCase().replace(/[\s_-]+/g, "") === "shipped");
  const remainingPartialItems = items.filter(
    (it) =>
      (!it.item_subtitle || it.item_subtitle !== ADDITIONAL_COST_SENTINEL) && it.isWon === false
  );
  const hasRemainingPartialItems = remainingPartialItems.length > 0;

  const statusOptions = useMemo(() => {
    const base = isEdit ? QUOTATION_STATUSES : INITIAL_QUOTATION_STATUSES;
    const current = status.toLowerCase().trim();
    if (current === "won") {
      return base.filter((s) => {
        const k = s.toLowerCase();
        return k === "won" || k === "rejected" || k === "lost" || k === "completed";
      });
    }
    if (current === "partially won") {
      // Hide Won while Partially Won — accept remaining lines in the panel below.
      // When every line is accepted, status auto-promotes to Won (no status-tab jump).
      return base.filter((s) => {
        const k = s.toLowerCase();
        return k === "partially won" || k === "rejected" || k === "lost" || k === "completed";
      });
    }
    return base;
  }, [isEdit, status]);

  // customer search
  const [qoInfoExpanded, setQoInfoExpanded] = useState(false);
  const [qoTimelineExpanded, setQoTimelineExpanded] = useState(false);
  const customerWrapRef = useRef<HTMLDivElement>(null);
  const qoMainColumnRef = useRef<HTMLDivElement | null>(null);
  const qoSidebarRef = useRef<HTMLElement | null>(null);

  // action modals
  const [showComments, setShowComments] = useState(false);
  const [showEditHistory, setShowEditHistory] = useState(false);
  const [historyHighlight, setHistoryHighlight] = useState<{
    itemKeys: string[];
    fields: string[];
    orderFields: string[];
  } | null>(null);
  const historyHighlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showManualLink, setShowManualLink] = useState(false);
  const [commentCount, setCommentCount] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [statusAtLoad, setStatusAtLoad] = useState<string | null>(null);

  const { startTour, stepCount } = useFormTutorial(quotationFormTutorial);
  const help = useMemo(() => buildHelpMap(quotationFormTutorial), []);

  const quotationId = isEdit && id ? Number(id) : null;
  const { sections: unlockSections, isUnlocked, refetch: refetchUnlock } = useSectionUnlock(
    "quotation",
    quotationId
  );
  const { prerequisitesFor } = useSectionSequence("quotation");

  const infoCompleteLocally = Boolean(customer?.id) && quotationNumber.trim() !== "";
  const timelineCompleteLocally = Boolean(expirationDate?.trim());

  const localMissingPrereqs = useMemo(() => {
    const prereqs = prerequisitesFor("quotation_items");
    const missing: string[] = [];
    for (const key of prereqs) {
      if (key === "quotation_information" && !infoCompleteLocally) missing.push(key);
      else if (key === "timeline_commercial_terms" && !timelineCompleteLocally) missing.push(key);
    }
    return missing;
  }, [prerequisitesFor, infoCompleteLocally, timelineCompleteLocally]);

  // Sequence lock for Quotation Items:
  // - Never hide lines that already exist (legacy quotes often predate this gate).
  // - On edit, also honour in-form completeness so filling Expiry Date unlocks
  //   immediately — previously only a saved server check counted, so the blur
  //   stayed until save even when the form looked complete.
  const itemsLocked =
    items.length > 0
      ? false
      : quotationId
        ? !isUnlocked("quotation_items") && localMissingPrereqs.length > 0
        : localMissingPrereqs.length > 0;

  const itemsLockReason = useMemo(() => {
    if (!itemsLocked) return undefined;
    if (quotationId) {
      const missing =
        localMissingPrereqs.length > 0
          ? localMissingPrereqs
          : unlockSections.quotation_items?.missingPrerequisites || [];
      if (missing.length) {
        const names = missing.map((k) => QUOTATION_SECTION_LABELS[k] || k.replace(/_/g, " "));
        return `Complete ${names.join(" and ")} first to unlock Quotation Items.`;
      }
    }
    const missingKeys = localMissingPrereqs.length
      ? localMissingPrereqs
      : prerequisitesFor("quotation_items");
    const names = missingKeys.map((k) => QUOTATION_SECTION_LABELS[k] || k.replace(/_/g, " "));
    return names.length
      ? `Complete ${names.join(" and ")} first to unlock Quotation Items.`
      : "Complete prior sections first to unlock Quotation Items.";
  }, [itemsLocked, quotationId, unlockSections, localMissingPrereqs, prerequisitesFor]);

  const { access: tagAccess } = useScreenAccess("quotation", id ? Number(id) : null);
  const bomTagLocked = gateState(targetAccess(tagAccess, "quotation_bom_routing")) === "locked";
  const { refetch: refetchItemsAccess } = useSectionAccess(
    "quotation",
    quotationId,
    "quotation_items",
    Boolean(quotationId) && !itemsLocked
  );

  const statusLower = status.toLowerCase();
  const showSendCard =
    isEdit &&
    id &&
    (statusLower === "pending" || (statusLower === "ready" && items.length > 0));

  const showSalesOrderPrompt =
    isEdit &&
    !!id &&
    (statusLower === "won" || statusLower === "partially won") &&
    !salesOrder;

  const bumpAssociatedRecords = useCallback(
    () => setAssociatedRecordsRefresh((n) => n + 1),
    []
  );

  const creatingSalesOrderRef = useRef(false);

  const createDraftSalesOrderOnQuotation = useCallback(
    async (quotationId: number, opts?: { skipIfLinked?: boolean; reason?: string }) => {
      const reason = opts?.reason || "unspecified";
      const lineSnap = () =>
        (itemsRef.current || []).map((it) => ({
          key: it.key,
          qiId: it.quotationItemId ?? null,
          title: it.item_title,
          isWon: it.isWon !== false,
          qty: it.quantity,
          price: it.price,
        }));
      qoSoDebug("[QO→SO][ui] createDraftSalesOrder:start", {
        quotationId,
        reason,
        skipIfLinked: opts?.skipIfLinked !== false,
        localSalesOrderId: salesOrder?.id ?? null,
        status,
        lines: lineSnap(),
        alreadyCreating: creatingSalesOrderRef.current,
      });
      // Prevent parallel createFromQuotation calls (save + autosave + session prompt).
      if (creatingSalesOrderRef.current) {
        console.warn("[QO→SO][ui] createDraftSalesOrder:blocked-parallel", { quotationId, reason });
        return;
      }
      if (!String(expirationDate || "").trim()) {
        toast.error("Expiry date is required before creating a Sales Order.");
        setActiveTab("details");
        return;
      }
      creatingSalesOrderRef.current = true;
      const skipIfLinked = opts?.skipIfLinked !== false;
      try {
        if (skipIfLinked && salesOrder?.id) {
          qoSoDebug("[QO→SO][ui] path=append-local-so", {
            quotationId,
            salesOrderId: salesOrder.id,
            reason,
          });
          try {
            const data = await salesOrderService.addItemsFromQuotation(
              salesOrder.id,
              quotationId,
              undefined,
              false
            );
            qoSoDebug("[QO→SO][ui] append-local-so:result", {
              quotationId,
              message: data?.message,
              soId: data?.salesOrder?.id,
              lineCount: data?.salesOrder?.items?.length,
            });
            if (data?.salesOrder) setSalesOrder(data.salesOrder);
            bumpAssociatedRecords();
            toast.success(data?.message || "Remaining items added to the existing Sales Order.");
          } catch (err: any) {
            const msg = String(err?.response?.data?.message || "");
            console.warn("[QO→SO][ui] append-local-so:error", { quotationId, msg });
            if (/already|no new/i.test(msg)) {
              bumpAssociatedRecords();
              return;
            }
            toast.error(msg || "Could not add items to the existing Sales Order.");
          }
          return;
        }
        const q = await quotationService.getById(quotationId);
        qoSoDebug("[QO→SO][ui] loaded-quote", {
          quotationId,
          status: q.status,
          sales_order_id: q.sales_order_id ?? q.salesOrder?.id ?? null,
          apiLines: (q.items || []).map((it: any) => ({
            qiId: it.id,
            title: it.item_title,
            isWon: it.isWon !== false,
            qty: it.quantity,
            price: it.price,
          })),
        });
        if (q.salesOrder?.id || q.sales_order_id) {
          const soId = Number(q.salesOrder?.id || q.sales_order_id);
          setSalesOrder(q.salesOrder || ({ id: soId } as any));
          qoSoDebug("[QO→SO][ui] path=append-linked-so", { quotationId, soId, reason });
          try {
            const data = await salesOrderService.addItemsFromQuotation(soId, quotationId, undefined, false);
            qoSoDebug("[QO→SO][ui] append-linked-so:result", {
              quotationId,
              message: data?.message,
              soId: data?.salesOrder?.id,
              lineCount: data?.salesOrder?.items?.length,
            });
            if (data?.salesOrder) setSalesOrder(data.salesOrder);
            bumpAssociatedRecords();
            toast.success(data?.message || "Remaining items added to the existing Sales Order.");
          } catch (err: any) {
            const msg = String(err?.response?.data?.message || "");
            console.warn("[QO→SO][ui] append-linked-so:error", { quotationId, msg });
            if (/already|no new/i.test(msg)) {
              bumpAssociatedRecords();
              return;
            }
            toast.error(msg || "Could not add items to the existing Sales Order.");
          }
          return;
        }
        const promptItems = mapQuotationApiLinesForMaterializePrompt(q.items as any[]);
        qoSoDebug("[QO→SO][ui] path=create-new-so", {
          quotationId,
          reason,
          promptItemCount: promptItems.length,
        });
        await promptMaterializeQuotationTemporaryItems(quotationId, {
          flow: "createSalesOrder",
          items: promptItems,
          skipQuotationPrompts: true,
          onProceed: async () => {
            try {
              qoSoDebug("[QO→SO][ui] calling POST /sales-orders/from-quotation", { quotationId });
              const so = await salesOrderService.createFromQuotation(quotationId);
              const label = so?.sales_order_number || so?.id;
              const appended = Boolean((so as { appended?: boolean } | null)?.appended);
              qoSoDebug("[QO→SO][ui] create-from-quotation:result", {
                quotationId,
                soId: so?.id,
                number: label,
                appended,
                lines: (so?.items || []).map((it: any) => ({
                  soiId: it.id,
                  title: it.itemTitle || it.item_title,
                  qiId: it.quotation_item_id,
                  qty: it.quantity,
                  price: it.price,
                })),
              });
              toast.success(
                appended
                  ? `Items added to Sales Order ${label}.`
                  : `Draft Sales Order ${label} created and linked to this quotation.`
              );
              setSalesOrder(so);
              bumpAssociatedRecords();
              void quotationService
                .getById(quotationId)
                .then((fresh) => setSalesOrder(fresh.salesOrder || so))
                .catch(() => { });
            } catch (err: any) {
              console.error("[QO→SO][ui] create-from-quotation:error", err);
              toast.error(err?.response?.data?.message || "Could not create draft Sales Order.");
            }
          },
        });
      } catch (err: any) {
        console.error("[QO→SO][ui] createDraftSalesOrder:error", err);
        toast.error(err?.response?.data?.message || "Could not start sales order creation.");
      } finally {
        creatingSalesOrderRef.current = false;
        qoSoDebug("[QO→SO][ui] createDraftSalesOrder:done", { quotationId, reason });
      }
    },
    [salesOrder?.id, bumpAssociatedRecords, status, expirationDate]
  );

  const resetNewQuotationForm = () => {
    setCustomer(null);
    setCustomerName("");
    setCustomerPhone("");
    setCustomerEmail("");
    setBillingAddress("");
    setNotes("");
    setPaymentTerms("");
    setStatus("Draft");
    setStatusAtLoad("Draft");
    setPriority("");
    setCustomerPo("");
    setLeadTime("");
    setExpirationDate("");
    setQuotationType("calculator");
    setCurrencyCode("");
    setCustomerTier("");
    setShippingMethod("");
    setLowPriorityDate("");
    setModeratePriorityDate("");
    setHighPriorityDate("");
    setItems([]);
    setSelectedItemKey(null);
    setSelectedItemTitle("");
    setAdditionalCosts([]);
    setMarkupPct(0);
    setUseMaterialFormulaPricing(getDefaultUseMaterialFormulaPricing());
    setIncludeTax(false);
    setFiles([]);
    setSelectedPoc("");
    setPocList([]);
    setSalesOrder(null);
    setLinkedJobs([]);
    setLinkedPOs([]);
    setErrors({});
    setCommentCount(0);
  };

  // ----- load -----
  useEffect(() => {
    let cancelled = false;
    let loadSeq = 0;
    let repricedOnLoad = false;
    const init = async () => {
      const seq = ++loadSeq;
      setInitialLoading(true);
      setItems([]);
      try {
        // current user → sales owner (locked; not editable)
        let meUser: any = null;
        try {
          const res = await api.get("/api/auth/me");
          const u = res.data?.user;
          meUser = u || null;
          if (res.data?.appConfig?.defaultUseMaterialFormulaPricing !== undefined) {
            setDefaultUseMaterialFormulaPricingFromServer(
              Boolean(res.data.appConfig.defaultUseMaterialFormulaPricing)
            );
          }
          if (!cancelled && u && !isEdit) {
            setSalesPerson(u.fullName || u.email || "");
            setSalesPersonAvatarUrl(u.profileImage || null);
            setSalesPersonAvatarPresetId(u.avatarPresetId || null);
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
          const q = await quotationService.getById(id);
          if (cancelled || seq !== loadSeq) {
            return;
          }
          setQuotationNumber(q.quotation_number || "");
          setCustomerName(q.customer?.customerName || q.customer_name || "");
          const linkedCustomer =
            q.customer ??
            (q.customer_id
              ? ({ id: q.customer_id, customerName: q.customer_name || "" } as QuotationCustomerLite)
              : null);
          setCustomer(linkedCustomer);
          if (linkedCustomer?.id) {
            try {
              const full = await quotationService.getCustomer(linkedCustomer.id);
              if (!cancelled) {
                setCustomer((prev) => (prev ? { ...prev, ...full } : { ...linkedCustomer, ...full }));
                const pocs = parsePoc(full.pointsOfContact);
                setPocList(pocs);
                setSelectedPoc(
                  resolvePocSelection(pocs, q.customer_contact, q.customer_phone, q.customer_email)
                );
              }
            } catch {
              if (!cancelled) {
                const pocs = parsePoc(q.customer?.pointsOfContact ?? linkedCustomer.pointsOfContact);
                setPocList(pocs);
                setSelectedPoc(
                  resolvePocSelection(pocs, q.customer_contact, q.customer_phone, q.customer_email)
                );
              }
            }
          } else if (!cancelled) {
            const pocs = parsePoc(q.customer?.pointsOfContact);
            setPocList(pocs);
            setSelectedPoc(
              resolvePocSelection(pocs, q.customer_contact, q.customer_phone, q.customer_email)
            );
          }
          setCustomerPhone(q.customer_phone || "");
          setCustomerEmail(q.customer_email || "");
          setBillingAddress(q.customer_address || "");
          setNotes(q.customer_notes || "");
          setPaymentTerms(q.payment_terms || "");
          setStatus(q.status ? capitalize(q.status) : "Pending");
          setStatusAtLoad(q.status ? capitalize(q.status) : "Pending");
          if (String(q.status || "").toLowerCase() === "partially won") {
            hasConfirmedWonLinesRef.current = true;
          }
          setPriority(q.priority ? capitalize(q.priority) : "Medium");
          if (q.sales_person) {
            setSalesPerson(q.sales_person);
            const meName = meUser?.fullName || meUser?.email || "";
            if (meUser && meName && q.sales_person === meName) {
              setSalesPersonAvatarUrl(meUser.profileImage || null);
              setSalesPersonAvatarPresetId(meUser.avatarPresetId || null);
            } else {
              setSalesPersonAvatarUrl((q as any).salesPersonAvatarUrl || null);
              setSalesPersonAvatarPresetId((q as any).salesPersonAvatarPresetId || null);
            }
          }
          setCustomerPo((q.customer_po || q.rfq?.rfqNumber || "").trim());
          setLeadTime(q.lead_time || "");
          setQuotedDate((q.quoted_date || "").split("T")[0]);
          setExpirationDate((q.expiration_date || "").split("T")[0]);
          setQuotationType(q.quotation_type || "calculator");
          setCurrencyCode(q.currency_code || "GBP");
          setCustomerTier(q.customer_tier || "");
          const modBy =
            (q as any).last_modified_by ||
            (q as any).lastModifiedBy ||
            q.sales_person ||
            "";
          const modAt =
            q.updatedAt || (q as any).updated_at || q.createdAt || (q as any).created_at;
          setLastModifiedBy(modBy || "");
          setLastModifiedDateLabel(formatQuotationLastModifiedDate(modAt));
          setShippingMethod(q.shipping_method || "");
          setLowPriorityDate((q.low_priority_date || "").split("T")[0]);
          setModeratePriorityDate((q.moderate_priority_date || "").split("T")[0]);
          setHighPriorityDate((q.high_priority_date || "").split("T")[0]);
          setMarkupPct(Number(q.markup_percent) || 0);
          setUseMaterialFormulaPricing(Boolean(q.use_material_formula_pricing));
          setIncludeTax(Boolean(q.include_tax));
          setShippingCost(Number(q.shipping_cost) || 0);
          setShippingCostMode(normalizeShippingCostMode(q.shipping_cost_mode));
          setShippingEnabled(Number(q.shipping_cost) > 0);
          setCertificationCharge(Number(q.certifications_charge) || 0);
          setCertificationCostMode(
            normalizeCertificationCostMode(q.certifications_charge_mode)
          );
          setCertificationTitle(q.certifications_title || "");
          // Discount UI is amount-only; migrate legacy percent rows to resolved GBP.
          const loadedDiscountGbp = Number(q.discount) || 0;
          const loadedDiscountValue =
            q.discount_type === "percent"
              ? loadedDiscountGbp
              : Number(q.discount_value) || loadedDiscountGbp || 0;
          // change49: ticket97 - percent discount ko percent hi rehne do (100% refresh ke baad bhi 100%).
          {
            const loadedPercentRaw = Number(q.discount_value) || 0;
            if (q.discount_type === "percent" && loadedPercentRaw > 0 && loadedPercentRaw <= 100) {
              setDiscountType("percent");
              setDiscountValue(loadedPercentRaw);
              setDiscountEnabled(true);
            } else {
              setDiscountType("amount");
              setDiscountValue(loadedDiscountValue);
              setDiscountEnabled(loadedDiscountValue > 0 || loadedDiscountGbp > 0);
            }
          }
          setFiles(parseAttachments(q.attachments));

          // Set linkage details
          setSalesOrder(
            q.salesOrder ||
              (Number(q.sales_order_id) > 0 ? { id: Number(q.sales_order_id) } : null)
          );
          setLinkedJobs(q.linked_jobs || []);
          setLinkedPOs(q.linked_purchase_orders || []);

          const lineItems: QuotationLineItem[] = [];
          const addl: AdditionalCost[] = [];
          let dbStaleLinePricing = false;
          (q.items || []).forEach((it) => {
            const persistedTotal = Number((it as { stored_total?: number }).stored_total);
            const liveTotal = Number(it.total ?? it.price) || 0;
            if (
              persistedTotal > 0 &&
              liveTotal > 0 &&
              Math.abs(persistedTotal - liveTotal) >= 0.005
            ) {
              dbStaleLinePricing = true;
            }
            const itemId = it.itemId ?? it.item_id ?? it.item?.id ?? null;
            if (!itemId && it.item_subtitle === ADDITIONAL_COST_SENTINEL) {
              addl.push({ name: it.item_title, amount: Number(it.total ?? it.price) || 0 });
            } else {
              const pricingMode = pricingModeFromLoadedItem({
                itemId: itemId ?? undefined,
                item_id: (it as { item_id?: number | null }).item_id ?? undefined,
                is_subcontracted: Boolean(it.is_subcontracted),
                subcontract_document: (it as { subcontract_document?: string | null }).subcontract_document ?? null,
                pricing_mode: (it as { pricing_mode?: string | null }).pricing_mode ?? null,
                pricingMode: (it as { pricingMode?: string | null }).pricingMode ?? null,
                price: Number(it.price) || 0,
                quantity: Number(it.quantity) || 1,
                total: Number(it.total) || 0,
              });
              const isTemporaryLine =
                pricingMode === "temporary" ||
                String((it.item as { status?: string | null } | null | undefined)?.status || "").trim() ===
                "Draft";
              const previewCatalog = previewCatalogFromItem(it.item);
              const rawSub = (it as { subcontract_document?: string | null }).subcontract_document ?? null;
              lineItems.push({
                key: uid(),
                quotationItemId: it.id != null ? Number(it.id) : null,
                item_title: it.item_title,
                item_subtitle: sanitizeQuotationLineSubtitle(
                  it.item_subtitle && it.item_subtitle !== ADDITIONAL_COST_SENTINEL ? it.item_subtitle : "",
                  (it.item as { status?: string | null } | null | undefined)?.status
                ),
                itemId: itemId,
                item: it.item ?? null,
                quantity: Number(it.quantity) || 1,
                price: Number(it.price) || 0,
                total: resolveLineRawTotal({
                  ...it,
                  key: uid(),
                  quantity: Number(it.quantity) || 1,
                  price: Number(it.price) || 0,
                } as QuotationLineItem) || 0,
                is_subcontracted: pricingMode === "subcon" || Boolean(it.is_subcontracted),
                isTemporary: isTemporaryLine,
                vendor_id: it.vendor_id ?? null,
                subcontract_document: normalizeQuotationLineSubcontractDocument(rawSub, {
                  itemImage:
                    resolveCatalogImageStoragePath(it.item) ?? it.item?.itemImage ?? null,
                  ...previewCatalog,
                }),
                pricingMode: isTemporaryLine && pricingMode !== "subcon" ? "temporary" : pricingMode,
                markup_pct: it.markup_pct ?? it.markupPct ?? it.markup_percent ?? null,
                lead_time: it.lead_time || it.leadTime || null,
                leadTime: it.lead_time || it.leadTime || null,
                itemImage:
                  resolveCatalogImageStoragePath(it.item) ??
                  it.item?.itemImage ??
                  null,
                previewCatalog,
                hasBom: isTemporaryLine ? false : true,
                hasRouting: isTemporaryLine ? false : true,
                free_issue: Boolean(it.free_issue),
                free_issue_eta: it.free_issue_eta ?? null,
                free_issue_components: it.free_issue_components ?? null,
                temp_bom: null,
                isWon:
                  String(q.status || "").toLowerCase() === "partially won"
                    ? it.isWon === true
                    : it.isWon !== false,
                notes: (it as any).notes || (it as any).item_notes || "",
                item_notes: (it as any).notes || (it as any).item_notes || "",
                documents: parseLineDocuments((it as any).documents),
                priceTiers: parseLinePriceTiers((it as any).price_tiers ?? (it as any).priceTiers),
                setupCost: (it as any).setupCost ?? null,
                firstOffCost: (it as any).firstOffCost ?? null,
                unitRuntimeCost: (it as any).unitRuntimeCost ?? null,
                unitBomCost: (it as any).unitBomCost ?? null,
              });
            }
          });
          if (cancelled || seq !== loadSeq) {
            return;
          }
          const costed = await hydrateQuotationLineCosts(lineItems, {
            useMaterialFormulaPricing: Boolean(q.use_material_formula_pricing),
            skipPricing: (li) =>
              Boolean(q.use_material_formula_pricing) ||
              quotationLineCatalogCostFrozen(q.status, li),
          });
          if (cancelled || seq !== loadSeq) {
            return;
          }
          // Flag-true quotes keep stored totals — do not treat as dirty from hydrate.
          repricedOnLoad = Boolean(q.use_material_formula_pricing)
            ? false
            : costed.repriced || dbStaleLinePricing;
          setItems(costed.lines);
          setSelectedItemKey(null);
          setSelectedItemTitle("");
          setAdditionalCosts(addl);
          savedItemsSnapshotRef.current = serializeItemSavePayload(
            buildItemSavePayload(costed.lines, addl)
          );
          if (repricedOnLoad) {
            toast(
              "Line prices were recalculated from BOM/Routing. Save the quotation to update stored totals and PDF.",
              { icon: "ℹ️" }
            );
          }
        } else {
          resetNewQuotationForm();
          const next = await quotationService.getNextNumber();
          if (!cancelled) {
            userEditedQuotationNumberRef.current = false;
            setQuotationNumber(next);
          }
        }
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Failed to load quotation.");
      } finally {
        if (!cancelled && seq === loadSeq) {
          clearDirtyState(true);
          setPartialWonLinePickerOpen(false);
          setPriceBreakModalOpen(false);
          setPriceBreakInline(false);
          setPriceBreakModalItems(null);
          wonTransitionInProgressRef.current = false;
          setInitialLoading(false);
          clearDirtyState();
        }
      }
    };
    init();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, quotationReloadKey]);

  const clearQuotationLineSelection = useCallback(() => {
    setSelectedItemKey(null);
    setSelectedItemTitle("");
  }, []);

  useEffect(() => {
    if (!selectedItemKey) return;
    const onPointerDown = (e: MouseEvent) => {
      const root = qoMainColumnRef.current;
      const sidebar = qoSidebarRef.current;
      const target = e.target as HTMLElement;
      if (target.closest("[role='dialog']") || target.closest(".modal-container")) return;

      if (sidebar?.contains(target)) {
        if (
          target.closest("button") ||
          target.closest("input") ||
          target.closest("textarea") ||
          target.closest("select") ||
          target.closest("a") ||
          target.closest("[data-q-keep-item-selection]")
        ) {
          return;
        }
        logDatePickerDebug("quotation: clear item selection from sidebar click");
        clearQuotationLineSelection();
        return;
      }

      if (!root?.contains(target)) {
        logDatePickerDebug("quotation: ignore mousedown outside main column");
        return;
      }
      if (shouldSkipClickOutsideForNativeDatePicker(e)) return;
      if (
        target.closest(".editable-item-row") ||
        target.closest("[data-q-keep-item-selection]") ||
        target.closest("[data-quotation-item-add-row]") ||
        target.closest("#qsec-timeline")
      ) {
        return;
      }
      logDatePickerDebug("quotation: clear item selection from main column");
      clearQuotationLineSelection();
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [selectedItemKey, clearQuotationLineSelection]);

  // Automatically calculate priority dates from line item lead times and Issue Date (quotedDate)
  useEffect(() => {
    const activeLeadTime = items.find((i) => i.lead_time || i.leadTime)?.lead_time || items.find((i) => i.lead_time || i.leadTime)?.leadTime || leadTime;
    if (!activeLeadTime || !quotedDate) return;

    // Parse lead time weeks (e.g. "3-4 weeks" -> min: 3, max: 4)
    const match = activeLeadTime.match(/(\d+)-(\d+)\s+weeks?/);
    if (!match) return;

    const [, , maxWeeksStr] = match;
    const maxWeeks = parseInt(maxWeeksStr, 10);

    // Baseline target is the end of the lead time (maxWeeks)
    const baseDate = new Date(quotedDate);

    // Calculate target days
    const totalDays = maxWeeks * 7;

    // Buffer adjustments:
    // Low Priority Date: totalDays - 7 days (1 week margin)
    // Moderate Priority Date: totalDays - 10 days
    // High Priority Date: totalDays - 12 days
    const lowOffset = Math.max(1, totalDays - 7);
    const modOffset = Math.max(1, totalDays - 10);
    const highOffset = Math.max(1, totalDays - 12);

    const formatDateOffset = (offsetDays: number) => {
      const d = new Date(baseDate);
      d.setDate(d.getDate() + offsetDays);
      return d.toISOString().split("T")[0];
    };

    setLowPriorityDate(formatDateOffset(lowOffset));
    setModeratePriorityDate(formatDateOffset(modOffset));
    setHighPriorityDate(formatDateOffset(highOffset));
  }, [items, leadTime, quotedDate]);

  const selectCustomer = async (c: QuotationCustomerLite) => {
    setCustomer(c);
    setCustomerName(c.customerName);
    setErrors((e) => ({ ...e, customer: "" }));
    // Pull full record for POC / billing / terms.
    try {
      const full = await quotationService.getCustomer(c.id);
      setCustomerPhone(full.phoneNo || c.phoneNo || "");
      setCustomerEmail(full.emailAddress || c.emailAddress || "");
      setBillingAddress(full.billingAddress || full.address || c.billingAddress || c.address || "");
      setPaymentTerms(full.paymentTerms || c.paymentTerms || "");
      if ((full as any).shippingMethod) setShippingMethod((full as any).shippingMethod);
      if ((full as any).currencyCode) setCurrencyCode((full as any).currencyCode);
      if ((full as any).customerTier) setCustomerTier((full as any).customerTier);
      const pocs = parsePoc(full.pointsOfContact);
      setPocList(pocs);
      const defaultPoc = pocs.length === 1 ? pocs[0].fullName : "";
      setSelectedPoc(defaultPoc);
      if (pocs.length === 1 && pocs[0]) {
        if (pocs[0].phoneNumber) setCustomerPhone(pocs[0].phoneNumber);
        if (pocs[0].email) setCustomerEmail(pocs[0].email);
      }
    } catch {
      setCustomerPhone(c.phoneNo || "");
      setCustomerEmail(c.emailAddress || "");
      setBillingAddress(c.billingAddress || c.address || "");
      setPaymentTerms(c.paymentTerms || "");
      if ((c as any).shippingMethod) setShippingMethod((c as any).shippingMethod);
      if ((c as any).currencyCode) setCurrencyCode((c as any).currencyCode);
      if ((c as any).customerTier) setCustomerTier((c as any).customerTier);
      const fallbackPocs = parsePoc(c.pointsOfContact);
      setPocList(fallbackPocs);
      const fallbackDefault = fallbackPocs.length === 1 ? fallbackPocs[0].fullName : "";
      setSelectedPoc(fallbackDefault);
      if (fallbackPocs.length === 1 && fallbackPocs[0]) {
        if (fallbackPocs[0].phoneNumber) setCustomerPhone(fallbackPocs[0].phoneNumber);
        if (fallbackPocs[0].email) setCustomerEmail(fallbackPocs[0].email);
      }
    }
  };

  const onPocChange = (name: string) => {
    setSelectedPoc(name);
    const poc = pocList.find((p) => p.fullName === name);
    if (poc) {
      if (poc.phoneNumber) setCustomerPhone(poc.phoneNumber);
      if (poc.email) setCustomerEmail(poc.email);
    }
  };

  const discountAmount = useMemo(() => {
    const base = computeQuotationFinancials(items, additionalCosts, markupPct, false).subtotalWithMarkup;
    return discountEnabled ? resolveDiscountAmount(base, discountType, discountValue) : 0;
  }, [items, additionalCosts, markupPct, discountEnabled, discountType, discountValue]);

  const fin = useMemo(
    () =>
      computeQuotationFinancials(items, additionalCosts, markupPct, includeTax, {
        shippingCost,
        shippingCostMode,
        certificationCharge,
        certificationCostMode,
        discountAmount,
      }),
    [
      items,
      additionalCosts,
      markupPct,
      includeTax,
      shippingCost,
      shippingCostMode,
      certificationCharge,
      certificationCostMode,
      discountAmount,
    ]
  );

  const selectedInspectorLine = useMemo(() => {
    if (!selectedItemKey) return null;
    const line = items.find((it) => it.key === selectedItemKey);
    if (!line || !usesQuotationLineInspector(line)) return null;
    return line;
  }, [items, selectedItemKey]);

  const showLineItemInspector = Boolean(selectedInspectorLine) && !showRightItemCard;

  const uploadQuotationLineDocument = useCallback(
    async (fileList: FileList | File[]) => {
      if (!selectedInspectorLine) {
        toast.error("Select a line item before uploading.");
        return;
      }
      const files = Array.from(fileList);
      if (!files.length) return;
      setLineDocUploading(true);
      try {
        const key = selectedInspectorLine.key;
        let nextItems = itemsRef.current;
        for (const file of files) {
          const line = nextItems.find((it) => it.key === key);
          if (!line) continue;
          if (documentAlreadyAttached(parseLineDocuments(line.documents), file.name)) {
            toast.error(`"${file.name}" is already attached.`);
            continue;
          }
          const form = new FormData();
          form.append("entityType", "Quotation");
          form.append("file", file);
          const res = await api.post("/api/uploads", form, {
            headers: { "Content-Type": "multipart/form-data" },
          });
          const path = res.data?.filePath || res.data?.path;
          if (!path) throw new Error("Upload failed");
          const attached = applyLineDocumentFiles(line, [
            ...parseLineDocuments(line.documents),
            { name: file.name, path },
          ]);
          nextItems = nextItems.map((it) => (it.key === key ? { ...it, ...attached } : it));
        }
        itemsRef.current = nextItems;
        setItems(nextItems);
        markDirty();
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
    [selectedInspectorLine]
  );

  const removeQuotationLineDocument = useCallback(
    (index: number) => {
      if (!selectedInspectorLine) return;
      const key = selectedInspectorLine.key;
      const line = itemsRef.current.find((it) => it.key === key);
      if (!line) return;
      const docs = parseLineDocuments(line.documents);
      const attached = applyLineDocumentFiles(
        line,
        docs.filter((_, i) => i !== index)
      );
      const nextItems = itemsRef.current.map((it) => (it.key === key ? { ...it, ...attached } : it));
      itemsRef.current = nextItems;
      setItems(nextItems);
      markDirty();
    },
    [selectedInspectorLine]
  );

  useEffect(() => {
    if (
      (showLineItemInspector || showRightItemCard) &&
      typeof window !== "undefined" &&
      window.innerWidth < 1024
    ) {
      qoSidebarRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [showLineItemInspector, showRightItemCard]);

  const bomRoutingLine = useMemo(() => {
    if (!bomRoutingLineKey) return null;
    return items.find((it) => it.key === bomRoutingLineKey) ?? null;
  }, [items, bomRoutingLineKey]);

  useEffect(() => {
    if (!embedMode && !isFramedWindow()) return;
    return publishEmbedFormDirty(() => isDirtyRef.current || hasUnpersistedQuotationLines(itemsRef.current));
  }, [embedMode]);

  useEffect(() => {
    if ((!embedMode && !isFramedWindow()) || initialLoading) return;
    window.parent.postMessage({ type: EMBED_READY_MESSAGE }, window.location.origin);
  }, [embedMode, initialLoading]);

  const handleBomRoutingLinePatch = useCallback(
    (patch: Partial<QuotationLineItem>) => {
      if (!bomRoutingLineKey) return;
      if (quotationLineCatalogCostFrozen(status, itemsRef.current.find((it) => it.key === bomRoutingLineKey) || { isWon: false })) {
        return;
      }
      const next = itemsRef.current.map((it) => {
        if (it.key !== bomRoutingLineKey) return it;
        const merged = { ...it, ...patch };
        if (inferPricingMode(merged) !== "calculator") return merged;
        return refreshPriceTierUnitPrices(
          syncCalculatorLineTotals(merged, {
            materialFormulaPricing: useMaterialFormulaPricing,
          })
        );
      });
      itemsRef.current = next;
      setItems(next);
      markDirty();
    },
    [bomRoutingLineKey, status, useMaterialFormulaPricing]
  );

  /** Explicit upgrade: old quotes stay on legacy pricing until the user confirms old vs new totals. */
  const enableMaterialFormulaPricing = async () => {
    if (useMaterialFormulaPricing || formulaUpgradeBusy) return;
    setFormulaUpgradeBusy(true);
    try {
      const oldTotal = fin.finalTotal;
      const nextLines: QuotationLineItem[] = [];
      for (const li of items) {
        if (inferPricingMode(li) !== "calculator" || !li.itemId) {
          nextLines.push(li);
          continue;
        }
        const qty = Math.max(1, Number(li.quantity) || 1);
        const cost = await quotationService.getItemCost(li.itemId, qty, {
          ...freeIssueCostOptionsForLine(li),
          useMaterialFormulaPricing: true,
        });
        const priced = lineFieldsFromItemCost(cost, qty, Number(li.manualCostPerUnit) || 0);
        nextLines.push(
          syncCalculatorLineTotals({
            ...li,
            ...priced,
            hasBom: cost.hasBom,
            hasRouting: cost.hasRouting,
            bomComponents: cost.bomComponents,
            routingOperations: cost.routingOperations,
          })
        );
      }
      const newFin = computeQuotationFinancials(nextLines, additionalCosts, markupPct, includeTax, {
        shippingCost,
        shippingCostMode,
        certificationCharge,
        certificationCostMode,
        discountAmount,
      });
      const newTotal = newFin.finalTotal;
      const ok = await askConfirm({
        title: "Switch to formula material pricing?",
        message: `This recalculates calculator lines with Round/Hollow/Billet formulas on pieces.\n\nCurrent total: ${formatMoney(oldTotal)}\nNew total: ${formatMoney(newTotal)}\n\nSave the quotation after confirming to persist.`,
        confirmText: "Switch & apply",
        cancelText: "Keep current pricing",
        type: "warning",
      });
      if (!ok) return;
      setItems(nextLines);
      setUseMaterialFormulaPricing(true);
      markDirty();
      toast.success("Formula pricing enabled. Save the quotation to persist.");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not preview formula pricing.");
    } finally {
      setFormulaUpgradeBusy(false);
    }
  };

  const pocOptions = useMemo(() => {
    const names = pocList.map((p) => p.fullName);
    if (selectedPoc && !names.includes(selectedPoc)) {
      return [selectedPoc, ...names];
    }
    return names;
  }, [pocList, selectedPoc]);

  const buildDocData = (): QuotationDocumentData => ({
    quotationNumber,
    status,
    quotationType,
    currencyCode,
    customerName,
    customerEmail,
    customerPhone,
    customerAddress: billingAddress,
    salesPerson,
    paymentTerms,
    quotedDate,
    expirationDate,
    notes,
    items,
    additionalCosts,
    markupPct,
    includeTax,
  });

  const MISSING_FIELD_KEYS = new Set([
    "customer",
    "customerEmail",
    "customerPhone",
    "paymentTerms",
    "selectedPoc",
    "billingAddress",
    "notes",
    "quotedDate",
    "expirationDate",
    "customerPo",
    "shippingMethod",
    "lowPriorityDate",
    "moderatePriorityDate",
    "highPriorityDate",
    "documents",
    "subconVendor",
  ]);

  const clearFieldError = useCallback((key: string) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const getAllUnfilledFields = useCallback((): MissingFieldItem[] => {
    const missing: MissingFieldItem[] = [];

    // Quotation Information
    if (!customer && !customerName.trim()) {
      missing.push({ key: "customer", label: "Customer Name" });
    }
    if (!customerEmail.trim()) {
      missing.push({ key: "customerEmail", label: "Email Address" });
    }
    if (!customerPhone.trim()) {
      missing.push({ key: "customerPhone", label: "Phone Number" });
    }
    if (!paymentTerms.trim()) {
      missing.push({ key: "paymentTerms", label: "Payment Terms" });
    }
    if (customer && pocList.length > 0 && !selectedPoc.trim()) {
      missing.push({ key: "selectedPoc", label: "Point Of Contact" });
    }
    if (!billingAddress.trim()) {
      missing.push({ key: "billingAddress", label: "Billing Address" });
    }
    if (!notes.trim()) {
      missing.push({ key: "notes", label: "Notes" });
    }

    // Timeline & Commercial Terms
    if (!quotedDate.trim()) {
      missing.push({ key: "quotedDate", label: "Issue Date" });
    }
    if (!expirationDate.trim()) {
      missing.push({ key: "expirationDate", label: "Expiry Date" });
    }
    if (!customerPo.trim()) {
      missing.push({ key: "customerPo", label: "RFQ" });
    }
    if (!shippingMethod.trim()) {
      missing.push({ key: "shippingMethod", label: "Shipping Method" });
    }
    if (!lowPriorityDate.trim()) {
      missing.push({ key: "lowPriorityDate", label: "Low Priority Date" });
    }
    if (!moderatePriorityDate.trim()) {
      missing.push({ key: "moderatePriorityDate", label: "Moderate Priority Date" });
    }
    if (!highPriorityDate.trim()) {
      missing.push({ key: "highPriorityDate", label: "High Priority Date" });
    }

    // Documents (Quotation documents or Item supporting docs)
    const manualItemsMissingDoc = getManualItemsMissingDocs(items);
    if (manualItemsMissingDoc.length > 0) {
      const names = manualItemsMissingDoc
        .map((i) => i.item_title || "Manual item")
        .slice(0, 2)
        .join(", ");
      missing.push({
        key: "documents",
        label: `File attachment required for manual item (${names}${manualItemsMissingDoc.length > 2 ? "…" : ""})`,
      });
    } else {
      const otherItemsMissingDoc = items.some(
        (it) => !quotationLineHasSupportingDocument(it) && !it.subcontract_document
      );
      if (files.length === 0 || otherItemsMissingDoc) {
        missing.push({ key: "documents", label: "Quotation Document / File Attachment" });
      }
    }

    const missingSubconVendor = getSubconItemsMissingVendor(items);
    if (missingSubconVendor.length > 0) {
      missing.push({
        key: "subconVendor",
        label: `Vendor for sub-contract line(s) (${missingSubconVendor
          .map((i) => i.item_title || "item")
          .slice(0, 2)
          .join(", ")}${missingSubconVendor.length > 2 ? "…" : ""})`,
      });
    }

    return missing;
  }, [
    customer,
    customerName,
    customerEmail,
    customerPhone,
    paymentTerms,
    pocList,
    selectedPoc,
    billingAddress,
    notes,
    quotedDate,
    expirationDate,
    customerPo,
    shippingMethod,
    lowPriorityDate,
    moderatePriorityDate,
    highPriorityDate,
    items,
    files,
  ]);

  const goToCreateSalesOrder = useCallback(() => {
    if (!id) return;
    const missing = getAllUnfilledFields();
    if (missing.length > 0) {
      missingTargetStatusRef.current = status.toLowerCase();
      setMissingFieldsList(missing);
      setActiveTab("details");
      setMissingFieldsModalOpen(true);
      toast.error("Complete the required fields (including Expiry Date) before creating a Sales Order.");
      return;
    }
    const gateStatus = quotationStatusRequiringSubconVendor(statusAtLoad, status);
    const vendorBlock = subconVendorBlockMessage(items, gateStatus);
    if (vendorBlock) {
      toast.error(vendorBlock);
      return;
    }
    void createDraftSalesOrderOnQuotation(Number(id), { reason: "ui:go_to_create_sales_order" });
  }, [id, items, status, statusAtLoad, createDraftSalesOrderOnQuotation, getAllUnfilledFields]);

  const handleMissingFieldsOk = () => {
    setMissingFieldsModalOpen(false);
    const alreadySavedAsWon = String(statusAtLoad || "").toLowerCase() === "won";
    // Only revert when Won was just attempted — never pull an already-saved Won quote back to Pending.
    if (!alreadySavedAsWon) {
      const prevRaw = String(previousStatusRef.current || statusAtLoad || "Pending").trim();
      const prevLower = prevRaw.toLowerCase();
      const revertStatus =
        prevLower && prevLower !== "won" && prevLower !== "partially won"
          ? capitalize(prevRaw)
          : "Pending";
      userChangedStatusRef.current = true;
      setStatus(revertStatus);
      setIsCompletelyLocked(false);
      markDirty();
    }
    setShowMissingAlerts(true);
    const newErrors: Record<string, string> = { ...errors };
    missingFieldsList.forEach((field) => {
      newErrors[field.key] = "Missing field";
    });
    setErrors(newErrors);
    toast.error(
      alreadySavedAsWon
        ? "Please complete all unfilled fields."
        : "Status reverted so you can complete the missing fields."
    );
  };

  const handleMissingFieldsProceedAnyway = async () => {
    // change47: Partially Won ho to Won save NAHI hoga. Status Partially Won, items Pending, picker khulega.
    if (
      (missingFieldsTargetRef.current === "partially won" && status.toLowerCase().trim() !== "won") ||
      status.toLowerCase().trim() === "partially won"
    ) {
      if (!expirationDate.trim()) {
        toast.error("Expiry date is required before proceeding to a Sales Order.");
        setMissingFieldsList(getAllUnfilledFields());
        setActiveTab("details");
        setMissingFieldsModalOpen(true);
        return;
      }
      missingFieldsTargetRef.current = "won";
      setMissingFieldsModalOpen(false);
      forceSaveWonRef.current = true;
      wonTransitionInProgressRef.current = true;
      userChangedStatusRef.current = true;
      setStatus("Partially Won");
      hasConfirmedWonLinesRef.current = false;
      setShowMissingAlerts(false);
      setErrors({});
      markDirty();
      const pendingSelection: Record<string, boolean> = {};
      items.forEach((it) => {
        pendingSelection[it.key] = false;
      });
      setSelectedWonLineKeys(pendingSelection);
      wonModalPurposeRef.current = "initial_partial";
      setPartialWonPickerBusy(false);
      setPartialWonLinePickerOpen(true);
      scrollToPartialWonSection();
      return;
    }
    missingFieldsTargetRef.current = "won";
    // Expiry is mandatory before Won / Sales Order — cannot bypass via Proceed anyway.
    if (!expirationDate.trim()) {
      toast.error("Expiry date is required before proceeding to a Sales Order.");
      setMissingFieldsList(getAllUnfilledFields());
      setActiveTab("details");
      setMissingFieldsModalOpen(true);
      return;
    }
    setMissingFieldsModalOpen(false);
    forceSaveWonRef.current = true;
    userChangedStatusRef.current = true;
    setShowMissingAlerts(false);
    setErrors({});
    if (missingTargetStatusRef.current === "partially won") {
      // Won mat banao: pehle user won items select kare.
      wonTransitionInProgressRef.current = true;
      setStatus("Partially Won");
      hasConfirmedWonLinesRef.current = false;
      markDirty();
      const initialSelection: Record<string, boolean> = {};
      const alreadyPartial = String(statusAtLoad || "").toLowerCase() === "partially won";
      items.forEach((it) => {
        initialSelection[it.key] = alreadyPartial ? it.isWon === true : false;
      });
      setSelectedWonLineKeys(initialSelection);
      wonModalPurposeRef.current = "initial_partial";
      setPartialWonPickerBusy(false);
      setPartialWonLinePickerOpen(true);
      scrollToPartialWonSection();
      return;
    }
    setStatus("Won");
    await handleSave("Won");
  };

  const scrollToMissingField = (field: MissingFieldItem) => {
    const anchorByKey: Record<string, string> = {
      notes: "q-missing-anchor-notes",
      expirationDate: "q-missing-anchor-timeline",
      customerPo: "q-missing-anchor-details",
      documents: "q-missing-anchor-documents",
      customer: "q-missing-anchor-details",
      customerEmail: "q-missing-anchor-details",
      customerPhone: "q-missing-anchor-details",
      paymentTerms: "q-missing-anchor-billing",
      selectedPoc: "q-missing-anchor-details",
      billingAddress: "q-missing-anchor-billing",
      quotedDate: "q-missing-anchor-timeline",
      shippingMethod: "q-missing-anchor-billing",
      lowPriorityDate: "q-missing-anchor-timeline",
      moderatePriorityDate: "q-missing-anchor-timeline",
      highPriorityDate: "q-missing-anchor-timeline",
    };
    const id = anchorByKey[field.key];
    if (!id) return;
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Keep the inline missing-fields panel in sync as the user fills values.
  useEffect(() => {
    if (!missingFieldsModalOpen) return;
    const missing = getAllUnfilledFields();
    setMissingFieldsList(missing);
    if (missing.length === 0) {
      setMissingFieldsModalOpen(false);
      setShowMissingAlerts(false);
      setErrors((prev) => {
        const next = { ...prev };
        for (const k of MISSING_FIELD_KEYS) {
          delete next[k];
        }
        return next;
      });
    } else {
      setShowMissingAlerts(true);
      const missingKeys = new Set(missing.map((field) => field.key));
      setErrors((prev) => {
        const next = { ...prev };
        for (const k of MISSING_FIELD_KEYS) {
          if (!missingKeys.has(k)) {
            delete next[k];
          } else {
            next[k] = "Missing field";
          }
        }
        return next;
      });
    }
  }, [missingFieldsModalOpen, getAllUnfilledFields]);

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!customer) e.customer = "Select a customer.";
    if (!customerPhone.trim()) {
      e.customerPhone = "Customer phone number is required.";
    } else if (!isValidPhoneNumber(customerPhone)) {
      e.customerPhone = "Enter a valid phone number with country code and 7-15 digits.";
    }
    if (!quotationNumber.trim()) e.quotationNumber = "Quotation ID is required.";
    setErrors(e);
    if (Object.keys(e).length) {
      toast.error("Please complete the required fields.");
    }
    return Object.keys(e).length === 0;
  };

  const refreshOpenQuotationLineCosts = useCallback(async () => {
    if (!quotationUsesLiveCatalogCosts(status)) return;
    if (!itemsRef.current.length) return;
    if (isSavingRef.current || partialWonLinePickerOpen) return;
    const { lines, repriced } = await hydrateQuotationLineCosts(itemsRef.current, {
      useMaterialFormulaPricing,
      skipPricing: (li) =>
        Boolean(useMaterialFormulaPricing) || quotationLineCatalogCostFrozen(status, li),
    });
    itemsRef.current = lines;
    setItems(lines);
    if (repriced) markDirty();
  }, [status, useMaterialFormulaPricing, markDirty, partialWonLinePickerOpen]);

  useEffect(() => {
    if (!isEdit || !id || initialLoading) return;
    if (!quotationUsesLiveCatalogCosts(status)) return;
    const onResume = () => {
      if (document.visibilityState === "visible") {
        void refreshOpenQuotationLineCosts();
      }
    };
    window.addEventListener("focus", onResume);
    document.addEventListener("visibilitychange", onResume);
    return () => {
      window.removeEventListener("focus", onResume);
      document.removeEventListener("visibilitychange", onResume);
    };
  }, [isEdit, id, initialLoading, status, refreshOpenQuotationLineCosts]);

  // Refresh SO linkage when returning from the sales order form (or another tab).
  useEffect(() => {
    if (!isEdit || !id) return;
    const refreshLinkage = () => {
      void quotationService
        .getById(id)
        .then((q) => setSalesOrder(q.salesOrder || (Number(q.sales_order_id) > 0 ? { id: Number(q.sales_order_id) } : null)))
        .catch(() => { });
      bumpAssociatedRecords();
    };
    window.addEventListener("focus", refreshLinkage);
    return () => window.removeEventListener("focus", refreshLinkage);
  }, [isEdit, id, bumpAssociatedRecords]);

  // After first save on /quotations/add, we redirect to edit and show the SO prompt there.
  useEffect(() => {
    if (!isEdit || !id || initialLoading) return;
    const pendingSo = readPromptCreateSo();
    if (!pendingSo || Number(pendingSo) !== Number(id) || salesOrder) return;
    clearPromptCreateSo();
    qoSoDebug("[QO→SO][ui] session PROMPT_CREATE_SO firing", { id, pendingSo });
    const timer = setTimeout(
      () => void createDraftSalesOrderOnQuotation(Number(id), { reason: "session:prompt_create_so" }),
      100
    );
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, id, initialLoading, salesOrder]);

  const handleSave = async (overrideStatus?: string) => {
    let currentStatus = overrideStatus || status || "Draft";
    if (!isEdit && createdQuotationIdRef.current) {
      clearDirtyState();
      navigate(`/quotations/edit/${createdQuotationIdRef.current}`, { replace: true });
      return;
    }

    if (!customer) {
      setErrors((e) => ({ ...e, customer: "Customer is required" }));
      toast.error("Please select a customer");
      return;
    }

    const latestItems = itemsRef.current;

    const restrictedAtLoad =
      isEdit &&
      ["completed", "lost", "rejected"].includes(String(statusAtLoad || "").toLowerCase());

    if (restrictedAtLoad && id) {
      const priceBreakErr = quotationPriceBreakValidationMessage(latestItems);
      if (priceBreakErr) {
        toast.error(priceBreakErr);
        return;
      }
      const itemPayload = buildItemSavePayload(latestItems, additionalCosts);
      if (serializeItemSavePayload(itemPayload) === savedItemsSnapshotRef.current) {
        toast("No changes to save.");
        return;
      }
      if (isSavingRef.current) return;
      setSaving(true);
      isSavingRef.current = true;
      try {
        const itemsResult = await quotationService.saveItems(Number(id), itemPayload);
        setItems((prev) => mergeQuotationLineItemIdsFromBulkSave(prev, itemsResult.items));
        savedItemsSnapshotRef.current = serializeItemSavePayload(itemPayload);
        clearDirtyState();
        toast.success("Item notes saved.");
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Failed to save item notes");
      } finally {
        setSaving(false);
        isSavingRef.current = false;
      }
      return;
    }

    const missingLeadTime = getItemsMissingLeadTime(latestItems);
    if (missingLeadTime.length > 0 && !forceSaveWonRef.current) {
      const names = missingLeadTime.map((i) => i.item_title || "Untitled item");
      const label = names.length === 1 ? `"${names[0]}"` : `${names.length} line items`;
      toast.error(`Lead time is required for every line item. Missing: ${label}.`);
      return;
    }

    if (!forceSaveWonRef.current) {
      const priceBreakErr = quotationPriceBreakValidationMessage(latestItems);
      if (priceBreakErr) {
        toast.error(priceBreakErr);
        setAutosaveFailed(true);
        return;
      }
    }

    const saveStatusLower = currentStatus.toLowerCase();
    // Won / Partially Won (QO→SO family): require the same complete-fields list, including Expiry Date.
    if (
      (saveStatusLower === "won" || saveStatusLower === "partially won") &&
      !forceSaveWonRef.current
    ) {
      const missing = getAllUnfilledFields();
      if (missing.length > 0) {
        // Keep the pre-Won status for OK revert (do not stash "Won" itself).
        const stashCandidate = String(previousStatusRef.current || statusAtLoad || status || "Pending");
        if (["won", "partially won"].includes(stashCandidate.toLowerCase())) {
          const fromLoad = String(statusAtLoad || "Pending");
          previousStatusRef.current = ["won", "partially won"].includes(fromLoad.toLowerCase())
            ? "Pending"
            : fromLoad;
        } else {
          previousStatusRef.current = stashCandidate;
        }
        missingTargetStatusRef.current = saveStatusLower;
        setMissingFieldsList(missing);
        setActiveTab("details");
        setMissingFieldsModalOpen(true);
        return;
      }
    }

    if (!forceSaveWonRef.current) {
      if (!validate()) return;
    }

    if (!isEdit && !forceSaveWonRef.current) {
      const allowed = INITIAL_QUOTATION_STATUSES.map((s) => s.toLowerCase());
      if (!allowed.includes(currentStatus.toLowerCase())) {
        toast.error("Save a new quotation as Draft, Ready, Pending, or Sent first.");
        return;
      }
    }

    const statusLower = currentStatus.toLowerCase();
    // Manual supporting docs + price > 0 are optional only while Draft.
    const requiresCompleteManualLines = statusLower !== "draft" && !forceSaveWonRef.current;

    if (requiresCompleteManualLines) {
      const missingManualDocs = getManualItemsMissingDocs(latestItems);
      const missingManualPrice = getManualItemsMissingPrice(latestItems);

      if (missingManualPrice.length > 0) {
        const names = missingManualPrice.map((i) => i.item_title || "Untitled item");
        const label = names.length === 1 ? `"${names[0]}"` : `${names.length} manual items`;
        toast.error(`Please set a price greater than zero for: ${label}.`);
        return;
      }

      if (missingManualDocs.length > 0) {
        const names = missingManualDocs.map((i) => i.item_title || "Untitled item");
        const label = names.length === 1 ? `"${names[0]}"` : `${names.length} manual items`;
        toast.error(
          `Please attach a supporting document (file attachment) for: ${label}.`
        );
        const firstMissing = missingManualDocs[0];
        if (firstMissing?.key) {
          setSelectedItemKey(firstMissing.key);
          setSelectedItemTitle(firstMissing.item_title);
          setEditingItem(firstMissing);
          setCreateDrawerMode("manual");
          setShowRightItemCard(true);
        }
        return;
      }
    }

    // Vendor is still required before Won / Partially Won / Approved.
    const vendorGateStatus = quotationStatusRequiringSubconVendor(statusAtLoad, currentStatus);
    const vendorBlock = subconVendorBlockMessage(latestItems, vendorGateStatus);
    if (vendorBlock) {
      toast.error(vendorBlock);
      setAutosaveFailed(true);
      const revertTo = capitalize(statusAtLoad || "Pending");
      if (String(currentStatus).toLowerCase() !== String(statusAtLoad || "").toLowerCase()) {
        setStatus(revertTo);
        userChangedStatusRef.current = false;
        setIsCompletelyLocked(false);
      }
      return;
    }
    if (statusLower === "approved") {
      const missingVendors = getSubconItemsMissingVendor(latestItems);
      if (missingVendors.length > 0) {
        toast.error(`${missingVendors.length} sub-contract item(s) are missing a vendor.`);
        return;
      }
    }

    const previousStatus = (statusAtLoad ?? "Draft").toLowerCase();
    const movingPartiallyWonToWon =
      previousStatus === "partially won" && statusLower === "won";

    if (movingPartiallyWonToWon && linkedSoCompleted && hasRemainingPartialItems) {
      const titles = remainingPartialItems.map((it) => it.item_title || "Item").filter(Boolean);
      const titleHint =
        titles.length > 0
          ? `\n\nRemaining item(s): ${titles.slice(0, 5).join(", ")}${titles.length > 5 ? "…" : ""}`
          : "";
      setStatus("Partially Won");
      showConfirmModal({
        title: "Sales Order is completed",
        message: `You cannot change this quotation to Won while the linked Sales Order is completed. Keep it as Partially Won and use Accept items to create a new quotation for the remaining item(s).${titleHint}`,
        confirmText: "OK",
        cancelText: "Keep Partially Won",
        type: "info",
        onConfirm: () => { },
      });
      return;
    }

    let currentItems = prepareLineItemsForSave([...latestItems]);
    let partialToWonNewlyWonKeys: Set<string> | null = null;

    if (movingPartiallyWonToWon) {
      partialToWonNewlyWonKeys = new Set(
        currentItems
          .filter((it) => isQuotationProductLine(it) && it.isWon === false)
          .map((it) => it.key)
      );
      if (partialToWonNewlyWonKeys.size > 0) {
        currentItems = prepareLineItemsForSave(promoteAllPartialLinesToWon(currentItems));
        hasConfirmedWonLinesRef.current = true;
      }
    }

    itemsRef.current = currentItems;
    setItems(currentItems);

    if (isSavingRef.current) return;

    // Only prompt tiers for lines that are actually going to the SO (won / not marked lost).
    let linesWithBreaks = currentItems.filter(
      (it) =>
        (it.priceTiers || []).length > 0 &&
        !(statusLower === "partially won" && it.isWon === false)
    );
    if (partialToWonNewlyWonKeys && partialToWonNewlyWonKeys.size > 0) {
      linesWithBreaks = linesWithBreaks.filter((it) => partialToWonNewlyWonKeys!.has(it.key));
    }
    const acceptingQuantities =
      ((statusLower === "won" || statusLower === "partially won") &&
        (statusAtLoad ?? "Draft").toLowerCase() !== "won" &&
        (statusAtLoad ?? "Draft").toLowerCase() !== "partially won") ||
      Boolean(partialToWonNewlyWonKeys && partialToWonNewlyWonKeys.size > 0);
    if (acceptingQuantities && linesWithBreaks.length > 0) {
      if (skipNextPriceBreakPromptRef.current) {
        skipNextPriceBreakPromptRef.current = false;
      } else {
        if (resolvePriceBreakRef.current) {
          setSaving(false);
          isSavingRef.current = false;
          wonTransitionInProgressRef.current = false;
          return;
        }
        setPriceBreakModalItems(linesWithBreaks);
        setPriceBreakSelection(initialPriceBreakSelection(linesWithBreaks));
        setPriceBreakInline(statusLower === "partially won");
        setPriceBreakModalOpen(true);
        if (statusLower === "partially won") scrollToPartialWonSection();
        const picked = await new Promise<Record<string, number[]> | null>((resolve) => {
          resolvePriceBreakRef.current = resolve;
        });
        resolvePriceBreakRef.current = null;
        setPriceBreakModalOpen(false);
        setPriceBreakInline(false);
        setPriceBreakModalItems(null);
        if (!picked) {
          setStatus(capitalize(statusAtLoad ?? "Draft"));
          return;
        }
        currentItems = applyAcceptedPriceBreaks(currentItems, picked);
        itemsRef.current = currentItems;
        setItems(currentItems);
        markDirty();
      }
    } else {
      skipNextPriceBreakPromptRef.current = false;
    }

    const movingToWon =
      (currentStatus.toLowerCase() === "won" || currentStatus.toLowerCase() === "partially won") &&
      previousStatus !== "won" &&
      previousStatus !== "partially won";

    const needsWonSelection =
      (statusLower === "partially won" &&
        !hasConfirmedWonLinesRef.current &&
        !currentItems.some((it) => it.isWon === false)) ||
      (movingPartiallyWonToWon &&
        currentItems.some((it) => isQuotationProductLine(it) && it.isWon === false));

    if (needsWonSelection && !resolveWonStateCallbackRef.current) {
      wonTransitionInProgressRef.current = true;
      wonModalPurposeRef.current = movingPartiallyWonToWon ? "save_flow" : "initial_partial";
      const initialSelection: Record<string, boolean> = {};
      const alreadyPartialOnSave =
        previousStatus === "partially won" || statusAtLoad?.toLowerCase() === "partially won";
      currentItems.forEach((it) => {
        initialSelection[it.key] = alreadyPartialOnSave ? it.isWon === true : false;
      });
      setSelectedWonLineKeys(initialSelection);
      setPartialWonPickerBusy(false);
      setPartialWonLinePickerOpen(true);
      scrollToPartialWonSection();

      const finalSelection = await new Promise<Record<string, boolean> | null>((resolve) => {
        resolveWonStateCallbackRef.current = resolve;
      });

      resolveWonStateCallbackRef.current = null;
      setPartialWonLinePickerOpen(false);
      wonModalPurposeRef.current = null;

      if (!finalSelection) {
        wonTransitionInProgressRef.current = false;
        return;
      }

      // Modal confirm may have already applied price breaks onto itemsRef.
      currentItems = prepareLineItemsForSave(
        itemsRef.current.map((it) => ({
          ...it,
          isWon: finalSelection[it.key] !== false,
        }))
      );
      itemsRef.current = currentItems;
      setItems(currentItems);

      if (movingPartiallyWonToWon) {
        const allWon = currentItems.every((it) => it.isWon !== false);
        if (!allWon) {
          setStatus("Partially Won");
          currentStatus = "Partially Won";
        }
      }
    }

    if (currentStatus.toLowerCase() === "won" || currentStatus.toLowerCase() === "partially won") {
      if (!currentItems.length) {
        toast.error("Add at least one item before marking this quotation as Won.");
        return;
      }
    }

    if (currentStatus.toLowerCase() === "won") {
      if (currentItems.some((it) => it.isWon === false)) {
        toast.error(
          "Cannot save as Won while some items are still pending. Select which items are Won or keep Partially Won."
        );
        setStatus("Partially Won");
        return;
      }
    }

    setSaving(true);
    isSavingRef.current = true;
    try {
      const payload = {
        quotation_number: quotationNumber.trim(),
        is_custom_number: userEditedQuotationNumberRef.current,
        customer_id: customer.id,
        customer_name: customerName,
        customer_phone: customerPhone,
        customer_email: customerEmail,
        customer_contact: selectedPoc || null,
        customer_address: billingAddress,
        payment_terms: paymentTerms,
        customer_notes: notes,
        customer_po: customerPo,
        status: currentStatus.toLowerCase(),
        priority: (priority || "Medium").toLowerCase(),
        quotation_type: quotationType,
        currency_code: currencyCode || "GBP",
        customer_tier: customerTier,
        shipping_method: shippingMethod,
        lead_time: leadTime,
        sales_person: salesPerson,
        expiration_date: quotationDateForPayload(expirationDate),
        quoted_date: quotationDateForPayload(quotedDate),
        low_priority_date: lowPriorityDate || null,
        moderate_priority_date: moderatePriorityDate || null,
        high_priority_date: highPriorityDate || null,
        subtotal: round2(fin.subtotalWithMarkup),
        include_tax: includeTax,
        markup_percent: markupPct,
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
        rfq_id: null,
        use_material_formula_pricing: useMaterialFormulaPricing,
        ...(userChangedStatusRef.current || currentStatus.toLowerCase() === "won" || forceSaveWonRef.current ? { auto_status_enabled: false } : {}),
      };

      let savedId: number;
      let workflowViolations: string[] = [];
      let workflowTransitions: string[] = [];
      let wonSalesOrderSync: any = null;

      const persistLineItems = async (targetId: number) => {
        const itemPayload = buildItemSavePayload(currentItems, additionalCosts);
        const itemsChanged = serializeItemSavePayload(itemPayload) !== savedItemsSnapshotRef.current;
        if (!itemsChanged) return;
        const itemsResult = await quotationService.saveItems(targetId, itemPayload);
        const mergedItems = mergeQuotationLineItemIdsFromBulkSave(currentItems, itemsResult.items);
        currentItems = mergedItems;
        itemsRef.current = mergedItems;
        setItems(mergedItems);
        savedItemsSnapshotRef.current = serializeItemSavePayload(
          buildItemSavePayload(mergedItems, additionalCosts)
        );
        if (
          itemsResult.wonSalesOrderSync &&
          (!wonSalesOrderSync || wonSalesOrderSync.action === "noop")
        ) {
          wonSalesOrderSync = itemsResult.wonSalesOrderSync as typeof wonSalesOrderSync;
        }
        if (itemsResult.workflowTransitions?.length) {
          workflowTransitions = [
            ...workflowTransitions,
            ...itemsResult.workflowTransitions.filter((t) => !workflowTransitions.includes(t)),
          ];
        }
        if (itemsResult.workflowViolations?.length) {
          workflowViolations = [...workflowViolations, ...itemsResult.workflowViolations];
        }
        if (itemsResult.quotation?.status) {
          setStatus(capitalize(itemsResult.quotation.status));
          setStatusAtLoad(capitalize(itemsResult.quotation.status));
        }
      };

      if (isEdit && id) {
        savedId = Number(id);
        // Persist won flags first so Partially Won → Won sync can append remaining lines
        // onto the existing SO instead of prompting a second draft order.
        if (movingPartiallyWonToWon || statusLower === "won" || statusLower === "partially won") {
          await persistLineItems(savedId);
        }
        // change47: Won / Partially Won se pehle expiry alag save (backend status check expiry assign se pehle chalata hai)
      {
        const c47Target = String((payload as any).status || "").toLowerCase().trim();
        if (
          (c47Target === "won" || c47Target === "partially won") &&
          userChangedStatusRef.current &&
          (payload as any).expiration_date
        ) {
          await quotationService.update(id, {
            expiration_date: (payload as any).expiration_date,
            ...((payload as any).quoted_date ? { quoted_date: (payload as any).quoted_date } : {}),
          } as any);
        }
      }
      
      const updateResult = await quotationService.update(id, payload);
        workflowViolations = [...workflowViolations, ...(updateResult.workflowViolations || [])];
        workflowTransitions = [
          ...workflowTransitions,
          ...(updateResult.workflowTransitions || []).filter((t) => !workflowTransitions.includes(t)),
        ];
        if (
          updateResult.wonSalesOrderSync &&
          (!wonSalesOrderSync ||
            wonSalesOrderSync.action === "noop" ||
            updateResult.wonSalesOrderSync.action === "appended")
        ) {
          wonSalesOrderSync = updateResult.wonSalesOrderSync ?? null;
        }
        applyTimelineFieldsFromSaveResponse(updateResult.quotation as unknown as Record<string, unknown> | undefined);
        const next = capitalize(updateResult.quotation?.status || currentStatus);
        setStatus(next);
        setStatusAtLoad(next);
        if (!(movingPartiallyWonToWon || statusLower === "won" || statusLower === "partially won")) {
          await persistLineItems(savedId);
        } else {
          // Header sync may have run; refresh snapshot if lines were already saved above.
          const itemPayload = buildItemSavePayload(currentItems, additionalCosts);
          if (serializeItemSavePayload(itemPayload) !== savedItemsSnapshotRef.current) {
            await persistLineItems(savedId);
          }
        }
      } else {
        const created = await quotationService.create(payload);
        savedId = created.quotation.id;
        createdQuotationIdRef.current = savedId;
        setCreatedQuotationId(savedId);
        if (created.quotation?.quotation_number) {
          setQuotationNumber(created.quotation.quotation_number);
        }
        workflowViolations = created.workflowViolations || [];
        workflowTransitions = created.workflowTransitions || [];
        applyTimelineFieldsFromSaveResponse(created.quotation as unknown as Record<string, unknown> | undefined);
        const next = capitalize(created.quotation?.status || currentStatus);
        setStatus(next);
        setStatusAtLoad(next);
        await persistLineItems(savedId);
        if (pendingComments.length > 0) {
          const draftIdToReal: Record<number, number> = {};
          for (let ci = 0; ci < pendingComments.length; ci++) {
            let trimmed = pendingComments[ci].trim();
            if (!trimmed) continue;
            try {
              // change3: mention ids, reply (draft index -> asli comment id), file upload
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
                  fd.append("quotation_id", String(savedId));
                  fd.append("file", draftFile);
                  const up = await api.post("/api/quotation-comments/upload", fd);
                  if (up?.data?.ok && up.data.filePath) attachmentPath = up.data.filePath;
                } catch {
                  toast.error("Comment file upload failed");
                }
              }
              const addRes: any = (
                await api.post("/api/quotation-comments/add", {
                  quotation_id: Number(savedId),
                  comment: trimmed,
                  ...(attachmentPath ? { attachment_path: attachmentPath } : {}),
                  ...(mentionIds.length ? { mentioned_user_ids: mentionIds } : {}),
                })
              ).data;
              if (addRes?.comment?.id) draftIdToReal[ci] = Number(addRes.comment.id);
              setCommentCount((c) => c + 1);
              // pendingReactions (change2): draft ke thumbs ab asli comment par lagao
              const newCommentId = addRes?.comment?.id;
              const draftEmoji = pendingReactions[ci];
              if (newCommentId && draftEmoji) {
                await api.post("/api/internal-note-reactions/add", {
                  note_id: Number(newCommentId),
                  note_type: "quotation",
                  emoji: draftEmoji,
                });
              }
            } catch {
              /* non-blocking — Internal Note is already on customer_notes */
            }
          }
          setPendingComments([]); setPendingReactions({}); setPendingFiles({});
        }
      }

      userChangedStatusRef.current = false;

      if (isEdit) {
        try {
          const refreshed = await quotationService.getById(savedId);
          if (refreshed.status) {
            setStatus(capitalize(refreshed.status));
            setStatusAtLoad(capitalize(refreshed.status));
          }
        } catch {
          /* keep local status */
        }
        await refetchUnlock();
        await refetchItemsAccess();
      }
      void refreshScreenAccess("quotation", savedId);

      if (workflowViolations.length) {
        toast(
          workflowViolations[0] ||
          "You edited a section outside your assigned tag. This has been logged and the team has been notified.",
          { duration: 6000, icon: "⚠️" }
        );
      }
      if (workflowTransitions.length) {
        const transitionText = workflowTransitions.join(", ").replace(/→/g, " → ");
        const readyNote = workflowTransitions.some((t) => /draft\s*→\s*ready/i.test(t))
          ? " Information and Timeline sections are complete."
          : workflowTransitions.some((t) => /ready\s*→\s*pending/i.test(t))
            ? " Line items have been added."
            : "";
        toast.success(`Status updated automatically: ${transitionText}.${readyNote}`, { duration: 6000 });
      }

      if (pendingRejectionCommentRef.current) {
        const reason = pendingRejectionCommentRef.current;
        pendingRejectionCommentRef.current = null;
        try {
          await quotationService.addComment(savedId, `Rejection reason: ${reason}`);
          setCommentCount((c) => c + 1);
        } catch {
          toast.error("Quotation saved but failed to save rejection comment. Please add it in Comments.");
        }
      }

      const finalStatus = capitalize(currentStatus);
      setStatus(finalStatus);
      setStatusAtLoad(finalStatus);
      clearDirtyState();
      setAutosaveFailed(false);
      await commentPanelRef.current?.flush();
      showSuccessToast(isEdit ? "Quotation updated successfully" : "Quotation created successfully");

      const shouldPromptSo = movingToWon && !salesOrder;

      const finalLower = currentStatus.toLowerCase();
      if (["won", "completed", "lost", "rejected"].includes(finalLower)) {
        setIsCompletelyLocked(true);
      }

      if (wonSalesOrderSync?.action === "appended") {
        toast.success(
          wonSalesOrderSync.message ||
          `Added ${wonSalesOrderSync.addedCount || 0} remaining item(s) to the Sales Order.`
        );
        void quotationService
          .getById(savedId)
          .then((q) => {
            setSalesOrder(q.salesOrder || (Number(q.sales_order_id) > 0 ? { id: Number(q.sales_order_id) } : null));
            bumpAssociatedRecords();
          })
          .catch(() => { });
      } else if (movingPartiallyWonToWon && wonSalesOrderSync?.action === "keep_partial_prompt_new_so") {
        setStatus("Partially Won");
        setStatusAtLoad("Partially Won");
        setIsCompletelyLocked(false);
        toast(
          wonSalesOrderSync.message ||
          "Prior Sales Order is completed. Creating a new draft Sales Order for remaining won items.",
          { icon: "ℹ️" }
        );
        void createDraftSalesOrderOnQuotation(savedId, {
          reason: "save:keep_partial_prompt_new_so",
        });
      } else if (movingPartiallyWonToWon && wonSalesOrderSync?.action === "prompt_new_so") {
        void createDraftSalesOrderOnQuotation(savedId, { reason: "save:partial_to_won_prompt_new_so" });
      }

      if (!isEdit) {
        if (shouldPromptSo) {
          queuePromptCreateSo(savedId);
          qoSoDebug("[QO→SO][ui] queued SO create via session after navigate", { savedId });
        }
        navigate(`/quotations/edit/${savedId}`, { replace: true });
        return;
      }

      if (shouldPromptSo && !movingPartiallyWonToWon) {
        qoSoDebug("[QO→SO][ui] handleSave triggering SO create", {
          savedId,
          movingToWon,
          movingPartiallyWonToWon,
          wonSalesOrderSync,
          localSalesOrderId: salesOrder?.id ?? null,
        });
        void createDraftSalesOrderOnQuotation(savedId, {
          skipIfLinked: true,
          reason: "save:moving_to_won_family",
        });
        bumpAssociatedRecords();
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || "Failed to save quotation.";
      toast.error(msg, { id: "quotation-save-error" });
      setAutosaveFailed(true);
    } finally {
      forceSaveWonRef.current = false;
      setSaving(false);
      isSavingRef.current = false;
      wonTransitionInProgressRef.current = false;
      if (pendingAutosaveRef.current) {
        pendingAutosaveRef.current = false;
        window.setTimeout(() => {
          void runQuietAutosaveRef.current();
        }, 50);
      }
    }
  };
  handleSaveRef.current = handleSave;

  const handleReset = () => {
    if (isEdit) {
      window.location.reload();
    } else {
      resetNewQuotationForm();
      quotationService.getNextNumber().then((next) => {
        setQuotationNumber(next);
        setQuotedDate("");
      });
    }
  };

  const scrollToPartialWonSection = () => {
    requestAnimationFrame(() => {
      partialWonSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const cancelPartialWonLinePicker = () => {
    forceSaveWonRef.current = false; // change47
    wonTransitionInProgressRef.current = false;
    if (resolveWonStateCallbackRef.current) {
      resolveWonStateCallbackRef.current(null);
      resolveWonStateCallbackRef.current = null;
    } else if (previousStatusRef.current) {
      setStatus(previousStatusRef.current);
    }
    wonModalPurposeRef.current = null;
    setPartialWonLinePickerOpen(false);
    setPartialWonPickerBusy(false);
    // Reschedule quiet autosave now that won-transition guards are clear.
    if (isDirty) {
      window.setTimeout(() => {
        void runQuietAutosaveRef.current();
      }, 50);
    }
  };

  const confirmPartialWonLinePicker = () => {
    if (partialWonPickerBusy) return;
    const selectable = itemsRef.current.filter(
      (it) => !it.item_subtitle || it.item_subtitle !== ADDITIONAL_COST_SENTINEL
    );
    const selectedCount = selectable.filter((it) => selectedWonLineKeys[it.key] !== false).length;
    if (selectedCount <= 0 || selectable.length === 0) {
      toast.error("Please select at least one won item.");
      return;
    }
    void (async () => {
      try {
        setPartialWonPickerBusy(true);
        wonTransitionInProgressRef.current = true;

        const purpose = wonModalPurposeRef.current;
        const selection = selectedWonLineKeys;
        let nextItems: QuotationLineItem[] = itemsRef.current.map((it) => ({
          ...it,
          isWon: selection[it.key] !== false,
        }));

        itemsRef.current = nextItems;
        setItems(nextItems);

        const wonWithBreaks = nextItems.filter(
          (it) => it.isWon !== false && (it.priceTiers || []).length > 0
        );
        const needsPriceBreakPrompt =
          purpose === "initial_partial" || purpose === "partial_to_won" || purpose == null;
        if (needsPriceBreakPrompt && wonWithBreaks.length > 0) {
          const picked = await promptPriceBreakForLines(wonWithBreaks, { inline: true });
          if (picked === null) {
            if (previousStatusRef.current) {
              setStatus(previousStatusRef.current);
            }
            wonModalPurposeRef.current = null;
            return;
          }
          if (picked) {
            nextItems = applyAcceptedPriceBreaks(nextItems, picked);
            skipNextPriceBreakPromptRef.current = true;
            itemsRef.current = nextItems;
            setItems(nextItems);
          }
        }

        wonModalPurposeRef.current = null;
        itemsRef.current = nextItems;
        setItems(nextItems);
        hasConfirmedWonLinesRef.current = true;
        setPartialWonLinePickerOpen(false);

        if (resolveWonStateCallbackRef.current) {
          resolveWonStateCallbackRef.current(selection);
          resolveWonStateCallbackRef.current = null;
          return;
        }

        const allWon = selectable.length > 0 && selectedCount === selectable.length;
        userChangedStatusRef.current = true;
        setStatus(allWon ? "Won" : "Partially Won");
        markDirty();
        await handleSaveRef.current(allWon ? "Won" : "Partially Won");
        scrollToPartialWonSection();
      } finally {
        wonTransitionInProgressRef.current = false;
        setPartialWonPickerBusy(false);
      }
    })();
  };

  const handleCancel = () => {
    navigate("/quotations");
  };

  const handleStatusChange = (nextStatus: string) => {
    if (!nextStatus) {
      // X se unselect: sirf naye quotation par allowed (edit mode mein status zaroori hai).
      if (!isEdit) {
        userChangedStatusRef.current = true;
        setStatus("");
        markDirty();
      }
      return;
    }
    const next = nextStatus.toLowerCase().trim();
    const prev = status.toLowerCase().trim();

    if (prev === "won" && next === "partially won") {
      toast.error("A Won quotation cannot be changed back to Partially Won.");
      return;
    }
    if (prev === "won" && ["draft", "ready", "pending", "sent", "approved"].includes(next)) {
      toast.error("A Won quotation cannot be changed back to Draft or Pending.");
      return;
    }
    if (
      prev === "partially won" &&
      ["draft", "ready", "pending", "sent", "approved"].includes(next)
    ) {
      toast.error(
        "A Partially Won quotation cannot go back to Draft or Pending. Accept remaining items below to finish as Won."
      );
      return;
    }

    if (prev === "partially won" && next === "won") {
      toast(
        "Keep Partially Won and accept the remaining item(s) in the section below. When all items are accepted, status becomes Won automatically.",
        { icon: "ℹ️", duration: 6000 }
      );
      scrollToPartialWonSection();
      return;
    }

    if (next === "rejected") {
      setRejectionReason("");
      setRejectionModalOpen(true);
      return;
    }

    if (next === "partially won" || next === "won") {
      const missingVendors = getSubconItemsMissingVendor(items, {
        onlyWonLines: next === "partially won" || prev === "partially won",
      });
      if (missingVendors.length > 0) {
        const names = missingVendors.map((i) => i.item_title || "Sub-contract line").join(", ");
        toast.error(`Select a vendor before changing status: ${names}.`);
        return;
      }
    }

    if (next === "partially won") {
      const missingPartial = getAllUnfilledFields();
      if (missingPartial.length > 0) {
        previousStatusRef.current = status;
        missingTargetStatusRef.current = "partially won";
        setMissingFieldsList(missingPartial);
        missingFieldsTargetRef.current = "partially won"; // change47
        setActiveTab("details");
        setMissingFieldsModalOpen(true);
        return;
      }
      wonTransitionInProgressRef.current = true;
      previousStatusRef.current = status;
      userChangedStatusRef.current = true;
      setStatus("Partially Won");
      hasConfirmedWonLinesRef.current = false;
      markDirty();
      const initialSelection: Record<string, boolean> = {};
      const alreadyPartial = prev === "partially won";
      items.forEach((it) => {
        // Fresh transition: start unchecked so the user explicitly picks won lines.
        initialSelection[it.key] = alreadyPartial ? it.isWon === true : false;
      });
      setSelectedWonLineKeys(initialSelection);
      wonModalPurposeRef.current = "initial_partial";
      setPartialWonPickerBusy(false);
      setPartialWonLinePickerOpen(true);
      scrollToPartialWonSection();
      return;
    }

    if (next === "won") {
      missingFieldsTargetRef.current = "won"; // change47
      const missing = getAllUnfilledFields();
      if (missing.length > 0) {
        previousStatusRef.current = status;
        missingTargetStatusRef.current = "won";
        setMissingFieldsList(missing);
        setActiveTab("details");
        setMissingFieldsModalOpen(true);
        return;
      }
      // Partially Won → Won via status tab is disabled (hides Won in the dropdown).
      // Remaining lines are accepted in the partial-won panel; all accepted → auto Won.
      if (prev === "partially won") {
        toast(
          "Accept remaining item(s) in the Partially Won section below. Status becomes Won when every line is accepted.",
          { icon: "ℹ️", duration: 6000 }
        );
        scrollToPartialWonSection();
        return;
      }
    }

    userChangedStatusRef.current = true;
    setStatus(nextStatus);
    markDirty();
  };

  const confirmRejection = async () => {
    const reason = rejectionReason.trim();
    if (!reason) {
      toast.error("Please provide a reason for rejection, it will be saved in Internal Notes.");
      return;
    }
    setStatus("Rejected");
    markDirty();
    setRejectionModalOpen(false);
    if (isEdit && id) {
      try {
        await quotationService.addComment(id, `Rejection reason: ${reason}`);
        setCommentCount((c) => c + 1);
      } catch {
        pendingRejectionCommentRef.current = reason;
        toast.error("Status updated but failed to save to Internal Notes. It will be saved when you save the quotation.");
      }
    } else {
      pendingRejectionCommentRef.current = reason;
    }
  };

  const historyLockedItemKeys = useMemo(() => {
    const keys = new Set<string>();
    const st = String(status || "").toLowerCase().trim();
    if (st !== "partially won" && st !== "won" && st !== "completed") return keys;
    for (const it of items) {
      if (it.isWon === false) continue;
      const rawId = it.quotationItemId ?? (it as any).id;
      if (rawId != null) keys.add(String(rawId));
    }
    return keys;
  }, [items, status]);

  const applyHistoryHighlight = useCallback(
    (payload: { itemIds: number[]; fields: string[]; orderFields: string[] }) => {
      if (historyHighlightTimerRef.current) {
        clearTimeout(historyHighlightTimerRef.current);
      }
      const orderFields = payload.orderFields?.length
        ? payload.orderFields
        : (payload.fields || []).filter((f) => Q_HISTORY_ORDER_FIELDS.has(f));
      const itemFields = (payload.fields || []).filter((f) => !Q_HISTORY_ORDER_FIELDS.has(f));
      setHistoryHighlight({
        itemKeys: (payload.itemIds || []).map(String),
        fields: itemFields,
        orderFields,
      });
      historyHighlightTimerRef.current = setTimeout(() => setHistoryHighlight(null), 8000);
    },
    []
  );

  const orderHistoryRing = (field: string) =>
    orderHistoryHighlightClass(Boolean(historyHighlight?.orderFields?.includes(field)));

  useEffect(() => {
    if (!historyHighlight) return;
    const scrollTo = () => {
      if (historyHighlight.orderFields?.length) {
        const tutorial = Q_HISTORY_FIELD_TUTORIAL[historyHighlight.orderFields[0]];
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
          `[data-q-item-id="${historyHighlight.itemKeys[0]}"]`
        );
        if (row) {
          row.scrollIntoView({ behavior: "smooth", block: "center" });
        } else {
          document.getElementById("qsec-items")?.scrollIntoView({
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
    (version: QuotationHistoryVersion): boolean => {
      let applied = 0;
      let skippedLocked = 0;
      let skippedLegacy = 0;
      const linePatches = new Map<string, Partial<QuotationLineItem>>();
      const linesToRemove = new Set<string>();
      const linesToAdd: QuotationLineItem[] = [];

      for (const e of version.entries || []) {
        // Undo "Added" → drop the line from the form if still present
        if (e.changeType === "add" && e.quotationItemId != null) {
          const lineKey = String(e.quotationItemId);
          if (historyLockedItemKeys.has(lineKey)) {
            skippedLocked += 1;
            continue;
          }
          linesToRemove.add(lineKey);
          applied += 1;
          continue;
        }

        // Undo "Removed" → put the line back from snapshot
        if (e.changeType === "remove") {
          const lineKey = e.quotationItemId != null ? String(e.quotationItemId) : null;
          if (lineKey && historyLockedItemKeys.has(lineKey)) {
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
            String(snap!.item_title || snap!.itemTitle || e.itemTitle || "Item").trim() || "Item";
          const pricingMode = inferPricingMode({
            is_subcontracted: Boolean(snap!.is_subcontracted),
            subcontract_document: (snap!.subcontract_document as string) || null,
            pricing_mode: (snap!.pricing_mode as string) || null,
          });
          linesToAdd.push(
            syncCalculatorLineTotals({
              key: uid(),
              quotationItemId: null,
              item_title: title,
              item_subtitle: String(snap!.item_subtitle || ""),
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
              temp_bom: null,
              hasBom: true,
              hasRouting: true,
              isWon: snap!.isWon !== false,
            })
          );
          applied += 1;
          continue;
        }

        if (e.changeType !== "update" || !e.fieldName) continue;
        const field = e.fieldName;
        const oldVal = e.oldValue;

        if (e.quotationItemId == null) {
          if (field === "currency_code" && oldVal) {
            setCurrencyCode(oldVal);
            applied += 1;
          } else if (field === "priority" && oldVal) {
            setPriority(capitalize(oldVal));
            applied += 1;
          } else if (field === "status" && oldVal) {
            userChangedStatusRef.current = true;
            const restored = capitalize(oldVal);
            const restoredLower = restored.toLowerCase().trim();
            setStatus(restored);
            // Locking uses statusAtLoad — keep it in sync so restore out of Completed/Lost/Rejected unlocks.
            setStatusAtLoad(restored);
            if (["completed", "lost", "rejected", "won"].includes(restoredLower)) {
              setIsCompletelyLocked(true);
            } else {
              setIsCompletelyLocked(false);
            }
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

        const lineKey = String(e.quotationItemId);
        if (
          historyLockedItemKeys.has(lineKey) &&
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
        } else if (field === "itemTitle" || field === "item_title") {
          patch.item_title = oldVal || "";
        } else if (field === "itemSubtitle" || field === "item_subtitle") {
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
          let next = prev.filter((it) => {
            const id = it.quotationItemId != null ? String(it.quotationItemId) : "";
            return !id || !linesToRemove.has(id);
          });
          if (linePatches.size > 0) {
            next = next.map((it) => {
              const id = it.quotationItemId != null ? String(it.quotationItemId) : "";
              const patch = id ? linePatches.get(id) : undefined;
              if (!patch) return it;
              return syncCalculatorLineTotals({ ...it, ...patch });
            });
          }
          if (linesToAdd.length > 0) {
            // Avoid duplicate titles+qty if already restored into the form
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
          return next;
        });
      }

      markDirty();

      if (applied === 0) {
        toast.error(
          skippedLocked > 0
            ? "Could not restore — quantity, price, and markup are locked on accepted lines."
            : skippedLegacy > 0
              ? "This history entry has no full line snapshot (logged before restore support). Re-add the item once; future deletes will restore correctly."
              : "Nothing in this version could be applied to the form."
        );
        return false;
      }

      toast.success(
        skippedLocked > 0
          ? `Restored ${applied} change(s) to the form (accepted lines were skipped). Save the quotation to keep them.`
          : "Restored to the form. Save the quotation to keep them.",
        { duration: 5000, id: "quote-history-restore" }
      );
      return true;
    },
    [historyLockedItemKeys]
  );

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSave();
  };

  /** Enter in a single-line field must not submit the whole quotation form. */
  const handleFormKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== "Enter") return;
    const target = e.target as HTMLElement;
    if (target.tagName === "TEXTAREA") return;
    if (target.closest("[data-quotation-item-add-row]")) return;
    e.preventDefault();
  };

  const isRestricted =
    (isEdit && ["completed", "lost", "rejected", "won"].includes(String(statusAtLoad || "").toLowerCase())) ||
    isCompletelyLocked;

  const hasUnsavedLines = hasUnpersistedQuotationLines(items);
  /** Create once, retry failed autosave, or save when dirty / new lines still lack DB ids. */
  const showManualSaveButton = !isEdit || autosaveFailed || isDirty || hasUnsavedLines;

  const runQuietAutosave = useCallback(async () => {
    if (extensionOpenRef.current) return;
    if (!isEdit || !id || initialLoading) return;
    if (isSavingRef.current) {
      pendingAutosaveRef.current = true;
      return;
    }
    if (!isEdit || !id || initialLoading) return;
    if (isSavingRef.current) return;
    const latestItems = itemsRef.current;
    if (!customer) return;

    const loadedStatus = String(statusAtLoad || status || "Draft").toLowerCase().trim();
    const currentStatus = String(status || "Draft").toLowerCase().trim();
    // Won / Partially Won transitions need the full save flow (price breaks, line selection, SO sync).
    const movingIntoWonFamily =
      (currentStatus === "won" || currentStatus === "partially won") &&
      loadedStatus !== "won" &&
      loadedStatus !== "partially won";
    const movingPartiallyWonToWon = loadedStatus === "partially won" && currentStatus === "won";
    if (!isRestricted && (movingIntoWonFamily || movingPartiallyWonToWon)) {
      void handleSaveRef.current();
      return;
    }

    const vendorGateStatus = quotationStatusRequiringSubconVendor(loadedStatus, currentStatus);
    const vendorBlock = subconVendorBlockMessage(latestItems, vendorGateStatus);
    if (vendorBlock) {
      // Defer quiet background autosave until vendor is assigned without interrupting the user.
      return;
    }

    const quietPriceBreakErr = quotationPriceBreakValidationMessage(latestItems);
    if (quietPriceBreakErr) {
      setAutosaveFailed(true);
      toast.error(quietPriceBreakErr);
      return;
    }

    isSavingRef.current = true;
    setSaving(true);
    const itemsFingerprintAtSave = canvasLineItemsFingerprint(latestItems);
    try {
      if (isRestricted) {
        const itemPayload = buildItemSavePayload(latestItems, additionalCosts);
        if (serializeItemSavePayload(itemPayload) === savedItemsSnapshotRef.current) {
          clearDirtyState();
          return;
        }
        const itemsResult = await quotationService.saveItems(Number(id), itemPayload);
        setItems((prev) => mergeQuotationLineItemIdsFromBulkSave(prev, itemsResult.items));
        const withIds = mergeQuotationLineItemIdsFromBulkSave(itemsRef.current, itemsResult.items);
        savedItemsSnapshotRef.current = serializeItemSavePayload(
          buildItemSavePayload(withIds, additionalCosts)
        );
        if (canvasLineItemsFingerprint(itemsRef.current) === itemsFingerprintAtSave) {
          clearDirtyState();
        } else {
          markDirty();
        }
        setAutosaveFailed(false);
        notifyQuotationAutosaved();
        return;
      }

      const payload = {
        quotation_number: quotationNumber.trim(),
        is_custom_number: userEditedQuotationNumberRef.current,
        customer_id: customer.id,
        customer_name: customerName,
        customer_phone: customerPhone,
        customer_email: customerEmail,
        customer_contact: selectedPoc || null,
        customer_address: billingAddress,
        payment_terms: paymentTerms,
        customer_notes: notes,
        customer_po: customerPo,
        status: currentStatus,
        priority: (priority || "Medium").toLowerCase(),
        quotation_type: quotationType,
        currency_code: currencyCode || "GBP",
        customer_tier: customerTier,
        shipping_method: shippingMethod,
        lead_time: leadTime,
        sales_person: salesPerson,
        expiration_date: quotationDateForPayload(expirationDate),
        quoted_date: quotationDateForPayload(quotedDate),
        low_priority_date: lowPriorityDate || null,
        moderate_priority_date: moderatePriorityDate || null,
        high_priority_date: highPriorityDate || null,
        subtotal: round2(fin.subtotalWithMarkup),
        include_tax: includeTax,
        markup_percent: markupPct,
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
        rfq_id: null,
        ...(userChangedStatusRef.current ? { auto_status_enabled: false } : {}),
      };

      const sentExpirationDate = expirationDateRef.current;
      // change47: Won / Partially Won se pehle expiry alag save (backend status check expiry assign se pehle chalata hai)
      {
        const c47Target = String((payload as any).status || "").toLowerCase().trim();
        if (
          (c47Target === "won" || c47Target === "partially won") &&
          userChangedStatusRef.current &&
          (payload as any).expiration_date
        ) {
          await quotationService.update(id, {
            expiration_date: (payload as any).expiration_date,
            ...((payload as any).quoted_date ? { quoted_date: (payload as any).quoted_date } : {}),
          } as any);
        }
      }
      
      const updateResult = await quotationService.update(id, payload);
      if (updateResult.quotation) {
        const qm = updateResult.quotation as any;
        if (expirationDateRef.current === sentExpirationDate) {
          applyTimelineFieldsFromSaveResponse(qm);
        }
        const modBy = qm.last_modified_by || qm.lastModifiedBy || qm.sales_person || lastModifiedBy;
        const modAt = qm.updatedAt || qm.updated_at || modBy ? new Date().toISOString() : null;
        if (modBy) setLastModifiedBy(modBy);
        if (modAt) setLastModifiedDateLabel(formatQuotationLastModifiedDate(modAt));
      }
      const nextStatus = capitalize(updateResult.quotation?.status || status);
      setStatus(nextStatus);
      setStatusAtLoad(nextStatus);
      userChangedStatusRef.current = false;
      if (latestItems.length === 0) {
        setAutosaveFailed(false);
        notifyQuotationAutosaved();
        clearDirtyState();
        return;
      }
      const itemsForSave = prepareLineItemsForSave([...itemsRef.current]);
      const itemPayloadNew = buildItemSavePayload(itemsForSave, additionalCosts);
      const itemsResultNew = await quotationService.saveItems(Number(id), itemPayloadNew);
      if (itemsResultNew.wonSalesOrderSync?.action === "appended") {
        toast.success(
          itemsResultNew.wonSalesOrderSync.message ||
          `Added ${itemsResultNew.wonSalesOrderSync.addedCount || 0} item(s) to the Sales Order.`
        );
        void quotationService
          .getById(id)
          .then((q) => {
            setSalesOrder(q.salesOrder || (Number(q.sales_order_id) > 0 ? { id: Number(q.sales_order_id) } : null));
            bumpAssociatedRecords();
          })
          .catch(() => { });
      }
      const savedWithIds = mergeQuotationLineItemIdsFromBulkSave(itemsForSave, itemsResultNew.items);
      savedItemsSnapshotRef.current = serializeItemSavePayload(
        buildItemSavePayload(savedWithIds, additionalCosts)
      );
      const currentWithIds = mergeQuotationLineItemIdsFromBulkSave(itemsRef.current, itemsResultNew.items);
      itemsRef.current = currentWithIds;
      setItems(currentWithIds);
      const currentSnap = serializeItemSavePayload(
        buildItemSavePayload(prepareLineItemsForSave([...currentWithIds]), additionalCosts)
      );
      if (currentSnap === savedItemsSnapshotRef.current && canvasLineItemsFingerprint(currentWithIds) === itemsFingerprintAtSave) {
        clearDirtyState();
      } else {
        pendingAutosaveRef.current = true;
        markDirty();
      }
      setAutosaveFailed(false);
      autosaveRetryCountRef.current = 0;
      notifyQuotationAutosaved();
      const lockedStatus = String(nextStatus || "").toLowerCase().trim();
      if (["completed", "lost", "rejected", "won"].includes(lockedStatus)) {
        setIsCompletelyLocked(true);
      }
    } catch (err: any) {
      console.warn("[Quotation] Quiet autosave error:", err);
      if (autosaveRetryCountRef.current < 2) {
        autosaveRetryCountRef.current += 1;
        window.setTimeout(() => {
          void runQuietAutosaveRef.current();
        }, 2000);
      } else {
        setAutosaveFailed(true);
      }
    } finally {
      setSaving(false);
      isSavingRef.current = false;
      if (pendingAutosaveRef.current) {
        pendingAutosaveRef.current = false;
        window.setTimeout(() => {
          void runQuietAutosaveRef.current();
        }, 50);
      }
    }
  }, [
    isEdit,
    id,
    initialLoading,
    customer,
    items,
    additionalCosts,
    isRestricted,
    status,
    statusAtLoad,
    quotationNumber,
    customerName,
    customerPhone,
    customerEmail,
    selectedPoc,
    billingAddress,
    paymentTerms,
    notes,
    customerPo,
    priority,
    quotationType,
    currencyCode,
    customerTier,
    shippingMethod,
    leadTime,
    salesPerson,
    expirationDate,
    quotedDate,
    lowPriorityDate,
    moderatePriorityDate,
    highPriorityDate,
    fin.subtotalWithMarkup,
    fin.tax,
    fin.finalTotal,
    includeTax,
    markupPct,
    discountAmount,
    shippingCost,
    shippingCostMode,
    certificationCharge,
    certificationCostMode,
    certificationTitle,
    discountType,
    discountEnabled,
    discountValue,
    files,
  ]);

  // change49: ticket97 - hamesha latest closure (discount / expiry) use ho.
  runQuietAutosaveRef.current = runQuietAutosave;

  useEffect(() => {
    if (extensionOpen) return;
    if (!isEdit || !id || !isDirty || initialLoading) return;
    if (partialWonLinePickerOpen || priceBreakModalOpen || missingFieldsModalOpen || rejectionModalOpen) {
      return;
    }
    runQuietAutosaveRef.current = runQuietAutosave;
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
    partialWonLinePickerOpen,
    priceBreakModalOpen,
    missingFieldsModalOpen,
    rejectionModalOpen,
    runQuietAutosave,
    extensionOpen,
  ]);

  const promotingAllWonRef = useRef(false);
  const wonTransitionInProgressRef = useRef(false);

  useEffect(() => {
    if (
      !isEdit ||
      !id ||
      initialLoading ||
      partialWonLinePickerOpen ||
      priceBreakModalOpen ||
      wonTransitionInProgressRef.current ||
      isSavingRef.current ||
      promotingAllWonRef.current
    )
      return;
    if (String(status || "").toLowerCase().trim() !== "partially won") return;
    const productLines = items.filter(
      (it) => !it.item_subtitle || it.item_subtitle !== ADDITIONAL_COST_SENTINEL
    );
    if (productLines.length === 0 || productLines.some((it) => it.isWon === false)) return;

    promotingAllWonRef.current = true;
    void (async () => {
      try {
        const updateResult = await quotationService.update(id, {
          status: "won",
          auto_status_enabled: false,
        });
        const nextStatus = capitalize(updateResult.quotation?.status || "Won");
        setStatus(nextStatus);
        setStatusAtLoad(nextStatus);
        if (nextStatus.toLowerCase() === "won") {
          setIsCompletelyLocked(true);
          showSuccessToast("All items are won — quotation status updated to Won.");
        } else {
          promotingAllWonRef.current = false;
        }
      } catch {
        promotingAllWonRef.current = false;
      }
    })();
  }, [
    isEdit,
    id,
    initialLoading,
    partialWonLinePickerOpen,
    priceBreakModalOpen,
    status,
    items,
  ]);

  const promptPriceBreakForLines = async (
    candidateLines: QuotationLineItem[],
    options?: { inline?: boolean }
  ): Promise<Record<string, number[]> | null | undefined> => {
    const withBreaks = candidateLines.filter((it) => (it.priceTiers || []).length > 0);
    if (!withBreaks.length) return undefined;
    if (resolvePriceBreakRef.current) return null;
    const inline =
      options?.inline ??
      (partialWonLinePickerOpen || status.toLowerCase().trim() === "partially won");
    setPriceBreakModalItems(withBreaks);
    setPriceBreakSelection(initialPriceBreakSelection(withBreaks));
    setPriceBreakInline(inline);
    setPriceBreakModalOpen(true);
    if (inline) scrollToPartialWonSection();
    const picked = await new Promise<Record<string, number[]> | null>((resolve) => {
      resolvePriceBreakRef.current = resolve;
    });
    resolvePriceBreakRef.current = null;
    setPriceBreakModalOpen(false);
    setPriceBreakInline(false);
    setPriceBreakModalItems(null);
    return picked;
  };

  const handleAcceptPartialWonItems = async (keys: string[]) => {
    if (!id || keys.length === 0) return;
    const keySet = new Set(keys);

    // Persist any brand-new canvas lines first so Accept can resolve quotation_item ids.
    let workingItems = [...itemsRef.current];
    if (keys.some((k) => {
      const line = workingItems.find((it) => it.key === k);
      return !line || getPersistedQuotationItemId(line) == null;
    })) {
      try {
        setSaving(true);
        isSavingRef.current = true;
        const itemPayload = buildItemSavePayload(workingItems, additionalCosts);
        const itemsResult = await quotationService.saveItems(Number(id), itemPayload);
        workingItems = mergeQuotationLineItemIdsFromBulkSave(workingItems, itemsResult.items);
        itemsRef.current = workingItems;
        setItems(workingItems);
        savedItemsSnapshotRef.current = serializeItemSavePayload(
          buildItemSavePayload(workingItems, additionalCosts)
        );
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Save the quotation first, then accept items.");
        return;
      } finally {
        setSaving(false);
        isSavingRef.current = false;
      }
    }

    const acceptLines = workingItems.filter((it) => keySet.has(it.key));
    const picked = await promptPriceBreakForLines(acceptLines, { inline: true });
    if (picked === null) return;
    if (picked) {
      workingItems = applyAcceptedPriceBreaks(workingItems, picked);
      skipNextPriceBreakPromptRef.current = true;
    }

    workingItems = workingItems.map((it) =>
      keySet.has(it.key) ? { ...it, isWon: true } : it
    );
    itemsRef.current = workingItems;
    setItems(workingItems);

    setSaving(true);
    isSavingRef.current = true;
    try {
      const itemPayload = buildItemSavePayload(workingItems, additionalCosts);
      const itemsResult = await quotationService.saveItems(Number(id), itemPayload);
      const mergedItems = mergeQuotationLineItemIdsFromBulkSave(workingItems, itemsResult.items);
      itemsRef.current = mergedItems;
      setItems(mergedItems);
      savedItemsSnapshotRef.current = serializeItemSavePayload(
        buildItemSavePayload(mergedItems, additionalCosts)
      );

      const qiIds = quotationItemIdsForLineKeys(mergedItems, keys);
      if (qiIds.length !== keys.length) {
        toast.error("Save the quotation first so new lines are stored, then accept them here.");
        markDirty();
        return;
      }

      if (salesOrder?.id && !linkedSoCompleted) {
        await promptMaterializeQuotationTemporaryItems(Number(id), {
          flow: "addToSalesOrder",
          items: mergedItems.filter((it) => keySet.has(it.key)),
          skipQuotationPrompts: true,
        });
        try {
          const data = await salesOrderService.addItemsFromQuotation(
            salesOrder.id,
            Number(id),
            qiIds,
            false
          );
          showSuccessToast(
            data?.message ||
            `Marked ${qiIds.length} item(s) as Won and added to the sales order.`
          );
          if (data?.salesOrder) {
            setSalesOrder(data.salesOrder);
          } else {
            void quotationService
              .getById(id)
              .then((q) => setSalesOrder(q.salesOrder || (Number(q.sales_order_id) > 0 ? { id: Number(q.sales_order_id) } : null)))
              .catch(() => { });
          }
          setAssociatedRecordsRefresh((n) => n + 1);
        } catch (addErr: any) {
          const msg = String(addErr?.response?.data?.message || "");
          if (
            addErr?.response?.status === 400 &&
            /already be on this sales order|No new quotation items/i.test(msg)
          ) {
            showSuccessToast(
              `Marked ${qiIds.length} item(s) as Won. ${msg || "They are already on the linked sales order."}`
            );
            void quotationService
              .getById(id)
              .then((q) => setSalesOrder(q.salesOrder || (Number(q.sales_order_id) > 0 ? { id: Number(q.sales_order_id) } : null)))
              .catch(() => { });
          } else {
            throw addErr;
          }
        }
      } else if (salesOrder?.id && linkedSoCompleted) {
        await promptMaterializeQuotationTemporaryItems(Number(id), {
          flow: "createSalesOrder",
          items: mergedItems.filter((it) => keySet.has(it.key)),
          skipQuotationPrompts: true,
        });
        const newSo = await salesOrderService.createFromQuotation(Number(id));
        if (newSo?.id) {
          setSalesOrder(newSo);
          setAssociatedRecordsRefresh((n) => n + 1);
          showSuccessToast(
            `Marked ${qiIds.length} item(s) as Won and created new Sales Order ${newSo.sales_order_number || `#${newSo.id}`}.`
          );
        } else {
          showSuccessToast(
            `Marked ${qiIds.length} item(s) as Won on the quotation. Create a new sales order to transfer them.`
          );
        }
      } else {
        showSuccessToast(
          `Marked ${qiIds.length} item(s) as Won on the quotation. Link or create a sales order to transfer them.`
        );
      }

      const productLines = mergedItems.filter(
        (it) => !it.item_subtitle || it.item_subtitle !== ADDITIONAL_COST_SENTINEL
      );
      const allLinesWon =
        productLines.length > 0 && productLines.every((it) => it.isWon !== false);
      if (allLinesWon && String(status || "").toLowerCase() === "partially won") {
        const updateResult = await quotationService.update(id, {
          status: "won",
          auto_status_enabled: false,
        });
        const nextStatus = capitalize(updateResult.quotation?.status || "Won");
        setStatus(nextStatus);
        setStatusAtLoad(nextStatus);
        if (nextStatus.toLowerCase() === "won") {
          setIsCompletelyLocked(true);
          showSuccessToast("All items are won — quotation status updated to Won.");
        }
      }

      clearQuotationLineSelection();
      clearDirtyState();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to accept items");
      markDirty();
    } finally {
      setSaving(false);
      isSavingRef.current = false;
    }
  };

  const handleCreateFollowUpQuotation = async (keys: string[]) => {
    if (!id || keys.length === 0) return;
    const qiIds = quotationItemIdsForLineKeys(items, keys);
    if (qiIds.length !== keys.length) {
      toast.error("Save the quotation first so new lines are stored, then try again.");
      return;
    }
    setSaving(true);
    try {
      const data = await quotationService.createFromRemainingItems(Number(id), qiIds);
      const newId = data?.quotation?.id;
      const newNum = data?.quotation?.quotation_number || "new quotation";
      showSuccessToast(
        data?.message ||
        `Created ${newNum} with the same customer details, quantities, and prices.`
      );
      // Refresh source quote lines (moved items now show as Completed)
      const refreshed = await quotationService.getById(Number(id));
      if (Array.isArray(refreshed.items)) {
        // Map server items back onto canvas keys via save merge path isn't available —
        // reload the page state lightly by navigating away or remapping isWon.
        setItems((prev) =>
          prev.map((row) => {
            const persistedId = getPersistedQuotationItemId(row);
            if (persistedId != null && qiIds.includes(persistedId)) {
              return { ...row, isWon: true };
            }
            return row;
          })
        );
      }
      const nextStatus = capitalize(String(refreshed.status || status));
      setStatus(nextStatus);
      setStatusAtLoad(nextStatus);
      setCommentCount((c) => c + 1);
      if (newId) {
        navigate(`/quotations/edit/${newId}`);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to create follow-up quotation");
    } finally {
      setSaving(false);
    }
  };

  const renderLinkageBar = () => (
    <CustomerActivityBar
      quotationNumber={quotationNumber}
      salesOrder={salesOrder}
      linkedJobs={linkedJobs || []}
      linkedPurchaseOrders={linkedPOs || []}
      entityType={isEdit && id ? "quotation" : undefined}
      entityId={isEdit && id ? id : undefined}
      onManualLinkClick={!salesOrder ? () => setShowManualLink(true) : undefined}
      onUnlinkSalesOrder={
        salesOrder?.id && id
          ? () => {
            showConfirmModal({
              title: "Unlink sales order?",
              message:
                "Unlink this quotation from its sales order? All sales order lines that came from this quotation will be removed from the sales order.",
              confirmText: "Unlink & remove items",
              cancelText: "Cancel",
              type: "danger",
              onConfirm: async () => {
                try {
                  const res = await quotationService.unlinkSalesOrder(id);
                  showSuccessToast(res?.message || "Unlinked from sales order");
                  setSalesOrder(null);
                } catch (err: any) {
                  toast.error(err?.response?.data?.message || "Failed to unlink");
                }
              },
            });
          }
          : undefined
      }
    />
  );

  const qSectionResetKey = id || "new";
  const handlePickCustomerForNewQt = async (c: QuotationCustomerLite) => {
    await selectCustomer(c);
    setQoInfoExpanded(true);
  };
  // change2: Customer ke X par customer aur us se bhari hui details saaf
  const clearCustomerForNewQt = () => {
    setCustomer(null);
    setCustomerName("");
    setCustomerPhone("");
    setCustomerEmail("");
    setBillingAddress("");
    setPaymentTerms("");
    setPocList([]);
    setSelectedPoc("");
    markDirty();
  };
  const customerSectionCollapsedLabel = customerName.trim() || "No customer selected";
  const customerCollapsedSubtitle =
    !isEdit && !customer ? (
      <QuotationCustomerSearchCombobox variant="inline" onSelect={handlePickCustomerForNewQt} />
    ) : (
      <span className="inline-flex items-center gap-2 min-w-0 max-w-full">
        {customer ? (
          <span className="shrink-0 w-6 h-6 rounded-full overflow-hidden border border-gray-200 bg-gray-100 flex items-center justify-center">
            <CustomerAvatarWithFallback
              path={customer.profilePicture}
              name={customerName}
              keyword={customer.industry}
            />
          </span>
        ) : null}
        <span className="text-[13px] font-semibold text-gray-800 truncate">{customerSectionCollapsedLabel}</span>
      </span>
    );
  const timelineCollapsedSubtitle = expirationDate?.trim()
    ? `Expires ${expirationDate}`
    : "Dates & commercial terms";

  // Unused legacy references silenced
  void [
    showMissingAlerts,
    salesPersonAvatarUrl,
    salesPersonAvatarPresetId,
    lineDocumentShareRequest,
    setLineDocumentShareRequest,
    selectedItemTitle,
    shippingEnabled,
    statusOptions,
    qoInfoExpanded,
    qoTimelineExpanded,
    setQoTimelineExpanded,
    customerWrapRef,
    startTour,
    help,
    itemsLockReason,
    showSendCard,
    onPocChange,
    enableMaterialFormulaPricing,
    pocOptions,
    handleCancel,
    orderHistoryRing,
    showManualSaveButton,
    renderLinkageBar,
    qSectionResetKey,
    customerCollapsedSubtitle,
    timelineCollapsedSubtitle,
    History,
    MessageSquare,
    RotateCcw,
    Loader2,
    QuotationSalesOrderPromptPanel,
    QuotationPartialWonItemsPanel,
    commentCount,
    showSalesOrderPrompt,
    goToCreateSalesOrder,
    handleReset,
    handleAcceptPartialWonItems,
    handleCreateFollowUpQuotation,
  ];

  if (initialLoading) {
    return (
      <DashboardLayout hideHeader>
        <QuotationFormSkeleton />
      </DashboardLayout>
    );
  }


  return (
    <DashboardLayout hideHeader>
      <TagGateProvider entityType="quotation" entityId={id ? Number(id) : null}>
      <TutorialChoicePopup stepCount={stepCount} entityLabel="creating a quotation" />
      <UnsavedChangesGuard isDirty={isDirty} isDirtyRef={isDirtyRef} onStay={() => setActiveTab(location.pathname.endsWith("/email") ? "email" : location.pathname.endsWith("/preview") ? "preview" : "details")} />
      <Toaster
        toasterId="quotation-autosave"
        position="bottom-right"
        containerStyle={{
          position: "fixed",
          bottom: 20,
          right: 20,
          top: "auto",
          left: "auto",
          zIndex: 10060,
        }}
        toastOptions={{
          duration: 3800,
          style: { background: "transparent", boxShadow: "none", padding: 0 },
        }}
      />
      <form
        id="quotation-form"
        onSubmit={handleFormSubmit}
        onKeyDown={handleFormKeyDown}
        onChangeCapture={(e) => {
          if (!e.nativeEvent.isTrusted) return;
          if (initialLoading || !allowDirtyRef.current) return;
          markDirty();
        }}
        onDragOver={preventFormFileDrop}
        onDrop={preventFormFileDrop}
      >
        <div className="w-full px-3 sm:px-6 pt-3 pb-4 sm:pt-4 sm:pb-5 max-w-full overflow-x-clip">
          <QuotationHeaderTabs
            quotationNumber={quotationNumber}
            isEdit={Boolean(isEdit)}
            activeTab={
              activeTab === "history" ? "details" : (activeTab as QuotationTab)
            }
            onTabChange={handleQuotationTabChange}
            lastModifiedBy={lastModifiedBy}
            lastModifiedDateLabel={lastModifiedDateLabel}
            saveState={
              initialLoading
                ? "saved"
                : autosaveFailed
                  ? "error"
                  : saving
                    ? "saving"
                    : isDirty || hasUnsavedLines
                      ? "pending"
                      : "saved"
            }
            createActionLabel="Create Quotation"
            saving={saving}
            disabled={isRestricted}
          />
          {isEdit && id && Number(salesOrder?.id) > 0 && !embedMode ? (
            <div className="flex justify-end -mt-3 mb-4">
              <button
                type="button"
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-[#8B0000] hover:bg-[#730000] cursor-pointer"
                onClick={() => {
                  void (async () => {
                    if (isDirtyRef.current || isDirty || hasUnsavedLines) {
                      await handleSaveRef.current();
                      if (isDirtyRef.current || hasUnpersistedQuotationLines(itemsRef.current)) {
                        return;
                      }
                    }
                    try {
                      const link = await loadQuotationExtensionLink(Number(id));
                      setBomRoutingLineKey(null);
                      setExtensionSalesOrderId(link.salesOrderId);
                      setExtensionOpen(true);
                    } catch (err: unknown) {
                      toast.error(err instanceof Error ? err.message : "Could not open extension.");
                    }
                  })();
                }}
              >
                Extension
              </button>
            </div>
          ) : null}

          {activeTab === "email" && isEdit && id ? (
            <TagGate sectionKey="quotation_send" label="Email to customer">
            <QuotationEmailScreen
              quotationId={Number(id)}
              data={buildDocData()}
              files={files}
              lineItems={items}
              onBack={() => {
                setActiveTab("details");
                if (id) navigate(`/quotations/edit/${id}`, { replace: true });
              }}
              onSent={async () => {
                if (!id) return;
                try {
                  const q = await quotationService.getById(id);
                  if (q.status) {
                    const next = capitalize(q.status);
                    setStatus(next);
                    setStatusAtLoad(next);
                  }
                } catch {
                  /* ignore */
                }
                void refetchUnlock();
                void refreshScreenAccess("quotation", Number(id));
              }}
            />
            </TagGate>
          ) : null}

          {activeTab === "preview" && isEdit && id ? (
            <QuotationPreviewScreen
              quotationId={Number(id)}
              quotationNumber={quotationNumber}
              onBack={() => {
                setActiveTab("details");
                if (id) navigate(`/quotations/edit/${id}`, { replace: true });
              }}
            />
          ) : null}

          {activeTab === "details" || activeTab === "history" ? (
            <>
              <QuotationMissingFieldsModal
                isOpen={missingFieldsModalOpen}
                missingFields={missingFieldsList}
                onOk={handleMissingFieldsOk}
                onProceedAnyway={handleMissingFieldsProceedAnyway}
                onFieldClick={scrollToMissingField}
              />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start w-full max-w-full">
                {/* Left Column: Details Card & Summary Card */}
                <div className="q-left-col space-y-6 min-w-0">
                  <div id="q-missing-anchor-details" className="scroll-mt-24">
                    <TagGate sectionKey="quotation_information" label="Details">
                    <QuotationDetailsCard
                      customer={customer}
                      showRequired
                      customerName={customerName}
                      customerPhone={customerPhone}
                      customerEmail={customerEmail}
                      currencyCode={currencyCode}
                      paymentTerms={paymentTerms}
                      status={status}
                      salesOwner={salesPerson}
                      priority={priority}
                      rfq={customerPo}
                      pointOfContact={selectedPoc}
                      pocList={pocList}
                      isEdit={Boolean(isEdit)}
                      readOnly={isRestricted}
                      fieldErrors={errors}
                      onCustomerSelect={handlePickCustomerForNewQt}
                      onCustomerClear={isEdit ? undefined : clearCustomerForNewQt}
                      onPhoneChange={(val) => {
                        setCustomerPhone(val.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "")); /* change11: phone digits only */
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
                      onRfqChange={(val) => {
                        setCustomerPo(val);
                        if (val.trim()) clearFieldError("customerPo");
                        markDirty();
                      }}
                      onPointOfContactChange={(val) => {
                        onPocChange(val);
                        markDirty();
                      }}
                    />
                    </TagGate>
                  </div>

                  <StickyWhenFits>
                  <TagGate sectionKey="quotation_items" label="Summary">
                  <QuotationSummaryCard /* change46: Summary ma Pending / Won picker ki selection se */ wonSelectionPreview={
                      partialWonLinePickerOpen ||
                      (status.toLowerCase().trim() === "partially won" &&
                        !["partially won", "won"].includes(String(statusAtLoad || "").toLowerCase().trim()))
                        ? Object.fromEntries(items.map((it) => [it.key, selectedWonLineKeys[it.key] === true]))
                        : null
                    }
                    items={items}
                    currencyCode={currencyCode || "GBP"}
                    quotationStatus={status}
                    readOnly={isRestricted}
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
                    selectedItemKey={selectedItemKey}
                    onSelectItem={(item) => {
                      setSelectedItemKey(item.key);
                      setSelectedItemTitle(item.item_title);
                      setShowRightItemCard(false);
                      setEditingItem(null);
                    }}
                    onOpenCreateItem={() => {
                      clearQuotationLineSelection();
                      setEditingItem(null);
                      setCreateDrawerMode("catalog");
                      setShowRightItemCard(true);
                    }}
                    onOpenCreateManualItem={() => {
                      clearQuotationLineSelection();
                      setEditingItem(null);
                      setCreateDrawerMode("manual");
                      setShowRightItemCard(true);
                    }}
                    onOpenCreateSubcontract={() => {
                      clearQuotationLineSelection();
                      setEditingItem(null);
                      setCreateDrawerMode("subcontract");
                      setShowRightItemCard(true);
                    }}
                    onOpenCreateTemporaryItem={() => {
                      clearQuotationLineSelection();
                      setEditingItem(null);
                      setCreateDrawerMode("temporary");
                      setShowRightItemCard(true);
                    }}
                    onEditItem={(item) => {
                      if (quotationLineCatalogCostFrozen(status, item)) {
                        toast.error("Won items cannot be edited.");
                        return;
                      }
                      setEditingItem(item);
                      let itemMode: DrawerItemMode = "catalog";
                      if (item.is_subcontracted || item.pricingMode === "subcon") {
                        itemMode = "subcontract";
                      } else if (
                        (item as any).isTemporary ||
                        (item as any).temporary_item_id ||
                        (item as any).pricingMode === "temporary" ||
                        item.item?.status === "Draft"
                      ) {
                        itemMode = "temporary";
                      } else if (item.pricingMode === "manual" || (item as any).isManual) {
                        itemMode = "manual";
                      }
                      setCreateDrawerMode(itemMode);
                      setShowRightItemCard(true);
                    }}
                    onRemoveItem={(key) => {
                      const target = itemsRef.current.find((it) => it.key === key);
                      if (target && quotationLineCatalogCostFrozen(status, target)) {
                        toast.error("Won items cannot be removed.");
                        return;
                      }
                      if (selectedItemKey === key) {
                        clearQuotationLineSelection();
                      }
                      const next = items.filter((it) => it.key !== key);
                      itemsRef.current = next;
                      setItems(next);
                      markDirty();
                    }}
                    onUpdateItem={(key, patch) => {
                      const target = itemsRef.current.find((it) => it.key === key);
                      if (target && quotationLineCatalogCostFrozen(status, target)) {
                        toast.error("Won items cannot be edited.");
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
                      itemsRef.current = next;
                      setItems(next);
                      markDirty();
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
                          })
                          .catch(() => {});
                      }
                    }}
                  />
                  </TagGate>

                  {(partialWonLinePickerOpen ||
                    status.toLowerCase().trim() === "partially won") && (
                      <div ref={partialWonSectionRef} className="scroll-mt-20">
                        <QuotationPartiallyWonWorkflow
                          items={items}
                          pickerOpen={partialWonLinePickerOpen}
                          selectedWonLineKeys={selectedWonLineKeys}
                          onToggleWonLine={(key, checked) =>
                            setSelectedWonLineKeys((prev) => ({ ...prev, [key]: checked }))
                          }
                          onCancelPicker={cancelPartialWonLinePicker}
                          onConfirmPicker={confirmPartialWonLinePicker}
                          pickerBusy={partialWonPickerBusy}
                          proceedBusy={saving}
                          onProceedMarkWon={
                            isEdit && !isRestricted
                              ? (key) => void handleAcceptPartialWonItems([key])
                              : undefined
                          }
                          priceBreakLines={
                            priceBreakModalOpen && priceBreakInline
                              ? priceBreakModalItems ?? []
                              : []
                          }
                          priceBreakSelection={priceBreakSelection}
                          onPriceBreakToggle={(key) =>
                            setPriceBreakSelection((prev) => togglePriceBreakSelection(prev, key))
                          }
                          onPriceBreakCancel={() => resolvePriceBreakRef.current?.(null)}
                          onPriceBreakConfirm={() => {
                            resolvePriceBreakRef.current?.(buildSelectedTierIndexes(priceBreakSelection));
                          }}
                        />
                      </div>
                    )}
                  </StickyWhenFits>
                </div>

                {/* Right Column */}
                <div ref={qoSidebarRef as any} className="q-quotation-right-rail min-w-0">
                  {showLineItemInspector && selectedInspectorLine ? (
                    <TagGate sectionKey="quotation_items" label="Line item" chipPlacement="none">
                    <QuotationCatalogItemInspector
                      item={selectedInspectorLine}
                      currencyCode={currencyCode || "GBP"}
                      quotationStatus={status}
                      useMaterialFormulaPricing={useMaterialFormulaPricing}
                      readOnly={
                        isRestricted ||
                        quotationLineCatalogCostFrozen(status, selectedInspectorLine)
                      }
                      allowNotesWhenReadOnly={isEdit && Boolean(id)}
                      subconVendorLocked={Boolean(salesOrder)}
                      onClose={clearQuotationLineSelection}
                      onOpenBomRouting={() => {
                        setExtensionOpen(false);
                        setBomRoutingLineKey(selectedInspectorLine.key);
                      }}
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
                        if (isRestricted && isNotesOnlyPatch && id) {
                          const itemPayload = buildItemSavePayload(next, additionalCosts);
                          void quotationService
                            .saveItems(Number(id), itemPayload)
                            .then((itemsResult) => {
                              setItems((prev) => mergeQuotationLineItemIdsFromBulkSave(prev, itemsResult.items));
                              savedItemsSnapshotRef.current = serializeItemSavePayload(itemPayload);
                              clearDirtyState();
                              toast.success("Item notes saved.");
                            })
                            .catch((err: any) => {
                              toast.error(err?.response?.data?.message || "Failed to save item notes");
                            });
                          return;
                        }
                        markDirty();
                      }}
                      attachmentsUploading={lineDocUploading}
                      onLineDocumentUpload={uploadQuotationLineDocument}
                      onLineDocumentRemove={removeQuotationLineDocument}
                    />
                    </TagGate>
                  ) : showRightItemCard ? (
                    <TagGate sectionKey="quotation_items" label="Line item" chipPlacement="none">
                    <CreateManualItemCard
                      mode={createDrawerMode}
                      currencyCode={currencyCode || "GBP"}
                      useMaterialFormulaPricing={useMaterialFormulaPricing}
                      initialItem={editingItem}
                      onClose={() => {
                        setShowRightItemCard(false);
                        setEditingItem(null);
                        const openKey = pendingOpenItemKeyRef.current;
                        pendingOpenItemKeyRef.current = null;
                        if (openKey) {
                          const added = itemsRef.current.find((it) => it.key === openKey);
                          setSelectedItemKey(openKey);
                          setSelectedItemTitle(added?.item_title || "");
                        } else {
                          clearQuotationLineSelection();
                        }
                      }}
                      quotationStatus={status}
                      onAddItem={(newItem) => {
                        const next = [...items, newItem];
                        itemsRef.current = next;
                        pendingOpenItemKeyRef.current = newItem.key;
                        setItems(next);
                        markDirty();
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
                        itemsRef.current = next;
                        setItems(next);
                        markDirty();
                        setShowRightItemCard(false);
                        setEditingItem(null);
                      }}
                    />
                    </TagGate>
                  ) : (
                    <div className="space-y-6 q-quotation-right-stack--enter">
                      <div id="q-missing-anchor-billing" className="scroll-mt-24">
                        <TagGate sectionKey="quotation_billing" label="Billing Info">
                        <QuotationBillingInfoCard
                          paymentTerms={paymentTerms}
                          showRequired
                          billingAddress={billingAddress}
                          shippingMethod={shippingMethod}
                          showRfq={false}
                          readOnly={isRestricted}
                          fieldErrors={errors}
                          emphasizeMissing={missingFieldsModalOpen}
                          onPaymentTermsChange={(val) => {
                            setPaymentTerms(val);
                            if (val.trim()) clearFieldError("paymentTerms");
                            markDirty();
                          }}
                          onBillingAddressChange={(val) => {
                            setBillingAddress(val);
                            if (val.trim()) clearFieldError("billingAddress");
                            markDirty();
                          }}
                          onShippingMethodChange={(val) => {
                            setShippingMethod(val);
                            if (val.trim()) clearFieldError("shippingMethod");
                            markDirty();
                          }}
                        />
                        </TagGate>
                      </div>

                      <div id="q-missing-anchor-timeline" className="scroll-mt-24">
                        <TagGate sectionKey="timeline_commercial_terms" label="Deliverables Timeline">
                        <QuotationDeliverablesTimelineCard
                          issueDate={quotedDate}
                          expiryDate={expirationDate}
                          lowPriorityDate={lowPriorityDate}
                          moderatePriorityDate={moderatePriorityDate}
                          highPriorityDate={highPriorityDate}
                          readOnly={isRestricted}
                          fieldErrors={errors}
                          emphasizeMissing={missingFieldsModalOpen}
                          onIssueDateChange={(val) => {
                            setQuotedDate(val);
                            if (val.trim()) clearFieldError("quotedDate");
                            markDirty();
                          }}
                          onExpiryDateChange={(val) => {
                            setExpirationDate(val);
                            if (val.trim()) clearFieldError("expirationDate");
                            markDirty();
                          }}
                          onLowPriorityDateChange={(val) => {
                            setLowPriorityDate(val);
                            if (val.trim()) clearFieldError("lowPriorityDate");
                            markDirty();
                          }}
                          onModeratePriorityDateChange={(val) => {
                            setModeratePriorityDate(val);
                            if (val.trim()) clearFieldError("moderatePriorityDate");
                            markDirty();
                          }}
                          onHighPriorityDateChange={(val) => {
                            setHighPriorityDate(val);
                            if (val.trim()) clearFieldError("highPriorityDate");
                            markDirty();
                          }}
                        />
                        </TagGate>
                      </div>

                      <div id="q-missing-anchor-documents" className="scroll-mt-24">
                        <TagGate sectionKey="quotation_attachments" label="File Attachments">
                        <TagField sectionKey="quotation_attachments" fieldKey="attachments" label="Files">
                        <QuotationFileAttachmentsCard
                          files={files as any}
                          required
                          readOnly={isRestricted}
                          fieldErrors={errors}
                          emphasizeMissing={missingFieldsModalOpen}
                          onFilesChange={(newFiles) => {
                            setFiles(newFiles as any);
                            markDirty();
                          }}
                        />
                        </TagField>
                        </TagGate>
                      </div>

                      <div id="q-missing-anchor-notes" className="scroll-mt-24">
                        <TagGate sectionKey="quotation_notes" label="Internal Note">
                        <TagField sectionKey="quotation_notes" fieldKey="notes" label="Note">
                        <QuotationInternalNoteCard
                          note={notes}
                          required
                          readOnly={isRestricted} defaultCollapsed
                          fieldErrors={errors}
                          emphasizeMissing={missingFieldsModalOpen}
                          onNoteChange={(newNote) => {
                            setNotes(newNote);
                            markDirty();
                          }}
                        />
                        </TagField>
                        </TagGate>
                      </div>

                      {(
                        <div className="q-quotation-card">
                          <QuotationCollapsibleCardHeader
                            collapsed={quoCommentsCollapsed}
                            onToggle={() => setQuoCommentsCollapsed((v) => !v)}
                            ariaLabel={
                              quoCommentsCollapsed ? "Expand Comments" : "Collapse Comments"
                            }
                          >
                            <h2 className="q-card-title">Comments</h2>
                          </QuotationCollapsibleCardHeader>
                          <div
                            className={`q-quotation-card__body-wrap ${
                              quoCommentsCollapsed ? "q-quotation-card__body-wrap--collapsed" : ""
                            }`}
                          >
                            <div className="q-quotation-card__body-inner">
                              <div className="q-quotation-card__body">
                                <CommentPanel
                                  entityId={id ? Number(id) : createdQuotationId ?? 0}
                                  entityType="quotation"
                                  variant="sidebar"
                                  readOnly={isRestricted}
                                  draftMode={!id}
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

                      <QuotationAssociatedRecordsCard
                        quotationId={id ? Number(id) : undefined}
                        refreshKey={associatedRecordsRefresh}
                      />
                    </div>
                  )}
                </div>

              </div>
                {/* save-button-below-grid */}
                {/* Bottom Actions Row: Save Quotation (only when editing) */}
                {isEdit ? (
                  /* change48: Save Quotation ke upar ki bareek line (border-t) hata di */
                  <div className="lg:col-span-2 flex items-center justify-end pt-4 relative z-[70] pointer-events-none">
                    <button
                      type="submit"
                      disabled={saving || isRestricted}
                      className="pointer-events-auto w-full sm:w-auto px-6 py-2.5 text-xs font-bold text-white bg-[#8B0000] hover:bg-[#730000] rounded-lg transition-colors cursor-pointer shadow-2xs flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      <span>Save Quotation</span>
                    </button>
                  </div>
                ) : null}
            </>
          ) : null}
        </div>

        <CreateManualItemDrawer
          open={createDrawerOpen}
          mode={createDrawerMode}
          onClose={() => setCreateDrawerOpen(false)}
          quotationStatus={status}
          onAddItem={(newItem) => {
            const next = [...items, newItem];
            itemsRef.current = next;
            setItems(next);
            markDirty();
          }}
        />

      </form>

      {extensionOpen && isEdit && id && extensionSalesOrderId ? (
        <React.Suspense fallback={null}>
          <ExtensionCanvas
            open={extensionOpen}
            quotationId={Number(id)}
            salesOrderId={extensionSalesOrderId}
            onClose={() => {
              setExtensionOpen(false);
              setExtensionSalesOrderId(null);
              setQuotationReloadKey((value) => value + 1);
            }}
          />
        </React.Suspense>
      ) : null}

      {bomRoutingLine?.itemId ? (
        <TagGate sectionKey="quotation_bom_routing" label="BOM & Routing" chipPlacement="none" recordOnAcknowledge>
        <QuotationBomRoutingOverlay
          line={bomRoutingLine}
          currencyCode={currencyCode || "GBP"}
          readOnly={
            isRestricted || bomTagLocked || quotationLineCatalogCostFrozen(status, bomRoutingLine)
          }
          useMaterialFormulaPricing={useMaterialFormulaPricing}
          onClose={() => setBomRoutingLineKey(null)}
          onApplied={handleBomRoutingLinePatch}
        />
        </TagGate>
      ) : null}

      {isEdit && id ? (
        <>
          <CommentDrawer
            open={showComments}
            entityId={Number(id)}
            entityType="quotation"
            onClose={() => setShowComments(false)}
            onCountChange={setCommentCount}
          />
          <QuotationEditHistoryDrawer
            open={showEditHistory}
            quotationId={Number(id)}
            onClose={() => {
              setShowEditHistory(false);
              setActiveTab("details");
            }}
            onHighlightFields={applyHistoryHighlight}
            onRestoreDraft={applyHistoryVersionToForm}
            lockedItemKeys={historyLockedItemKeys}
            readOnly={isRestricted}
          />
          {showManualLink && (
            <ManualLinkSoModal
              quotationId={Number(id)}
              onClose={() => setShowManualLink(false)}
              onLinked={(linkedSalesOrder, meta) => {
                setShowManualLink(false);
                setSalesOrder(linkedSalesOrder);
                const soId = linkedSalesOrder?.id;
                const transferred = meta?.itemsTransferred || 0;
                if (soId && transferred > 0) {
                  showConfirmModal({
                    title: "Open Sales Order?",
                    message: `${transferred} quotation item(s) were added to the sales order with the exact quotation pricing. Open it now?`,
                    confirmText: "Open SO",
                    cancelText: "Stay here",
                    type: "info",
                    onConfirm: () => navigate(`/sales-orders/edit/${soId}`),
                  });
                }
              }}
            />
          )}
        </>
      ) : null}

      {rejectionModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-1">Rejection reason required</h3>
            <p className="text-sm text-gray-500 mb-4">
              Please explain why a quote cannot be provided. This will be saved in <strong>Internal Notes</strong> on the quotation.
            </p>
            <FormTextarea
              label="Rejection reason"
              compact
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Enter the reason for rejection…"
              rows={4}
            />
            <div className="flex justify-end gap-3 mt-5">
              <button
                type="button"
                onClick={() => setRejectionModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmRejection}
                className="px-4 py-2 rounded-lg bg-[#A00000] text-white text-sm font-bold hover:bg-[#8A0000]"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {priceBreakModalOpen && !priceBreakInline && (
        <PriceBreakAcceptModal
          items={priceBreakModalItems ?? items}
          selected={priceBreakSelection}
          onToggle={(key) => setPriceBreakSelection((prev) => togglePriceBreakSelection(prev, key))}
          onCancel={() => resolvePriceBreakRef.current?.(null)}
          onConfirm={() => {
            resolvePriceBreakRef.current?.(buildSelectedTierIndexes(priceBreakSelection));
          }}
        />
      )}

      </TagGateProvider>
    </DashboardLayout>
  );
};

// ---------- helpers / small components ----------

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const capitalize = (s: string) =>
  s ? s.split(" ").map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ") : s;

export const QuotationForm: React.FC = () => (
  <QuotationDesignProvider>
    <QuotationFormScreen />
  </QuotationDesignProvider>
);
