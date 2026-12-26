import { Bot, ChevronLeft, ChevronRight, X } from "lucide-react";
import type { DemandLine } from "../../types/purchasePlanning.types";
import { openPlanningPurchaseOrderDraft, buildPlanningPoNote } from "../../lib/planningPurchaseOrderDraft";
import { PlanningItemCell } from "./PlanningItemCell";
import { PlanningSupplyChart, PlanningSoBreakdownChart } from "./PlanningDetailCharts";
import { ProcurementBadge } from "./PlanningTypeLegend";

function formatDate(value: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function fmtQty(n: number): string {
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(2);
}

export function PlanningDetailPanel({
  line,
  onClose,
  onPrev,
  onNext,
  positionLabel,
}: {
  line: DemandLine;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  positionLabel?: string;
}) {
  const distinctOrders = [...new Map(line.linkedSalesOrders.map((o) => [o.soId, o])).values()];
  const isPurchase = line.procurementAction === "purchase";

  return (
    <div
      data-tutorial="pp-detail"
      className="w-full lg:w-[420px] max-w-full shrink-0 bg-white rounded-[24px] border border-gray-200 lg:min-h-[calc(100vh-220px)] lg:max-h-[calc(100vh-220px)] flex flex-col shadow-lg"
    >
      <div className="flex items-start justify-between gap-3 p-5 border-b border-gray-100">
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400">
              {positionLabel || "Material detail"}
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!onPrev}
                onClick={onPrev}
                className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-30"
                aria-label="Previous item"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={!onNext}
                onClick={onNext}
                className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-30"
                aria-label="Next item"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <PlanningItemCell line={line} />
          <p className="text-sm text-gray-600 mt-3">
            Net required:{" "}
            <span className="font-semibold text-[#A00000]">{fmtQty(line.netRequiredQty)}</span> units
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700 shrink-0"
          aria-label="Close panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        <div className="rounded-xl border border-[#A00000]/15 bg-gradient-to-br from-red-50/80 to-white p-3 flex gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#A00000] text-white flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase text-[#A00000] mb-1">Agent insight</p>
            <p className="text-xs text-gray-700 leading-relaxed">{line.agentInsight}</p>
          </div>
        </div>

        <PlanningSupplyChart line={line} />
        <PlanningSoBreakdownChart line={line} />

        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[11px] uppercase font-bold text-gray-400">On hand</p>
            <p className="font-semibold text-gray-900 mt-1">{fmtQty(line.onHandQty)}</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[11px] uppercase font-bold text-gray-400">Incoming</p>
            <p className="font-semibold text-gray-900 mt-1">{fmtQty(line.incomingQty)}</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[11px] uppercase font-bold text-gray-400">Reserved</p>
            <p className="font-semibold text-gray-900 mt-1">{fmtQty(line.reservedQty)}</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[11px] uppercase font-bold text-gray-400">Type</p>
            <ProcurementBadge action={line.procurementAction} itemType={line.itemType} compact />
          </div>
        </div>

        {line.isBatchable && (
          <div className="rounded-xl bg-amber-50 border border-amber-100 px-3 py-2 text-xs text-amber-900">
            Batch opportunity — same material needed on multiple sales orders within the batching window. Consider one consolidated purchase.
          </div>
        )}

        {line.needsManualReview && (
          <div className="rounded-xl bg-orange-50 border border-orange-100 px-3 py-2 text-xs text-orange-900">
            Partial subcontract on one or more jobs — verify quantities before purchasing.
          </div>
        )}

        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-2">Required by</p>
          <div className="divide-y divide-gray-100 border border-gray-100 rounded-xl overflow-hidden">
            {distinctOrders.map((so) => (
              <div key={so.soId} className="flex justify-between gap-3 px-3 py-2.5 text-sm bg-white">
                <div>
                  <p className="font-medium text-gray-900">{so.soNumber}</p>
                  {so.jobNumber && <p className="text-xs text-gray-400">Job {so.jobNumber}</p>}
                </div>
                <div className="text-right shrink-0">
                  <p className="text-gray-700">{fmtQty(so.requiredQty)} units</p>
                  <p className="text-xs text-gray-400">{formatDate(so.requiredByDate)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="text-[11px] text-gray-400 leading-relaxed">{buildPlanningPoNote(line)}</p>
      </div>

      <div className="p-5 border-t border-gray-100">
        {isPurchase ? (
          <button
            type="button"
            disabled={line.netRequiredQty <= 0}
            onClick={() => openPlanningPurchaseOrderDraft(line)}
            className="w-full bg-[#A00000] text-white rounded-full py-2.5 font-semibold text-sm hover:bg-[#800000] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {line.isBatchable ? "Create Consolidated PO" : "Create PO"} ({fmtQty(line.netRequiredQty)} units)
          </button>
        ) : (
          <div className="text-center text-sm text-purple-800 bg-purple-50 border border-purple-100 rounded-full py-2.5 font-semibold">
            {line.netRequiredQty > 0
              ? `Manufacture ${fmtQty(line.netRequiredQty)} units in production`
              : "Stock covers manufacturing demand"}
          </div>
        )}
      </div>
    </div>
  );
}
