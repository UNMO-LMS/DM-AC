import { Box, X } from "lucide-react";
import {
  formatMoney,
  lineHasCalculatorBreakdown,
  resolveLineRawTotal,
  resolvePriceBreakAmounts,
  syncCalculatorLineTotals,
} from "../../lib/quotationMath";
import { inferPricingMode, type QuotationLineItem } from "../../types/quotation.types";

const newLineKey = () => Math.random().toString(36).slice(2, 10);

/** Selection key for “keep the qty/price on the quotation row (not a tier batch)”. */
export const PRICE_BREAK_ACTUAL_SUFFIX = ":__actual__";

export function actualOptionKey(itemKey: string): string {
  return `${itemKey}${PRICE_BREAK_ACTUAL_SUFFIX}`;
}

export function isActualOptionKey(key: string): boolean {
  return key.endsWith(PRICE_BREAK_ACTUAL_SUFFIX);
}

export function initialPriceBreakSelection(items: QuotationLineItem[]): Record<string, boolean> {
  const sel: Record<string, boolean> = {};
  items
    .filter((it) => (it.priceTiers || []).length > 0)
    .forEach((it) => {
      sel[actualOptionKey(it.key)] = true;
    });
  return sel;
}

export function togglePriceBreakSelection(
  prev: Record<string, boolean>,
  key: string
): Record<string, boolean> {
  if (isActualOptionKey(key)) {
    const itemKey = key.slice(0, -PRICE_BREAK_ACTUAL_SUFFIX.length);
    const next = { ...prev, [key]: !prev[key] };
    if (next[key]) {
      for (const k of Object.keys(next)) {
        if (k.startsWith(`${itemKey}:`) && !isActualOptionKey(k)) {
          next[k] = false;
        }
      }
    }
    return next;
  }
  const split = key.lastIndexOf(":");
  const itemKey = key.slice(0, split);
  const next = { ...prev, [key]: !prev[key] };
  if (next[key]) {
    next[actualOptionKey(itemKey)] = false;
  }
  return next;
}

export function buildSelectedTierIndexes(
  selection: Record<string, boolean>
): Record<string, number[]> {
  const grouped: Record<string, number[]> = {};
  Object.entries(selection).forEach(([key, on]) => {
    if (!on || isActualOptionKey(key)) return;
    const split = key.lastIndexOf(":");
    const itemKey = key.slice(0, split);
    const index = Number(key.slice(split + 1));
    if (!Number.isInteger(index)) return;
    if (!grouped[itemKey]) grouped[itemKey] = [];
    grouped[itemKey].push(index);
  });
  return grouped;
}

export function lineUsesActualSelection(itemKey: string, selected: Record<string, boolean>): boolean {
  if (selected[actualOptionKey(itemKey)]) return true;
  const tiers = Object.keys(selected).some(
    (k) => k.startsWith(`${itemKey}:`) && !isActualOptionKey(k) && selected[k]
  );
  return !tiers;
}

function applySingleAcceptedTier(
  item: QuotationLineItem,
  tier: NonNullable<QuotationLineItem["priceTiers"]>[number]
): QuotationLineItem {
  const qty = Math.max(1, Number(tier.minQty) || 0);
  const lead = tier.leadTime ?? null;
  const next: QuotationLineItem = {
    ...item,
    quantity: qty,
    // The line is now that batch. Drop the tier list so it is not shown again under the item.
    priceTiers: [],
    ...(lead ? { lead_time: lead, leadTime: lead } : {}),
  };

  if (inferPricingMode(item) === "calculator" && lineHasCalculatorBreakdown(item)) {
    if (!tier.unitPriceLocked) {
      return syncCalculatorLineTotals(next);
    }
  }

  const { unitPrice, total } = resolvePriceBreakAmounts(item, tier);
  return syncCalculatorLineTotals({
    ...next,
    price: unitPrice,
    total,
  });
}

/**
 * Applies accepted price-break tiers. One selected tier updates the line; multiple tiers
 * split into separate quotation lines (one batch qty each) so the sales order can carry
 * multiple lines from the same part.
 */
