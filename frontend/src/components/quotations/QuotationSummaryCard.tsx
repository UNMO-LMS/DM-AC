import { isPromotedTemporaryLine } from "../../lib/promotedTemporaryLine";
import { TagField } from "../workflow/TagGate";
import { SegmentedControl } from "../ui/segmented-control";
import { ShineBorder } from "../ui/honest-shine-border";
import React, { useMemo, useRef, useState } from "react";
import { Plus, X, ChevronDown, Package, FilePen, Handshake, Clock, AlertTriangle, Check } from "lucide-react";
import { AnimatedTrash } from "../ui/animated-icons/AnimatedTrash";
import type { QuotationLineItem } from "../../types/quotation.types";
import {
  formatMoney,
  getCurrencySymbol,
  resolveLineRawTotal,
  type DiscountType,
} from "../../lib/quotationMath";
import {
  resolveShippingTotal,
  shippingQtyForDisplay,
  type ShippingCostMode,
} from "../../lib/shippingCostMode";
import {
  certificationQtyForDisplay,
  resolveCertificationTotal,
  type CertificationCostMode,
} from "../../lib/certificationCostMode";
import { AdjustmentAmountCell } from "./AdjustmentAmountCell";
import { SpotlightButton } from "../ui/button-2";
import { type LayoutListIconHandle } from "../ui/animated-icons/LayoutListIcon";
import { type NotebookPenIconHandle } from "../ui/animated-icons/NotebookPenIcon";
import { type MenuIconHandle } from "../ui/animated-icons/MenuIcons";
import { QuotationAnchoredMenu } from "./QuotationAnchoredMenu";
import {
  isCatalogQuotationLine,
  isManualQuotationLine,
  isSubcontractQuotationLine,
  usesQuotationLineInspector,
} from "../../lib/quotationCatalogLine";
import { quotationLineHasSupportingDocument } from "../../lib/itemDetailUtils";

interface Props {
  items: QuotationLineItem[];
  currencyCode?: string;
  quotationStatus?: string;
  /** change7: Partially Won picker khula ho to line ka Won/Pending isi selection se dikhao */
  wonSelectionPreview?: Record<string, boolean> | null;
  readOnly?: boolean;

  // Adjustments & Financials
  discountEnabled?: boolean;
  discountType?: DiscountType;
  discountValue?: number;
  discountAmount?: number;
  onDiscountChange?: (enabled: boolean, type: DiscountType, value: number) => void;

  certificationCharge?: number;
  certificationCostMode?: CertificationCostMode;
  onCertificationChargeChange?: (val: number) => void;
  onCertificationCostModeChange?: (mode: CertificationCostMode) => void;

  shippingCost?: number;
  shippingCostMode?: ShippingCostMode;
  onShippingCostChange?: (val: number) => void;
  onShippingCostModeChange?: (mode: ShippingCostMode) => void;

  includeTax?: boolean;
  onIncludeTaxChange?: (include: boolean) => void;
  documentMarkupPct?: number;

  // Actions
  onOpenCreateItem: () => void;
  onOpenCreateManualItem: () => void;
  onOpenCreateSubcontract: () => void;
  onOpenCreateTemporaryItem?: () => void;
  onRemoveItem: (key: string) => void;
  onUpdateItem?: (key: string, patch: Partial<QuotationLineItem>) => void;
  onEditItem?: (item: QuotationLineItem) => void;
  selectedItemKey?: string | null;
  onSelectItem?: (item: QuotationLineItem) => void;
  /** Sales order lines with jobs — qty/price/markup/delete locked (matches canvas). */
  lockedItemKeys?: ReadonlySet<string> | string[];
}

