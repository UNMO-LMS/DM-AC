import React from "react";
import { Package, X } from "lucide-react";

export type StockReservationLine = {
  key: string;
  itemTitle: string;
  itemId: number;
  orderedQty: number;
  availableStock: number;
  reserveQty: number;
  freeIssue: boolean;
};

type Props = {
  lines: StockReservationLine[];
  stockAllocationErrors: string[];
  reservingStock: boolean;
  remainingStockForLine: (lines: StockReservationLine[], line: StockReservationLine) => number;
  onLineReserveChange: (key: string, reserveQty: number) => void;
  onConfirm: () => void;
  onSkip: () => void;
  onDismiss?: () => void;
};

export const SalesOrderWarehouseStockPanel: React.FC<Props> = ({
  lines,
  stockAllocationErrors,
  reservingStock,
  remainingStockForLine,
  onLineReserveChange,
  onConfirm,
  onSkip,
  onDismiss,
}) => {
  return (
    <div className="so-inline-production-panel q-quotation-card q-quotation-card--flush mb-4">
      <div className="so-inline-production-panel__header">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
            <Package className="w-5 h-5 text-amber-600" />
          </div>
          <div className="min-w-0">
            <h2 className="q-card-title-lg m-0">Reserve warehouse stock</h2>
            <p className="text-xs text-gray-500 mt-1 m-0">
              Allocate available stock before scheduling jobs — shown on this page (no popup).
            </p>
          </div>
        </div>
        {onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            className="so-inline-form__cancel shrink-0 p-1.5 rounded-lg hover:bg-gray-100"
            aria-label="Hide panel"
          >
            <X className="w-4 h-4" />
          </button>
        ) : null}
      </div>

      <div className="so-inline-production-panel__body">
        <div className="overflow-x-auto border border-gray-150 rounded-xl">
          <table className="min-w-full divide-y divide-gray-150 text-left text-xs">
            <thead className="bg-gray-50 text-gray-500 uppercase font-bold">
              <tr>
                <th className="px-4 py-3">Item / Deliverable</th>
                <th className="px-4 py-3 text-center">Ordered (N)</th>
                <th className="px-4 py-3 text-center">Available (M)</th>
                <th className="px-4 py-3 text-center w-32">Reserve (K)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white text-gray-700">
              {lines.map((line) => {
                const remaining = remainingStockForLine(lines, line);
                const overLine =
                  Number(line.reserveQty || 0) > remaining ||
                  Number(line.reserveQty || 0) > Number(line.orderedQty || 0);
                const produceRemainder = Math.max(
                  0,
                  Number(line.orderedQty || 0) - Number(line.reserveQty || 0)
                );
                return (
                  <tr
                    key={line.key}
                    className={`hover:bg-gray-50/50 ${overLine ? "bg-red-50/60" : ""}`}
                  >
                    <td className="px-4 py-3 font-semibold text-gray-900">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span>{line.itemTitle}</span>
                        {line.freeIssue ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase tracking-wide bg-sky-50 text-sky-700 border border-sky-200">
                            Free Issue
                          </span>
                        ) : null}
                      </div>
                      {line.freeIssue && Number(line.reserveQty || 0) > 0 ? (
                        <p className="mt-1 text-[10px] font-medium text-sky-700/90 normal-case tracking-normal">
                          Customer material for {produceRemainder} unit
                          {produceRemainder === 1 ? "" : "s"} only (N − K).
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-center font-medium">{line.orderedQty}</td>
                    <td
                      className={`px-4 py-3 text-center font-medium ${
                        remaining <= 0
                          ? "text-red-600"
                          : remaining < Number(line.availableStock || 0)
                            ? "text-amber-600"
                            : "text-emerald-600"
                      }`}
                    >
                      {remaining}
                      {remaining !== Number(line.availableStock || 0) ? (
                        <span className="block text-[9px] font-semibold text-gray-400 normal-case tracking-normal">
                          of {line.availableStock} warehouse
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <input
                        type="number"
                        min={0}
                        max={line.orderedQty}
                        value={line.reserveQty}
                        onChange={(e) => {
                          const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                          onLineReserveChange(line.key, val);
                        }}
                        className={`w-20 px-2 py-1.5 text-center border rounded-lg font-bold text-gray-800 focus:outline-none focus:ring-1 ${
                          overLine
                            ? "border-red-400 focus:border-red-500 focus:ring-red-500 bg-red-50"
                            : "border-gray-200 focus:border-emerald-600 focus:ring-emerald-600"
                        }`}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {stockAllocationErrors.length > 0 ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 space-y-1">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-red-700">
              Stock allocation errors
            </p>
            {stockAllocationErrors.map((err) => (
              <p key={err} className="text-[11px] font-medium text-red-700">
                {err}
              </p>
            ))}
          </div>
        ) : null}

        <p className="text-[11px] text-gray-500 italic m-0">
          Remaining balance (N − K) stays on the line for production or subcontract.
        </p>
      </div>

      <div className="so-inline-production-panel__footer">
        <button
          type="button"
          onClick={onSkip}
          className="px-4 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100 transition-colors"
        >
          Produce all (skip reservation)
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={
            reservingStock ||
            stockAllocationErrors.length > 0 ||
            !lines.some((l) => Number(l.reserveQty || 0) > 0)
          }
          title={
            lines.some((l) => Number(l.reserveQty || 0) > 0)
              ? undefined
              : "Enter a reserve quantity greater than zero"
          }
          className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {reservingStock ? "Confirming…" : "Confirm reservations"}
        </button>
      </div>
    </div>
  );
};