export function applyAcceptedPriceBreaks(
  items: QuotationLineItem[],
  selectedIndexes: Record<string, number[]>
): QuotationLineItem[] {
  const out: QuotationLineItem[] = [];

  for (const item of items) {
    const indexes = selectedIndexes[item.key];
    if (!indexes?.length) {
      out.push(item);
      continue;
    }
    const tiers = item.priceTiers || [];
    const picked = indexes
      .map((index) => tiers[index])
      .filter(Boolean) as NonNullable<QuotationLineItem["priceTiers"]>;
    if (picked.length === 0) {
      out.push(item);
      continue;
    }

    picked.forEach((tier, tierIdx) => {
      const line = applySingleAcceptedTier(item, tier);
      if (tierIdx === 0) {
        out.push(line);
        return;
      }
      out.push({
        ...line,
        key: newLineKey(),
        quotationItemId: null,
      });
    });
  }

  return out;
}

function computePriceBreakSummary(
  items: QuotationLineItem[],
  selected: Record<string, boolean>
) {
  const lines = items.filter((item) => (item.priceTiers || []).length > 0);
  const tierPickCount = Object.entries(selected).filter(
    ([key, on]) => on && !isActualOptionKey(key)
  ).length;
  const actualLineCount = lines.filter((item) => lineUsesActualSelection(item.key, selected)).length;
  const selectedCount = tierPickCount + actualLineCount;
  const selectedTotal = lines.reduce((sum, item) => {
    if (lineUsesActualSelection(item.key, selected)) {
      return sum + resolveLineRawTotal(item);
    }
    return (
      sum +
      (item.priceTiers || []).reduce((lineSum, tier, index) => {
        if (!selected[`${item.key}:${index}`]) return lineSum;
        return lineSum + resolvePriceBreakAmounts(item, tier).total;
      }, 0)
    );
  }, 0);
  return { lines, selectedCount, selectedTotal };
}

