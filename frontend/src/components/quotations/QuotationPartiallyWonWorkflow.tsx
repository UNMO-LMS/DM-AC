import React, { useMemo } from "react";
import type { QuotationLineItem } from "../../types/quotation.types";
import {
  PriceBreakConfirmFooter,
  PriceBreakLineChooser,
} from "../../pages/quotations/PriceBreakAcceptModal";
import { QuotationLineItemTypeBadge } from "../../lib/quotationLineItemTypeBadge";

const ADDITIONAL_COST_SENTINEL = "__ADDITIONAL_COST__";

function productLines(items: QuotationLineItem[]) {
  return items.filter((it) => !it.item_subtitle || it.item_subtitle !== ADDITIONAL_COST_SENTINEL);
}

function PriceBreakUnderItem({
  item,
  selected,
  onToggle,
  showFooter,
  onCancel,
  onConfirm,
}: {
  item: QuotationLineItem;
  selected: Record<string, boolean>;
  onToggle: (key: string) => void;
  showFooter: boolean;
  onCancel?: () => void;
  onConfirm?: () => void;
}) {
  return (
    <div className="mt-2 rounded-xl border border-[#fecaca] bg-[#fffafa] p-2.5">
      <p className="text-[10px] font-bold uppercase tracking-wide text-[#a00000] mb-2">
        Confirm accepted quantities
      </p>
      <PriceBreakLineChooser item={item} selected={selected} onToggle={onToggle} />
      {showFooter && onCancel && onConfirm ? (
        <PriceBreakConfirmFooter
          compact
          items={[item]}
          selected={selected}
          onCancel={onCancel}
          onConfirm={onConfirm}
        />
      ) : null}
    </div>
  );
}

type Props = {
  items: QuotationLineItem[];
  pickerOpen: boolean;
  selectedWonLineKeys: Record<string, boolean>;
  onToggleWonLine: (key: string, checked: boolean) => void;
  onCancelPicker: () => void;
  onConfirmPicker: () => void;
  pickerBusy?: boolean;
  onProceedMarkWon?: (key: string) => void;
  proceedBusy?: boolean;
  priceBreakLines?: QuotationLineItem[];
  priceBreakSelection?: Record<string, boolean>;
  onPriceBreakToggle?: (key: string) => void;
  onPriceBreakCancel?: () => void;
  onPriceBreakConfirm?: () => void;
};

