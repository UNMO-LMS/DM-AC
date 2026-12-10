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
        selected ? "bg-red-50/70" : "hover:bg-gray-50"
      }`}
    >
      <td className="px-4 py-3 align-top">
        <PlanningItemCell line={line} />
      </td>
      <td className="px-4 py-3 text-sm text-gray-700">{fmtQty(line.totalRequiredQty)}</td>
      <td className="px-4 py-3 text-sm text-gray-700">{fmtQty(line.onHandQty)}</td>
      <td className="px-4 py-3 text-sm text-gray-700">{fmtQty(line.incomingQty)}</td>
      <td className="px-4 py-3 text-sm font-semibold text-gray-900">{fmtQty(line.netRequiredQty)}</td>
      <td className="px-4 py-3">
        {distinctSoCount > 0 ? (
          <SalesOrderCountBadge count={distinctSoCount} orders={line.linkedSalesOrders} />
        ) : (
          <span className="text-xs text-gray-400">—</span>
        )}
      </td>
      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
        {line.netRequiredQty <= 0 ? (
          <span className="text-green-600 text-xs font-semibold">Covered</span>
        ) : line.procurementAction === "manufacture" ? (
          <span className="text-purple-700 text-xs font-semibold bg-purple-50 border border-purple-100 px-3 py-1.5 rounded-full whitespace-nowrap">
            Plan production
          </span>
        ) : line.isBatchable ? (
          <button
            type="button"
            onClick={() => openPlanningPurchaseOrderDraft(line)}
            className="bg-amber-50 text-amber-800 border border-amber-200 text-xs px-3 py-1.5 rounded-full font-semibold hover:bg-amber-100 transition-colors whitespace-nowrap"
          >
            Batch {distinctSoCount} orders →
          </button>
        ) : (
          <button
            type="button"
            onClick={() => isPurchase ? openPlanningPurchaseOrderDraft(line) : undefined}
            className="bg-[#A00000] text-white text-xs px-3 py-1.5 rounded-full font-semibold hover:bg-[#800000] transition-colors whitespace-nowrap"
          >
            Create PO
          </button>
        )}
      </td>
    </tr>
  );
}
