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
      className={`cursor-pointer transition-colors ${
        selected ? "bg-red-50/70" : "hover:bg-[#F7F8FA]"
      }`}
    >
      <td className="pl-5 pr-2 py-3 align-middle">
        <PlanningItemCell line={line} />
      </td>
      <td className="px-2 py-3 text-center text-[12px] tabular-nums text-[#424650]">{fmtQty(line.totalRequiredQty)}</td>
      <td className="px-2 py-3 text-center text-[12px] tabular-nums text-[#626873]">{fmtQty(line.onHandQty)}</td>
      <td className={`px-2 py-3 text-center text-[12px] tabular-nums ${line.incomingQty > 0 ? "text-[#DC2626]" : "text-[#626873]"}`}>
        {fmtQty(line.incomingQty)}
      </td>
      <td className="px-2 py-3 text-center text-[12px] font-medium tabular-nums text-[#C00000]">{fmtQty(line.netRequiredQty)}</td>
      <td className="px-2 py-3 text-center">
        {distinctSoCount > 0 ? (
          <SalesOrderCountBadge count={distinctSoCount} orders={line.linkedSalesOrders} />
        ) : (
          <span className="text-xs text-gray-400">—</span>
        )}
      </td>
      <td className="px-2 py-3 text-center" onClick={(e) => e.stopPropagation()}>
        {line.netRequiredQty <= 0 ? (
          <span className="inline-flex items-center justify-center h-[26px] px-3 rounded-full text-[11px] font-semibold whitespace-nowrap border border-[#86EFAC] bg-[#F0FDF4] text-[#16A34A]">Covered</span>
        ) : line.procurementAction === "manufacture" ? (
          <span className="inline-flex items-center justify-center h-[26px] px-3 rounded-full text-[11px] font-semibold whitespace-nowrap border border-purple-100 bg-purple-50 text-purple-700">
            Plan production
          </span>
        ) : line.isBatchable ? (
          <button
            type="button"
            onClick={() => openPlanningPurchaseOrderDraft(line)}
            className="inline-flex items-center justify-center h-[26px] px-3 rounded-full text-[11px] font-semibold whitespace-nowrap bg-[#A90000] text-white hover:bg-[#850000] cursor-pointer transition-colors"
          >
            Batch {distinctSoCount} orders →
          </button>
        ) : (
          <button
            type="button"
            onClick={() => isPurchase ? openPlanningPurchaseOrderDraft(line) : undefined}
            className="inline-flex items-center justify-center h-[26px] px-3 rounded-full text-[11px] font-semibold whitespace-nowrap bg-[#A90000] text-white hover:bg-[#850000] cursor-pointer transition-colors"
          >
            Create PO
          </button>
        )}
      </td>
    </tr>
  );
}
