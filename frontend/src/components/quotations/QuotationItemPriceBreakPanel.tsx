import React, { useRef } from "react";
import { TrashIcon, type MenuIconHandle } from "../ui/animated-icons/TrashIcon";
import toast from "react-hot-toast";
import type { QuotationLineItem } from "../../types/quotation.types";
import {
  formatMoney,
  getCurrencySymbol,
  resolvePriceBreakAmounts,
  roundMoney,
} from "../../lib/quotationMath";
import { inferPricingMode } from "../../types/quotation.types";

/** Delete button with the animated trash icon (plays on hover / keyboard focus). */
function RemoveTierButton({ onClick }: { onClick: () => void }) {
  const iconRef = useRef<MenuIconHandle>(null);
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => iconRef.current?.startAnimation()}
      onMouseLeave={() => iconRef.current?.stopAnimation()}
      onFocus={() => iconRef.current?.startAnimation()}
      onBlur={() => iconRef.current?.stopAnimation()}
      className="q-insp-price-break__remove p-0.5 rounded text-[#94a3b8] hover:text-[#a00000] hover:bg-red-50 transition-colors inline-flex items-center justify-center justify-self-center"
      title="Remove price break"
      aria-label="Remove price break"
    >
      <TrashIcon ref={iconRef} size={16} />
    </button>
  );
}

type Props = {
  item: QuotationLineItem;
  currencyCode?: string;
  readOnly?: boolean;
  onUpdateItem: (patch: Partial<QuotationLineItem>) => void;
};

function BreakField({
  readOnly,
  value,
  prefix,
  onBlur,
  inputMode,
  isQty,
  onStep,
}: {
  readOnly?: boolean;
  value: string;
  prefix?: string;
  onBlur?: (value: string) => boolean | void;
  inputMode?: "numeric" | "decimal";
  isQty?: boolean;
  onStep?: (direction: 1 | -1, isLargeStep: boolean) => void;
}) {
  const [val, setVal] = React.useState(value);

  React.useEffect(() => {
    setVal(value);
  }, [value]);

  return (
    <div className="q-field-box q-field-box--filled q-insp-price-break__cell relative min-h-0 h-auto">
      {readOnly || !onBlur ? (
        <span className="q-field-input block truncate">
          {prefix ? `${prefix} ${value}` : value}
        </span>
      ) : (
        <div className="flex items-center gap-0.5 min-w-0">
          {prefix ? <span className="q-field-currency">{prefix}</span> : null}
          <input
            type="text"
            inputMode={inputMode}
            value={val}
            title={isQty ? "Use ↑/↓ or +/- to adjust quantity (Shift for ±10)" : undefined}
            onChange={(e) => setVal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                (e.target as HTMLInputElement).blur();
                return;
              }
              if (onStep) {
                if (e.key === "ArrowUp" || e.key === "+" || e.key === "=" || e.key === "PageUp") {
                  e.preventDefault();
                  onStep(1, e.shiftKey || e.key === "PageUp");
                } else if (e.key === "ArrowDown" || e.key === "-" || e.key === "_" || e.key === "PageDown") {
                  e.preventDefault();
                  onStep(-1, e.shiftKey || e.key === "PageDown");
                }
              }
            }}
            onBlur={(e) => {
              if (onBlur(e.target.value) === false) {
                setVal(value);
              }
            }}
            className="w-full q-field-input bg-transparent outline-none min-w-0"
          />
        </div>
      )}
    </div>
  );
}

