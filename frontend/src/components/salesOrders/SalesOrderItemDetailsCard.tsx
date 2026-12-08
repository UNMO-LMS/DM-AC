import React, { useState } from "react";
import { Package } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "../quotations/QuotationCollapsibleCardHeader";
import { formatMoney } from "../../lib/quotationMath";
import type { QuotationLineItem } from "../../types/quotation.types";

type Props = {
  item: QuotationLineItem | null | undefined;
  currencyCode?: string;
  defaultCollapsed?: boolean;
  onEditLine?: () => void;
};

/**
 * Right-rail "Item details" sample when a sales order line is selected.
 */
export const SalesOrderItemDetailsCard: React.FC<Props> = ({
  item,
  currencyCode = "GBP",
  defaultCollapsed = false,
  onEditLine,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  if (!item) return null;

  const title = item.item_title || "Untitled item";
  const subtitle = item.item_subtitle || "";
  const qty = Number(item.quantity) || 0;
  const price = Number(item.price) || 0;
  const total = Number(item.total) || price * qty;

  return (
    <div className="q-quotation-card so-edit-card">
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        ariaLabel={collapsed ? "Expand Item Details" : "Collapse Item Details"}
        trailing={
          onEditLine ? (
            <button
              type="button"
              onClick={onEditLine}
              className="text-[10px] font-semibold text-[#9E0B14] hover:text-[#800000] shrink-0"
            >
              Edit line
            </button>
          ) : null
        }
      >
        <h2 className="q-card-title">Item Details</h2>
      </QuotationCollapsibleCardHeader>
      <div
        className={`q-quotation-card__body-wrap ${collapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}
      >
        <div className="q-quotation-card__body-inner">
          <div className="q-quotation-card__body">
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-lg border border-gray-200 bg-gray-50 flex items-center justify-center shrink-0">
                <Package className="w-5 h-5 text-gray-400" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-gray-900 truncate m-0">{title}</p>
                {subtitle ? (
                  <p className="text-xs text-gray-500 mt-0.5 line-clamp-2 m-0">{subtitle}</p>
                ) : null}
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <div className="rounded-md border border-gray-100 bg-gray-50 px-2 py-1.5">
                    <div className="text-[9px] uppercase tracking-wide text-gray-400 font-semibold">
                      Qty
                    </div>
                    <div className="text-xs font-bold text-gray-900">{qty}</div>
                  </div>
                  <div className="rounded-md border border-gray-100 bg-gray-50 px-2 py-1.5">
                    <div className="text-[9px] uppercase tracking-wide text-gray-400 font-semibold">
                      Unit
                    </div>
                    <div className="text-xs font-bold text-gray-900">
                      {formatMoney(price, currencyCode)}
                    </div>
                  </div>
                  <div className="rounded-md border border-gray-100 bg-gray-50 px-2 py-1.5">
                    <div className="text-[9px] uppercase tracking-wide text-gray-400 font-semibold">
                      Total
                    </div>
                    <div className="text-xs font-bold text-[#8B0000]">
                      {formatMoney(total, currencyCode)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
