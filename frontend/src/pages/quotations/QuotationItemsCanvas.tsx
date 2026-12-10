import { AppSelect } from "../../components/ui/app-combobox";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, FileText, Loader2, Mail, Minus, Plus, Search, Trash2, Upload, Users, X, Package } from "lucide-react";
import { AnimatedTrash } from "../../components/ui/animated-icons/AnimatedTrash";
import toast from "react-hot-toast";
import { bomService } from "../../api/bomService";
import { FormSection } from "../../components/forms/FormSection";
import { FormFieldLabel } from "../../components/forms/FormFieldLabel";
import { FieldHelpHover } from "../../components/ui/FieldHelpHover";
import { quotationService } from "../../api/quotationService";
import { api } from "../../lib/api";
import { shouldSkipClickOutsideForNativeDatePicker } from "../../lib/nativeDatePicker";
import { sortBySearchRelevance } from "../../utils/searchRelevance";
import { computeQuotationFinancials, formatCalculatorItemCalculation, formatItemCalculation, formatMoney, getCurrencySymbol, lineFieldsFromItemCost, lineHasCalculatorBreakdown, refreshPriceTierUnitPrices, resolveLineRawTotal, resolvePriceBreakAmounts, roundMoney, syncCalculatorLineTotals } from "../../lib/quotationMath";
import { buildLineMarkupDisplayByKey, type LineMarkupDisplay } from "../../lib/lineMarkupDisplay";
import { freeIssueCostOptionsForLine } from "../../lib/freeIssueItemCost";
import { FreeIssueBomSelector } from "../../components/quotations/FreeIssueBomSelector";
import { bomComponentDisplayName } from "../../lib/bomComponentDisplayName";
import { sanitizeQuotationLineSubtitle } from "../../lib/temporaryCatalogItemNotes";
import { catalogItemDescriptionLine, getItemPreviewSource, isImagePathNormalized, isPdfPathNormalized, itemDetailHref, isQuotationLinePdfCover, normalizeQuotationLineSubcontractDocument, previewCatalogFromItem, quotationLineHasSupportingDocument, resolveCatalogImageStoragePath, resolveQuotationLineThumbnailPath } from "../../lib/itemDetailUtils";
import { itemService } from "../../api/itemService";
import { AttachmentPreview } from "../../components/shared/AttachmentPreview";
import type {
  AdditionalCost,
  CatalogItem,
  QuotationItemPricingMode,
  QuotationLineItem,
} from "../../types/quotation.types";
import { inferPricingMode, resolveLineUnitPrice } from "../../types/quotation.types";
import { quotationLineMissingSubconVendor } from "./ItemRowTags";
import { logQuotationLoad } from "../../lib/quotationLoadDebug";
import { TRANSACTION_ATTACHMENT_ACCEPT } from "../../lib/transactionAttachmentTypes";
import { ItemAttachButton, ItemLineMenu, ItemModePill } from "./ItemLineMenu";
import {
  applyLineDocumentFiles,
  documentAlreadyAttached,
  parseLineDocuments,
  type LineDocumentFile,
} from "../../lib/lineDocuments";
import { ItemPreviewModal } from "../../components/modals/ItemPreviewModal";
import { SearchableVendorSelect } from "../../components/shared/SearchableVendorSelect";
import { AppAnchoredPanel } from "../../components/ui/anchored-select";

const uid = () => Math.random().toString(36).slice(2, 10);

/** Persisted sales-order line id. Canvas rows store it in `key`; unsaved rows use a random key. */
function salesOrderLineId(item: QuotationLineItem): number | null {
  const key = String(item.key ?? "");
  return /^\d+$/.test(key) ? Number(key) : null;
}

const LINE_COLUMNS =
  "64px minmax(380px,2.1fr) minmax(160px,0.88fr) minmax(96px,0.8fr) minmax(108px,0.95fr) minmax(96px,0.85fr) minmax(116px,1fr) minmax(140px,0.9fr)";
/** Sales order grid — no lead-time column. */
const LINE_COLUMNS_NO_LEAD =
  "64px minmax(380px,2.25fr) minmax(96px,0.8fr) minmax(108px,0.95fr) minmax(96px,0.85fr) minmax(116px,1.05fr) minmax(140px,0.95fr)";
/** Sales order grid with production produced / remaining columns. */
const LINE_COLUMNS_SO_PRODUCTION =
  "64px minmax(340px,2fr) minmax(64px,0.5fr) minmax(64px,0.5fr) minmax(96px,0.8fr) minmax(108px,0.95fr) minmax(96px,0.85fr) minmax(116px,1.05fr) minmax(140px,0.95fr)";
const BREAK_COLUMNS = "minmax(220px,1.6fr) minmax(160px,1fr) 110px 130px 140px 48px";
const COL_RULE = "border-l border-[#d8d8de]";

function TierQuantityInput({
  qty,
  disabled,
  onCommit,
}: {
  qty: number;
  disabled?: boolean;
  onCommit: (nextQty: number) => void;
}) {
  const [val, setVal] = useState(String(qty));

  useEffect(() => {
    setVal(String(qty));
  }, [qty]);

  const commit = (raw: string | number) => {
    const parsed = Math.floor(Number(raw));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error("Price break quantity must be greater than zero.");
      setVal(String(qty));
      return;
    }
    setVal(String(parsed));
    onCommit(parsed);
  };

  const handleStep = (direction: 1 | -1, isLarge: boolean) => {
    const step = isLarge ? 10 : 1;
    const current = Math.max(1, Math.floor(Number(val) || qty));
    const next = Math.max(1, current + direction * step);
    setVal(String(next));
    commit(next);
  };

  return (
    <input
      type="number"
      min={1}
      disabled={disabled}
      value={val}
      title="Use ↑/↓ or +/- to adjust quantity (Shift for ±10)"
      onChange={(e) => setVal(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          (e.target as HTMLInputElement).blur();
          return;
        }
        if (e.key === "ArrowUp" || e.key === "+" || e.key === "=" || e.key === "PageUp") {
          e.preventDefault();
          handleStep(1, e.shiftKey || e.key === "PageUp");
        } else if (e.key === "ArrowDown" || e.key === "-" || e.key === "_" || e.key === "PageDown") {
          e.preventDefault();
          handleStep(-1, e.shiftKey || e.key === "PageDown");
        }
      }}
      onBlur={(e) => commit(e.target.value)}
      className="h-9 w-full rounded-lg border border-gray-200 bg-white text-center text-[15px] font-semibold text-gray-900 focus:border-[#A00000] focus:bg-red-50 focus:outline-none disabled:cursor-not-allowed"
    />
  );
}

export const LEAD_TIME_OPTIONS = [
  "1-2 weeks",
  "3-4 weeks",
  "4-6 weeks",
  "6-8 weeks",
  "8-10 weeks",
  "10-12 weeks",
];

interface SuggestedVendor {
  id: number;
  name: string;
  matchedTags: string[];
}

interface Props {
  items: QuotationLineItem[];
  onItemsChange: (items: QuotationLineItem[], meta?: { silent?: boolean }) => void;
  additionalCosts: AdditionalCost[];
  onAdditionalCostsChange: (costs: AdditionalCost[]) => void;
  markupPct: number;
  onMarkupChange: (pct: number) => void;
  includeTax: boolean;
  onIncludeTaxChange: (v: boolean) => void;
  readOnly?: boolean;
  showMissingDocsAlert?: boolean;
  /** When provided (edit mode), Preview/Email buttons render in the card header. */
  onPreview?: () => void;
  onEmail?: () => void;
  /** DOM id for the section (scroll-spy step target). */
  sectionId?: string;
  /** Tour spotlight target (defaults to sectionId). */
  dataTutorial?: string;
  /** Section-level info box help text. */
  sectionHelp?: string;
  /** Per-field help text for line-item controls (search, qty, markup, etc.). */
  fieldHelps?: {
    searchItem?: string;
    itemSubtitle?: string;
    quantity?: string;
    subcontract?: string;
    cost?: string;
    globalSubcontractor?: string;
    markup?: string;
    additionalCosts?: string;
    includeTax?: string;
    lineQuantity?: string;
    linePrice?: string;
    lineMarkup?: string;
  };
  /** Current quotation status — controls whether manual doc/price are required on add. */
  quotationStatus?: string;
  /** Hide markup controls (e.g. sales orders). */
  hideMarkup?: boolean;
  /** Highlight + notify parent when a row is selected (sales order timelines). */
  /** @deprecated Prefer selectedLineIndex for duplicate catalog lines on sales orders. */
  selectedItemKey?: string | null;
  /** Row index for selection highlight (sales orders with duplicate lines). */
  selectedLineIndex?: number | null;
  onItemRowSelect?: (item: QuotationLineItem, lineIndex: number) => void;
  quotationType?: string;
  onQuotationTypeChange?: (type: string) => void;
  renderRowExtraActions?: (item: QuotationLineItem) => React.ReactNode;
  /** Shipping cost applied as extra charge in the totals block. */
  shippingCost?: number;
  onShippingCostChange?: (v: number) => void;
  /** When set, shipping UI stays open while rate is 0 (e.g. user clearing the input). */
  shippingEnabled?: boolean;
  onShippingEnabledChange?: (v: boolean) => void;
  /** Certification charge applied as extra charge in the totals block. */
  certificationCharge?: number;
  onCertificationChargeChange?: (v: number) => void;
  certificationTitle?: string;
  onCertificationTitleChange?: (v: string) => void;
  /** Discount — amount (GBP) or percent of markup-inclusive subtotal. */
  discountEnabled?: boolean;
  onDiscountEnabledChange?: (v: boolean) => void;
  discountType?: "amount" | "percent";
  onDiscountTypeChange?: (v: "amount" | "percent") => void;
  discountValue?: number;
  onDiscountValueChange?: (v: number) => void;
  discountAmount?: number;
  /** Override the section title (default: "Quotation Items"). E.g. "Sales Order Items" */
  sectionTitle?: string;
  /** Override the "Final Quotation" label in the totals bar. E.g. "Final Amount" */
  finalAmountLabel?: string;
  /** Disable adding items but keep other edit features. */
  disableAddItems?: boolean;
  /**
   * Sales Order mode: line keys (usually String(sales_order_item.id)) that have jobs.
   * Locks quantity, price, markup, and delete for those lines.
   */
  lockedItemKeys?: ReadonlySet<string> | string[];
  /**
   * Sales Order mode: line keys whose job is completed.
   * Those rows get a light green tint only while at least one line is still open.
   */
  completedItemKeys?: ReadonlySet<string> | string[];
  /** Sales Order mode: remove per-row Edit button; click fields to edit in place. */
  inlineEditMode?: boolean;
  /** Called after an inline field commit so the parent can autosave. */
  onInlineFieldCommit?: (
    item: QuotationLineItem,
    field: "quantity" | "price" | "markup_pct" | "lead_time",
    lineIndex?: number
  ) => void;
  /** Highlight specific fields after selecting an edit-history entry. */
  historyHighlight?: { itemKeys: ReadonlySet<string> | string[]; fields: string[] } | null;
  /** Sales order lines with rejected contract review — dimmed and excluded from totals display. */
  contractReviewRejectedItemKeys?: ReadonlySet<string> | string[];
  /**
   * Set after a file is added to a line from Documents & Files.
   * Opens the same “apply to other items” prompt as Attach Doc.
   */
  lineDocumentShareRequest?: {
    token: number;
    sourceKey: string;
    files: LineDocumentFile[];
  } | null;
  /** Quantity price breaks. Quotations only — sales orders leave this off. */
  enablePriceBreaks?: boolean;
  /** Line lead time column + add-row field. Quotations only — sales orders leave this off. */
  showLeadTime?: boolean;
  /** SO production columns (produced / remaining to build). */
  showProductionQty?: boolean;
  getLineProductionStats?: (
    salesOrderItemId: number | null | undefined
  ) => { produced: number; remaining: number } | null;
  /**
   * When true, item-cost calls use Round/Hollow/Billet formula pricing on pieces.
   * Quotations only — Sales Order leaves this unset/false.
   */
  useMaterialFormulaPricing?: boolean;
  /** When true, only Assembly Component items can be searched or added (Blank SO) */
  forBlankSo?: boolean;
  /** Sales order: show linked job id as a tag after the line title. */
  getLineJobTag?: (lineKey: string) => { label: string; jobId: number } | null;
  /** Sales order: collapsible section (items expanded by default on SO form). */
  sectionCollapsible?: boolean;
  sectionDefaultCollapsed?: boolean;
  sectionCollapsedSubtitle?: React.ReactNode;
  /** Hide the red "Pricing Canvas" subtitle (sales orders). */
  hidePricingCanvasSubtitle?: boolean;
  /** Hide the paragraph under Calculator / Manual / Sub-Contract toggles. */
  hideAddModeHelperText?: boolean;
  addItemModeHelp?: string;
  /** ISO code for inline amount prefixes (default GBP → £). */
  currencyCode?: string;
  shippingCostMode?: import("../../lib/shippingCostMode").ShippingCostMode;
  certificationCostMode?: import("../../lib/certificationCostMode").CertificationCostMode;
}

