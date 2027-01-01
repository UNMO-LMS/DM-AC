import { useState } from "react";
import type { LinkedSalesOrderDemand } from "../../types/purchasePlanning.types";

export function SalesOrderCountBadge({
  count,
  orders,
}: {
  count: number;
  orders: LinkedSalesOrderDemand[];
}) {
  const [open, setOpen] = useState(false);
  const distinct = [...new Map(orders.map((o) => [o.soId, o])).values()];

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="pp-so text-[11px] font-semibold text-[#A33A3A] bg-[#FDE2E2] px-2.5 py-[3px] rounded-[10px] hover:bg-[#FBD0D0] cursor-pointer transition-colors"
      >
        {count} SO{count === 1 ? "" : "s"}
      </button>
      {open && (
        <div
          className="pp-so-pop absolute z-20 left-0 mt-2 w-64 bg-white border border-gray-200 rounded-xl shadow-lg p-3 text-left"
          onClick={(e) => e.stopPropagation()}
        >
          <p className="text-[11px] font-bold text-gray-500 uppercase mb-2">Linked sales orders</p>
          <ul className="space-y-1.5 max-h-40 overflow-y-auto">
            {distinct.map((o) => (
              <li key={o.soId} className="text-xs text-gray-700 flex justify-between gap-2">
                <span className="font-medium">{o.soNumber}</span>
                <span className="text-gray-500 shrink-0">{o.requiredQty}u</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
