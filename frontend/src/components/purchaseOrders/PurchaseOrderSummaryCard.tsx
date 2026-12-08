import React, { useRef, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { PurchaseOrderItemDto } from "../../types/purchaseOrder.types";
import { formatMoney, getCurrencySymbol, type DiscountType } from "../../lib/quotationMath";
import { resolveShippingTotal } from "../../lib/shippingCostMode";
import { resolveCertificationTotal } from "../../lib/certificationCostMode";
import { splitPoItemDescription } from "../../lib/catalogItemDisplay";
import { AdjustmentAmountCell } from "../quotations/AdjustmentAmountCell";
import { QuotationAnchoredMenu } from "../quotations/QuotationAnchoredMenu";

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

type Props = {
  items: PurchaseOrderItemDto[];
  currencyCode?: string;
  readOnly?: boolean;
  hidePricing?: boolean;
  selectedLineIndex?: number | null;
  onSelectLine?: (index: number) => void;
  onRemoveLine?: (index: number) => void;
  onUpdateLine?: (index: number, patch: Partial<PurchaseOrderItemDto>) => void;
  onOpenAddItem?: () => void;
  topSlot?: React.ReactNode;
  discountEnabled?: boolean;
  discountType?: DiscountType;
  discountValue?: number;
  discountAmount?: number;
  onDiscountChange?: (enabled: boolean, type: DiscountType, value: number) => void;
  certificationCharge?: number;
  onCertificationChargeChange?: (val: number) => void;
  shippingCost?: number;
  onShippingCostChange?: (val: number) => void;
  includeTax?: boolean;
  onIncludeTaxChange?: (include: boolean) => void;
  itemsSubtotal: number;
  taxAmount: number;
  grandTotal: number;
};

export const PurchaseOrderSummaryCard: React.FC<Props> = ({
  items,
  currencyCode = "GBP",
  readOnly = false,
  hidePricing = false,
  selectedLineIndex = null,
  onSelectLine,
  onRemoveLine,
  onUpdateLine,
  onOpenAddItem,
  topSlot,
  discountEnabled = false,
  discountValue = 0,
  discountAmount = 0,
  onDiscountChange,
  certificationCharge = 0,
  onCertificationChargeChange,
  shippingCost = 0,
  onShippingCostChange,
  includeTax = false,
  onIncludeTaxChange,
  itemsSubtotal,
  taxAmount,
  grandTotal,
}) => {
  const [adjustmentMenuOpen, setAdjustmentMenuOpen] = useState(false);
  const [certificationMode, setCertificationMode] = useState<"per_item" | "overall">("per_item");
  const [shippingMode, setShippingMode] = useState<"per_shipment" | "overall">("per_shipment");
  const adjustmentMenuRef = useRef<HTMLDivElement>(null);

  const lineCount = items.length;
  const totalShipping = resolveShippingTotal(shippingCost, lineCount, shippingMode);
  const totalCertification = resolveCertificationTotal(certificationCharge, lineCount, certificationMode);
  const effectiveDiscount = discountEnabled ? Math.max(0, discountAmount) : 0;
  const discountPercentDisplay =
    itemsSubtotal > 0 && effectiveDiscount > 0
      ? Math.round((effectiveDiscount / itemsSubtotal) * 1000) / 10
      : 0;

  const hasAdjustments = discountEnabled || certificationCharge > 0 || shippingCost > 0;
  const showFooter = !hidePricing;

  return (
    <div className="q-quotation-card q-quotation-card--flush space-y-4" data-q-keep-item-selection>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="q-card-title-lg">PO Items</h2>
        {!readOnly ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative" ref={adjustmentMenuRef}>
              <button
                type="button"
                onClick={() => setAdjustmentMenuOpen(!adjustmentMenuOpen)}
                className={`q-action-btn-secondary px-3 py-1 bg-[#F1F5F9] border border-[#cbd5e1] rounded hover:bg-slate-200 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs ${
                  adjustmentMenuOpen ? "ring-2 ring-[#a00000]/20 border-[#a00000]/40" : ""
                }`}
              >
                <Plus className="w-3 h-3 shrink-0 text-slate-600" />
                <span>Add adjustment</span>
              </button>
              <QuotationAnchoredMenu
                anchorRef={adjustmentMenuRef}
                isOpen={adjustmentMenuOpen}
                onClose={() => setAdjustmentMenuOpen(false)}
                maxHeight={320}
              >
                <div className="w-full py-1.5 divide-y divide-gray-100">
                  <div className="px-4 py-2.5 flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-900">Discount</span>
                    {discountEnabled ? (
                      <span className="text-[10px] font-semibold text-[#15803D] bg-[#DCFCE7] px-2 py-0.5 rounded-full">
                        Added
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const starter =
                            discountValue > 0
                              ? discountValue
                              : Math.round(itemsSubtotal * 0.1 * 100) / 100;
                          onDiscountChange?.(true, "amount", starter);
                          setAdjustmentMenuOpen(false);
                        }}
                        className="text-[11px] font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                      >
                        + Add
                      </button>
                    )}
                  </div>
                  <div className="px-4 py-2.5 flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-900">Certification Fee</span>
                    {certificationCharge > 0 ? (
                      <span className="text-[10px] font-semibold text-[#15803D] bg-[#DCFCE7] px-2 py-0.5 rounded-full">
                        Added
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onCertificationChargeChange?.(150);
                          setAdjustmentMenuOpen(false);
                        }}
                        className="text-[11px] font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                      >
                        + Add
                      </button>
                    )}
                  </div>
                  <div className="px-4 py-2.5 flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-900">Shipping Cost</span>
                    {shippingCost > 0 ? (
                      <span className="text-[10px] font-semibold text-[#15803D] bg-[#DCFCE7] px-2 py-0.5 rounded-full">
                        Added
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onShippingCostChange?.(150);
                          setAdjustmentMenuOpen(false);
                        }}
                        className="text-[11px] font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                      >
                        + Add
                      </button>
                    )}
                  </div>
                </div>
              </QuotationAnchoredMenu>
            </div>

            <button
              type="button"
              onClick={() => {
                setAdjustmentMenuOpen(false);
                onOpenAddItem?.();
              }}
              className="q-action-btn-primary px-3 py-1 text-white bg-[#a00000] rounded hover:bg-[#8a0000] transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-3 h-3 shrink-0" />
              <span>Add Item</span>
            </button>
          </div>
        ) : null}
      </div>

      {topSlot}

      <div className="q-summary-table-wrap">
        {items.length === 0 ? (
          <div className="q-summary-empty-bar">No List Items Added</div>
        ) : (
          <table className="q-summary-table">
            <colgroup>
              <col style={{ width: "4%" }} />
              <col style={{ width: !readOnly ? (hidePricing ? "56%" : "36%") : hidePricing ? "62%" : "42%" }} />
              {hidePricing ? null : <col style={{ width: "15%" }} />}
              <col style={{ width: "11%" }} />
              {hidePricing ? null : <col style={{ width: "14%" }} />}
              {!readOnly && <col style={{ width: "6%" }} />}
            </colgroup>
            <thead>
              <tr>
                <th className="text-center pl-2">#</th>
                <th className="text-left px-2">List Item</th>
                {hidePricing ? null : <th className="text-right px-2">Unit Price</th>}
                <th className="text-center px-1">Quantity</th>
                {hidePricing ? null : <th className="text-right px-2">Total</th>}
                {!readOnly && <th className="text-center" aria-label="Remove" />}
              </tr>
            </thead>
            <tbody>
              {items.map((it, idx) => {
                const { name, description } = splitPoItemDescription(it.itemDescription);
                const subtitle = String(it.itemSubtitle || "").trim();
                const secondary =
                  subtitle || (description && description !== name ? description : "");
                const isSelected = selectedLineIndex === idx;
                const title = name || it.itemDescription || "Item";

                return (
                  <tr
                    key={it.id ?? `line-${idx}`}
                    data-po-item-id={it.id ?? undefined}
                    onClick={() => {
                      onSelectLine?.(idx);
                    }}
                    className={`group transition-colors ${isSelected ? "q-summary-row--selected !bg-[#8B0000] text-white" : ""} ${
                      onSelectLine ? "cursor-pointer" : ""
                    }`}
                  >
                    <td className={`text-center q-table-cell ${isSelected ? "!text-white" : "q-table-cell--muted"}`}>{idx + 1}</td>
                    <td className="q-table-cell text-left q-summary-list-cell" title={title}>
                      <div className="q-line-item-row1">
                        <span className={`q-line-title q-line-item-title ${isSelected ? "!text-white font-semibold" : ""}`}>{title}</span>
                      </div>
                      {secondary ? (
                        <p className={`q-line-subtitle truncate ${isSelected ? "!text-white/80" : ""}`}>
                          {secondary}
                        </p>
                      ) : null}
                    </td>
                    {hidePricing ? null : (
                      <td className="text-right q-table-cell--money px-2">
                        {!readOnly && onUpdateLine ? (
                          <div
                            className={`q-summary-cell-input justify-end${
                              isSelected ? " q-summary-cell-input--on-selected" : ""
                            }`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="q-table-cell--muted shrink-0">{getCurrencySymbol(currencyCode)}</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className="q-summary-inline-input !text-right !max-w-[3rem]"
                              value={it.unitPrice ?? 0}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                const qty = Number(it.orderQuantity) || 1;
                                onUpdateLine(idx, { unitPrice: val, subtotal: round2(val * qty) });
                              }}
                            />
                          </div>
                        ) : (
                          <span className={isSelected ? "!text-white font-medium" : ""}>
                            {formatMoney(Number(it.unitPrice) || 0, currencyCode)}
                          </span>
                        )}
                      </td>
                    )}
                    <td className="text-center q-table-cell">
                      {!readOnly && onUpdateLine ? (
                        <div
                          className={`q-summary-cell-input q-summary-cell-input--qty${
                            isSelected ? " q-summary-cell-input--on-selected" : ""
                          }`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="number"
                            min="1"
                            className="q-summary-inline-input"
                            value={it.orderQuantity || 1}
                            onChange={(e) => {
                              const q = Math.max(1, parseInt(e.target.value, 10) || 1);
                              const price = Number(it.unitPrice) || 0;
                              onUpdateLine(idx, { orderQuantity: q, pieces: q, subtotal: round2(q * price) });
                            }}
                          />
                        </div>
                      ) : (
                        <span className={isSelected ? "!text-white font-medium" : ""}>
                          {it.orderQuantity || 0}
                        </span>
                      )}
                    </td>
                    {hidePricing ? null : (
                      <td className={`text-right q-table-cell--money font-normal q-summary-total-cell px-2 ${isSelected ? "!text-white font-semibold" : ""}`}>
                        {formatMoney(it.subtotal, currencyCode)}
                      </td>
                    )}
                    {!readOnly && onRemoveLine ? (
                      <td
                        className="text-center q-summary-delete-cell"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onRemoveLine(idx)}
                          className={`q-row-delete p-0.5 rounded transition-all cursor-pointer inline-flex items-center justify-center opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 ${
                            isSelected
                              ? "q-row-delete--selected-row !text-white hover:bg-white/20"
                              : "text-[#94a3b8] hover:text-[#a00000] hover:bg-red-50"
                          }`}
                          title="Remove line"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                        </button>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {hasAdjustments && showFooter ? (
        <div className="pt-2">
          <p className="q-fee-adjustments__heading">FEE &amp; COST ADJUSTMENTS</p>
          <div className="q-fee-adjustments__list space-y-2">
            {discountEnabled && (
              <div
                className={`q-adjustment-card q-adjustment-card--discount q-adjustment-card--aligned${
                  readOnly ? " is-readonly" : ""
                }`}
              >
                <div className="q-adjustment-card__gutter" aria-hidden />
                <div className="q-adjustment-card__main">
                  <div className="q-adjustment-card__title-row">
                    <span className="q-adjustment-card__title">Discount</span>
                    <span className="q-adjustment-pill q-adjustment-pill--discount">
                      {discountPercentDisplay > 0 ? `Standard ${discountPercentDisplay}%` : "Standard 10%"}
                    </span>
                  </div>
                  <p className="q-adjustment-card__desc">
                    Commercial discount reduction applied to line total
                  </p>
                </div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--amount">
                  <AdjustmentAmountCell
                    value={discountValue || 0}
                    currencyCode={currencyCode}
                    readOnly={readOnly}
                    ariaLabel="Discount amount"
                    onChange={(val) => onDiscountChange?.(true, "amount", val)}
                  />
                </div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--qty q-adjustment-metrics__col--muted">
                  1
                </div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--muted">—</div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--total q-adjustment-metrics__col--discount-total">
                  ({formatMoney(effectiveDiscount, currencyCode)})
                </div>
                {!readOnly ? (
                  <button
                    type="button"
                    onClick={() => onDiscountChange?.(false, "amount", 0)}
                    className="q-adjustment-remove"
                    title="Remove discount"
                    aria-label="Remove discount"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={2} />
                  </button>
                ) : null}
              </div>
            )}
            {certificationCharge > 0 && (
              <div
                className={`q-adjustment-card q-adjustment-card--certification q-adjustment-card--certification-mode q-adjustment-card--aligned${
                  readOnly ? " is-readonly" : ""
                }`}
              >
                <div className="q-adjustment-card__gutter" aria-hidden />
                <div className="q-adjustment-card__main">
                  <div className="q-adjustment-card__title-row">
                    <span className="q-adjustment-card__title">Certification Fee</span>
                    <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                      ISO &amp; Compliance
                    </span>
                  </div>
                  <p className="q-adjustment-card__desc">
                    ISO &amp; compliance sign-off and material testing
                  </p>
                  <div
                    className="q-shipping-mode-switch q-certification-mode-switch mt-1"
                    role="group"
                    aria-label="Certification charge scope"
                  >
                    <button
                      type="button"
                      className={`q-shipping-mode-switch__btn ${
                        certificationMode === "per_item" ? "is-active !bg-blue-600 !text-white" : ""
                      }`}
                      disabled={readOnly}
                      onClick={() => setCertificationMode("per_item")}
                    >
                      Per Shipment
                    </button>
                    <button
                      type="button"
                      className={`q-shipping-mode-switch__btn ${
                        certificationMode === "overall" ? "is-active !bg-blue-600 !text-white" : ""
                      }`}
                      disabled={readOnly}
                      onClick={() => setCertificationMode("overall")}
                    >
                      Overall
                    </button>
                  </div>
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
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--qty">1</div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--muted">—</div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--total font-semibold text-blue-700">
                  (+{formatMoney(totalCertification, currencyCode)})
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
            )}
            {shippingCost > 0 && (
              <div
                className={`q-adjustment-card q-adjustment-card--shipping q-adjustment-card--aligned${
                  readOnly ? " is-readonly" : ""
                }`}
              >
                <div className="q-adjustment-card__gutter" aria-hidden />
                <div className="q-adjustment-card__main">
                  <div className="q-adjustment-card__title-row">
                    <span className="q-adjustment-card__title">Shipping Cost</span>
                    <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
                      Express Logistics
                    </span>
                  </div>
                  <p className="q-adjustment-card__desc">
                    Courier delivery &amp; logistics handling fee
                  </p>
                  <div
                    className="q-shipping-mode-switch mt-1"
                    role="group"
                    aria-label="Shipping charge scope"
                  >
                    <button
                      type="button"
                      className={`q-shipping-mode-switch__btn ${
                        shippingMode === "per_shipment" ? "is-active !bg-indigo-600 !text-white" : ""
                      }`}
                      disabled={readOnly}
                      onClick={() => setShippingMode("per_shipment")}
                    >
                      Per Shipment
                    </button>
                    <button
                      type="button"
                      className={`q-shipping-mode-switch__btn ${
                        shippingMode === "overall" ? "is-active !bg-indigo-600 !text-white" : ""
                      }`}
                      disabled={readOnly}
                      onClick={() => setShippingMode("overall")}
                    >
                      Overall
                    </button>
                  </div>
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
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--qty">1</div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--muted">—</div>
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--total font-semibold text-indigo-700">
                  (+{formatMoney(totalShipping, currencyCode)})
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
            )}
          </div>
        </div>
      ) : null}

      {items.length > 0 && showFooter ? (
        <div className="q-summary-footer">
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

          <div className="q-fin-breakdown space-y-1.5 text-right">
            <div className="flex items-center justify-between gap-6">
              <span className="q-fin-label q-fin-label--emphasis">Subtotal</span>
              <span className="q-fin-value">{formatMoney(itemsSubtotal, currencyCode)}</span>
            </div>
            {discountEnabled && effectiveDiscount > 0 && (
              <div className="flex items-center justify-between gap-6">
                <div className="flex items-center gap-1.5">
                  <span className="q-fin-label">Discount</span>
                  <span className="bg-[#FEF3C7] text-[#D97706] text-[10px] font-semibold px-1.5 py-0.2 rounded">
                    {discountPercentDisplay > 0 ? `${discountPercentDisplay}%` : "10%"}
                  </span>
                </div>
                <span className="q-fin-value">({formatMoney(effectiveDiscount, currencyCode)})</span>
              </div>
            )}
            {certificationCharge > 0 && (
              <div className="flex items-center justify-between gap-6">
                <span className="q-fin-label">Certification Fee</span>
                <span className="q-fin-value font-medium text-blue-700">(+{formatMoney(totalCertification, currencyCode)})</span>
              </div>
            )}
            {shippingCost > 0 && (
              <div className="flex items-center justify-between gap-6">
                <span className="q-fin-label">Shipping Cost</span>
                <span className="q-fin-value font-medium text-indigo-700">(+{formatMoney(totalShipping, currencyCode)})</span>
              </div>
            )}
            {includeTax && (
              <div className="flex items-center justify-between gap-6">
                <div className="flex items-center gap-1.5">
                  <span className="q-fin-label">Tax</span>
                  <span className="bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-semibold px-1.5 py-0.2 rounded">
                    20% VAT
                  </span>
                </div>
                <span className="q-fin-value">{formatMoney(taxAmount, currencyCode)}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-6 pt-1 border-t border-gray-100">
              <span className="q-fin-label q-fin-label--total">Total</span>
              <span className="q-fin-value q-fin-value--total">{formatMoney(grandTotal, currencyCode)}</span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};