/** Quantity / tier choices for one quotation line — embed under Partially Won rows. */
export function PriceBreakLineChooser({
  item,
  selected,
  onToggle,
}: {
  item: QuotationLineItem;
  selected: Record<string, boolean>;
  onToggle: (key: string) => void;
}) {
  const tiers = item.priceTiers || [];
  if (tiers.length === 0) return null;
  const qty = Math.max(1, Number(item.quantity) || 1);
  const lineTotal = resolveLineRawTotal(item);
  const actualKey = actualOptionKey(item.key);
  const useActual = lineUsesActualSelection(item.key, selected);

  return (
    <div className="space-y-2">
      <label
        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 ${
          useActual ? "border-[#A00000] bg-[#FFF8F8]" : "border-gray-200 bg-white"
        }`}
      >
        <input
          type="radio"
          name={`price-break-mode-${item.key}`}
          checked={useActual}
          onChange={() => {
            if (!useActual) onToggle(actualKey);
          }}
          className="h-3.5 w-3.5 border-gray-300 text-[#A00000] accent-[#A00000] shrink-0"
        />
        <span className="min-w-0 flex-1 text-[11px] text-gray-700">
          Use quoted line quantity (not a tier batch)
        </span>
        <span className="text-right text-[11px] shrink-0">
          <span className="block font-bold text-[#A00000]">{qty} units</span>
          <span className="block font-semibold text-gray-800">{formatMoney(lineTotal)}</span>
        </span>
      </label>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 px-0.5">
        Or price break batch(es)
      </p>
      {tiers.map((tier, index) => {
        const optionKey = `${item.key}:${index}`;
        const checked = Boolean(selected[optionKey]);
        const tierQty = Number(tier.minQty) || 0;
        const { total } = resolvePriceBreakAmounts(item, tier);
        return (
          <label
            key={optionKey}
            className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 ${
              checked ? "border-[#A00000] bg-[#FFF8F8]" : "border-gray-200 bg-white"
            }`}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={() => onToggle(optionKey)}
              className="h-3.5 w-3.5 rounded border-gray-300 text-[#A00000] accent-[#A00000] shrink-0"
            />
            <span className="min-w-0 flex-1 text-[11px] font-semibold text-gray-900">
              Batch · {tierQty} units
            </span>
            <span className="text-right text-[11px] shrink-0">
              <span className="block font-bold text-[#A00000]">{tierQty} units</span>
              <span className="block font-semibold text-gray-800">{formatMoney(total)}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

export function PriceBreakConfirmFooter({
  items,
  selected,
  onCancel,
  onConfirm,
  compact = false,
}: {
  items: QuotationLineItem[];
  selected: Record<string, boolean>;
  onCancel: () => void;
  onConfirm: () => void;
  compact?: boolean;
}) {
  const { selectedCount, selectedTotal } = computePriceBreakSummary(items, selected);
  return (
    <div
      className={
        compact
          ? "flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#fecaca]/60"
          : "flex flex-wrap items-end justify-between gap-3 border-t border-[#f3f4f6] bg-[#fafafa] px-4 py-3 -mx-2 -mb-2 mt-2 rounded-b-lg"
      }
    >
      <div className="min-w-0">
        <p className="text-[10px] text-[#64748b] m-0">
          {selectedCount === 1 ? "1 option selected" : `${selectedCount} options selected`}
        </p>
        <p className="text-[10px] text-[#64748b] m-0">Total (selected)</p>
        <p className="text-[14px] font-bold text-[#A00000] m-0">{formatMoney(selectedTotal)}</p>
      </div>
      <div className="flex gap-2 shrink-0">
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 rounded-lg border border-[#e5e7eb] text-[11px] font-semibold text-[#475569] hover:bg-white"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-3 py-1.5 rounded-lg bg-[#8B0000] hover:bg-[#730000] text-white text-[11px] font-bold"
        >
          Yes
        </button>
      </div>
    </div>
  );
}

export type PriceBreakAcceptPanelProps = {
  items: QuotationLineItem[];
  selected: Record<string, boolean>;
  onToggle: (key: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
  /** Inline card in quotation workflow (no overlay). */
  variant?: "card" | "sheet";
};

export function PriceBreakAcceptPanel({
  items,
  selected,
  onToggle,
  onCancel,
  onConfirm,
  variant = "sheet",
}: PriceBreakAcceptPanelProps) {
  const { lines, selectedCount, selectedTotal } = computePriceBreakSummary(items, selected);
  const isCard = variant === "card";

  const header = (
    <div
      className={
        isCard
          ? "flex flex-wrap items-center justify-between gap-2 border-b border-[#fecaca] bg-[#fff5f5] px-4 py-2.5"
          : "flex items-center gap-2 bg-[#A00000] px-5 py-4 text-white"
      }
    >
      {!isCard ? <Box size={18} /> : null}
      <h3
        className={
          isCard
            ? "text-[13px] font-bold text-[#0f172a] m-0"
            : "text-[16px] font-bold"
        }
      >
        Confirm Accepted Quantities
      </h3>
      {isCard ? (
        <span className="inline-flex items-center rounded-md border border-[#fecaca] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#a00000]">
          Price-break batches
        </span>
      ) : null}
      {!isCard ? (
        <button
          type="button"
          onClick={onCancel}
          className="ml-auto rounded-full p-1 hover:bg-white/15"
          aria-label="Close"
        >
          <X size={18} />
        </button>
      ) : null}
    </div>
  );

  return (
    <section
      className={
        isCard
          ? "rounded-[20px] border border-[#fecaca] bg-white shadow-sm overflow-hidden"
          : "flex max-h-[85vh] w-full max-w-[560px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      }
      data-testid={isCard ? "q-price-break-inline" : undefined}
    >
      {header}
        <div
          className={
            isCard
              ? "space-y-3 overflow-y-auto px-4 py-3 max-h-[min(360px,55vh)]"
              : "flex-1 space-y-3 overflow-y-auto px-5 py-4"
          }
        >
          <p className="text-[13px] leading-relaxed text-gray-500">
            For each item below, choose either the quantity already on the quotation row or one or more price-break
            batches. Batch options become separate lines on the sales order when you select more than one. Items
            without price breaks on the quote are not listed here.
          </p>
          {lines.map((item, lineIdx) => {
            const qty = Math.max(1, Number(item.quantity) || 1);
            const lineTotal = resolveLineRawTotal(item);
            const actualKey = actualOptionKey(item.key);
            const useActual = lineUsesActualSelection(item.key, selected);
            return (
            <div key={item.key} className="space-y-2 rounded-xl border border-gray-100 bg-gray-50/80 p-3">
              {lines.length > 1 ? (
                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                  Line {lineIdx + 1}
                  {item.item_subtitle ? ` · ${item.item_subtitle}` : ""}
                </p>
              ) : null}
              <label
                className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 ${
                  useActual ? "border-[#A00000] bg-[#FFF8F8]" : "border-gray-200 bg-white"
                }`}
              >
                <input
                  type="radio"
                  name={`price-break-mode-${item.key}`}
                  checked={useActual}
                  onChange={() => {
                    if (!useActual) onToggle(actualKey);
                  }}
                  className="h-4 w-4 border-gray-300 text-[#A00000] accent-[#A00000]"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-bold text-gray-900">{item.item_title || "Item"}</span>
                  <span className="block text-[12px] text-gray-500">Use quoted line quantity (not a tier batch)</span>
                </span>
                <span className="text-right">
                  <span className="block text-[14px] font-bold text-[#A00000]">{qty} units</span>
                  <span className="block text-[13px] font-semibold text-gray-800">{formatMoney(lineTotal)}</span>
                </span>
              </label>
              <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                Or price break batch(es)
              </p>
              {(item.priceTiers || []).map((tier, index) => {
                const optionKey = `${item.key}:${index}`;
                const checked = Boolean(selected[optionKey]);
                const qty = Number(tier.minQty) || 0;
                const { total } = resolvePriceBreakAmounts(item, tier);
                return (
                  <label
                    key={optionKey}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 ${
                      checked ? "border-[#A00000] bg-[#FFF8F8]" : "border-gray-200 bg-white"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggle(optionKey)}
                      className="h-4 w-4 rounded border-gray-300 text-[#A00000] accent-[#A00000]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-bold text-gray-900">Batch · {qty} units</span>
                      <span className="block truncate text-[12px] text-gray-400">{item.item_subtitle || "—"}</span>
                    </span>
                    <span className="text-right">
                      <span className="block text-[14px] font-bold text-[#A00000]">{qty} units</span>
                      <span className="block text-[13px] font-semibold text-gray-800">{formatMoney(total)}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            );
          })}
        </div>
        <div
          className={
            isCard
              ? "flex flex-wrap items-end justify-between gap-3 border-t border-[#f3f4f6] bg-[#fafafa] px-4 py-3"
              : "flex items-end justify-between gap-4 border-t border-gray-100 px-5 py-4"
          }
        >
          <span className="text-[11px] text-[#64748b]">
            {selectedCount === 1 ? "1 option selected" : `${selectedCount} options selected`}
          </span>
          <div className="text-right">
            <p className="text-[11px] text-[#64748b] m-0">Total (Selected)</p>
            <p className={isCard ? "text-[18px] font-bold text-[#A00000] m-0" : "text-[22px] font-bold text-[#A00000]"}>
              {formatMoney(selectedTotal)}
            </p>
          </div>
        </div>
        <div
          className={
            isCard
              ? "flex flex-wrap items-center justify-end gap-2 border-t border-[#f3f4f6] px-4 py-3"
              : "flex items-center justify-center gap-3 px-5 pb-5"
          }
        >
          <button
            type="button"
            onClick={onCancel}
            className={
              isCard
                ? "px-3 py-2 rounded-lg border border-[#e5e7eb] text-[12px] font-semibold text-[#475569] hover:bg-white"
                : "h-11 min-w-[120px] rounded-full border border-gray-200 px-6 text-[14px] font-semibold text-gray-600 hover:bg-gray-50"
            }
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={
              isCard
                ? "px-4 py-2 rounded-lg bg-[#8B0000] hover:bg-[#730000] text-white text-[12px] font-bold"
                : "h-11 min-w-[120px] rounded-full bg-[#A00000] px-6 text-[14px] font-semibold text-white hover:bg-[#800000]"
            }
          >
            Yes
          </button>
        </div>
    </section>
  );
}

export function PriceBreakAcceptModal(props: PriceBreakAcceptPanelProps) {
  return (
    <div className="fixed inset-0 z-[220] flex items-center justify-center bg-black/50 p-4">
      <PriceBreakAcceptPanel {...props} variant="sheet" />
    </div>
  );
}