export const QuotationItemPriceBreakPanel: React.FC<Props> = ({
  item,
  currencyCode = "GBP",
  readOnly,
  onUpdateItem,
}) => {
  const sym = getCurrencySymbol(currencyCode);
  const tiers = item.priceTiers || [];
  const isCalculator = inferPricingMode(item) === "calculator";
  const markup = Number(item.markup_pct) || 0;

  const patchTiers = (next: NonNullable<QuotationLineItem["priceTiers"]>) => {
    onUpdateItem({ priceTiers: next });
  };

  const patchTier = (tierIdx: number, patch: Partial<(typeof tiers)[number]>) => {
    patchTiers(
      tiers.map((row, i) => {
        if (i !== tierIdx) return row;
        const merged = { ...row, ...patch };
        if (isCalculator) {
          const amounts = resolvePriceBreakAmounts(item, {
            ...merged,
            unitPriceLocked: false,
          });
          return { ...merged, unitPrice: amounts.unitPrice, unitPriceLocked: false };
        }
        if (!merged.unitPriceLocked) {
          const amounts = resolvePriceBreakAmounts(item, merged);
          merged.unitPrice = amounts.unitPrice;
        }
        return merged;
      })
    );
  };

  const addTier = () => {
    const qty = Math.max(1, Number(item.quantity) || 1);
    const { unitPrice } = resolvePriceBreakAmounts(item, { minQty: qty });
    patchTiers([
      ...tiers,
      {
        minQty: qty,
        unitPrice,
        leadTime: item.lead_time || item.leadTime || null,
        unitPriceLocked: false,
      },
    ]);
  };

  const removeTier = (tierIdx: number) => {
    patchTiers(tiers.filter((_, i) => i !== tierIdx));
  };

  return (
    <>
      <div className="q-insp-price-break__head">
        <h4 className="q-insp-section__title">Price Breaks</h4>
        {!readOnly ? (
          <button
            type="button"
            className="q-insp-price-break__update-btn"
            onClick={addTier}
          >
            Add price break
          </button>
        ) : null}
      </div>

      {tiers.length === 0 ? (
        <p className="q-insp-price-break__hint">No quantity breaks yet.</p>
      ) : (
        <>
          <div className="q-insp-price-break__grid-head">
            <span>#</span>
            <span>Quantities</span>
            <span>Unit Price</span>
            <span>Margin</span>
            <span>Total</span>
            <span className="sr-only">Remove</span>
          </div>
          <div className="q-insp-price-break__rows">
            {tiers.map((tier, tierIdx) => {
              const qty = Math.max(1, Number(tier.minQty) || 1);
              const { unitPrice, total } = resolvePriceBreakAmounts(item, tier);
              const totalWithMarkup =
                markup > 0 ? roundMoney(total * (1 + markup / 100)) : total;

              return (
                <div key={`${item.key}-pb-${tierIdx}`} className="q-insp-price-break__grid-row">
                  <span className="q-insp-price-break__idx">{tierIdx + 1}</span>

                  <BreakField
                    readOnly={readOnly}
                    value={String(qty)}
                    inputMode="numeric"
                    isQty
                    onStep={(dir, isLarge) => {
                      const step = isLarge ? 10 : 1;
                      const nextQty = Math.max(1, qty + dir * step);
                      patchTier(tierIdx, { minQty: nextQty, unitPriceLocked: false });
                    }}
                    onBlur={(v) => {
                      const parsed = Math.floor(Number(v));
                      if (!Number.isFinite(parsed) || parsed <= 0) {
                        toast.error("Price break quantity must be greater than zero.");
                        return false;
                      }
                      patchTier(tierIdx, { minQty: parsed, unitPriceLocked: false });
                    }}
                  />

                  <BreakField
                    readOnly={readOnly || isCalculator}
                    prefix={sym}
                    value={
                      Number.isInteger(unitPrice)
                        ? String(unitPrice)
                        : String(roundMoney(unitPrice))
                    }
                    inputMode="decimal"
                    onBlur={
                      readOnly || isCalculator
                        ? undefined
                        : (v) => {
                            const parsed = Number(v);
                            if (!Number.isFinite(parsed) || parsed <= 0) {
                              toast.error("Price break unit price must be greater than zero.");
                              return false;
                            }
                            const p = roundMoney(parsed);
                            patchTier(tierIdx, { unitPrice: p, unitPriceLocked: true });
                          }
                    }
                  />

                  <BreakField
                    readOnly={readOnly}
                    value={String(markup)}
                    inputMode="decimal"
                    onBlur={(v) => {
                      const m = Math.max(0, parseFloat(v) || 0);
                      onUpdateItem({ markup_pct: m });
                    }}
                  />

                  <div className="q-field-box q-field-box--filled q-field-box--readonly q-insp-price-break__cell relative min-h-0 h-auto">
                    <span className="q-field-input block">{formatMoney(totalWithMarkup, currencyCode)}</span>
                  </div>

                  {!readOnly ? (
                    <RemoveTierButton onClick={() => removeTier(tierIdx)} />
                  ) : (
                    <span />
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
};