export const QuotationPartiallyWonWorkflow: React.FC<Props> = ({
  items,
  pickerOpen,
  selectedWonLineKeys,
  onToggleWonLine,
  onCancelPicker,
  onConfirmPicker,
  pickerBusy = false,
  onProceedMarkWon,
  proceedBusy = false,
  priceBreakLines = [],
  priceBreakSelection = {},
  onPriceBreakToggle,
  onPriceBreakCancel,
  onPriceBreakConfirm,
}) => {
  const lines = useMemo(() => productLines(items), [items]);
  const wonLines = useMemo(() => lines.filter((it) => it.isWon !== false), [lines]);
  const pendingLines = useMemo(() => lines.filter((it) => it.isWon === false), [lines]);

  const priceBreakKeySet = useMemo(
    () => new Set(priceBreakLines.map((l) => l.key)),
    [priceBreakLines]
  );
  const priceBreakActive = priceBreakLines.length > 0;
  const singlePriceBreak = priceBreakLines.length === 1;
  const multiPriceBreakFooter = priceBreakActive && !singlePriceBreak;

  const priceBreakForKey = (key: string) => priceBreakLines.find((l) => l.key === key);

  const renderPriceBreakUnder = (itemKey: string) => {
    if (!priceBreakKeySet.has(itemKey) || !onPriceBreakToggle) return null;
    const line = priceBreakForKey(itemKey);
    if (!line) return null;
    return (
      <PriceBreakUnderItem
        item={line}
        selected={priceBreakSelection}
        onToggle={onPriceBreakToggle}
        showFooter={singlePriceBreak}
        onCancel={onPriceBreakCancel}
        onConfirm={onPriceBreakConfirm}
      />
    );
  };

  const pickerSelectedCount = lines.filter((it) => selectedWonLineKeys[it.key] !== false).length;

  const pickerCard = pickerOpen ? (
    <section
      className="q-quotation-card overflow-hidden"
      data-testid="q-partial-won-picker"
      aria-label="Select items for Partially Won"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f3f4f6] px-4 py-2.5">
        <h3 className="text-[13px] font-bold text-[#0f172a] m-0">Select Partially Won items</h3>
        <span className="inline-flex items-center rounded-md border border-[#fde68a] bg-[#fffbeb] px-2 py-0.5 text-[10px] font-semibold text-[#b45309]">
          Choose customer-approved lines
        </span>
      </div>
      <div className="px-4 py-3 space-y-2 max-h-[min(320px,50vh)] overflow-y-auto">
        {lines.map((it) => {
          const checked = selectedWonLineKeys[it.key] !== false;
          const title = it.item_title || "Untitled item";
          const subtitle =
            it.item_subtitle && it.item_subtitle !== ADDITIONAL_COST_SENTINEL
              ? it.item_subtitle
              : null;
          return (
            <div key={it.key} className="space-y-0">
              <label
                className={`flex items-start gap-3 rounded-[6px] border px-3 py-2.5 cursor-pointer transition-colors ${
                  checked
                    ? "border-[#f59e0b] bg-[#fffbeb]"
                    : "border-[#e5e7eb] bg-[#fafafa] hover:border-[#fde68a]"
                }`}
              >
                <input
                  type="checkbox"
                  className="mt-1 h-3 w-3 rounded border-gray-300 text-[#f59e0b] accent-[#f59e0b] shrink-0"
                  checked={checked}
                  onChange={(e) => onToggleWonLine(it.key, e.target.checked)}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[12px] font-bold text-[#0f172a] truncate">{title}</span>
                    <QuotationLineItemTypeBadge item={it as any} />
                    {checked ? (
                      <span className="inline-flex rounded border border-[#fde68a] bg-[#fff7ed] px-1.5 py-px text-[9px] font-semibold text-[#ea580c]">
                        Partially Won
                      </span>
                    ) : (
                      <span className="inline-flex rounded border border-[#e5e7eb] bg-white px-1.5 py-px text-[9px] font-semibold text-[#64748b]">
                        Pending
                      </span>
                    )}
                  </div>
                  {subtitle ? (
                    <p className="text-[11px] text-[#64748b] mt-0.5 truncate m-0" title={subtitle}>
                      {subtitle.length > 30 ? `${subtitle.slice(0, 30)}...` : subtitle}
                    </p>
                  ) : null}
                </div>
              </label>
              {renderPriceBreakUnder(it.key)}
            </div>
          );
        })}
        {lines.length === 0 ? (
          <p className="text-[12px] text-[#64748b] m-0">Add line items before marking as Partially Won.</p>
        ) : null}
      </div>
      {multiPriceBreakFooter && onPriceBreakCancel && onPriceBreakConfirm ? (
        <div className="px-4 pb-3">
          <PriceBreakConfirmFooter
            items={priceBreakLines}
            selected={priceBreakSelection}
            onCancel={onPriceBreakCancel}
            onConfirm={onPriceBreakConfirm}
          />
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f3f4f6] px-4 py-2.5 bg-[#fafafa]">
        <span className="text-[11px] text-[#64748b]">
          {pickerSelectedCount} of {lines.length} selected · unselected stay pending
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancelPicker}
            disabled={pickerBusy || priceBreakActive}
            className="px-3 py-1.5 rounded border border-[#cbd5e1] bg-[#F1F5F9] hover:bg-slate-200 text-[12px] font-semibold text-[#475569] transition-colors disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={pickerBusy || pickerSelectedCount <= 0 || lines.length === 0 || priceBreakActive}
            onClick={onConfirmPicker}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded bg-[#8B0000] hover:bg-[#730000] disabled:opacity-50 disabled:cursor-not-allowed text-white text-[12px] font-bold transition-colors cursor-pointer"
          >
            <span>{pickerBusy ? "Applying…" : "Add as Partially Won"}</span>
          </button>
        </div>
      </div>
    </section>
  ) : null;

  const splitCards =
    wonLines.length > 0 || pendingLines.length > 0 ? (
      <div className="space-y-4" data-testid="q-partial-won-sections">
        {wonLines.length > 0 ? (
          <section
            className="q-quotation-card overflow-hidden"
            data-tutorial="q-partial-won-won"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f3f4f6] px-4 py-2.5">
              <h3 className="text-[13px] font-bold text-[#0f172a] m-0">Partially Won Items</h3>
              {pendingLines.length > 0 ? (
                <span className="inline-flex items-center rounded-md border border-[#fed7aa] bg-[#fff7ed] px-2 py-0.5 text-[10px] font-semibold text-[#c2410c]">
                  {pendingLines.length} Item{pendingLines.length === 1 ? "" : "s"} Requiring Final Sign-off
                </span>
              ) : null}
            </div>
            <ul className="px-4 py-3 space-y-2">
              {wonLines.map((it) => (
                <li key={it.key} className="space-y-0">
                  <div className="flex items-start gap-3 rounded-[6px] border border-[#e5e7eb] bg-[#fafafa] px-3 py-2.5">
                    <span
                      className="mt-0.5 h-3 w-3 shrink-0 rounded border border-[#f59e0b] bg-[#fffbeb]"
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[12px] font-bold text-[#0f172a] truncate">
                          {it.item_title || "Item"}
                        </span>
                        <QuotationLineItemTypeBadge item={it as any} />
                        <span className="inline-flex rounded border border-[#fde68a] bg-[#fff7ed] px-1.5 py-px text-[9px] font-semibold text-[#ea580c]">
                          Partially Won
                        </span>
                      </div>
                      {it.item_subtitle && it.item_subtitle !== ADDITIONAL_COST_SENTINEL ? (
                        <p className="text-[11px] text-[#64748b] mt-0.5 truncate m-0">{it.item_subtitle}</p>
                      ) : null}
                    </div>
                  </div>
                  {renderPriceBreakUnder(it.key)}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {pendingLines.length > 0 ? (
          <section
            className="q-quotation-card overflow-hidden"
            data-tutorial="q-partial-won-pending"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f3f4f6] px-4 py-2.5">
              <h3 className="text-[13px] font-bold text-[#0f172a] m-0">Pending Decision &amp; Review</h3>
              <span className="inline-flex items-center rounded-md border border-[#e2e8f0] bg-[#f8fafc] px-2 py-0.5 text-[10px] font-semibold text-[#64748b]">
                Awaiting Approval
              </span>
            </div>
            <ul className="px-4 py-3 space-y-2">
              {pendingLines.map((it) => (
                <li key={it.key} className="space-y-0">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#e5e7eb] bg-white px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[12px] font-bold text-[#0f172a] truncate">
                          {it.item_title || "Item"}
                        </span>
                        <QuotationLineItemTypeBadge item={it as any} />
                        <span className="inline-flex rounded border border-[#e2e8f0] bg-[#f8fafc] px-1.5 py-px text-[9px] font-semibold text-[#64748b]">
                          Pending
                        </span>
                      </div>
                      {it.item_subtitle && it.item_subtitle !== ADDITIONAL_COST_SENTINEL ? (
                        <p className="text-[11px] text-[#64748b] mt-0.5 truncate m-0">{it.item_subtitle}</p>
                      ) : null}
                    </div>
                    {onProceedMarkWon && !priceBreakKeySet.has(it.key) ? (
                      <button
                        type="button"
                        disabled={proceedBusy || priceBreakActive}
                        onClick={() => onProceedMarkWon(it.key)}
                        className="shrink-0 px-3 py-1 rounded bg-[#8B0000] hover:bg-[#730000] disabled:opacity-50 text-white text-[10px] font-bold whitespace-nowrap cursor-pointer transition-colors"
                      >
                        Proceed to Mark as Won
                      </button>
                    ) : null}
                  </div>
                  {renderPriceBreakUnder(it.key)}
                </li>
              ))}
            </ul>
            {multiPriceBreakFooter &&
            !pickerOpen &&
            onPriceBreakCancel &&
            onPriceBreakConfirm ? (
              <div className="px-4 pb-3">
                <PriceBreakConfirmFooter
                  items={priceBreakLines}
                  selected={priceBreakSelection}
                  onCancel={onPriceBreakCancel}
                  onConfirm={onPriceBreakConfirm}
                />
              </div>
            ) : null}
          </section>
        ) : null}
      </div>
    ) : null;

  if (!pickerCard && !splitCards) return null;

  return (
    <div className="space-y-4">
      {pickerCard}
      {!pickerOpen ? splitCards : null}
    </div>
  );
};