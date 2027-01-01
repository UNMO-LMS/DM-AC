import type { DemandLine } from "../../types/purchasePlanning.types";
import { SalesOrderCountBadge } from "./SalesOrderCountBadge";
import { PlanningItemCell } from "./PlanningItemCell";
import { openPlanningPurchaseOrderDraft } from "../../lib/planningPurchaseOrderDraft";

function fmtQty(n: number): string {
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(2);
}

export function PlanningRow({
  line,
  selected,
  onSelect,
}: {
  line: DemandLine;
  selected: boolean;
  onSelect: () => void;
}) {
  const distinctSoCount = new Set(line.linkedSalesOrders.map((o) => o.soId)).size;
  const isPurchase = line.procurementAction === "purchase";

  return (
    <tr
      onClick={onSelect}
      aria-selected={selected}
      className={`cursor-pointer transition-colors duration-150 ${
        selected
          ? "bg-[#FDECEC] shadow-[inset_3px_0_0_#A90000]"
          : "even:bg-[#FCFCFD] hover:bg-[#FFF5F5] hover:shadow-[inset_3px_0_0_#F0A3A3]"
      }`}
    >
      <td className="pl-5 pr-2 py-3 align-middle">
        <PlanningItemCell line={line} />
      </td>
      <td className="px-3 py-3 text-right text-[13px] font-semibold tabular-nums text-[#30343B]">{fmtQty(line.totalRequiredQty)}</td>
      <td className={`px-3 py-3 text-right text-[13px] tabular-nums ${line.onHandQty > 0 ? "text-[#30343B]" : "text-[#A3A8B1]"}`}>
        {fmtQty(line.onHandQty)}
      </td>
      <td className={`px-3 py-3 text-right text-[13px] tabular-nums ${line.incomingQty > 0 ? "font-semibold text-[#2563EB]" : "text-[#A3A8B1]"}`}>
        {fmtQty(line.incomingQty)}
      </td>
      <td className="px-3 py-3 text-right">
        <span
          className={`inline-flex min-w-[40px] justify-end rounded-md px-2 py-0.5 text-[13px] font-bold tabular-nums ${
            line.netRequiredQty > 0 ? "bg-[#FEECEC] text-[#B00000]" : "text-[#A3A8B1]"
          }`}
        >
          {fmtQty(line.netRequiredQty)}
        </span>
      </td>
      <td className="px-2 py-3 text-center">
        {distinctSoCount > 0 ? (
          <SalesOrderCountBadge count={distinctSoCount} orders={line.linkedSalesOrders} />
        ) : (
          <span className="text-xs text-gray-400">—</span>
        )}
      </td>
      <td className="px-2 py-3 text-center" onClick={(e) => e.stopPropagation()}>
        {line.netRequiredQty <= 0 ? (
          <span className="inline-flex items-center justify-center h-6 px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap border border-[#86EFAC] bg-[#F0FDF4] text-[#16A34A]">Covered</span>
        ) : line.procurementAction === "manufacture" ? (
          <span className="inline-flex items-center justify-center h-6 px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap border border-purple-100 bg-purple-50 text-purple-700">
            Plan production
          </span>
        ) : line.isBatchable ? (
          <button
            type="button"
            onClick={() => openPlanningPurchaseOrderDraft(line)}
            className="inline-flex items-center justify-center h-6 px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap bg-[#A90000] text-white hover:bg-[#850000] cursor-pointer transition-colors"
          >
            Batch {distinctSoCount} orders →
          </button>
        ) : (
          <button
            type="button"
            onClick={() => isPurchase ? openPlanningPurchaseOrderDraft(line) : undefined}
            className="inline-flex items-center justify-center h-6 px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap bg-[#A90000] text-white hover:bg-[#850000] cursor-pointer transition-colors"
          >
            Create PO
          </button>
        )}
      </td>
    </tr>
  );
}