export const QuotationSummaryCard: React.FC<Props> = ({
  items,
  currencyCode = "GBP",
  quotationStatus = "",
  wonSelectionPreview = null,
  readOnly = false,
  discountEnabled = false,
  discountType = "percent",
  discountValue = 10,
  discountAmount = 0,
  onDiscountChange,
  certificationCharge = 0,
  certificationCostMode = "per_item",
  onCertificationChargeChange,
  onCertificationCostModeChange,
  shippingCost = 0,
  shippingCostMode = "per_shipment",
  onShippingCostChange,
  onShippingCostModeChange,
  includeTax = false,
  onIncludeTaxChange,
  documentMarkupPct = 0,
  onOpenCreateItem,
  onOpenCreateManualItem,
  onOpenCreateSubcontract,
  onOpenCreateTemporaryItem,
  onRemoveItem,
  onUpdateItem,
  onEditItem,
  selectedItemKey = null,
  onSelectItem,
  lockedItemKeys,
}) => {
  const lockedKeySet = useMemo(() => {
    if (!lockedItemKeys) return new Set<string>();
    return new Set(Array.from(lockedItemKeys, (key) => String(key)));
  }, [lockedItemKeys]);
  const isLineJobLocked = (item: QuotationLineItem) => lockedKeySet.has(String(item.key));

  const [adjustmentMenuOpen, setAdjustmentMenuOpen] = useState(false);
  const [addItemMenuOpen, setAddItemMenuOpen] = useState(false);
  const adjustmentMenuRef = useRef<HTMLDivElement>(null);
  const addItemMenuRef = useRef<HTMLDivElement>(null);
  const catalogueIconRef = useRef<LayoutListIconHandle>(null);
  const manualIconRef = useRef<NotebookPenIconHandle>(null);
  const iconRefs = useRef<Record<string, MenuIconHandle | null>>({});
  const playIcon = (k?: string) => {
    if (k === "catalogue") catalogueIconRef.current?.startAnimation();
    else if (k === "manual") manualIconRef.current?.startAnimation();
    else if (k) iconRefs.current[k]?.startAnimation();
  };
  const stopIcon = (k?: string) => {
    if (k === "catalogue") catalogueIconRef.current?.stopAnimation();
    else if (k === "manual") manualIconRef.current?.stopAnimation();
    else if (k) iconRefs.current[k]?.stopAnimation();
  };

  // Compute live financials matching system formulas
  const lineCount = items.length;
  const fallbackMarkupPct = Number(documentMarkupPct) || 0;
  const resolveSummaryLineMarkup = (it: QuotationLineItem) => {
    const raw = (it as any).markup_pct ?? (it as any).markupPct;
    if (raw !== undefined && raw !== null && raw !== "") {
      const explicit = Number(raw);
      if (Number.isFinite(explicit) && explicit >= 0) return explicit;
    }
    return fallbackMarkupPct;
  };
  const itemsSubtotalBeforeMarkup = items.reduce(
    (acc, it) => acc + resolveLineRawTotal(it),
    0
  );
  const itemsSubtotalWithMarkup = items.reduce(
    (acc, it) => acc + resolveLineRawTotal(it) * (1 + resolveSummaryLineMarkup(it) / 100),
    0
  );
  const totalMarkupAmount = itemsSubtotalWithMarkup - itemsSubtotalBeforeMarkup;
  const averageMarkupPct =
    itemsSubtotalBeforeMarkup > 0
      ? Math.round((totalMarkupAmount / itemsSubtotalBeforeMarkup) * 100)
      : fallbackMarkupPct;

  // Adjustments totals
  const totalShipping = resolveShippingTotal(shippingCost, lineCount, shippingCostMode);
  const shippingQty = shippingQtyForDisplay(lineCount, shippingCostMode);
  const totalCertification = resolveCertificationTotal(
    certificationCharge,
    lineCount,
    certificationCostMode
  );
  const certificationQty = certificationQtyForDisplay(lineCount, certificationCostMode);
  const moneySym = getCurrencySymbol(currencyCode);

  // Prefer percent discounts (capped at 100%); fall back to resolved GBP amount.
  const effectiveDiscount = discountEnabled
    ? Math.max(
        0,
        discountAmount > 0
          ? discountAmount
          : discountType === "percent"
            ? Math.min(100, Math.max(0, Number(discountValue) || 0)) *
              (itemsSubtotalWithMarkup / 100)
            : Number(discountValue) || 0
      )
    : 0;
  const discountPercentDisplay =
    discountType === "percent"
      ? Math.min(100, Math.max(0, Number(discountValue) || 0))
      : itemsSubtotalWithMarkup > 0 && effectiveDiscount > 0
        ? Math.round((effectiveDiscount / itemsSubtotalWithMarkup) * 1000) / 10
        : 0;

  // Taxable Base & Tax
  const taxableBase = Math.max(
    0,
    itemsSubtotalWithMarkup + totalShipping + totalCertification - effectiveDiscount
  );
  const taxRate = 0.2;
  const tax = includeTax ? taxableBase * taxRate : 0;
  const finalTotal = taxableBase + tax;

  const hasAdjustments =
    discountEnabled || certificationCharge > 0 || shippingCost > 0;

  const statusLower = String(quotationStatus || "").toLowerCase().trim();
  const showPartialWonLineState =
    statusLower === "partially won" || statusLower === "partially_won";

  // change7: picker khula ho (ya abhi select nahi hui) to line Pending dikhe, Won nahi
  const lineIsPending = (it: QuotationLineItem): boolean =>
    wonSelectionPreview && it.key in wonSelectionPreview
      ? wonSelectionPreview[it.key] !== true
      : it.isWon === false;

  const getItemBadge = (it: QuotationLineItem) => {
    if (it.is_subcontracted || it.pricingMode === "subcon") {
      return <span className="q-line-badge q-line-badge--subcon">Sub Contract</span>;
    }
    /* change85: temporary line SO me permanent hui to "Manual Item" nahi, Catalog dikhao */
    const promotedFromTemp =
      Boolean(it.itemId) &&
      String((it as any).notes ?? (it as any).item_notes ?? "").includes("Promoted from temporary line");
    if (!promotedFromTemp && (it.pricingMode === "manual" || (it as any).isManual)) {
      return <span className="q-line-badge q-line-badge--manual">Manual Item</span>;
    }
    const catalogActive = String(it.item?.status || "").trim() === "Active";
    if (
      !catalogActive &&
      ((it as any).isTemporary ||
        (it as any).temporary_item_id ||
        (it as any).pricingMode === "temporary" ||
        it.item?.status === "Draft")
    ) {
      return <span className="q-line-badge q-line-badge--temporary">Temporary Item</span>;
    }
    return isPromotedTemporaryLine(it as any) ? (<span className="q-line-badge q-line-badge--catalog">Material</span>) : (<span className="q-line-badge q-line-badge--catalog">Catalog</span>);
  };

  return (
    <div
      className={`q-quotation-card q-quotation-card--flush space-y-4${discountEnabled ? " q-sum--acct" : ""}`}
      data-q-keep-item-selection
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="q-card-title-lg">Summary</h2>

        {!readOnly && (
          <div className="q-summary-actions flex flex-wrap items-center gap-3">
            {/* + Add adjustment Dropdown */}
            <div className="relative" ref={adjustmentMenuRef}>
              <SpotlightButton
                type="button"
                variant="secondary"
                onClick={() => {
                  setAdjustmentMenuOpen(!adjustmentMenuOpen);
                  setAddItemMenuOpen(false);
                }}
                className={`q-action-btn-secondary px-3 py-1 bg-[#F1F5F9] border border-[#cbd5e1] rounded hover:bg-slate-200 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs ${adjustmentMenuOpen ? "ring-2 ring-[#a00000]/20 border-[#a00000]/40" : ""}`}
              >
                <Plus className="q-btn-plus w-3 h-3 shrink-0 text-slate-600" />
                <span>Add adjustment</span>
                <ChevronDown
                  className={`w-3 h-3 shrink-0 opacity-90 text-slate-600 q-add-item-chevron ${adjustmentMenuOpen ? "q-add-item-chevron--open" : ""}`}
                />
              </SpotlightButton>

              <QuotationAnchoredMenu
                anchorRef={adjustmentMenuRef}
                isOpen={adjustmentMenuOpen}
                onClose={() => setAdjustmentMenuOpen(false)}
                maxHeight={320}
                minPanelWidth={260}
                exitMs={280}
                className="q-sum-menu"
              >
                <div className="w-full py-1.5 divide-y divide-gray-100">
                  <div
                    className="px-4 py-2.5 flex items-center justify-between"
                    onMouseEnter={() => playIcon("discount")}
                    onMouseLeave={() => stopIcon("discount")}
                    onFocus={() => playIcon("discount")}
                    onBlur={() => stopIcon("discount")}
                  >
                    <span className="q-anchored-menu__option-leading">
                      <span className="q-anchored-menu__option-label">Discount</span>
                    </span>
                    {discountEnabled ? (
                      <span className="q-adj-added">
                        <Check aria-hidden strokeWidth={3} />
                        Added
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const starter =
                            discountType === "percent" && discountValue > 0 && discountValue <= 100
                              ? discountValue
                              : 10;
                          onDiscountChange?.(true, "percent", starter);
                          setAdjustmentMenuOpen(false);
                        }}
                        className="q-adj-add-btn"
                      >
                        <Plus className="q-adj-add-plus" aria-hidden strokeWidth={2.5} />
                        <span>Add</span>
                      </button>
                    )}
                  </div>

                  {/* Certification Fee Option */}
                  <div
                    className="px-4 py-2.5 flex items-center justify-between"
                    onMouseEnter={() => playIcon("certification")}
                    onMouseLeave={() => stopIcon("certification")}
                    onFocus={() => playIcon("certification")}
                    onBlur={() => stopIcon("certification")}
                  >
                    <span className="q-anchored-menu__option-leading">
                      <span className="q-anchored-menu__option-label">Certification Fee</span>
                    </span>
                    {certificationCharge > 0 ? (
                      <span className="q-adj-added">
                        <Check aria-hidden strokeWidth={3} />
                        Added
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onCertificationChargeChange?.(50);
                          setAdjustmentMenuOpen(false);
                        }}
                        className="q-adj-add-btn"
                      >
                        <Plus className="q-adj-add-plus" aria-hidden strokeWidth={2.5} />
                        <span>Add</span>
                      </button>
                    )}
                  </div>

                  {/* Shipping Cost Option */}
                  <div
                    className="px-4 py-2.5 flex items-center justify-between"
                    onMouseEnter={() => playIcon("shipping")}
                    onMouseLeave={() => stopIcon("shipping")}
                    onFocus={() => playIcon("shipping")}
                    onBlur={() => stopIcon("shipping")}
                  >
                    <span className="q-anchored-menu__option-leading">
                      <span className="q-anchored-menu__option-label">Shipping Cost</span>
                    </span>
                    {shippingCost > 0 ? (
                      <span className="q-adj-added">
                        <Check aria-hidden strokeWidth={3} />
                        Added
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onShippingCostChange?.(100);
                          setAdjustmentMenuOpen(false);
                        }}
                        className="q-adj-add-btn"
                      >
                        <Plus className="q-adj-add-plus" aria-hidden strokeWidth={2.5} />
                        <span>Add</span>
                      </button>
                    )}
                  </div>
                </div>
              </QuotationAnchoredMenu>
            </div>

            <div className="relative" ref={addItemMenuRef}>
              <SpotlightButton
                type="button"
                variant="primary"
                onClick={() => {
                  setAddItemMenuOpen(!addItemMenuOpen);
                  setAdjustmentMenuOpen(false);
                }}
                className={`q-action-btn-primary px-3 py-1 text-white bg-[#a00000] rounded hover:bg-[#8a0000] transition-colors shadow-2xs cursor-pointer flex items-center justify-center gap-1.5 ${addItemMenuOpen ? "ring-2 ring-white/30" : ""}`}
              >
                <Plus className="q-btn-plus w-3 h-3 shrink-0" />
                <span>Add Item</span>
                <ChevronDown
                  className={`w-3 h-3 shrink-0 opacity-90 q-add-item-chevron ${addItemMenuOpen ? "q-add-item-chevron--open" : ""}`}
                />
              </SpotlightButton>

              <QuotationAnchoredMenu
                anchorRef={addItemMenuRef}
                isOpen={addItemMenuOpen}
                onClose={() => setAddItemMenuOpen(false)}
                align="right"
                minPanelWidth={232}
                exitMs={280}
                className="q-sum-menu"
                panelRole="menu"
              >
                <div className="q-anchored-menu__list">
                  {[
                    { label: "Add catalogue Item", icon: Package, anim: "catalogue" as const, onClick: onOpenCreateItem },
                    { label: "Add manual Item", icon: FilePen, anim: "manual" as const, onClick: onOpenCreateManualItem },
                    { label: "Add Subcontract Item", icon: Handshake, anim: "subcontract" as const, onClick: onOpenCreateSubcontract },
                    { label: "Create temporary item", icon: Clock, anim: "temporary" as const, onClick: () => onOpenCreateTemporaryItem?.() },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      role="menuitem"
                      className="q-anchored-menu__option q-anchored-menu__option--action"
                      onMouseEnter={() => playIcon(item.anim)}
                      onMouseLeave={() => stopIcon(item.anim)}
                      onFocus={() => playIcon(item.anim)}
                      onBlur={() => stopIcon(item.anim)}
                      onClick={() => {
                        item.onClick();
                        setAddItemMenuOpen(false);
                      }}
                    >
                      <span className="q-anchored-menu__option-leading">
                        <span className="q-anchored-menu__option-label">{item.label}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </QuotationAnchoredMenu>
            </div>
          </div>
        )}
      </div>

      {/* File attachment alert for manual items */}
      {(() => {
        const missingManualLines = items.filter(
          (it) => isManualQuotationLine(it) && !quotationLineHasSupportingDocument(it)
        );
        if (missingManualLines.length === 0) return null;
        return (
          <div className="mx-6 mb-3 p-3 rounded-xl bg-amber-50/90 border border-amber-300 text-amber-950 text-xs flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span className="font-medium truncate">
                File attachment required for <strong>{missingManualLines.length} manual item{missingManualLines.length === 1 ? "" : "s"}</strong> ({missingManualLines.map((m) => m.item_title || "Manual item").join(", ")}).
              </span>
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={() => {
                  const first = missingManualLines[0];
                  if (first) onEditItem?.(first);
                }}
                className="shrink-0 px-2.5 py-1 text-[11px] font-bold text-amber-900 bg-amber-200/80 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
              >
                Attach File
              </button>
            )}
          </div>
        );
      })()}

      {/* Items Table */}
      <div className="q-summary-table-wrap">
        {items.length === 0 ? (
          <div className="q-summary-empty-bar">No List Items Added</div>
        ) : (
          <table className="q-summary-table">
            <colgroup>
              <col style={{ width: "9%" }} />
              <col style={{ width: !readOnly ? "31%" : "37%" }} />
              <col style={{ width: "15%" }} />
              <col style={{ width: "11%" }} />
              <col style={{ width: "14%" }} />
              <col style={{ width: "14%" }} />
              {!readOnly && <col style={{ width: "6%" }} />}
            </colgroup>
            <thead>
              <tr>
                <th className="text-center pl-2">#</th>
                <th className="text-left px-2">List Item</th>
                <th className="text-right px-2">Unit Price</th>
                <th className="text-center px-1">Quantity</th>
                <th className="text-right px-2">Markup %</th>
                <th className="text-right px-2">Total</th>
                {!readOnly && <th className="text-center" aria-label="Remove" />}
              </tr>
            </thead>
            <tbody>
              {items.map((it, idx) => {
                const qty = Number(it.quantity) || 1;
                const unitPrice = Number(it.price) || 0;
                const lineMarkupPct = resolveSummaryLineMarkup(it);
                const total =
                  unitPrice > 0
                    ? Math.round(unitPrice * qty * (1 + lineMarkupPct / 100) * 100) / 100
                    : Math.round(resolveLineRawTotal(it) * (1 + lineMarkupPct / 100) * 100) / 100;
                const markup = `${lineMarkupPct} %`;
                const isCatalog = isCatalogQuotationLine(it);
                const isManual = isManualQuotationLine(it);
                const isSubcon = isSubcontractQuotationLine(it);
                const opensInspector = usesQuotationLineInspector(it);
                const isSelected = selectedItemKey === it.key;
                const lineJobLocked = isLineJobLocked(it);
                const itemTooltip = [it.item_title || "Untitled Item", it.item_subtitle]
                  .filter(Boolean)
                  .join("\n");

                return (
                  <tr
                    key={it.key}
                    onClick={() => {
                      if (readOnly) {
                        if (onSelectItem) onSelectItem(it);
                        return;
                      }
                      if (opensInspector) {
                        onSelectItem?.(it);
                      } else if (onSelectItem) {
                        onSelectItem(it);
                      } else {
                        onEditItem?.(it);
                      }
                    }}
                    className={`group transition-colors ${isSelected ? "q-summary-row--selected" : ""
                      } ${!readOnly || onSelectItem ? "cursor-pointer q-summary-row--clickable" : ""}`}
                    tabIndex={!readOnly || onSelectItem ? 0 : undefined}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        e.currentTarget.click();
                      }
                    }}
                  >
                    <td className="text-center q-table-cell q-table-cell--muted">
                      <div className="q-row-index">
                        <span>{idx + 1}</span>
                      </div>
                      {!readOnly || onSelectItem ? (
                        <ShineBorder
                          className="q-row-shine"
                          borderWidth={2}
                          duration={isSelected ? 10 : 12}
                          colors={
                            isSelected
                              ? ["#ffffff", "#fecaca", "#fde68a", "#fdba74", "#fda4af"]
                              : ["#a00000", "#ef4444", "#fb923c", "#fbbf24", "#fb7185", "#fca5a5"]
                          }
                        />
                      ) : null}
                    </td>

                    <td
                      className="q-table-cell text-left q-summary-list-cell"
                      title={itemTooltip}
                    >
                      <div className="q-line-item-row1" title={itemTooltip}>
                        <span
                          className="q-line-title q-line-item-title"
                          title={itemTooltip}
                        >
                          {it.item_title || "Untitled Item"}
                        </span>
                        {getItemBadge(it)}
                        {isManual && !quotationLineHasSupportingDocument(it) && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-300">
                            ⚠ Doc Required
                          </span>
                        )}
                        {showPartialWonLineState && lineIsPending(it) ? (
                          <span className="q-line-badge q-line-badge--pending">Pending</span>
                        ) : null}
                        {showPartialWonLineState && !lineIsPending(it) ? (
                          <span className="q-line-badge q-line-badge--won">
                            Won{it.quantity ? ` · qty ${it.quantity}` : ""}
                          </span>
                        ) : null}
                        {showPartialWonLineState &&
                          lineIsPending(it) &&
                          (it.priceTiers || []).length > 0 ? (
                          <span className="q-line-badge q-line-badge--price-break">Price breaks</span>
                        ) : null}
                      </div>
                      {it.item_subtitle && (
                        <p
                          className="q-line-subtitle truncate"
                          title={itemTooltip}
                        >
                          {it.item_subtitle}
                        </p>
                      )}
                    </td>

                      <td className="text-right q-table-cell--money px-2">
                        {!readOnly &&
                          !lineJobLocked &&
                          !isCatalog &&
                          !isManual &&
                          !isSubcon &&
                          (it.pricingMode === "manual" ||
                            it.pricingMode === "subcon" ||
                            it.is_subcontracted ||
                            (it as any).isTemporary ||
                            (it as any).isManual) ? (
                          <div
                            className="flex items-center justify-end gap-1 min-w-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="q-table-cell--muted shrink-0">{moneySym}</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={it.price ?? 0}
                              onChange={(e) =>
                                onUpdateItem?.(it.key, {
                                  price: parseFloat(e.target.value) || 0,
                                })
                              }
                              className="w-16 text-right border-0 outline-none bg-transparent p-0"
                            />
                          </div>
                        ) : (
                          formatMoney(unitPrice, currencyCode)
                        )}
                      </td>

                      {/* Quantity */}
                      <td className="text-center q-table-cell">
                        {!readOnly && !lineJobLocked ? (
                          <div
                            className={`q-summary-cell-input q-summary-cell-input--qty${isSelected ? " q-summary-cell-input--on-selected" : ""
                              }`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="number"
                              min="1"
                              value={it.quantity || 1}
                              onChange={(e) =>
                                onUpdateItem?.(it.key, {
                                  quantity: Math.max(1, parseInt(e.target.value) || 1),
                                })
                              }
                              className="q-summary-inline-input"
                            />
                          </div>
                        ) : (
                          it.quantity || 1
                        )}
                      </td>

                      {/* Markup % */}
                      <td className="text-right q-table-cell px-2">
                        {!readOnly && !lineJobLocked ? (
                          <div
                            className={`q-summary-cell-input q-summary-cell-input--markup${
                              isSelected ? " q-summary-cell-input--on-selected" : ""
                            }`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={it.markup_pct ?? 0}
                              onChange={(e) =>
                                onUpdateItem?.(it.key, {
                                  markup_pct: parseFloat(e.target.value) || 0,
                                })
                              }
                              className="q-summary-inline-input"
                            />
                            <span className="q-summary-cell-input__pct">%</span>
                          </div>
                        ) : (
                          markup
                        )}
                      </td>

                      <td className="text-right q-table-cell--money font-normal q-summary-total-cell px-2">
                        {formatMoney(total, currencyCode)}
                      </td>

                      {!readOnly && (
                        <td
                          className="text-center q-summary-delete-cell"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {!lineJobLocked ? (
                            <button
                              type="button"
                              onClick={() => onRemoveItem(it.key)}
                              className={`q-row-delete p-0.5 rounded transition-all cursor-pointer inline-flex items-center justify-center opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 ${
                                isSelected
                                  ? "q-row-delete--selected-row text-[#fecaca] hover:text-white hover:bg-white/15"
                                  : "text-[#94a3b8] hover:text-[#a00000] hover:bg-red-50"
                              }`}
                              title="Remove line"
                            >
                              <AnimatedTrash size={14} />
                            </button>
                          ) : null}
                        </td>
                      )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* FEE & COST ADJUSTMENTS Section */}
      {hasAdjustments && (
        <div className="pt-2">
          <p className="q-fee-adjustments__heading">Fee &amp; Cost Adjustments</p>

          <div className="q-fee-adjustments__list">
            {discountEnabled && (
              <TagField sectionKey="quotation_items" fieldKey="discount" label="Discount">
              <div
                className={`q-adjustment-card q-adjustment-card--discount q-adjustment-card--aligned${readOnly ? " is-readonly" : ""
                  }`}
              >
                <div className="q-adjustment-card__gutter" aria-hidden />
                <div className="q-adjustment-card__main">
                  <div className="q-adjustment-card__title-row">
                    <span className="q-adjustment-card__title">Discount</span>
                    <span className="q-adjustment-pill q-adjustment-pill--discount">
                      {discountPercentDisplay > 0
                        ? `Standard ${discountPercentDisplay}%`
                        : "Standard"}
                    </span>
                  </div>
                  <p className="q-adjustment-card__desc">
                    Commercial discount reduction applied to line total
                  </p>
                </div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--amount">
                  <AdjustmentAmountCell
                    value={
                      discountType === "percent"
                        ? Math.min(100, Number(discountValue) || 0)
                        : Number(discountValue) || 0
                    }
                    currencyCode={currencyCode}
                    readOnly={readOnly}
                    ariaLabel={discountType === "percent" ? "Discount percent" : "Discount amount"}
                    mode={discountType === "percent" ? "percent" : "amount"}
                    max={discountType === "percent" ? 100 : undefined}
                    onChange={(val) =>
                      onDiscountChange?.(
                        true,
                        discountType === "percent" ? "percent" : "amount",
                        val
                      )
                    }
                  />
                </div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--qty q-adjustment-metrics__col--muted">
                  —
                </div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--muted">—</div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--total q-adjustment-metrics__col--discount-total">
                  {formatMoney(effectiveDiscount, currencyCode)}
                </div>
                {!readOnly ? (
                  <button
                    type="button"
                    onClick={() => onDiscountChange?.(false, "percent", 0)}
                    className="q-adjustment-remove"
                    title="Remove discount"
                    aria-label="Remove discount"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={2} />
                  </button>
                ) : null}
              </div>
              </TagField>
            )}

            {certificationCharge > 0 && (
              <TagField sectionKey="quotation_items" fieldKey="certification_charge" label="Certification Charge">
              <div
                className={`q-adjustment-card q-adjustment-card--certification q-adjustment-card--certification-mode q-adjustment-card--aligned${readOnly ? " is-readonly" : ""
                  }`}
              >
                <div className="q-adjustment-card__gutter" aria-hidden />
                <div className="q-adjustment-card__main">
                  <div className="q-adjustment-card__title-row">
                    <span className="q-adjustment-card__title">Certification Fee</span>
                    <span className="q-adjustment-pill q-adjustment-pill--certification">
                      {certificationCostMode === "overall"
                        ? "Overall charge"
                        : `${formatMoney(certificationCharge, currencyCode)} / item`}
                    </span>
                  </div>
                  <SegmentedControl
                    aria-label="Certification charge scope"
                    tone="blue"
                    className="mt-1.5"
                    disabled={readOnly}
                    value={certificationCostMode}
                    onValueChange={(v) => onCertificationCostModeChange?.(v)}
                    options={[
                      { value: "per_item" as const, label: "Per Item" },
                      { value: "overall" as const, label: "Overall" },
                    ]}
                  />
                </div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--amount">
                  <AdjustmentAmountCell
                    value={certificationCharge}
                    currencyCode={currencyCode}
                    readOnly={readOnly}
                    ariaLabel="Certification rate"
                    onChange={(val) => onCertificationChargeChange?.(val)}
                  />
                </div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--qty">
                  {certificationQty}
                </div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--muted">—</div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--total">
                  {formatMoney(totalCertification, currencyCode)}
                </div>
                {!readOnly ? (
                  <button
                    type="button"
                    onClick={() => onCertificationChargeChange?.(0)}
                    className="q-adjustment-remove"
                    title="Remove certification fee"
                    aria-label="Remove certification fee"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={2} />
                  </button>
                ) : null}
              </div>
              </TagField>
            )}

            {shippingCost > 0 && (
              <TagField sectionKey="quotation_items" fieldKey="shipping_cost" label="Shipping Cost">
              <div
                className={`q-adjustment-card q-adjustment-card--shipping q-adjustment-card--shipping-mode q-adjustment-card--aligned${readOnly ? " is-readonly" : ""
                  }`}
                data-plumb-id="frame"
              >
                <div className="q-adjustment-card__gutter" aria-hidden />
                <div className="q-adjustment-card__main">
                  <div className="q-adjustment-card__title-row">
                    <span className="q-adjustment-card__title" data-plumb-id="shipping-cost">
                      Shipping Cost
                    </span>
                    <span className="q-adjustment-pill q-adjustment-pill--shipping-mode">
                      {shippingCostMode === "overall"
                        ? "Overall charge"
                        : `${formatMoney(shippingCost, currencyCode)} / shipment`}
                    </span>
                  </div>
                  <SegmentedControl
                    aria-label="Shipping charge scope"
                    data-plumb-id="interactive-segmented-pill-switch"
                    tone="purple"
                    className="mt-1.5"
                    disabled={readOnly}
                    value={shippingCostMode}
                    onValueChange={(v) => onShippingCostModeChange?.(v)}
                    options={[
                      { value: "per_shipment" as const, label: "Per Shipment" },
                      { value: "overall" as const, label: "Overall" },
                    ]}
                  />
                </div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--amount">
                  <AdjustmentAmountCell
                    value={shippingCost}
                    currencyCode={currencyCode}
                    readOnly={readOnly}
                    ariaLabel="Shipping rate"
                    onChange={(val) => onShippingCostChange?.(val)}
                  />
                </div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--qty">
                  {shippingQty}
                </div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--muted">—</div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--total q-adjustment-metrics__col--shipping-total">
                  {formatMoney(totalShipping, currencyCode)}
                </div>
                {!readOnly ? (
                  <button
                    type="button"
                    onClick={() => onShippingCostChange?.(0)}
                    className="q-adjustment-remove"
                    title="Remove shipping cost"
                    aria-label="Remove shipping cost"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={2} />
                  </button>
                ) : null}
              </div>
              </TagField>
            )}
          </div>
        </div>
      )}

      {items.length > 0 ? (
        <div className="q-summary-footer">
          <TagField sectionKey="quotation_items" fieldKey="include_tax" label="Tax">
          <div className="q-vat-card">
            <div className="q-vat-card__copy">
              <p className="q-vat-card__title">Apply Fixed VAT</p>
              <span className="q-vat-card__rate">20% Standard Rate</span>
            </div>

            <button
              type="button"
              role="switch"
              disabled={readOnly}
              aria-checked={includeTax}
              aria-label="Apply Fixed VAT"
              onClick={() => onIncludeTaxChange?.(!includeTax)}
              className="q-vat-toggle"
            >
              <span className="q-vat-toggle__knob" />
            </button>
          </div>
          </TagField>

          <div className="q-fin-breakdown space-y-1.5 text-right">
            {/* Subtotal */}
            <div className="flex items-center justify-between gap-6">
              <span className="q-fin-label q-fin-label--emphasis">Subtotal</span>
              <span className="q-fin-value">
                {formatMoney(itemsSubtotalWithMarkup, currencyCode)}
              </span>
            </div>

            {/* Discount */}
            {discountEnabled && (
              <div className="flex items-center justify-between gap-6">
                <div className="flex items-center gap-1.5">
                  <span className="q-fin-label">Discount</span>
                  <span className="bg-[#FEF3C7] text-[#D97706] text-[10px] font-semibold px-1.5 py-0.2 rounded">
                    {discountPercentDisplay > 0 ? `${discountPercentDisplay}%` : "Amount"}
                  </span>
                </div>
                <span className="q-fin-value q-fin-value--neg">
                  {formatMoney(effectiveDiscount, currencyCode)}
                </span>
              </div>
            )}

            {/* Certification */}
            {certificationCharge > 0 && (
              <div className="flex items-center justify-between gap-6">
                <span className="q-fin-label">Certification Fee</span>
                <span className="q-fin-value">
                  {formatMoney(totalCertification, currencyCode)}
                </span>
              </div>
            )}

            {/* Shipping */}
            {shippingCost > 0 && (
              <div className="flex items-center justify-between gap-6">
                <span className="q-fin-label">Shipping Cost</span>
                <span className="q-fin-value">
                  {formatMoney(totalShipping, currencyCode)}
                </span>
              </div>
            )}

            {/* Tax */}
            <div className="flex items-center justify-between gap-6">
              <span className="q-fin-label">Tax</span>
              <span className="q-fin-value">
                {formatMoney(tax, currencyCode)}
              </span>
            </div>

            {/* Grand Total */}
            <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-6">
              <span className="q-fin-total-label">Total</span>
              <span className="q-fin-total-value">
                {formatMoney(finalTotal, currencyCode)}
              </span>
            </div>

            {/* Markup % */}
            <div className="flex items-center justify-between gap-6">
              <span className="q-fin-label">Markup %</span>
              <span className="q-fin-value text-[#334155]">{averageMarkupPct}%</span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
