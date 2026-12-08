import React, { useState } from "react";
import { createPortal } from "react-dom";
import { Package, CheckCircle2, Factory, AlertCircle } from "lucide-react";

interface UpfrontStockModalProps {
  itemTitle: string;
  orderedQty: number;
  availableQty: number;
  onHandQty: number;
  reservedQty: number;
  /** What the remainder (N−K) will become. */
  remainderMode?: "produce" | "subcontract";
  onFulfillFromStock: (reserveQty: number) => void;
  onProduceNew: () => void;
  onClose: () => void;
}

export const UpfrontStockModal: React.FC<UpfrontStockModalProps> = ({
  itemTitle,
  orderedQty,
  availableQty,
  onHandQty,
  reservedQty,
  remainderMode = "produce",
  onFulfillFromStock,
  onProduceNew,
  onClose,
}) => {
  const maxUsableStock = Math.min(availableQty, orderedQty);
  const [reserveQty, setReserveQty] = useState(maxUsableStock);
  const isFullStock = reserveQty >= orderedQty && availableQty >= orderedQty;
  const remainder = Math.max(0, orderedQty - reserveQty);
  const remainderLabel = remainderMode === "subcontract" ? "subcontract" : "produce";

  return createPortal(
    <div className="fixed inset-0 z-[10000] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-gray-100 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-emerald-50 to-teal-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center shrink-0 border border-emerald-200">
              <Package className="w-5 h-5 text-emerald-700" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">Warehouse Stock Available</h3>
              <p className="text-xs text-emerald-700 font-medium">
                {remainderMode === "subcontract"
                  ? "Reserve stock before subcontracting the remainder"
                  : "Upfront Stock Detection & Fulfillment Prompt"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-emerald-100/60 hover:bg-emerald-200/80 flex items-center justify-center text-emerald-800 transition-colors"
          >
            <span className="sr-only">Close</span>
            ✕
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <p className="text-sm text-gray-700 leading-relaxed">
            Item <span className="font-bold text-gray-900">{itemTitle}</span> has uncommitted stock in the warehouse.
          </p>

          <div className="grid grid-cols-3 gap-3 bg-gray-50 p-4 rounded-xl border border-gray-100 text-center">
            <div>
              <p className="text-[11px] font-semibold text-gray-500 uppercase">Available</p>
              <p className="text-lg font-black text-emerald-600 mt-0.5">{availableQty}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-gray-500 uppercase">On Hand</p>
              <p className="text-lg font-bold text-gray-800 mt-0.5">{onHandQty}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-gray-500 uppercase">Already Reserved</p>
              <p className="text-lg font-bold text-amber-600 mt-0.5">{reservedQty}</p>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white px-4 py-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-gray-800 uppercase tracking-wide">Reserve from warehouse (K)</p>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Remainder ({remainder}) will be {remainderLabel}ed
              </p>
            </div>
            <input
              type="number"
              min={0}
              max={maxUsableStock}
              value={reserveQty}
              onChange={(e) =>
                setReserveQty(
                  Math.min(maxUsableStock, Math.max(0, Number(e.target.value) || 0))
                )
              }
              className="w-24 px-3 py-2 rounded-xl border border-gray-200 text-sm font-bold text-center text-gray-900 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none"
            />
          </div>

          {isFullStock ? (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Full Stock:</span> Reserve all{" "}
                <span className="font-bold">{orderedQty} units</span> from warehouse
                {remainderMode === "subcontract" ? " — no subcontract PO needed for this line." : " without production."}
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Mixed fulfillment:</span> Reserve {reserveQty} from stock and{" "}
                {remainderLabel} the remaining <span className="font-bold">{remainder} units</span>.
                {remainderMode === "subcontract"
                  ? " Free-issue / customer material applies only to the subcontracted remainder."
                  : ""}
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3">
          <button
            type="button"
            onClick={onProduceNew}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-gray-300 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100 transition-colors w-full sm:w-auto"
          >
            <Factory className="w-4 h-4 text-gray-500" />
            {remainderMode === "subcontract"
              ? `Subcontract All (${orderedQty})`
              : `Produce All (${orderedQty})`}
          </button>

          <button
            type="button"
            disabled={reserveQty <= 0}
            onClick={() => onFulfillFromStock(reserveQty)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors shadow-sm w-full sm:w-auto disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            {isFullStock
              ? `Reserve All (${orderedQty})`
              : `Reserve ${reserveQty} & ${remainderMode === "subcontract" ? "Subcontract" : "Produce"} ${remainder}`}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