export const QuotationItemsCanvas: React.FC<Props> = ({
  items,
  onItemsChange,
  additionalCosts,
  onAdditionalCostsChange,
  markupPct,
  onMarkupChange: _onMarkupChange,
  includeTax,
  onIncludeTaxChange,
  readOnly = false,
  showMissingDocsAlert = false,
  onPreview,
  onEmail,
  sectionId,
  dataTutorial,
  sectionHelp,
  fieldHelps,
  quotationStatus = "Draft",
  hideMarkup = false,
  selectedItemKey = null,
  selectedLineIndex = null,
  onItemRowSelect,
  quotationType = "calculator",
  onQuotationTypeChange,
  renderRowExtraActions,
  shippingCost = 0,
  onShippingCostChange,
  shippingEnabled = false,
  onShippingEnabledChange,
  certificationCharge = 0,
  onCertificationChargeChange,
  certificationTitle = "",
  onCertificationTitleChange,
  discountEnabled = false,
  onDiscountEnabledChange,
  discountType = "amount",
  onDiscountTypeChange,
  discountValue = 0,
  onDiscountValueChange,
  discountAmount = 0,
  sectionTitle = "Quotation Items",
  finalAmountLabel = "Final Quotation",
  disableAddItems = false,
  lockedItemKeys,
  completedItemKeys,
  inlineEditMode = false,
  onInlineFieldCommit,
  historyHighlight = null,
  contractReviewRejectedItemKeys,
  lineDocumentShareRequest = null,
  useMaterialFormulaPricing = false,
  enablePriceBreaks = false,
  showLeadTime = true,
  showProductionQty = false,
  getLineProductionStats,
  forBlankSo = false,
  getLineJobTag,
  sectionCollapsible = false,
  sectionDefaultCollapsed = false,
  sectionCollapsedSubtitle,
  hidePricingCanvasSubtitle = false,
  hideAddModeHelperText = false,
  addItemModeHelp,
  currencyCode = "GBP",
  shippingCostMode = "per_shipment",
  certificationCostMode = "per_item",
}) => {
  const moneySym = getCurrencySymbol(currencyCode);
  const itemCostOptions = (line?: {
    free_issue?: boolean | null;
    free_issue_components?: string | null;
  }) => ({
    ...(line ? freeIssueCostOptionsForLine(line) : {}),
    ...(useMaterialFormulaPricing ? { useMaterialFormulaPricing: true as const } : {}),
  });

  const calculatorSyncOpts = useMaterialFormulaPricing
    ? { materialFormulaPricing: true as const }
    : undefined;
  const syncCalc = (item: QuotationLineItem) =>
    syncCalculatorLineTotals(item, calculatorSyncOpts);

  const lineColumns = showProductionQty
    ? LINE_COLUMNS_SO_PRODUCTION
    : showLeadTime
      ? LINE_COLUMNS
      : LINE_COLUMNS_NO_LEAD;
  const lockedKeySet = useMemo(() => {
    if (!lockedItemKeys) return new Set<string>();
    return new Set(Array.from(lockedItemKeys, (key) => String(key)));
  }, [lockedItemKeys]);

  const completedKeySet = useMemo(() => {
    if (!completedItemKeys) return null;
    return new Set(Array.from(completedItemKeys, (key) => String(key)));
  }, [completedItemKeys]);

  /** Tint completed jobs only while another line is still open. */
  const highlightCompletedJobs = useMemo(() => {
    if (!completedKeySet || items.length === 0) return false;
    return items.some((it) => !completedKeySet.has(String(it.key)));
  }, [completedKeySet, items]);

  /** Tint won quotation lines only while the quotation is still partially won. */
  const highlightPartialWonLines = useMemo(() => {
    const statusLower = String(quotationStatus || "").toLowerCase();
    if (statusLower !== "partially won") return false;
    return items.some((it) => it.isWon === false);
  }, [quotationStatus, items]);

  const contractRejectedKeySet = useMemo(() => {
    if (!contractReviewRejectedItemKeys) return new Set<string>();
    return new Set(Array.from(contractReviewRejectedItemKeys, (key) => String(key)));
  }, [contractReviewRejectedItemKeys]);

  const isLineContractRejected = (item: QuotationLineItem) =>
    contractRejectedKeySet.has(String(item.key));

  const highlightKeySet = useMemo(() => {
    if (!historyHighlight?.itemKeys) return new Set<string>();
    return new Set(Array.from(historyHighlight.itemKeys, (key) => String(key)));
  }, [historyHighlight]);

  const highlightFields = useMemo(
    () => new Set((historyHighlight?.fields || []).map((f) => String(f).toLowerCase())),
    [historyHighlight]
  );

  const isLineLocked = (item: QuotationLineItem) => lockedKeySet.has(String(item.key));

  const isFieldHighlighted = (item: QuotationLineItem, field: string) => {
    const matchesLine =
      highlightKeySet.has(String(item.key)) ||
      (item.quotationItemId != null && highlightKeySet.has(String(item.quotationItemId)));
    return matchesLine && (highlightFields.size === 0 || highlightFields.has(field.toLowerCase()));
  };

  const highlightCellClass = (item: QuotationLineItem, field: string) =>
    isFieldHighlighted(item, field)
      ? "ring-2 ring-amber-400 bg-amber-50/80 shadow-[inset_0_0_0_1px_rgba(251,191,36,0.5)]"
      : "";

  const [inlineEdit, setInlineEdit] = useState<{
    key: string;
    field: "quantity" | "price" | "markup_pct" | "lead_time";
  } | null>(null);
  const inlineSnapshotRef = useRef<Partial<QuotationLineItem> | null>(null);
  const skipInlineCommitRef = useRef(false);
  const inlineOpenedAtRef = useRef(0);
  const [inlineSavingKey, setInlineSavingKey] = useState<string | null>(null);
  // Add-form radio only — does not rewrite tags on existing lines.
  const [addMode, setAddMode] = useState<QuotationItemPricingMode>(
    (quotationType as QuotationItemPricingMode) || "calculator"
  );
  const isManualMode = addMode === "manual";
  const isSubconMode = addMode === "subcon";
  const isCalculatorMode = addMode === "calculator";
  const requiresManualCompleteness = quotationStatus.toLowerCase() !== "draft";

  const setAddModeAndNotify = (mode: QuotationItemPricingMode) => {
    setAddMode(mode);
    if (mode === "manual") {
      setSelectedItem(null);
      setShowSuggestions(false);
      setSuggestions([]);
    }
    onQuotationTypeChange?.(mode);
  };
  // ----- add-item row state -----
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<CatalogItem[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null);
  const [manualNameExists, setManualNameExists] = useState<{ id: number; itemName: string } | null>(null);
  const [specification, setSpecification] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [lineDocument, setLineDocument] = useState<string | null>(null);
  const [lineDocumentName, setLineDocumentName] = useState<string | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [suggestedVendors, setSuggestedVendors] = useState<SuggestedVendor[]>([]);
  const [suggestedBomNames, setSuggestedBomNames] = useState<string[]>([]);
  const [suggestedVendorsLoading, setSuggestedVendorsLoading] = useState(false);
  const [selectedVendorId, setSelectedVendorId] = useState<number | null>(null);
  const [allVendors, setAllVendors] = useState<{ id: number; name: string }[]>([]);
  const [manualCost, setManualCost] = useState(0);
  const [lineMarkupPct, setLineMarkupPct] = useState(0);
  const [lineLeadTime, setLineLeadTime] = useState("");
  const [adding, setAdding] = useState(false);
  const [editingItemKey, setEditingItemKey] = useState<string | null>(null);
  const [freeIssue, setFreeIssue] = useState(false);
  const [freeIssueEta, setFreeIssueEta] = useState("");
  const [bomComponents, setBomComponents] = useState<any[]>([]);
  const [selectedFreeIssueComponents, setSelectedFreeIssueComponents] = useState<number[]>([]);
  const [docSharePrompt, setDocSharePrompt] = useState<{ sourceKey: string; files: LineDocumentFile[] } | null>(null);
  const [docSharePicking, setDocSharePicking] = useState<{ sourceKey: string; files: LineDocumentFile[] } | null>(null);
  const [docShareSelected, setDocShareSelected] = useState<Set<string>>(new Set());
  const [collapsedPriceBreaks, setCollapsedPriceBreaks] = useState<Set<string>>(new Set());
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const lineFileInputRef = useRef<HTMLInputElement>(null);

  // ----- inline edit row state -----
  const [editingKey, setEditingKey] = useState<string | null>(null);

  // ----- modals -----
  const [showCostModal, setShowCostModal] = useState(false);
  const [costName, setCostName] = useState("");
  const [costAmount, setCostAmount] = useState("");
  const [showCustomItem, setShowCustomItem] = useState(false);
  const [customTitle, setCustomTitle] = useState("");
  const [customSpec, setCustomSpec] = useState("");
  const [customQty, setCustomQty] = useState(1);
  const [customPrice, setCustomPrice] = useState("");
  const [previewItemId, setPreviewItemId] = useState<number | null>(null);
  const [previewLineItem, setPreviewLineItem] = useState<QuotationLineItem | null>(null);

  const itemsForTotals = useMemo(
    () => items.filter((it) => !isLineContractRejected(it)),
    [items, contractRejectedKeySet]
  );

  const fin = computeQuotationFinancials(itemsForTotals, additionalCosts, markupPct, includeTax, {
    shippingCost,
    shippingCostMode,
    certificationCharge,
    certificationCostMode,
    discountAmount,
  });

  const shippingActive =
    onShippingEnabledChange != null ? Boolean(shippingEnabled) : shippingCost > 0;

  const lineMarkupDisplayByKey = useMemo(() => {
    if (hideMarkup) return new Map<string, LineMarkupDisplay>();
    const entries = itemsForTotals.map((item) => ({
      key: item.key,
      price: Number(item.price) || 0,
      quantity: Number(item.quantity) || 0,
      rawSubtotal: resolveLineRawTotal(item),
      markup_pct: item.markup_pct,
    }));
    return buildLineMarkupDisplayByKey(entries, fin.subtotalWithMarkup, {
      shouldSkipIndex: (index) => itemsForTotals[index]?.item_subtitle === "__ADDITIONAL_COST__",
    });
  }, [itemsForTotals, fin.subtotalWithMarkup, hideMarkup]);

  const getLineMarkupPct = (item: QuotationLineItem): number => {
    const explicit = Number(item.markup_pct);
    if (Number.isFinite(explicit) && explicit > 0) return explicit;
    return Number(markupPct) || 0;
  };

  const getLineRawTotal = (item: QuotationLineItem): number => resolveLineRawTotal(item);

  const recostCalculatorLine = async (
    key: string,
    quantityOverride?: number
  ): Promise<Partial<QuotationLineItem> | null> => {
    const line = items.find((i) => i.key === key);
    if (!line?.itemId || inferPricingMode(line) !== "calculator") return null;
    const qty = Math.max(1, Number(quantityOverride ?? line.quantity) || 1);
    try {
      const cost = await quotationService.getItemCost(line.itemId, qty, itemCostOptions(line));
      const manual = Number(line.manualCostPerUnit) || 0;
      const priced = lineFieldsFromItemCost(cost, qty, manual);
      const patched = syncCalc({
        ...line,
        quantity: qty,
        ...priced,
        hasBom: cost.hasBom,
        hasRouting: cost.hasRouting,
        bomComponents: cost.bomComponents,
        routingOperations: cost.routingOperations,
      });
      const patch: Partial<QuotationLineItem> = {
        quantity: patched.quantity,
        price: patched.price,
        total: patched.total,
        setupCost: patched.setupCost,
        firstOffCost: patched.firstOffCost,
        unitRuntimeCost: patched.unitRuntimeCost,
        unitBomCost: patched.unitBomCost,
        manualCostPerUnit: patched.manualCostPerUnit,
        priceTiers: patched.priceTiers,
        hasBom: cost.hasBom,
        hasRouting: cost.hasRouting,
        bomComponents: cost.bomComponents,
        routingOperations: cost.routingOperations,
      };
      onItemsChange(items.map((i) => (i.key === key ? { ...i, ...patch } : i)));
      return patch;
    } catch {
      const synced = syncCalc({ ...line, quantity: qty });
      onItemsChange(items.map((i) => (i.key === key ? synced : i)));
      return {
        quantity: qty,
        price: synced.price,
        total: synced.total,
        setupCost: synced.setupCost,
        firstOffCost: synced.firstOffCost,
        unitRuntimeCost: synced.unitRuntimeCost,
        unitBomCost: synced.unitBomCost,
        manualCostPerUnit: synced.manualCostPerUnit,
      };
    }
  };

  const updateItem = (
    key: string,
    updates: Partial<QuotationLineItem>,
    lineIndex?: number
  ) => {
    const updated = items.map((item, idx) => {
      const isTarget =
        lineIndex != null && lineIndex >= 0 ? idx === lineIndex : item.key === key;
      if (!isTarget) return item;
      let newItem = { ...item, ...updates };

      if (updates.quantity !== undefined || updates.price !== undefined) {
        // Always resync total (and calculator avg unit) when qty or unit price changes.
        // Previously calculator lines without a cost breakdown kept a frozen `total`.
        newItem = syncCalc(newItem);
      } else if (
        updates.setupCost !== undefined ||
        updates.firstOffCost !== undefined ||
        updates.unitRuntimeCost !== undefined ||
        updates.unitBomCost !== undefined ||
        updates.manualCostPerUnit !== undefined
      ) {
        newItem = refreshPriceTierUnitPrices(syncCalc(newItem));
      }
      return newItem;
    });
    onItemsChange(updated);
  };

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (shouldSkipClickOutsideForNativeDatePicker(e)) return;
      const target = e.target as HTMLElement;
      if (!target.closest(".editable-item-row") && !target.closest(".modal-container")) {
        setEditingKey(null);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    import("../../api/vendorService")
      .then(({ vendorService }) =>
        vendorService.getAllVendors().then((res) => {
          if (res.ok) {
            setAllVendors(
              (res.vendors as { id: number; vendorName?: string; name?: string }[]).map((v) => ({
                id: v.id,
                name: v.vendorName || v.name || `Vendor #${v.id}`,
              }))
            );
          }
        })
      )
      .catch(() => { });
  }, []);

  useEffect(() => {
    // Opening a line for edit switches addMode — don't wipe the values we just populated.
    if (editingItemKey) return;
    setLineDocument(null);
    setLineDocumentName(null);
    setSelectedVendorId(null);
    setManualCost(0);
    setSuggestedVendors([]);
  }, [addMode, editingItemKey]);

  const itemsRef = useRef(items);
  itemsRef.current = items;
  const bomMetaRetryRef = useRef(0);
  const [bomMetaRetryTick, setBomMetaRetryTick] = useState(0);

  // Merge one field group onto the latest lines. Parallel loaders must not
  // replace the row with the snapshot from when their request started.
  const patchLinesSilent = (updates: Map<string, Partial<QuotationLineItem>>) => {
    if (updates.size === 0) return;
    const next = itemsRef.current.map((line) => {
      const patch = updates.get(String(line.key));
      return patch ? { ...line, ...patch } : line;
    });
    itemsRef.current = next;
    onItemsChange(next, { silent: true });
  };

  // Lock inferred mode onto lines that predate pricingMode so tab switches never re-tag them.
  useEffect(() => {
    if (!items.some((i) => !i.pricingMode)) return;
    onItemsChange(
      items.map((i) => (i.pricingMode ? i : { ...i, pricingMode: inferPricingMode(i) })),
      { silent: true }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.map((i) => `${i.key}:${i.pricingMode || ""}`).join("|")]);

  // Keep BOM/Routing tags populated for manufactured lines (calculator + manual).
  useEffect(() => {
    const needsMeta = items.filter(
      (i) =>
        i.itemId &&
        inferPricingMode(i) !== "subcon" &&
        (i.hasBom === undefined ||
          i.bomComponents === undefined ||
          (inferPricingMode(i) === "calculator" && !lineHasCalculatorBreakdown(i)))
    );
    if (needsMeta.length === 0) return;

    let cancelled = false;
    (async () => {
      const updates = new Map<string, Partial<QuotationLineItem>>();
      let failed = false;
      await Promise.all(
        needsMeta.map(async (li) => {
          try {
            const cost = await quotationService.getItemCost(
              li.itemId!,
              li.quantity,
              itemCostOptions(li)
            );
            let bomComponents = Array.isArray(cost.bomComponents) ? cost.bomComponents : [];
            // Cost can come back empty while the item BOM tab still has rows.
            if (bomComponents.length === 0) {
              const rows = await bomService.getBom(li.itemId!);
              if (Array.isArray(rows) && rows.length > 0) bomComponents = rows;
            }
            bomComponents = bomComponents.map((row: unknown) => ({
              ...(row as object),
              name: bomComponentDisplayName(row),
            }));
            const isCalculator = inferPricingMode(li) === "calculator";
            const breakdownPatch = isCalculator
              ? {
                  setupCost: roundMoney(Number(cost.setupCost) || 0),
                  firstOffCost: roundMoney(Number(cost.firstOffCost) || 0),
                  unitRuntimeCost: roundMoney(Number(cost.unitRuntimeCost) || 0),
                  unitBomCost: Number(cost.unitBomCost) || 0,
                }
              : null;
            const priced =
              isCalculator && !useMaterialFormulaPricing
                ? lineFieldsFromItemCost(cost, li.quantity, Number(li.manualCostPerUnit) || 0)
                : null;
            const linePatch = {
              hasBom: Boolean(cost.hasBom) || bomComponents.length > 0,
              hasRouting: cost.hasRouting,
              bomComponents,
              routingOperations: cost.routingOperations,
              ...(breakdownPatch || {}),
              ...(priced || {}),
            };
            const synced =
              isCalculator && !useMaterialFormulaPricing
                ? syncCalc({ ...li, ...linePatch } as QuotationLineItem)
                : linePatch;
            updates.set(String(li.key), synced);
          } catch {
            try {
              const rows = await bomService.getBom(li.itemId!);
              if (Array.isArray(rows) && rows.length > 0) {
                updates.set(String(li.key), {
                  hasBom: true,
                  bomComponents: rows.map((row: unknown) => ({
                    ...(row as object),
                    name: bomComponentDisplayName(row),
                  })),
                });
                return;
              }
            } catch {
              // Item BOM is still unavailable; leave the line unset and retry.
            }
            failed = true;
          }
        })
      );
      if (cancelled) return;
      if (updates.size > 0) {
        logQuotationLoad("canvas:bom-meta-patch", {
          patches: [...updates.entries()].map(([key, patch]) => ({
            key,
            price: patch.price,
            total: patch.total,
            setupCost: patch.setupCost,
          })),
        });
      }
      patchLinesSilent(updates);
      if (failed && bomMetaRetryRef.current < 2) {
        bomMetaRetryRef.current += 1;
        window.setTimeout(() => {
          if (!cancelled) setBomMetaRetryTick((n) => n + 1);
        }, 500);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    bomMetaRetryTick,
    items
      .map(
        (i) =>
          `${i.key}:${i.itemId}:${i.quantity}:${inferPricingMode(i)}:${i.hasBom ?? ""}:${i.bomComponents?.length ?? "u"}`
      )
      .join("|"),
  ]);

  // Restore row thumbnails from catalog when itemImage was not persisted on the line.
  useEffect(() => {
    const needsImage = items.filter(
      (i) => i.itemId && !resolveQuotationLineThumbnailPath(i)
    );
    if (needsImage.length === 0) return;

    let cancelled = false;
    (async () => {
      const updates = await Promise.all(
        needsImage.map(async (li) => {
          try {
            const catalog = await itemService.getById(li.itemId!);
            const path = resolveCatalogImageStoragePath(catalog);
            if (!path) return null;
            return { key: li.key, itemImage: path, previewCatalog: previewCatalogFromItem(catalog) };
          } catch {
            return null;
          }
        })
      );
      if (cancelled) return;
      const updatesByKey = new Map<string, Partial<QuotationLineItem>>();
      updates.filter(Boolean).forEach((u) => {
        updatesByKey.set(String(u!.key), {
          itemImage: u!.itemImage,
          previewCatalog: u!.previewCatalog,
        });
      });
      patchLinesSilent(updatesByKey);
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.map((i) => `${i.key}:${i.itemId}:${i.itemImage || ""}`).join("|")]);

  // Keep available_stock and quantityOnHand populated for items on canvas
  useEffect(() => {
    const needsStock = items.filter((i) => i.itemId && i.available_stock === undefined);
    if (needsStock.length === 0) return;

    let cancelled = false;
    (async () => {
      const updates = await Promise.all(
        needsStock.map(async (li) => {
          try {
            const res = await api.get(`/api/inventory/check-availability?itemId=${li.itemId}&quantity=${li.quantity}`);
            if (res.data?.ok) {
              return {
                key: li.key,
                available_stock: Number(res.data.quantityAvailable || 0),
                quantityOnHand: Number(res.data.quantityOnHand || 0),
              };
            }
          } catch {
            // ignore
          }
          return { key: li.key, available_stock: 0, quantityOnHand: 0 };
        })
      );
      if (cancelled) return;
      const updatesByKey = new Map<string, Partial<QuotationLineItem>>();
      updates.forEach((u) => updatesByKey.set(String(u.key), u));
      patchLinesSilent(updatesByKey);
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.map((i) => `${i.key}:${i.itemId || ""}:${i.quantity}:${i.available_stock}:${i.quantityOnHand ?? ""}`).join("|")]);

  // Debounced item search.
  useEffect(() => {
    if (!query.trim() || selectedItem) {
      setSuggestions([]);
      setSearchLoading(false);
      return;
    }
    setSearchLoading(true);
    const t = setTimeout(async () => {
      try {
        const results = await quotationService.searchItems(query.trim(), true, Boolean(forBlankSo));
        const sorted = sortBySearchRelevance(results, query.trim(), (it) => [
          { text: it.itemName || it.itemTitle, weight: 1.0 },
          { text: it.itemId, weight: 0.9 },
          { text: it.itemSubtitle, weight: 0.8 },
          { text: (it as any).description, weight: 0.5 },
        ]);
        setSuggestions(sorted);
        setShowSuggestions(true);
      } catch {
        setSuggestions([]);
      } finally {
        setSearchLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [query, selectedItem, isManualMode, forBlankSo]);

  const showSuggestionPanel = showSuggestions && query.trim().length > 0 && !selectedItem;

  const pickSuggestion = (item: CatalogItem) => {
    if (forBlankSo && item.inventory_category && item.inventory_category !== "Assemblies Component") {
      toast.error("Only Assembly Components can be added to a Blank Sales Order.");
      return;
    }
    setSelectedItem(item);
    setQuery(item.itemName || item.itemTitle || "");
    setSpecification(catalogItemDescriptionLine(item));
    // Manual/subcon: user-entered price. Calculator: BOM + routing only — do not copy catalog perUnitPrice.
    if (isManualMode || isSubconMode) {
      setManualCost(Number(item.default_unit_price ?? item.perUnitPrice ?? 0));
    } else {
      setManualCost(0);
    }

    // Supporting doc is per-line upload only. Catalog PDFs/images are cover preview — not copied here.
    if (!editingItemKey) {
      setLineDocument(null);
      setLineDocumentName(null);
    }

    setShowSuggestions(false);
  };

  const resetAddRow = () => {
    setQuery("");
    setSelectedItem(null);
    setSpecification("");
    setQuantity(1);
    setManualCost(0);
    setLineDocument(null);
    setLineDocumentName(null);
    setSuggestedVendors([]);
    setSelectedVendorId(null);
    setEditingItemKey(null);
    setFreeIssue(false);
    setFreeIssueEta("");
    setBomComponents([]);
    setSelectedFreeIssueComponents([]);
    setLineMarkupPct(0);
    setLineLeadTime("");
  };

  const uploadLineDocument = async (fileList: FileList | File[]) => {
    const file = Array.from(fileList)[0];
    if (!file) return;
    const editingLine = editingItemKey
      ? items.find((line) => String(line.key) === String(editingItemKey))
      : null;
    const existingDocs = [
      ...parseLineDocuments(editingLine?.documents),
      ...(lineDocumentName || lineDocument
        ? [{ name: lineDocumentName || "", path: lineDocument || "" }]
        : []),
    ];
    if (documentAlreadyAttached(existingDocs, file.name)) {
      toast.error("The same file already exists.");
      return;
    }
    setUploadingDoc(true);
    try {
      const form = new FormData();
      form.append("entityType", "Quotation");
      form.append("file", file);
      const res = await api.post("/api/uploads", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const path = res.data?.filePath || res.data?.path;
      if (!path) throw new Error("Upload failed");
      setLineDocument(path);
      setLineDocumentName(file.name);
      if (editingItemKey) {
        updateItem(editingItemKey, { subcontract_document: path });
      }
      toast.success("Document attached.");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Upload failed.");
    } finally {
      setUploadingDoc(false);
    }
  };

  /** Attach a supporting doc directly on a listed line (Draft-friendly, no form round-trip). */
  const uploadAttachmentForItem = async (item: QuotationLineItem, file: File) => {
    if (documentAlreadyAttached(parseLineDocuments(item.documents), file.name)) {
      toast.error("The same file already exists.");
      return;
    }
    setUploadingDoc(true);
    try {
      const form = new FormData();
      form.append("entityType", "Quotation");
      form.append("file", file);
      const res = await api.post("/api/uploads", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const path = res.data?.filePath || res.data?.path;
      if (!path) throw new Error("Upload failed");
      const attached = applyLineDocumentFiles(item, [
        ...parseLineDocuments(item.documents),
        { name: file.name, path },
      ]);
      updateItem(item.key, {
        documents: attached.documents,
      });
      if (editingItemKey === item.key) {
        setLineDocument(path);
        setLineDocumentName(file.name);
      }
      toast.success(`Document attached to ${item.item_title || "item"}.`);
      offerDocumentShare(String(item.key), [{ name: file.name, path }]);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Upload failed.");
    } finally {
      setUploadingDoc(false);
    }
  };

  const isLineEligibleForDocShare = (line: QuotationLineItem, sourceKey: string) => {
    if (String(line.key) === String(sourceKey)) return false;
    if (isLineContractRejected(line)) return false;
    if (
      completedKeySet &&
      (completedKeySet.has(String(line.key)) ||
        (line.quotationItemId != null && completedKeySet.has(String(line.quotationItemId))))
    ) {
      return false;
    }
    const soId = salesOrderLineId(line);
    if (soId != null && completedKeySet?.has(String(soId))) {
      return false;
    }

    const statusLower = String(quotationStatus || "").toLowerCase();
    const isPartiallyWon = statusLower === "partially won";
    const quotationFullyWon = statusLower === "won";
    const lineAcceptedOnSo = quotationFullyWon
      ? line.isWon !== false
      : isPartiallyWon && line.isWon === true;
    if (lineAcceptedOnSo) return false;

    if (getLineProductionStats && soId != null) {
      const stats = getLineProductionStats(soId);
      if (stats && stats.remaining === 0 && stats.produced > 0) {
        return false;
      }
    }

    return true;
  };

  const offerDocumentShare = (sourceKey: string, files: LineDocumentFile[]) => {
    if (!files.length || readOnly) return;
    const hasEligibleOthers = items.some((line) => isLineEligibleForDocShare(line, sourceKey));
    if (!hasEligibleOthers) return;
    setDocSharePicking(null);
    setDocShareSelected(new Set());
    setDocSharePrompt({ sourceKey: String(sourceKey), files });
  };

  const clearDocumentShare = () => {
    setDocSharePrompt(null);
    setDocSharePicking(null);
    setDocShareSelected(new Set());
  };

  const applySharedDocuments = () => {
    if (!docSharePicking || docShareSelected.size === 0) return;
    const selected = docShareSelected;
    const files = docSharePicking.files;
    let skippedDuplicate = false;
    let attachedLines = 0;
    onItemsChange(
      items.map((line) => {
        if (!selected.has(String(line.key))) return line;
        if (!isLineEligibleForDocShare(line, docSharePicking.sourceKey)) return line;
        const existing = parseLineDocuments(line.documents);
        const fresh = files.filter((file) => !documentAlreadyAttached(existing, file.name || file.path));
        if (fresh.length < files.length) skippedDuplicate = true;
        if (!fresh.length) return line;
        attachedLines += 1;
        return applyLineDocumentFiles(line, [...existing, ...fresh]);
      })
    );
    clearDocumentShare();
    if (skippedDuplicate) {
      toast.error("The same file already exists.");
    }
    if (attachedLines > 0) {
      toast.success(
        attachedLines === 1
          ? "Document attached to 1 additional item."
          : `Document attached to ${attachedLines} additional items.`
      );
    }
  };

  useEffect(() => {
    if (!lineDocumentShareRequest?.files?.length) return;
    offerDocumentShare(lineDocumentShareRequest.sourceKey, lineDocumentShareRequest.files);
    // Offer once per documents-panel upload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineDocumentShareRequest?.token]);

  useEffect(() => {
    if (!isSubconMode || !selectedItem?.id) {
      setSuggestedVendors([]);
      setSuggestedBomNames([]);
      setSuggestedVendorsLoading(false);
      return;
    }
    let cancelled = false;
    setSuggestedVendorsLoading(true);
    import("../../api/tagService")
      .then(({ tagService }) => tagService.getSuggestedVendors(selectedItem.id))
      .then((result) => {
        if (cancelled) return;
        setSuggestedBomNames(result.components);
        setSuggestedVendors(
          result.vendors.map((v) => ({
            id: v.id,
            name: v.name,
            matchedTags: v.matchedTags || v.matched_tags || [],
          }))
        );
      })
      .catch(() => {
        if (!cancelled) {
          setSuggestedVendors([]);
          setSuggestedBomNames([]);
        }
      })
      .finally(() => {
        if (!cancelled) setSuggestedVendorsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isSubconMode, selectedItem?.id]);

  useEffect(() => {
    if (!isManualMode || !query.trim() || selectedItem?.id) {
      setManualNameExists(null);
      return;
    }
    const name = query.trim();
    let cancelled = false;
    const timer = setTimeout(() => {
      itemService
        .checkNameExists(name)
        .then((res) => {
          if (cancelled) return;
          if (res.exists && res.item) {
            setManualNameExists({ id: res.item.id, itemName: res.item.itemName });
          } else {
            setManualNameExists(null);
          }
        })
        .catch(() => {
          if (!cancelled) setManualNameExists(null);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isManualMode, query, selectedItem?.id]);

  /** Exact catalog name match (e.g. Draft temp item) — ensure it appears in the dropdown even if search lags. */
  useEffect(() => {
    if (!isManualMode || !manualNameExists?.id || selectedItem?.id) return;
    let cancelled = false;
    itemService
      .getById(manualNameExists.id)
      .then((item) => {
        if (cancelled || !item?.id) return;
        const row: CatalogItem = {
          id: item.id,
          itemId: item.itemId,
          itemName: item.itemName,
          itemTitle: item.itemName || item.itemTitle,
          itemSubtitle: item.itemSubtitle,
          itemImage: item.itemImage,
          attachments: item.attachments as CatalogItem["attachments"],
          perUnitPrice: item.perUnitPrice,
          default_unit_price: item.default_unit_price ?? item.perUnitPrice,
          item_type: item.item_type ?? undefined,
          unit_of_measure: item.unit_of_measure,
        };
        setSuggestions((prev) => {
          if (prev.some((s) => s.id === row.id)) return prev;
          return [row, ...prev];
        });
        setShowSuggestions(true);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isManualMode, manualNameExists?.id, selectedItem?.id]);

  const handleAdd = async () => {
    const title = isManualMode
      ? (selectedItem?.itemName || selectedItem?.itemTitle || query.trim())
      : selectedItem?.itemName || selectedItem?.itemTitle || query.trim();
    if (!title) {
      toast.error(isManualMode ? "Enter an item name." : "Search and select an item first.");
      return;
    }
    if (forBlankSo) {
      if (!selectedItem?.id) {
        toast.error("Please search and select an Assembly Component from the catalog.");
        return;
      }
      if (selectedItem.inventory_category && selectedItem.inventory_category !== "Assemblies Component") {
        toast.error("Only Assembly Components can be added to a Blank Sales Order.");
        return;
      }
    }
    if (isManualMode && manualNameExists && !selectedItem?.id) {
      toast.error(
        `"${manualNameExists.itemName}" is already in Items — select it from the search results to use its BOM and routing with your manual price.`
      );
      return;
    }
    const isDraft = quotationStatus.toLowerCase() === "draft";
    if (isManualMode && !quotationLineHasSupportingDocument({
      itemId: selectedItem?.id ?? null,
      subcontract_document: lineDocument,
      itemImage: resolveCatalogImageStoragePath(selectedItem) ?? selectedItem?.itemImage ?? null,
      previewCatalog: previewCatalogFromItem(selectedItem),
    })) {
      toast.error("File attachment is required for manual items. Please upload a supporting document.");
      return;
    }
    if (isManualMode && requiresManualCompleteness && !(Number(manualCost) > 0)) {
      toast.error("Please set a price greater than zero for this manual item.");
      return;
    }
    if (isSubconMode && !selectedVendorId && !isDraft) {
      toast.error("Select a vendor for sub-contract items.");
      return;
    }
    if (showLeadTime && !lineLeadTime.trim()) {
      toast.error("Select a lead time for this line item.");
      return;
    }
    const qty = isDraft
      ? (Number(quantity) >= 0 ? Number(quantity) : 0)
      : Math.max(1, Math.floor(quantity) || 1);

    if (isManualMode || isSubconMode) {
      const unit = Number(manualCost) || 0;
      const existingEdit = editingItemKey ? items.find((i) => i.key === editingItemKey) : undefined;
      const keptDocs = parseLineDocuments(existingEdit?.documents);
      const attached = isManualMode ? lineDocument : existingEdit?.subcontract_document;
      if (attached && !keptDocs.some((d) => d.path === attached)) {
        keptDocs.push({ name: attached.split("/").pop() || "Document", path: attached });
      }
      const line: QuotationLineItem = {
        key: editingItemKey || uid(),
        quotationItemId: existingEdit?.quotationItemId,
        notes: existingEdit?.notes ?? null,
        item_notes: existingEdit?.item_notes ?? existingEdit?.notes ?? null,
        documents: keptDocs,
        priceTiers: existingEdit?.priceTiers,
        item_title: title,
        item_subtitle: specification,
        itemId: isManualMode ? (selectedItem?.id ?? null) : (selectedItem?.id ?? null),
        quantity: qty,
        price: unit,
        total: unit * qty,
        is_subcontracted: isSubconMode,
        vendor_id: isSubconMode ? selectedVendorId : null,
        subcontract_document: isManualMode
          ? normalizeQuotationLineSubcontractDocument(lineDocument, previewCatalogFromItem(selectedItem))
          : null,
        pricingMode: addMode,
        itemImage: resolveCatalogImageStoragePath(selectedItem) ?? selectedItem?.itemImage ?? null,
        previewCatalog: previewCatalogFromItem(selectedItem),
        free_issue: freeIssue,
        free_issue_eta: freeIssue ? freeIssueEta || null : null,
        free_issue_components: freeIssue ? JSON.stringify(selectedFreeIssueComponents) : null,
        markup_pct: lineMarkupPct > 0 ? lineMarkupPct : null,
        lead_time: lineLeadTime.trim() || null,
        leadTime: lineLeadTime.trim() || null,
        temp_bom: null,
        isWon: String(quotationStatus || "").toLowerCase() === "partially won" ? false : true,
      };

      // Manual lines still manufacture in-house — keep BOM/Routing metadata visible.
      if (isManualMode && selectedItem?.id) {
        setAdding(true);
        try {
          const cost = await quotationService.getItemCost(
            selectedItem.id,
            qty,
            itemCostOptions()
          );
          line.hasBom = cost.hasBom;
          line.hasRouting = cost.hasRouting;
          line.bomComponents = cost.bomComponents;
          line.routingOperations = cost.routingOperations;
        } catch {
          // Cost metadata is optional for display; manual price still applies.
        } finally {
          setAdding(false);
        }
      }

      if (editingItemKey) {
        onItemsChange(items.map((i) => (i.key === editingItemKey ? line : i)));
      } else {
        onItemsChange([...items, line]);
      }
      resetAddRow();
      return;
    }

    if (!selectedItem) {
      toast.error("Select a catalog item for calculator pricing.");
      return;
    }

    if (editingItemKey) {
      const existing = items.find((i) => i.key === editingItemKey);
      if (existing && existing.pricingMode === "calculator" && existing.itemId === selectedItem.id) {
        setAdding(true);
        try {
          const cost = await quotationService.getItemCost(
            selectedItem.id,
            qty,
            itemCostOptions({
              free_issue: freeIssue,
              free_issue_components: freeIssue
                ? JSON.stringify(selectedFreeIssueComponents)
                : null,
            })
          );
          const priced = lineFieldsFromItemCost(cost, qty, Number(existing.manualCostPerUnit) || 0);
          const updatedLine: QuotationLineItem = {
            ...existing,
            item_title: title,
            item_subtitle: specification.trim() || catalogItemDescriptionLine(selectedItem),
            itemId: selectedItem.id,
            quantity: qty,
            ...priced,
            itemImage: resolveCatalogImageStoragePath(selectedItem) ?? selectedItem.itemImage ?? null,
            previewCatalog: previewCatalogFromItem(selectedItem),
            markup_pct: lineMarkupPct > 0 ? lineMarkupPct : null,
            lead_time: lineLeadTime.trim() || null,
            leadTime: lineLeadTime.trim() || null,
            temp_bom: null,
            hasBom: cost.hasBom,
            hasRouting: cost.hasRouting,
            bomComponents: cost.bomComponents,
            routingOperations: cost.routingOperations,
          };
          onItemsChange(items.map((i) => (i.key === editingItemKey ? updatedLine : i)));
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Cost calculation failed.");
        } finally {
          setAdding(false);
          resetAddRow();
        }
        return;
      }
    }

    setAdding(true);
    try {
      const cost = await quotationService.getItemCost(
        selectedItem.id,
        qty,
        itemCostOptions({
          free_issue: freeIssue,
          free_issue_components: freeIssue ? JSON.stringify(selectedFreeIssueComponents) : null,
        })
      );
      const basePrice = Number(manualCost) || 0;
      const priced = lineFieldsFromItemCost(cost, qty, basePrice);
      const editingExisting = editingItemKey ? items.find((i) => i.key === editingItemKey) : undefined;
      const line: QuotationLineItem = {
        key: editingItemKey || uid(),
        quotationItemId: editingExisting?.quotationItemId,
        notes: editingExisting?.notes ?? null,
        item_notes: editingExisting?.item_notes ?? editingExisting?.notes ?? null,
        documents: editingExisting?.documents,
        priceTiers: editingExisting?.priceTiers,
        item_title: title,
        item_subtitle: specification.trim() || catalogItemDescriptionLine(selectedItem),
        itemId: selectedItem.id,
        quantity: qty,
        ...priced,
        is_subcontracted: false,
        vendor_id: null,
        pricingMode: "calculator",
        hasBom: cost.hasBom,
        hasRouting: cost.hasRouting,
        bomComponents: cost.bomComponents,
        routingOperations: cost.routingOperations,
        itemImage: resolveCatalogImageStoragePath(selectedItem) ?? selectedItem.itemImage ?? null,
        previewCatalog: previewCatalogFromItem(selectedItem),
        free_issue: freeIssue,
        free_issue_eta: freeIssue ? freeIssueEta || null : null,
        free_issue_components: freeIssue ? JSON.stringify(selectedFreeIssueComponents) : null,
        markup_pct: lineMarkupPct > 0 ? lineMarkupPct : null,
        lead_time: lineLeadTime.trim() || null,
        leadTime: lineLeadTime.trim() || null,
        temp_bom: null,
        isWon: String(quotationStatus || "").toLowerCase() === "partially won" ? false : true,
      };
      if (editingItemKey) {
        onItemsChange(items.map((i) => {
          if (i.key !== editingItemKey) return i;
          return syncCalc(line);
        }));
      } else {
        onItemsChange([...items, syncCalc(line)]);
      }
      resetAddRow();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Cost calculation failed.");
    } finally {
      setAdding(false);
    }
  };

  const removeItem = (key: string) => onItemsChange(items.filter((i) => i.key !== key));

  const applyLinePricingMode = async (item: QuotationLineItem, nextMode: QuotationItemPricingMode) => {
    const current = inferPricingMode(item);
    if (current === nextMode) return;

    if (nextMode === "calculator" && !item.itemId) {
      toast.error("Link a catalog item before switching to Calculate pricing.");
      return;
    }

    let updated: QuotationLineItem = {
      ...item,
      pricingMode: nextMode,
      is_subcontracted: nextMode === "subcon",
      vendor_id: nextMode === "subcon" ? item.vendor_id ?? null : null,
    };

    if (nextMode === "calculator" && item.itemId) {
      try {
        const qty = Math.max(1, Number(item.quantity) || 1);
        const cost = await quotationService.getItemCost(item.itemId, qty, itemCostOptions(item));
        const priced = lineFieldsFromItemCost(cost, qty, Number(item.manualCostPerUnit) || 0);
        updated = {
          ...updated,
          ...priced,
          hasBom: cost.hasBom,
          hasRouting: cost.hasRouting,
          bomComponents: cost.bomComponents,
          routingOperations: cost.routingOperations,
        };
        updated = syncCalc(updated);
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Could not recalculate calculator pricing.");
        return;
      }
    } else if (nextMode === "manual") {
      const unit = resolveLineUnitPrice(item);
      const qty = Number(item.quantity) || 0;
      updated = {
        ...updated,
        price: unit,
        total: unit * qty,
        subcontract_document: item.subcontract_document ?? null,
      };
    } else if (nextMode === "subcon") {
      const unit = resolveLineUnitPrice(item);
      const qty = Number(item.quantity) || 0;
      updated = {
        ...updated,
        price: unit,
        total: unit * qty,
      };
    }

    onItemsChange(items.map((i) => (i.key === item.key ? updated : i)));
    onInlineFieldCommit?.(updated, "price", items.findIndex((i) => i.key === item.key));
  };

  const commitLineVendor = (item: QuotationLineItem, lineIndex: number, vendorId: number | null) => {
    const updated: QuotationLineItem = {
      ...item,
      vendor_id: vendorId,
      is_subcontracted: true,
      pricingMode: "subcon",
    };
    updateItem(item.key, updated, lineIndex);
    onInlineFieldCommit?.(updated, "price", lineIndex);
  };

  const addCustomItem = () => {
    if (!customTitle.trim()) {
      toast.error("Enter an item name.");
      return;
    }
    const isDraft = quotationStatus.toLowerCase() === "draft";
    const qty = isDraft
      ? (Number(customQty) >= 0 ? Number(customQty) : 0)
      : Math.max(1, Math.floor(customQty) || 1);
    const unit = Number(customPrice) || 0;
    onItemsChange([
      ...items,
      {
        key: uid(),
        item_title: customTitle.trim(),
        item_subtitle: customSpec.trim(),
        itemId: null,
        quantity: qty,
        price: unit,
        total: unit * qty,
        is_subcontracted: false,
        vendor_id: null,
        pricingMode: "manual",
      },
    ]);
    setShowCustomItem(false);
    setCustomTitle("");
    setCustomSpec("");
    setCustomQty(1);
    setCustomPrice("");
  };

  const addCost = () => {
    const amt = Number(costAmount) || 0;
    if (!costName.trim() || amt <= 0) {
      toast.error("Enter a cost name and amount.");
      return;
    }
    onAdditionalCostsChange([...additionalCosts, { name: costName.trim(), amount: amt }]);
    setShowCostModal(false);
    setCostName("");
    setCostAmount("");
  };

  const showItemFields = Boolean(
    isManualMode
      ? query.trim()
      : selectedItem && !Array.isArray(selectedItem) && query.trim()
  );

  return (
    <FormSection
      id={sectionId}
      dataTutorial={dataTutorial ?? sectionId}
      collapsible={sectionCollapsible}
      defaultCollapsed={sectionDefaultCollapsed}
      collapsedSubtitle={sectionCollapsedSubtitle}
      icon={<Users className="w-5 h-5 text-[#E11D48]" />}
      title={sectionTitle}
      subtitle={
        hidePricingCanvasSubtitle
          ? undefined
          : <span className="text-[#E11D48] font-semibold">Pricing Canvas</span>
      }
      sectionHelp={sectionHelp}
      bodyClassName=""
      delayClass="delay-200"
      headerActions={
        <>
          {onPreview && (
            <button
              type="button"
              onClick={onPreview}
              className="flex items-center gap-2 bg-white border border-gray-200 text-gray-700 px-4 py-2 rounded-lg text-sm font-bold hover:bg-gray-50 transition-colors"
            >
              <FileText className="w-4 h-4" /> Preview
            </button>
          )}
          {onEmail && (
            <button
              type="button"
              onClick={onEmail}
              className="flex items-center gap-2 bg-white border border-gray-200 text-gray-700 px-4 py-2 rounded-lg text-sm font-bold hover:bg-gray-50 transition-colors"
            >
              <Mail className="w-4 h-4" /> Email
            </button>
          )}
        </>
      }
    >
      {/* Add row — search shrinks so the Cost field can sit inline when subcontract is on */}
      {!readOnly && !disableAddItems && (
        <div
          className="px-6 pt-5 pb-6 flex flex-wrap items-end gap-4 border-b border-gray-100 mb-6"
          data-quotation-item-add-row
          data-q-keep-item-selection
          data-so-keep-item-selection
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey) return;
            const target = e.target as HTMLElement;
            if (target.tagName === "TEXTAREA") return;
            e.preventDefault();
            e.stopPropagation();
            void handleAdd();
          }}
        >
          {forBlankSo ? (
            <div className="w-full mb-2 p-2.5 rounded-xl bg-purple-50/70 border border-purple-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-purple-700 text-white uppercase tracking-wider">
                  Blank SO
                </span>
                <span className="text-xs text-purple-900 font-medium">
                  Assembly Components only &bull; Sub-assembly parts manufactured internally via BOM &amp; Routing
                </span>
              </div>
            </div>
          ) : (
            <div className="w-full mb-1" data-tutorial="q-field-quotation-type">
              <FormFieldLabel
                label="Add Item As"
                help={
                  addItemModeHelp ||
                  fieldHelps?.subcontract ||
                  "Choose how the next line is priced. Existing lines keep their own mode."
                }
              />
              <div className="inline-flex flex-wrap gap-2 p-1 bg-gray-100 rounded-full" role="radiogroup" aria-label="Add item pricing mode">
                {(
                  [
                    { id: "calculator", label: "Calculator" },
                    { id: "manual", label: "Manual" },
                    { id: "subcon", label: "Sub-Contract" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={addMode === opt.id}
                    onClick={() => setAddModeAndNotify(opt.id)}
                    className={`px-4 py-2 rounded-full text-xs font-bold transition-colors ${addMode === opt.id
                      ? "bg-white text-[#A00000] shadow-sm"
                      : "text-gray-600 hover:text-gray-900"
                      }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {!hideAddModeHelperText ? (
                <p className="text-[11px] text-gray-500 mt-2 mb-0">
                  {isCalculatorMode && "Select catalog items — cost is calculated from BOM + Routing (read-only)."}
                  {isManualMode &&
                    (requiresManualCompleteness
                      ? "Search or type an item name. Select a catalog match to use its BOM & routing with your manual price. A new name becomes a temporary item — attach a document and set cost when status is above Draft."
                      : "Search catalog items or enter a new name. Select an existing item for manual pricing with its BOM & routing, or use a new name for a temporary item line.")}
                  {isSubconMode && "Enter cost and select a vendor — used when creating the purchase order."}
                </p>
              ) : null}
            </div>
          )}
          <div className="flex flex-wrap items-end gap-3 w-full max-w-2xl">
          <div ref={searchWrapRef} className="relative flex-1 min-w-[200px] max-w-md" data-tutorial="field-search-item">
            <FormFieldLabel
              label={forBlankSo ? "Search Assembly Component" : isManualMode ? "Search item" : "Search Item"}
              help={fieldHelps?.searchItem}
            />
            <div className="relative">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input
                ref={searchInputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedItem(null);
                  setShowSuggestions(true);
                }}
                onFocus={() => {
                  if (query.trim()) setShowSuggestions(true);
                }}
                placeholder={forBlankSo ? "Search Assembly Components only…" : isManualMode ? "Search by name or enter a new item…" : "Search by name or SKU…"}
                className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl hover:border-red-200 hover:bg-red-50/50 focus:outline-none focus:border-[#A00000] focus:bg-white transition-colors"
              />
            </div>
            {isManualMode && manualNameExists && !selectedItem?.id ? (
              <p className="text-xs text-sky-800 mt-1.5 font-medium">
                &quot;{manualNameExists.itemName}&quot; is in Items — select it below to use its BOM &amp; routing with your manual price.
              </p>
            ) : null}
            {isManualMode && query.trim() && !manualNameExists && !selectedItem?.id ? (
              <p className="text-xs text-gray-600 mt-1.5">
                New item name — this line will be treated as a temporary item.
              </p>
            ) : null}
            {isManualMode && selectedItem?.id ? (
              <p className="text-xs text-emerald-800 mt-1.5 font-medium">
                Catalog item selected — manual price only; BOM &amp; routing from Items.
              </p>
            ) : null}
            <AppAnchoredPanel
              anchorRef={searchWrapRef}
              isOpen={showSuggestionPanel}
              onClose={() => setShowSuggestions(false)}
              minPanelWidth={280}
              maxHeight={256}
              className="!p-0 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden"
            >
              <div role="listbox" className="max-h-64 overflow-y-auto">
                {searchLoading ? (
                  <div className="flex items-center gap-2 px-4 py-3 text-sm text-gray-500">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" /> Searching…
                  </div>
                ) : suggestions.length === 0 ? (
                  <p className="px-4 py-3 text-sm text-gray-400 m-0">No items found.</p>
                ) : (
                  suggestions.map((s) => {
                      const suggestionThumb = getItemPreviewSource(s);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          role="option"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            pickSuggestion(s);
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-gray-50 border-b border-gray-50 last:border-0 flex items-center gap-3 transition-colors"
                        >
                          <div
                            className="w-10 h-10 rounded-lg bg-gray-100 border border-gray-200 overflow-visible shrink-0 flex items-center justify-center relative"
                            onMouseDown={(e) => e.stopPropagation()}
                          >
                            {suggestionThumb ? (
                              <AttachmentPreview
                                path={suggestionThumb}
                                name={s.itemName || s.itemTitle}
                                openHref={s.id ? itemDetailHref(s.id) : null}
                                showName={false}
                                compact
                                thumbnailClassName="w-10 h-10 rounded-lg"
                                showHoverPreview={true}
                                popupZoom={true}
                                interactive={false}
                              />
                            ) : (
                              <Package className="w-5 h-5 text-gray-400" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-start gap-2">
                              <p className="text-sm font-semibold text-gray-900 truncate">{s.itemName || s.itemTitle}</p>
                              {s.inventory_category === "Assemblies Component" ? (
                                <span className="text-[9px] font-bold text-purple-700 uppercase tracking-wider bg-purple-50 border border-purple-200 px-2 py-0.5 rounded shrink-0">
                                  Assembly Component
                                </span>
                              ) : s.item_type ? (
                                <span className="text-[9px] font-bold text-gray-600 uppercase tracking-wider bg-gray-100 px-2 py-0.5 rounded shrink-0">
                                  {s.item_type}
                                </span>
                              ) : null}
                            </div>
                            {catalogItemDescriptionLine(s) ? (
                              <p className="text-xs text-gray-500 truncate mt-0.5">
                                {catalogItemDescriptionLine(s)}
                              </p>
                            ) : null}
                          </div>
                        </button>
                      );
                    })
                )}
              </div>
            </AppAnchoredPanel>
          </div>

          <div className="w-full sm:w-52 shrink-0" data-tutorial="field-item-subtitle">
            <FormFieldLabel label="Item Subtitle" help={fieldHelps?.itemSubtitle} />
            <input
              value={specification}
              onChange={(e) => setSpecification(e.target.value)}
              placeholder="Optional subtitle"
              className="w-full px-4 h-10 text-sm border border-gray-200 rounded-xl hover:border-red-200 hover:bg-red-50/50 focus:outline-none focus:border-[#A00000] focus:bg-white transition-colors font-medium text-gray-900 bg-white"
            />
          </div>
          </div>

          {showItemFields && (
          <>
          <div className="w-28" data-tutorial="field-item-quantity">
            <FormFieldLabel label="Quantity" help={fieldHelps?.quantity} />
            <div className="flex items-center border border-gray-200 rounded-xl overflow-hidden bg-gray-50 h-10 px-1 hover:border-red-200 hover:bg-red-50/40 transition-colors">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-8 h-8 flex items-center justify-center text-gray-500 hover:bg-white rounded-lg transition-colors"
              >
                <Minus size={14} strokeWidth={2.5} />
              </button>
              <input
                type="number"
                min={1}
                value={quantity}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "") {
                    setQuantity(0 as any);
                  } else {
                    const num = parseInt(val.replace(/^0+(?=\d)/, ""), 10);
                    setQuantity(isNaN(num) ? 1 : Math.max(1, num));
                  }
                }}
                onBlur={() => {
                  if (!quantity || Number(quantity) < 1) setQuantity(1);
                }}
                className="w-full text-center text-sm bg-transparent border-0 focus:outline-none focus:ring-0 font-semibold text-gray-900 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                className="w-8 h-8 flex items-center justify-center text-gray-500 hover:bg-white rounded-lg transition-colors"
              >
                <Plus size={14} strokeWidth={2.5} />
              </button>
            </div>
          </div>

          <div className="w-28" data-tutorial="field-item-line-markup">
            <FormFieldLabel
              label="Line markup (%)"
              help={fieldHelps?.lineMarkup ?? "Optional override for this line. Uses default markup if blank."}
            />
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">%</span>
              <input
                type="number"
                min={0}
                value={lineMarkupPct}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "") {
                    setLineMarkupPct("" as any);
                  } else {
                    const cleaned = val.replace(/^0+(?=\d)/, "");
                    setLineMarkupPct(cleaned as any);
                  }
                }}
                onBlur={() => {
                  setLineMarkupPct(Number(lineMarkupPct) || 0);
                }}
                className="w-full pl-9 pr-3 py-2.5 text-sm border border-gray-200 rounded-xl hover:border-red-200 hover:bg-red-50/50 focus:outline-none focus:border-[#A00000] focus:bg-white transition-colors font-bold text-gray-900"
              />
            </div>
          </div>

          {showLeadTime && (
          <div className="w-40" data-tutorial="field-item-lead-time">
            <FormFieldLabel
              label="Line lead time"
              required
              help="Target lead time for this line item"
            />
            <AppSelect
              value={lineLeadTime}
              onChange={(e) => setLineLeadTime(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl hover:border-red-200 hover:bg-red-50/50 focus:outline-none focus:border-[#A00000] focus:bg-white transition-colors font-medium text-gray-900 bg-white"
            >
              <option value="">Select lead time</option>
              {LEAD_TIME_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
              {lineLeadTime && !LEAD_TIME_OPTIONS.includes(lineLeadTime) && (
                <option value={lineLeadTime}>{lineLeadTime}</option>
              )}
            </AppSelect>
          </div>
          )}

          {(isManualMode || isSubconMode) && (
            <div className="w-32" data-tutorial="field-item-cost">
              <FormFieldLabel label={`Cost (${moneySym})`} help={fieldHelps?.cost} />
              <input
                type="number"
                step="0.01"
                min={0}
                value={manualCost}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "") {
                    setManualCost("" as any);
                  } else {
                    const cleaned = val.replace(/^0+(?=\d)/, "");
                    setManualCost(cleaned as any);
                  }
                }}
                onBlur={() => {
                  setManualCost(Number(manualCost) || 0);
                }}
                className={`w-full px-3 h-10 text-sm border rounded-xl focus:outline-none font-medium ${isManualMode
                  ? "border-[#8B5CF6] bg-[#F5F3FF]"
                  : "border-[#F59E0B] bg-[#FFFBEB]"
                  }`}
              />
            </div>
          )}

          {isManualMode && (
            <div className="w-64" data-tutorial="field-item-document">
              <FormFieldLabel
                label="Supporting Doc"
                help={
                  requiresManualCompleteness
                    ? "Required supporting file (PDF, Word, Excel, or image) for manual items when status is above Draft."
                    : "Optional while Draft. PDF, Word, Excel, or image — or add later from the item row."
                }
              />
              <input
                ref={lineFileInputRef}
                type="file"
                accept={TRANSACTION_ATTACHMENT_ACCEPT}
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) uploadLineDocument(e.target.files);
                  e.target.value = "";
                }}
              />
              {lineDocument ? (
                <div className="flex items-center justify-between gap-2 p-1.5 bg-gray-50 border border-gray-200 rounded-xl">
                  <a
                    href={lineDocument.startsWith("/") ? lineDocument : `/${lineDocument}`}
                    target="_blank"
                    rel="noreferrer"
                    title="Open attachment"
                    className="w-10 h-10 bg-white rounded-lg flex items-center justify-center overflow-hidden shrink-0 border border-gray-200 hover:border-[#A00000] transition-colors relative group"
                  >
                    {lineDocument.match(/\.(jpeg|jpg|gif|png|webp)$/i) ? (
                      <img src={lineDocument.startsWith("/") ? lineDocument : `/${lineDocument}`} alt="" className="w-full h-full object-cover" />
                    ) : lineDocument.toLowerCase().endsWith(".pdf") ? (
                      <div className="w-full h-full overflow-hidden relative pointer-events-none bg-white">
                        <iframe
                          src={`${lineDocument.startsWith("/") ? lineDocument : `/${lineDocument}`}#toolbar=0&navpanes=0&scrollbar=0&zoom=150`}
                          className="absolute top-0 left-0 pointer-events-none"
                          style={{ width: "100%", height: "100%", border: "none", overflow: "hidden", background: "#fff" }}
                          title="Attachment preview"
                        />
                      </div>
                    ) : (
                      <FileText className="w-5 h-5 text-slate-600" />
                    )}
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity z-10">
                      <span className="text-[9px] text-white font-bold uppercase tracking-wider">Open</span>
                    </div>
                  </a>
                  <button
                    type="button"
                    onClick={() => window.open(lineDocument.startsWith("/") ? lineDocument : `/${lineDocument}`, "_blank")}
                    className="text-[12px] font-semibold text-gray-900 truncate max-w-[120px] hover:text-[#A00000] text-left"
                    title={lineDocumentName || lineDocument}
                  >
                    {lineDocumentName || lineDocument.split("/").pop()}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLineDocument(null);
                      setLineDocumentName(null);
                    }}
                    className="w-8 h-8 flex items-center justify-center border border-gray-200 bg-white rounded-full text-red-500 hover:bg-red-50 shrink-0"
                    title="Remove attachment"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => lineFileInputRef.current?.click()}
                  disabled={uploadingDoc}
                  className={`w-full h-10 px-3 text-xs font-bold border rounded-full flex items-center justify-center gap-1.5 transition-colors ${
                    isManualMode || requiresManualCompleteness
                      ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                      : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  {uploadingDoc ? (
                    "Uploading…"
                  ) : (
                    <>
                      <Upload size={14} /> {isManualMode || requiresManualCompleteness ? "Upload *" : "Upload"}
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {isSubconMode && (
            <div className="w-64" data-tutorial="field-item-vendor">
              <FormFieldLabel label="Vendor" help={fieldHelps?.globalSubcontractor} />
              <SearchableVendorSelect
                vendors={allVendors}
                value={selectedVendorId}
                onChange={(vId) => setSelectedVendorId(vId)}
                placeholder="Select vendor…"
              />
            </div>
          )}

          {isSubconMode && selectedItem?.id && (
            <div className="w-full basis-full">
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-4">
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Suggested vendors</p>
                {suggestedVendorsLoading ? (
                  <p className="text-xs text-gray-500 mb-0">Checking the BOM…</p>
                ) : suggestedVendors.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {suggestedVendors.map((v, idx) => (
                      <button
                        key={`${v.id}-${idx}`}
                        type="button"
                        onClick={() => setSelectedVendorId(selectedVendorId === v.id ? null : v.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${selectedVendorId === v.id
                          ? "bg-[#A00000] text-white border-[#A00000]"
                          : "bg-white text-gray-700 border-gray-200 hover:border-[#A00000]"
                          }`}
                      >
                        {v.name}
                        {v.matchedTags.length > 0 && (
                          <span
                            className={`${selectedVendorId === v.id ? "text-red-200" : "text-gray-400"} font-normal ml-1.5`}
                          >
                            {v.matchedTags.join(", ")}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-gray-500 mb-0">
                    {suggestedBomNames.length === 0
                      ? "This item has no BOM materials, so no vendors can be suggested."
                      : `No vendor tag matches ${suggestedBomNames.join(", ")}. A vendor appears when a 3-letter tag is the start of a material name or code.`}
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center gap-3 h-10 px-4 bg-gray-50 border border-gray-200 rounded-full select-none cursor-pointer">
            <input
              id="free-issue-checkbox"
              type="checkbox"
              checked={freeIssue}
              onChange={async (e) => {
                const checked = e.target.checked;
                setFreeIssue(checked);
                if (!checked) {
                  setFreeIssueEta("");
                  setSelectedFreeIssueComponents([]);
                } else if (selectedItem?.id) {
                  try {
                    const comps = await bomService.explodeBom(selectedItem.id, 1);
                    setBomComponents(comps || []);
                    setSelectedFreeIssueComponents((comps || []).map((c: any) => c.componentItemId));
                  } catch {
                    setBomComponents([]);
                  }
                }
              }}
              className="rounded border-gray-300 text-[#A00000] focus:ring-[#A00000] h-4.5 w-4.5 cursor-pointer"
            />
            <label htmlFor="free-issue-checkbox" className="text-xs font-bold text-gray-700 cursor-pointer">
              Free Issue
            </label>
            {freeIssue && selectedItem?.id && bomComponents.length > 0 && (
              <span className="text-[11px] bg-amber-100 border border-amber-300 text-amber-900 rounded-full px-2.5 py-0.5 ml-1 font-semibold">
                BOM ({selectedFreeIssueComponents.length}/{bomComponents.length})
              </span>
            )}
          </div>

          {freeIssue && (
            <div className="w-40">
              <FormFieldLabel label="Material ETA" required />
              <input
                type="date"
                value={freeIssueEta}
                onChange={(e) => setFreeIssueEta(e.target.value)}
                className="w-full px-4 h-10 text-sm border border-gray-200 rounded-full hover:border-red-200 hover:bg-red-50/50 focus:outline-none focus:border-[#A00000] focus:bg-white transition-colors font-medium text-gray-900 bg-white"
              />
            </div>
          )}

          {freeIssue && selectedItem?.id && bomComponents.length > 0 && (
            <div className="w-full basis-full">
              <FreeIssueBomSelector
                components={bomComponents}
                selectedIds={selectedFreeIssueComponents}
                onChange={setSelectedFreeIssueComponents}
              />
            </div>
          )}

          <button
            type="button"
            onClick={handleAdd}
            disabled={
              adding ||
              (forBlankSo && !selectedItem?.id) ||
              (isSubconMode && !selectedVendorId) ||
              (isManualMode && manualNameExists && !selectedItem?.id) ||
              (isManualMode && requiresManualCompleteness && (!lineDocument || !(Number(manualCost) > 0))) ||
              (freeIssue && !freeIssueEta)
            }
            className="inline-flex items-center gap-1.5 h-[42px] text-sm font-bold text-white bg-[#A00000] hover:bg-[#800000] rounded-full px-6 transition-colors disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
          >
            <Plus size={15} strokeWidth={2.5} /> {adding ? "Adding…" : editingItemKey ? "Update Item" : "Add Item"}
          </button>
          </>
          )}
          {docSharePicking && (
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={clearDocumentShare}
                className="h-[42px] px-3 text-sm font-semibold text-gray-500 hover:text-gray-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={docShareSelected.size === 0}
                onClick={applySharedDocuments}
                className={`inline-flex items-center gap-1.5 h-[42px] rounded-full px-5 text-sm font-bold transition-colors ${
                  docShareSelected.size === 0
                    ? "bg-[#f3f4f6] text-gray-400 cursor-not-allowed"
                    : "bg-[#A00000] text-white hover:bg-[#800000] shadow-sm"
                }`}
              >
                <Plus size={15} strokeWidth={2.5} /> Add These
              </button>
            </div>
          )}
        </div>
      )}
      {docSharePicking && (readOnly || disableAddItems) && (
        <div className="px-6 pb-4 flex justify-end items-center gap-2">
          <button
            type="button"
            onClick={clearDocumentShare}
            className="h-[42px] px-3 text-sm font-semibold text-gray-500 hover:text-gray-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={docShareSelected.size === 0}
            onClick={applySharedDocuments}
            className={`inline-flex items-center gap-1.5 h-[42px] rounded-full px-5 text-sm font-bold transition-colors ${
              docShareSelected.size === 0
                ? "bg-[#f3f4f6] text-gray-400 cursor-not-allowed"
                : "bg-[#A00000] text-white hover:bg-[#800000] shadow-sm"
            }`}
          >
            <Plus size={15} strokeWidth={2.5} /> Add These
          </button>
        </div>
      )}

      {/* Items table */}
      <div className="px-0 sm:px-6 min-w-0 max-w-full">
        <div className="overflow-x-auto w-full max-w-full min-w-0">
          <div className={`${showProductionQty ? "min-w-[1480px]" : "min-w-[1360px]"} space-y-2 px-4 sm:px-0 pb-4`}>
            {items.length > 0 && (
              <div className="grid overflow-hidden rounded-xl bg-[#f6f6f7] text-[13px] font-medium text-[#9ca3af]" style={{ gridTemplateColumns: lineColumns }}>
                <span className="flex items-center justify-center py-3.5">#</span>
                <span className={`flex items-center justify-center py-3.5 ${COL_RULE}`}>Item</span>
                {showLeadTime && (
                <span className={`flex items-center justify-center py-3.5 ${COL_RULE}`}>
                  Lead Time <span className="text-red-500 ml-0.5">*</span>
                </span>
                )}
                {showProductionQty && (
                  <>
                    <span className={`flex items-center justify-center py-3.5 ${COL_RULE}`}>Produced</span>
                    <span className={`flex items-center justify-center py-3.5 ${COL_RULE}`}>Remaining</span>
                  </>
                )}
                <span className={`flex items-center justify-center gap-1 py-3.5 ${COL_RULE}`}>
                  QTY
                  {fieldHelps?.lineQuantity && <FieldHelpHover text={fieldHelps.lineQuantity} label="Quantity" />}
                </span>
                <span className={`flex items-center justify-center py-3.5 ${COL_RULE}`}>Unit Price</span>
                <span className={`flex items-center justify-center py-3.5 ${COL_RULE}`}>Markup %</span>
                <span
                  className={`flex items-center justify-center gap-1 py-3.5 ${COL_RULE}`}
                  title="Total cost (before markup)"
                >
                  Total Cost
                  <FieldHelpHover
                    text={fieldHelps?.linePrice ?? "Total cost (before markup)"}
                    label="Total cost (before markup)"
                  />
                </span>
                <span className={`flex items-center justify-center py-3.5 ${COL_RULE}`}>{readOnly ? "" : "Action"}</span>
              </div>
            )}
            {items.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-gray-400 bg-white rounded-2xl border-2 border-dashed border-gray-200">
                No items added yet.
              </div>
            ) : (
              items.map((item, idx) => {
                const thumbPath = resolveQuotationLineThumbnailPath(item);
                const itemOpenHref = item.itemId ? itemDetailHref(item.itemId) : null;
                const lineJobLocked = isLineLocked(item);
                const lineCrRejected = isLineContractRejected(item);
                const isEditing = editingKey === item.key && !inlineEditMode;
                const isSelected =
                  selectedLineIndex != null
                    ? selectedLineIndex === idx
                    : selectedItemKey === item.key;
                const isCalculatorLine = inferPricingMode(item) === "calculator";
                const statusLower = String(quotationStatus || "").toLowerCase();
                const isPartiallyWon = statusLower === "partially won";
                const quotationFullyWon = statusLower === "won";
                /** Partially Won: only lines already accepted onto a SO are locked; pending lines stay editable. */
                const lineAcceptedOnSo = quotationFullyWon
                  ? item.isWon !== false
                  : isPartiallyWon && item.isWon === true;
                const lineJobCompleted =
                  highlightCompletedJobs && Boolean(completedKeySet?.has(String(item.key)));
                const showPartialWonGreen = highlightPartialWonLines && lineAcceptedOnSo;
                const showCompleteTint = lineJobCompleted || showPartialWonGreen;
                const lineModeTagLocked =
                  lineJobLocked || lineCrRejected || lineAcceptedOnSo;
                const canInlineEdit = !readOnly && !lineAcceptedOnSo && !lineCrRejected;
                const canEditQty = canInlineEdit && !lineJobLocked;
                const canEditPrice = canEditQty && !isCalculatorLine;
                // Markup is editable on every pricing mode, including Calculate, until a job is started.
                const canEditMarkup = canEditQty;
                const qtyInline = inlineEdit?.key === item.key && inlineEdit.field === "quantity";
                const priceInline = inlineEdit?.key === item.key && inlineEdit.field === "price";
                const markupInline = inlineEdit?.key === item.key && inlineEdit.field === "markup_pct";
                const inlineHoverClass = (width: string) =>
                  `inline-flex h-9 ${width} items-center justify-center rounded-lg border border-transparent px-3 text-[15px] font-semibold transition-colors hover:border-[#A00000] hover:bg-red-50 cursor-text`;
                const lockedCellClass = lineJobLocked ? "cursor-not-allowed" : "";
                const startInline = (field: "quantity" | "price" | "markup_pct") => {
                  inlineOpenedAtRef.current = Date.now();
                  inlineSnapshotRef.current = {
                    quantity: item.quantity,
                    price: item.price,
                    total: item.total,
                    markup_pct: item.markup_pct,
                  };
                  setInlineEdit({ key: item.key, field });
                };
                const openInlineField = (
                  e: React.MouseEvent,
                  field: "quantity" | "price" | "markup_pct",
                  allowed: boolean
                ) => {
                  if (!allowed) return;
                  e.preventDefault();
                  e.stopPropagation();
                  startInline(field);
                };
                const ignoreInstantBlur = () => Date.now() - inlineOpenedAtRef.current < 250;
                const cancelInline = () => {
                  skipInlineCommitRef.current = true;
                  if (inlineSnapshotRef.current) updateItem(item.key, inlineSnapshotRef.current, idx);
                  inlineSnapshotRef.current = null;
                  setInlineEdit(null);
                };

                const commitInline = (
                  field: "quantity" | "price" | "markup_pct" | "lead_time",
                  patch: Partial<QuotationLineItem>
                ) => {
                  const next = syncCalc({ ...item, ...patch });
                  updateItem(item.key, next, idx);
                  setInlineEdit(null);
                  setInlineSavingKey(`${item.key}-${idx}`);
                  onInlineFieldCommit?.(next, field, idx);
                  window.setTimeout(
                    () => setInlineSavingKey((k) => (k === `${item.key}-${idx}` ? null : k)),
                    800
                  );
                };

                const handleRowSelectPointerDown = (e: React.MouseEvent) => {
                  if (!onItemRowSelect) return;
                  const t = e.target as HTMLElement;
                  if (
                    t.closest(
                      "button, input, textarea, select, a, [data-stop-row-select], [data-so-line-action]"
                    )
                  ) {
                    return;
                  }
                  if (isSelected && t.closest("[data-inline-field]")) return;
                  onItemRowSelect(item, idx);
                };

                return (
                  <div
                    key={`${item.key}-${idx}`}
                    data-so-item-key={item.key}
                    data-q-item-id={item.quotationItemId != null ? String(item.quotationItemId) : undefined}
                    data-so-line-index={idx}
                    className={`editable-item-row group rounded-2xl border shadow-sm transition-all duration-200 overflow-hidden ${
                      isSelected
                        ? lineCrRejected
                          ? "border-[#2563EB] ring-4 ring-blue-50 bg-red-50/40 shadow-md"
                          : showCompleteTint
                          ? "border-[#2563EB] ring-4 ring-blue-50 bg-[#f3faf4] shadow-md"
                          : "border-[#2563EB] ring-4 ring-blue-50 bg-[#F8FAFF] shadow-md"
                        : lineCrRejected
                        ? "border-red-200 bg-gray-50/80 opacity-75 hover:opacity-90"
                        : showCompleteTint
                        ? "border-[#dcecde] bg-[#f3faf4]"
                        : isEditing
                        ? "border-[#A00000] ring-4 ring-red-50 bg-[#FFFDFD] shadow-md"
                        : "border-[#e7e7ea] bg-white hover:border-red-200 hover:shadow-md"
                    } ${onItemRowSelect ? "cursor-pointer" : ""}`}
                    onMouseDownCapture={handleRowSelectPointerDown}
                  >
                    <div
                      title={
                        lineJobLocked
                          ? "Locked — job already created for this item"
                          : onItemRowSelect
                            ? "Click a highlighted field to edit · Click the row for item notes"
                            : undefined
                      }
                      className="grid"
                      style={{ gridTemplateColumns: lineColumns }}
                    >
                      <div className="flex flex-col items-center justify-center gap-1.5 py-2">
                        <span className="text-xl font-extrabold tracking-tight text-gray-900">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        {docSharePicking &&
                          isLineEligibleForDocShare(item, docSharePicking.sourceKey) && (
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={docShareSelected.has(String(item.key))}
                              aria-label={`Attach document to ${item.item_title || "item"}`}
                              data-stop-row-select
                              onClick={(e) => {
                                e.stopPropagation();
                                const key = String(item.key);
                                setDocShareSelected((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(key)) next.delete(key);
                                  else next.add(key);
                                  return next;
                                });
                              }}
                              className={`h-4 w-4 rounded-[4px] border flex items-center justify-center transition-colors ${
                                docShareSelected.has(String(item.key))
                                  ? "bg-[#A00000] border-[#A00000]"
                                  : "bg-white border-gray-300 hover:border-gray-400"
                              }`}
                            >
                              {docShareSelected.has(String(item.key)) && (
                                <Check className="w-3 h-3 text-white" strokeWidth={3} />
                              )}
                            </button>
                          )}
                      </div>

                      <div className={`flex w-full min-w-0 items-center gap-2 px-3 py-2.5 ${COL_RULE}`}>
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                        <div className="w-10 h-10 rounded-lg bg-[#eceff3] overflow-visible flex items-center justify-center text-[10px] text-gray-400 shrink-0 relative">
                          {thumbPath ? (
                            <div
                              className="absolute inset-0 z-10 flex items-center justify-center"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <AttachmentPreview
                                path={thumbPath}
                                name={item.item_title}
                                openHref={itemOpenHref}
                                treatAsPdf={
                                  isQuotationLinePdfCover(item) ||
                                  isPdfPathNormalized(thumbPath) ||
                                  Boolean(
                                    item.itemId &&
                                      thumbPath &&
                                      !isImagePathNormalized(thumbPath)
                                  )
                                }
                                showName={false}
                                compact
                                thumbnailClassName="w-10 h-10 rounded-lg border-0"
                                showHoverPreview={true}
                                popupZoom={true}
                              />
                            </div>
                          ) : (
                            <Package className="w-6 h-6 text-gray-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 pt-0.5 overflow-hidden">
                          <div className="flex min-w-0 items-center gap-2 flex-wrap">
                            <p
                              className="min-w-0 max-w-[min(100%,12rem)] sm:max-w-none flex-1 truncate text-[15px] font-bold text-gray-900"
                              title={
                                item.item_subtitle?.trim()
                                  ? `${item.item_title}\n${item.item_subtitle.trim()}`
                                  : item.item_title
                              }
                            >
                              {item.item_title}
                            </p>
                            {(() => {
                              const tag = getLineJobTag?.(String(item.key)) ?? null;
                              if (!tag) return null;
                              return (
                                <a
                                  href={`/app/jobs/edit/${tag.jobId}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  data-stop-row-select
                                  onClick={(e) => e.stopPropagation()}
                                  className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full bg-[#f3f4f6] text-[#1c1c1e] text-[10px] font-bold border border-[#e5e7eb] hover:bg-[#e7e9ec] hover:text-[#A00000] hover:border-[#A00000]/30 transition-colors"
                                  title="Open job"
                                >
                                  {tag.label}
                                </a>
                              );
                            })()}
                            <ItemModePill
                              item={item}
                              editable={canInlineEdit && !lineModeTagLocked}
                              lockTitle={
                                lineModeTagLocked
                                  ? lineJobLocked
                                    ? "Locked — job already created for this item"
                                    : lineAcceptedOnSo
                                      ? "Locked — this line is on a sales order"
                                      : lineCrRejected
                                        ? "Locked — contract review rejected"
                                        : "Locked"
                                  : undefined
                              }
                              onModeChange={(mode) => void applyLinePricingMode(item, mode)}
                            />
                            {item.is_subcontracted && inferPricingMode(item) !== "subcon" ? (
                              <span className="inline-flex shrink-0 items-center rounded-full bg-purple-100 px-2.5 py-0.5 text-[12px] font-medium text-purple-700">
                                Subcontract
                              </span>
                            ) : null}
                            {item.is_subcontracted &&
                            (item.vendor_name ||
                              item.vendorName ||
                              item.vendor_id) ? (
                              <span
                                className="inline-flex shrink-0 max-w-[140px] truncate items-center rounded-full bg-purple-50 px-2.5 py-0.5 text-[11px] font-semibold text-purple-800 border border-purple-200"
                                title={
                                  item.vendor_name ||
                                  item.vendorName ||
                                  `Vendor #${item.vendor_id}`
                                }
                              >
                                {item.vendor_name ||
                                  item.vendorName ||
                                  `Vendor #${item.vendor_id}`}
                              </span>
                            ) : null}
                            {inferPricingMode(item) !== "subcon" && (
                              <ItemLineMenu item={item} />
                            )}
                            {lineCrRejected && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-red-50 text-red-800 text-[10px] font-bold uppercase border border-red-200">
                                Rejected
                              </span>
                            )}
                            {isPartiallyWon && lineAcceptedOnSo && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#a7d7a9] text-[#1b4332] text-[10px] font-black uppercase">
                                WON
                              </span>
                            )}
                            {isPartiallyWon && !lineAcceptedOnSo && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-gray-200 text-gray-700 text-[10px] font-black uppercase">
                                PENDING
                              </span>
                            )}
                          </div>
                          {sanitizeQuotationLineSubtitle(item.item_subtitle, item.item?.status) ? (
                            <p
                              className="mt-0.5 min-w-0 truncate text-[13px] font-medium text-gray-600"
                              title={sanitizeQuotationLineSubtitle(item.item_subtitle, item.item?.status)}
                            >
                              {sanitizeQuotationLineSubtitle(item.item_subtitle, item.item?.status)}
                            </p>
                          ) : null}
                          {item.free_issue && (
                            <div className="mt-1">
                              <span className="inline-flex items-center rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                                Free Issue
                              </span>
                            </div>
                          )}
                          <div className="mt-1.5 flex min-w-0 items-center gap-2">
                            <ItemAttachButton
                              item={item}
                              readOnly={
                                readOnly ||
                                lineAcceptedOnSo ||
                                Boolean(completedKeySet?.has(String(item.key)))
                              }
                              showMissingDocsAlert={showMissingDocsAlert}
                              onSelect={() => {
                                if (!isSelected) onItemRowSelect?.(item, idx);
                              }}
                              onUpload={uploadAttachmentForItem}
                            />
                            {inferPricingMode(item) === "subcon" && (
                              <div
                                className="min-w-0 flex-1 max-w-[min(100%,280px)]"
                                data-stop-row-select
                                onClick={(e) => e.stopPropagation()}
                              >
                                <SearchableVendorSelect
                                  vendors={allVendors}
                                  value={item.vendor_id}
                                  onChange={(vId) => commitLineVendor(item, idx, vId)}
                                  placeholder="Search vendor…"
                                  compact
                                  dropdownPortal
                                  disabled={
                                    (readOnly && !quotationLineMissingSubconVendor(item)) ||
                                    lineModeTagLocked
                                  }
                                  allowClear={
                                    (!readOnly || quotationLineMissingSubconVendor(item)) &&
                                    !lineModeTagLocked
                                  }
                                />
                              </div>
                            )}
                          </div>
                        </div>
                        </div>
                      </div>

                      {showLeadTime && (
                      <div
                        className={`flex items-center justify-center px-3 py-2.5 min-w-0 ${COL_RULE} ${lockedCellClass} ${highlightCellClass(item, "lead_time")}`}
                        title={lineJobLocked ? "Locked — job already created for this item" : undefined}
                      >
                        <AppSelect
                          value={String(item.lead_time || item.leadTime || "")}
                          disabled={!canEditQty}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const value = e.target.value.trim();
                            commitInline("lead_time", {
                              lead_time: value || null,
                              leadTime: value || null,
                            });
                          }}
                          className={`w-full max-w-[168px] h-9 px-3 text-[13px] font-semibold border-2 rounded-full shadow-sm focus:outline-none focus:border-[#A00000] focus:ring-2 focus:ring-[#A00000]/15 ${
                            canEditQty
                              ? !(item.lead_time || item.leadTime)
                                ? "border-red-300 bg-red-50/60 text-gray-700 hover:border-red-400 cursor-pointer"
                                : "border-gray-500 bg-gray-100 text-gray-900 hover:border-gray-700 hover:bg-gray-200/80 cursor-pointer"
                              : "border-gray-200 bg-gray-50 text-gray-400 cursor-not-allowed"
                          }`}
                        >
                          <option value="">Lead time… *</option>
                          {LEAD_TIME_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                          {(() => {
                            const current = String(item.lead_time || item.leadTime || "");
                            if (current && !LEAD_TIME_OPTIONS.includes(current)) {
                              return <option value={current}>{current}</option>;
                            }
                            return null;
                          })()}
                        </AppSelect>
                      </div>
                      )}

                      {showProductionQty && (
                        <>
                          <div
                            className={`flex items-center justify-center px-2 py-2 min-w-0 text-[15px] font-semibold text-gray-800 ${COL_RULE}`}
                            title="Units finished / reserved for this line (shows after partial reserve or finished goods)"
                          >
                            {(() => {
                              const stats = getLineProductionStats?.(salesOrderLineId(item));
                              return stats != null ? stats.produced : "—";
                            })()}
                          </div>
                          <div
                            className={`flex items-center justify-center px-2 py-2 min-w-0 text-[15px] font-semibold text-gray-800 ${COL_RULE}`}
                            title="Ordered quantity still left to finish (shows after partial reserve or finished goods)"
                          >
                            {(() => {
                              const stats = getLineProductionStats?.(salesOrderLineId(item));
                              return stats != null ? stats.remaining : "—";
                            })()}
                          </div>
                        </>
                      )}

                      <div
                        className={`flex items-center justify-center px-2 py-2 min-w-0 ${COL_RULE} ${lockedCellClass} ${highlightCellClass(item, "quantity")}`}
                        title={lineJobLocked ? "Locked — job already created for this item" : undefined}
                      >
                        {(isEditing && !lineJobLocked) || qtyInline ? (
                          <div onClick={(e) => e.stopPropagation()} className="flex items-center justify-center w-full">
                            <input
                              type="number"
                              min={1}
                              autoFocus={qtyInline}
                              value={item.quantity}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === "") {
                                  updateItem(item.key, { quantity: "" as any });
                                  return;
                                }
                                const num = parseInt(val.replace(/^0+(?=\d)/, ""), 10);
                                const qty = isNaN(num) ? 1 : Math.max(1, num);
                                if (inferPricingMode(item) === "calculator" && item.itemId) {
                                  void recostCalculatorLine(item.key, qty);
                                } else {
                                  updateItem(item.key, { quantity: qty });
                                }
                              }}
                              onBlur={async (e) => {
                                if (skipInlineCommitRef.current) {
                                  skipInlineCommitRef.current = false;
                                  return;
                                }
                                if (ignoreInstantBlur()) return;
                                const raw = Number((e.target as HTMLInputElement).value);
                                const qty = raw >= 1 ? Math.floor(raw) : 1;
                                let patch: Partial<QuotationLineItem> = { quantity: qty };
                                if (inferPricingMode(item) === "calculator" && item.itemId) {
                                  const priced = await recostCalculatorLine(item.key, qty);
                                  patch = priced
                                    ? { ...priced, quantity: qty }
                                    : syncCalc({ ...item, quantity: qty });
                                } else {
                                  const unit = Number(item.price) || 0;
                                  patch = { quantity: qty, total: unit * qty };
                                }
                                commitInline("quantity", patch);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                                if (e.key === "Escape") {
                                  e.preventDefault();
                                  cancelInline();
                                }
                              }}
                              className="w-full max-w-[72px] text-center text-sm bg-white border border-gray-200 rounded-lg py-1.5 font-bold text-gray-900 focus:outline-none focus:border-[#A00000]"
                            />
                          </div>
                        ) : (
                          <span
                            data-inline-field={canEditQty ? "quantity" : undefined}
                            title={canEditQty ? "Click to edit quantity" : undefined}
                            onMouseDown={(e) => openInlineField(e, "quantity", canEditQty)}
                            className={`text-center text-gray-900 gap-1 ${canEditQty ? inlineHoverClass("w-[4.75rem]") : "inline-flex items-center text-[15px] font-semibold"}`}
                          >
                            {item.quantity}
                            {inlineSavingKey === `${item.key}-${idx}` ? (
                              <span className="text-[10px] text-emerald-600">✓</span>
                            ) : null}
                          </span>
                        )}
                      </div>

                      <div
                        className={`flex items-center justify-center px-4 py-2 ${COL_RULE} ${lockedCellClass} ${highlightCellClass(item, "price")}`}
                        title={
                          lineJobLocked
                            ? "Locked — job already created for this item"
                            : isCalculatorLine
                              ? "Unit price is calculated from BOM and routing"
                              : undefined
                        }
                      >
                        {((isEditing && !isCalculatorLine && !lineJobLocked) || priceInline) ? (
                          <div onClick={(e) => e.stopPropagation()} className="flex items-center justify-end w-full">
                            <div className="relative w-full max-w-[120px]">
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">{moneySym}</span>
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                autoFocus={priceInline}
                                value={item.price}
                                onFocus={(e) => e.target.select()}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === "") {
                                    updateItem(item.key, { price: "" as any });
                                  } else {
                                    const cleaned = val.replace(/^0+(?=\d)/, "");
                                    updateItem(item.key, { price: cleaned as any });
                                  }
                                }}
                                onBlur={(e) => {
                                  if (skipInlineCommitRef.current) {
                                    skipInlineCommitRef.current = false;
                                    return;
                                  }
                                  if (ignoreInstantBlur()) return;
                                  const price = Number((e.target as HTMLInputElement).value) || 0;
                                  if (
                                    inferPricingMode(item) === "manual" &&
                                    requiresManualCompleteness &&
                                    !(price > 0)
                                  ) {
                                    toast.error("Please set a price greater than zero for this manual item.");
                                    if (inlineSnapshotRef.current) updateItem(item.key, inlineSnapshotRef.current, idx);
                                    inlineSnapshotRef.current = null;
                                    setInlineEdit(null);
                                    return;
                                  }
                                  commitInline("price", { price, total: price * Number(item.quantity || 1) });
                                }}
                                onKeyDown={(e) => {
                                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                                if (e.key === "Escape") {
                                  e.preventDefault();
                                  cancelInline();
                                }
                              }}
                              className="w-full pl-6 pr-2 py-1.5 text-sm bg-white border border-gray-200 rounded-lg font-bold text-gray-900 focus:outline-none focus:border-[#A00000] text-right"
                              />
                            </div>
                          </div>
                        ) : (
                          <span
                            data-inline-field={canEditPrice ? "price" : undefined}
                            title={canEditPrice ? "Click to edit unit price" : undefined}
                            onMouseDown={(e) => openInlineField(e, "price", canEditPrice)}
                            className={`text-center ${lineCrRejected ? "text-red-700" : "text-gray-900"} ${canEditPrice ? inlineHoverClass("w-[6.75rem]") : "text-[15px] font-semibold"}`}
                          >
                            {lineCrRejected
                              ? "0"
                              : isCalculatorLine && isEditing
                                ? "—"
                                : (() => {
                                    const qty = Number(item.quantity) || 0;
                                    const total = getLineRawTotal(item);
                                    const unit =
                                      qty > 0 ? roundMoney(total / qty) : roundMoney(resolveLineUnitPrice(item));
                                    return Number.isInteger(unit) ? String(unit) : unit.toFixed(2);
                                  })()}
                          </span>
                        )}
                      </div>

                      <div
                        className={`flex items-center justify-center px-2 py-2 ${COL_RULE} ${canEditMarkup ? "" : lockedCellClass} ${highlightCellClass(item, "markup_pct")}`}
                        title={
                          canEditMarkup
                            ? "Click to edit markup"
                            : lineJobLocked
                              ? "Locked — job already created for this item"
                              : undefined
                        }
                        onMouseDown={(e) => {
                          if (markupInline) return;
                          openInlineField(e, "markup_pct", canEditMarkup);
                        }}
                      >
                        {markupInline && canEditMarkup ? (
                          <div onClick={(e) => e.stopPropagation()} className="flex items-center justify-center gap-1">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              autoFocus
                              defaultValue={
                                item.markup_pct != null && Number(item.markup_pct) > 0
                                  ? Number(item.markup_pct)
                                  : markupPct || 0
                              }
                              onBlur={(e) => {
                                if (skipInlineCommitRef.current) {
                                  skipInlineCommitRef.current = false;
                                  return;
                                }
                                if (ignoreInstantBlur()) return;
                                const v = Number(e.target.value);
                                const next = Number.isFinite(v) && v > 0 ? v : null;
                                commitInline("markup_pct", { markup_pct: next });
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                                if (e.key === "Escape") {
                                  e.preventDefault();
                                  cancelInline();
                                }
                              }}
                              className="w-16 px-2 py-1 text-center text-sm font-bold border border-[#A00000] rounded-lg focus:outline-none"
                            />
                          </div>
                        ) : (
                          <span
                            data-inline-field={canEditMarkup ? "markup" : undefined}
                            title={canEditMarkup ? "Click to edit markup" : undefined}
                            onMouseDown={(e) => openInlineField(e, "markup_pct", canEditMarkup)}
                            className={`text-gray-900 ${canEditMarkup ? inlineHoverClass("w-[4.75rem]") : "text-[15px] font-semibold"}`}
                          >
                            {(() => {
                              const pct = getLineMarkupPct(item);
                              return `${Number.isInteger(pct) ? pct : pct.toFixed(2)} %`;
                            })()}
                          </span>
                        )}
                      </div>

                      <div className={`flex items-center justify-center px-3 py-2 ${COL_RULE}`}>
                        <span className={`text-[15px] font-bold text-center ${lineCrRejected ? "text-red-700" : "text-gray-900"}`}>
                          {lineCrRejected ? formatMoney(0) : formatMoney(getLineRawTotal(item))}
                        </span>
                      </div>

                      <div
                        data-so-line-action
                        className={`flex items-center justify-center gap-3 px-3 py-2 shrink-0 whitespace-nowrap ${COL_RULE}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {renderRowExtraActions && renderRowExtraActions(item)}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewItemId(item.itemId ?? (item as any).item_id ?? (item as any).catalog_item_id ?? null);
                            setPreviewLineItem(item);
                          }}
                          className="bg-[#A00000] text-white hover:bg-[#800000] rounded-full px-5 py-1.5 text-[13px] font-semibold transition-colors shrink-0"
                        >
                          View
                        </button>
                        {!readOnly && (
                          <>
                            {!lineJobLocked ? (
                              <button
                                type="button"
                                onClick={() => removeItem(item.key)}
                                title="Remove item"
                                className="p-1.5 text-red-500 hover:text-red-700 transition-colors shrink-0"
                              >
                                <AnimatedTrash size={18} />
                              </button>
                            ) : (
                              <span
                                title="Locked — job already created for this item"
                                className="p-2 text-gray-300 cursor-not-allowed shrink-0"
                              >
                                <Trash2 size={16} />
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-[#d8d8de] px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                        {enablePriceBreaks && !readOnly && !lineAcceptedOnSo && (
                          <button
                            type="button"
                            onClick={() => {
                              const qty = Math.max(1, Number(item.quantity) || 1);
                              const calcLine = inferPricingMode(item) === "calculator";
                              const { unitPrice } = resolvePriceBreakAmounts(item, { minQty: qty });
                              const next = [
                                ...(item.priceTiers || []).map((tier) => {
                                  if (!calcLine && tier.unitPriceLocked) return tier;
                                  const amounts = resolvePriceBreakAmounts(item, {
                                    ...tier,
                                    unitPriceLocked: calcLine ? false : tier.unitPriceLocked,
                                  });
                                  return {
                                    ...tier,
                                    unitPrice: amounts.unitPrice,
                                    ...(calcLine ? { unitPriceLocked: false } : null),
                                  };
                                }),
                                {
                                  minQty: qty,
                                  unitPrice,
                                  leadTime: item.lead_time || item.leadTime || null,
                                  unitPriceLocked: false,
                                },
                              ];
                              updateItem(item.key, { priceTiers: next });
                              setCollapsedPriceBreaks((prev) => {
                                if (!prev.has(item.key)) return prev;
                                const copy = new Set(prev);
                                copy.delete(item.key);
                                return copy;
                              });
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#A00000] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#8A0000]"
                          >
                            <Plus size={14} strokeWidth={2.5} /> Add Tier
                          </button>
                        )}
                      </div>
                      <div className="shrink-0 text-right text-[13px] font-medium text-[#6b7280]">
                        {(() => {
                          const lineMarkup = hideMarkup ? 0 : getLineMarkupPct(item);
                          const markupDisplay = hideMarkup ? undefined : lineMarkupDisplayByKey.get(item.key);
                          return inferPricingMode(item) === "calculator"
                            ? formatCalculatorItemCalculation(item, lineMarkup, markupDisplay)
                            : formatItemCalculation(
                                item.price,
                                item.quantity,
                                resolveLineRawTotal(item),
                                lineMarkup,
                                markupDisplay
                              );
                        })()}
                      </div>
                    </div>
                    {enablePriceBreaks &&
                      (item.priceTiers || []).length > 0 &&
                      !(
                        (quotationFullyWon || lineAcceptedOnSo) &&
                        (item.priceTiers || []).length === 1 &&
                        Math.max(1, Number(item.priceTiers?.[0]?.minQty) || 1) ===
                          Math.max(1, Number(item.quantity) || 1)
                      ) && (
                      <div className="border-t border-[#f3d6d6]" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedPriceBreaks((prev) => {
                              const copy = new Set(prev);
                              if (copy.has(item.key)) copy.delete(item.key);
                              else copy.add(item.key);
                              return copy;
                            })
                          }
                          className="flex w-full items-center gap-2 bg-[#FFF6F6] px-4 py-3 text-left"
                        >
                          <ChevronDown
                            size={16}
                            className={`text-[#A00000] transition-transform ${collapsedPriceBreaks.has(item.key) ? "-rotate-90" : ""}`}
                          />
                          <span>
                            <span className="block text-[14px] font-bold text-[#A00000]">Price Break (Batch)</span>
                            <span className="block text-[12px] text-[#9ca3af]">Select a quantity to apply unit pricing</span>
                          </span>
                        </button>
                        {!collapsedPriceBreaks.has(item.key) && (
                          <div className="overflow-x-auto w-full max-w-full min-w-0">
                            <div className="min-w-[760px]">
                              <div
                                className="grid items-center bg-[#f6f6f7] text-[12px] font-medium text-[#9ca3af]"
                                style={{ gridTemplateColumns: BREAK_COLUMNS }}
                              >
                                <span className="px-4 py-2.5">Quantity break</span>
                                <span className={`px-3 py-2.5 text-center ${COL_RULE}`}>Lead time</span>
                                <span className={`px-3 py-2.5 text-center ${COL_RULE}`}>Qty</span>
                                <span className={`px-3 py-2.5 text-center ${COL_RULE}`}>Unit price</span>
                                <span className={`px-3 py-2.5 text-right ${COL_RULE}`}>Total</span>
                                <span className={COL_RULE} />
                              </div>
                              <div className="divide-y divide-[#eee]">
                            {(item.priceTiers || []).map((tier, tierIdx) => {
                              const qty = Math.max(1, Number(tier.minQty) || 1);
                              const { unitPrice: unit, total: extended } = resolvePriceBreakAmounts(item, tier);
                              const lead = String(tier.leadTime || "");
                              const lineMarkup = hideMarkup ? 0 : getLineMarkupPct(item);
                              const totalWithMarkup =
                                lineMarkup > 0
                                  ? roundMoney(extended * (1 + lineMarkup / 100))
                                  : extended;
                              const canEditBreakPrice = !isCalculatorLine && !readOnly && !lineAcceptedOnSo;
                              const patchTier = (patch: Partial<typeof tier>) => {
                                updateItem(item.key, {
                                  priceTiers: (item.priceTiers || []).map((row, i) => {
                                    if (i !== tierIdx) return row;
                                    const merged = { ...row, ...patch };
                                    // Calculator: always recompute from setup/runtime/BOM; never lock.
                                    if (isCalculatorLine) {
                                      const amounts = resolvePriceBreakAmounts(item, {
                                        ...merged,
                                        unitPriceLocked: false,
                                      });
                                      return {
                                        ...merged,
                                        unitPrice: amounts.unitPrice,
                                        unitPriceLocked: false,
                                      };
                                    }
                                    if (!merged.unitPriceLocked) {
                                      const amounts = resolvePriceBreakAmounts(item, merged);
                                      merged.unitPrice = amounts.unitPrice;
                                    }
                                    return merged;
                                  }),
                                });
                              };
                              const lineQty = Math.max(1, Number(item.quantity) || 1);
                              const tierMarkupDisplay =
                                qty === lineQty ? lineMarkupDisplayByKey.get(item.key) : undefined;
                              const breakCalcText =
                                isCalculatorLine
                                  ? formatCalculatorItemCalculation(
                                      { ...item, quantity: qty, price: unit, total: extended },
                                      lineMarkup,
                                      tierMarkupDisplay
                                    )
                                  : formatItemCalculation(
                                      unit,
                                      qty,
                                      extended,
                                      lineMarkup,
                                      tierMarkupDisplay
                                    );
                              return (
                                <div
                                  key={`${item.key}-break-${tierIdx}`}
                                  className="grid items-center"
                                  style={{ gridTemplateColumns: BREAK_COLUMNS }}
                                >
                                  <div className="min-w-0 px-4 py-3">
                                    <p className="truncate text-[14px] font-bold text-gray-900">{qty} Units</p>
                                    <p className="truncate text-[12px] text-[#9ca3af]">
                                      {breakCalcText}
                                    </p>
                                  </div>
                                  <div className={`px-3 py-3 ${COL_RULE}`}>
                                  <AppSelect
                                    value={lead}
                                    disabled={readOnly || lineAcceptedOnSo}
                                    onChange={(e) => {
                                      const value = e.target.value.trim();
                                      patchTier({ leadTime: value || null });
                                    }}
                                    className={`h-8 w-full rounded-full border-2 px-3 text-[12px] font-semibold shadow-sm focus:border-[#A00000] focus:outline-none focus:ring-2 focus:ring-[#A00000]/15 ${
                                      readOnly || lineAcceptedOnSo
                                        ? "border-gray-200 bg-gray-50 text-gray-400 cursor-not-allowed"
                                        : "border-gray-500 bg-gray-100 text-gray-900 hover:border-gray-700 hover:bg-gray-200/80 cursor-pointer"
                                    }`}
                                  >
                                    <option value="">Lead time…</option>
                                    {LEAD_TIME_OPTIONS.map((opt) => (
                                      <option key={opt} value={opt}>{opt}</option>
                                    ))}
                                    {lead && !LEAD_TIME_OPTIONS.includes(lead) && <option value={lead}>{lead}</option>}
                                  </AppSelect>
                                  </div>
                                  <div className={`px-3 py-3 ${COL_RULE}`}>
                                    <TierQuantityInput
                                      qty={qty}
                                      disabled={readOnly || lineAcceptedOnSo}
                                      onCommit={(nextQty) => {
                                        if (nextQty === qty && !(isCalculatorLine || !tier.unitPriceLocked)) return;
                                        // Qty change recalculates amortized unit (setup ÷ qty + runtime + bom).
                                        patchTier({ minQty: nextQty, unitPriceLocked: false });
                                      }}
                                    />
                                  </div>
                                  <div className={`px-3 py-3 ${COL_RULE}`}>
                                    <div className="relative">
                                      <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[12px] font-semibold text-gray-400">{moneySym}</span>
                                      <input
                                        type="number"
                                        min={0.01}
                                        step="0.01"
                                        disabled={!canEditBreakPrice}
                                        readOnly={!canEditBreakPrice}
                                        {...(canEditBreakPrice
                                          ? {
                                              defaultValue: Number.isInteger(unit)
                                                ? unit
                                                : Number(unit.toFixed(2)),
                                              key: `${item.key}-break-unit-${tierIdx}-${unit}-${tier.unitPriceLocked ? "L" : "A"}`,
                                              onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
                                                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                                              },
                                              onBlur: (e: React.FocusEvent<HTMLInputElement>) => {
                                                const parsed = Number(e.target.value);
                                                if (!Number.isFinite(parsed) || parsed <= 0) {
                                                  toast.error(
                                                    "Price break unit price must be greater than zero."
                                                  );
                                                  e.target.value = Number.isInteger(unit)
                                                    ? String(unit)
                                                    : String(Number(unit.toFixed(2)));
                                                  return;
                                                }
                                                const nextUnit = roundMoney(parsed);
                                                e.target.value = String(nextUnit);
                                                if (nextUnit === unit && tier.unitPriceLocked) return;
                                                patchTier({ unitPrice: nextUnit, unitPriceLocked: true });
                                              },
                                            }
                                          : {
                                              value: Number.isInteger(unit) ? unit : Number(unit.toFixed(2)),
                                            })}
                                        className={`h-9 w-full rounded-lg border border-gray-200 pl-5 pr-2 text-center text-[14px] font-semibold focus:border-[#A00000] focus:outline-none disabled:cursor-not-allowed ${
                                          canEditBreakPrice
                                            ? "bg-white text-gray-900 focus:bg-red-50"
                                            : "bg-gray-50 text-gray-600"
                                        }`}
                                        title={
                                          isCalculatorLine
                                            ? "Calculator item — unit price is (setup ÷ qty) + runtime + BOM and cannot be edited"
                                            : "Edit to set a custom unit price for this quantity break"
                                        }
                                      />
                                    </div>
                                  </div>
                                  <div className={`px-3 py-3 text-right ${COL_RULE}`}>
                                    <div className="text-[15px] font-bold text-gray-900">{formatMoney(totalWithMarkup)}</div>
                                    {lineMarkup > 0 ? (
                                      <div className="text-[11px] font-medium text-[#9ca3af] mt-0.5">
                                        before markup {formatMoney(extended)}
                                      </div>
                                    ) : null}
                                  </div>
                                  <div className={`flex items-center justify-center ${COL_RULE}`}>
                                  {!readOnly && !lineAcceptedOnSo ? (
                                    <button
                                      type="button"
                                      title="Remove price break"
                                      onClick={() =>
                                        updateItem(item.key, {
                                          priceTiers: (item.priceTiers || []).filter((_, i) => i !== tierIdx),
                                        })
                                      }
                                      className="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 hover:bg-red-50 hover:text-red-600"
                                    >
                                      <X size={14} />
                                    </button>
                                  ) : null}
                                  </div>
                                </div>
                              );
                            })}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Additional cost + summary */}
      <div className="px-6 py-8 grid grid-cols-1 lg:grid-cols-2 gap-8 border-t border-gray-100 mt-8">
        <div className="space-y-6">
          {!readOnly && (
            <div data-tutorial="field-additional-costs">
              <button
                type="button"
                onClick={() => setShowCostModal(true)}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-gray-700 border border-gray-200 rounded-xl px-5 py-2.5 hover:bg-gray-50 transition-colors shadow-sm"
              >
                <Plus size={15} strokeWidth={2.5} /> Add Additional Cost
                {fieldHelps?.additionalCosts && (
                  <FieldHelpHover text={fieldHelps.additionalCosts} label="Additional costs" />
                )}
              </button>
            </div>
          )}
          {additionalCosts.length > 0 && (
            <div className="space-y-2 max-w-md">
              {additionalCosts.map((c, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between text-sm bg-gray-50 border border-gray-100 rounded-xl px-4 py-2.5"
                >
                  <span className="font-semibold text-gray-700">{c.name}</span>
                  <span className="flex items-center gap-3">
                    <span className="font-bold text-gray-900">{formatMoney(c.amount)}</span>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() =>
                          onAdditionalCostsChange(additionalCosts.filter((_, idx) => idx !== i))
                        }
                        className="text-gray-400 hover:text-red-600 p-1"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Summary card */}
        <div className="rounded-2xl border border-gray-200 shadow-sm overflow-hidden bg-white max-w-lg ml-auto w-full">
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between text-sm font-semibold">
              <span className="text-gray-500">Total Cost (Item)</span>
              <span className="text-gray-900">{formatMoney(fin.itemsSubtotal)}</span>
            </div>
            {fin.additionalTotal > 0 && (
              <div className="flex items-center justify-between text-sm font-semibold">
                <span className="text-gray-500">Additional Costs</span>
                <span className="text-gray-900">{formatMoney(fin.additionalTotal)}</span>
              </div>
            )}
            <div className="h-px bg-gray-100" />
            {!hideMarkup && (
              <>
                <div className="flex items-center justify-between text-sm font-semibold">
                  <span className="text-gray-500">Markup Amount</span>
                  <span className="text-[#A00000] font-bold">
                    {formatMoney(fin.markupAmount)}
                  </span>
                </div>
                <div className="h-px bg-gray-100" />
              </>
            )}
            <div className="flex items-center justify-between text-sm font-semibold">
              <span className="text-gray-500">Tax (20%)</span>
              <span className="text-gray-900">{formatMoney(fin.tax)}</span>
            </div>
            <button
              type="button"
              disabled={readOnly}
              onClick={() => onIncludeTaxChange(!includeTax)}
              className="flex items-center gap-2.5 text-sm font-semibold text-gray-600 cursor-pointer focus:outline-none"
              data-tutorial="field-include-tax"
            >
              <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${includeTax ? "border-[#A00000]" : "border-gray-300"
                }`}>
                {includeTax && <div className="w-2.5 h-2.5 rounded-full bg-[#A00000]" />}
              </div>
              <span>Include Tax</span>
              {fieldHelps?.includeTax && <FieldHelpHover text={fieldHelps.includeTax} label="Include tax" />}
            </button>
            <div className="h-px bg-gray-100" />
            <div className="h-px bg-gray-100" />
            {!forBlankSo && (
              <>
                {/* Discount Toggle */}
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => {
                      if (discountEnabled) {
                        onDiscountEnabledChange?.(false);
                        onDiscountValueChange?.(0);
                      } else {
                        onDiscountEnabledChange?.(true);
                        onDiscountTypeChange?.(discountType || "amount");
                      }
                    }}
                    className="flex items-center gap-2.5 text-sm font-semibold text-gray-600 cursor-pointer focus:outline-none"
                  >
                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${discountEnabled ? "border-[#A00000]" : "border-gray-300"}`}>
                      {discountEnabled && <div className="w-2.5 h-2.5 rounded-full bg-[#A00000]" />}
                    </div>
                    <span>Add Discount</span>
                  </button>
                  {discountEnabled && (
                    <div className="space-y-2 pl-7">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={readOnly}
                          onClick={() => onDiscountTypeChange?.("amount")}
                          className={`px-2.5 py-1 text-xs font-bold rounded-lg border transition-colors ${discountType === "amount"
                            ? "bg-[#A00000] text-white border-[#A00000]"
                            : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
                            }`}
                        >
                          {moneySym} Amount
                        </button>
                        <button
                          type="button"
                          disabled={readOnly}
                          onClick={() => onDiscountTypeChange?.("percent")}
                          className={`px-2.5 py-1 text-xs font-bold rounded-lg border transition-colors ${discountType === "percent"
                            ? "bg-[#A00000] text-white border-[#A00000]"
                            : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
                            }`}
                        >
                          % Percent
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-gray-500">{discountType === "percent" ? "%" : moneySym}</span>
                        <input
                          type="number"
                          min={0}
                          step={0.01}
                          max={discountType === "percent" ? 100 : undefined}
                          disabled={readOnly}
                          value={discountValue}
                          onChange={(e) => onDiscountValueChange?.(Number(e.target.value))}
                          className="w-full px-2 py-1 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#A00000]"
                        />
                      </div>
                      {discountAmount > 0 && (
                        <div className="flex items-center justify-between text-sm font-semibold">
                          <span className="text-gray-500">
                            Discount{discountType === "percent" && discountValue > 0 ? ` (${discountValue}%)` : ""}
                          </span>
                          <span className="text-[#A00000] font-bold">-{formatMoney(discountAmount)}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                {/* Shipping Cost Toggle */}
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => {
                      if (shippingActive) {
                        onShippingEnabledChange?.(false);
                        onShippingCostChange?.(0);
                      } else {
                        onShippingEnabledChange?.(true);
                        if (shippingCost <= 0) onShippingCostChange?.(50);
                      }
                    }}
                    className="flex items-center gap-2.5 text-sm font-semibold text-gray-600 cursor-pointer focus:outline-none"
                  >
                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${shippingActive ? "border-[#A00000]" : "border-gray-300"}`}>
                      {shippingActive && <div className="w-2.5 h-2.5 rounded-full bg-[#A00000]" />}
                    </div>
                    <span>Add Shipping Cost</span>
                  </button>
                  {shippingActive && (
                    <div className="space-y-1.5 pl-7">
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-gray-500">{moneySym}</span>
                        <input
                          type="number"
                          min={0}
                          step={0.01}
                          disabled={readOnly}
                          value={shippingCost}
                          onChange={(e) => {
                            const raw = e.target.value;
                            onShippingCostChange?.(raw === "" ? 0 : Number(raw));
                          }}
                          className="w-full px-2 py-1 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#A00000]"
                        />
                      </div>
                    </div>
                  )}
                </div>
                {/* Certification Toggle */}
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => {
                      if (certificationCharge > 0) {
                        onCertificationChargeChange?.(0);
                        onCertificationTitleChange?.("");
                      } else {
                        onCertificationChargeChange?.(0);
                        onCertificationTitleChange?.("Certification");
                      }
                    }}
                    className="flex items-center gap-2.5 text-sm font-semibold text-gray-600 cursor-pointer focus:outline-none"
                  >
                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${(certificationTitle || certificationCharge > 0) ? "border-[#A00000]" : "border-gray-300"}`}>
                      {(certificationTitle || certificationCharge > 0) && <div className="w-2.5 h-2.5 rounded-full bg-[#A00000]" />}
                    </div>
                    <span>Add Certification</span>
                  </button>
                  {(certificationTitle !== undefined && certificationTitle !== "") && (
                    <div className="space-y-2 pl-7">
                      <input
                        type="text"
                        placeholder="Certification name (e.g. ISO 9001)"
                        disabled={readOnly}
                        value={certificationTitle}
                        onChange={(e) => onCertificationTitleChange?.(e.target.value)}
                        className="w-full px-2 py-1 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#A00000]"
                      />
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-gray-500">{moneySym}</span>
                        <input
                          type="number"
                          min={0}
                          step={0.01}
                          placeholder="Charge"
                          disabled={readOnly}
                          value={certificationCharge}
                          onChange={(e) => onCertificationChargeChange?.(Number(e.target.value))}
                          className="w-full px-2 py-1 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#A00000]"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
          <div className="bg-[#0B0F17] text-white p-6 flex items-center justify-between">
            <div className="space-y-1">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                {forBlankSo ? "Estimated Assembly Production Cost" : finalAmountLabel}
              </p>
              <p className="text-3xl font-extrabold text-red-600 tracking-tight">{formatMoney(fin.finalTotal, currencyCode)}</p>
              <p className="text-[11px] text-gray-400 font-semibold">
                {forBlankSo
                  ? "Estimated internal production and component cost"
                  : "Inclusive of markup, tax, discount, shipping and certifications"}
              </p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-red-600 flex items-center justify-center text-white font-extrabold text-xl shadow-md shadow-red-900/30 shrink-0">
              {moneySym}
            </div>
          </div>
        </div>
      </div>

      {/* Add Additional Cost modal */}
      {showCostModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/30" onClick={() => setShowCostModal(false)} />
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm p-5">
            <h3 className="text-base font-semibold text-gray-900 mb-4">Add Additional Cost</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Cost Name</label>
                <input
                  value={costName}
                  onChange={(e) => setCostName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#A00000]"
                />
              </div>
              <div>
                <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Amount ({moneySym})</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={costAmount}
                  onChange={(e) => setCostAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#A00000]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setShowCostModal(false)}
                className="px-4 py-2 text-sm text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={addCost}
                className="px-4 py-2 text-sm text-white bg-[#A00000] hover:bg-[#800000] rounded-lg"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Additional (custom) Item modal */}
      {showCustomItem && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/30" onClick={() => setShowCustomItem(false)} />
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm p-5">
            <h3 className="text-base font-semibold text-gray-900 mb-4">Add Additional Item</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Item Name</label>
                <input
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#A00000]"
                />
              </div>
              <div>
                <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Specification</label>
                <input
                  value={customSpec}
                  onChange={(e) => setCustomSpec(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#A00000]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Quantity</label>
                  <input
                    type="number"
                    min={1}
                    value={customQty}
                    onChange={(e) => setCustomQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#A00000]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Unit Cost ({moneySym})</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#A00000]"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setShowCustomItem(false)}
                className="px-4 py-2 text-sm text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={addCustomItem}
                className="px-4 py-2 text-sm text-white bg-[#A00000] hover:bg-[#800000] rounded-lg"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      )}
      {(previewLineItem !== null || previewItemId !== null) && (
        <ItemPreviewModal
          itemId={previewItemId}
          lineItem={previewLineItem}
          isSubcontracted={Boolean(previewLineItem?.is_subcontracted)}
          subcontractDocument={previewLineItem?.subcontract_document ?? null}
          lineLeadTime={
            (previewLineItem as any)?.lead_time ||
            (previewLineItem as any)?.leadTime ||
            null
          }
          onClose={() => {
            setPreviewItemId(null);
            setPreviewLineItem(null);
          }}
        />
      )}
      {docSharePrompt &&
        createPortal(
          <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/40 p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="apply-doc-title"
              className="w-full max-w-[420px] rounded-3xl bg-white px-8 py-8 text-center shadow-2xl"
            >
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#FDECEC]">
                <FileText className="h-7 w-7 text-[#E11D48]" strokeWidth={1.75} />
              </div>
              <h2 id="apply-doc-title" className="text-[22px] font-semibold text-[#2b3340]">
                Apply to all Items?
              </h2>
              <p className="mx-auto mt-3 max-w-[340px] text-[15px] leading-relaxed text-[#8b93a1]">
                Are you sure you want to apply this document to other line items? Selecting Yes lets you mark those items. Add These will attach this document to each one you choose.
              </p>
              <div className="mt-8 flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={() => setDocSharePrompt(null)}
                  className="h-12 min-w-[140px] rounded-full border border-gray-200 bg-white px-8 text-[15px] font-semibold text-[#4b5563] hover:bg-gray-50"
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDocSharePicking(docSharePrompt);
                    setDocShareSelected(new Set());
                    setDocSharePrompt(null);
                  }}
                  className="h-12 min-w-[140px] rounded-full bg-[#A00000] px-8 text-[15px] font-semibold text-white hover:bg-[#800000]"
                >
                  Yes
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </FormSection>
  );
};
