import { ShoppingCart, Factory, Layers, Package } from "lucide-react";
import type { ProcurementAction } from "../../types/purchasePlanning.types";

const ACTION_STYLES: Record<ProcurementAction, string> = {
  purchase: "bg-blue-50 text-blue-800 border-blue-200",
  manufacture: "bg-purple-50 text-purple-800 border-purple-200",
};

const ACTION_LABELS: Record<ProcurementAction, string> = {
  purchase: "Purchase",
  manufacture: "Manufacture",
};

const ACTION_ICONS: Record<ProcurementAction, React.ReactNode> = {
  purchase: <ShoppingCart className="w-3 h-3" />,
  manufacture: <Factory className="w-3 h-3" />,
};

export function ProcurementBadge({
  action,
  itemType,
  compact,
}: {
  action: ProcurementAction;
  itemType?: string | null;
  compact?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border ${ACTION_STYLES[action]}`}
      title={itemType || undefined}
    >
      {ACTION_ICONS[action]}
      {compact ? ACTION_LABELS[action] : `${ACTION_LABELS[action]} · ${itemType || (action === "purchase" ? "Buy material" : "Make item")}`}
    </span>
  );
}

export function PlanningTypeLegend() {
  return (
    <div
      data-tutorial="pp-legend"
      className="rounded-2xl border border-gray-200 bg-gradient-to-br from-slate-50 to-white p-4 shadow-sm"
    >
      <p className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-3">How to read this screen</p>
      <div className="grid sm:grid-cols-2 gap-3 text-sm">
        <div className="flex gap-3 items-start">
          <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
            <ShoppingCart className="w-4 h-4" />
          </div>
          <div>
            <p className="font-semibold text-gray-900">Purchase (Buy materials)</p>
            <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
              Catalog types like Buy Only / Buy Sell — raw materials and bought parts you order on a PO from a vendor.
            </p>
          </div>
        </div>
        <div className="flex gap-3 items-start">
          <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
            <Factory className="w-4 h-4" />
          </div>
          <div>
            <p className="font-semibold text-gray-900">Manufacture (Make items)</p>
            <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
              Make Only / Make Sell — sub-assemblies you produce on the shop floor; plan a production run, not a PO.
            </p>
          </div>
        </div>
        <div className="flex gap-3 items-start">
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <p className="font-semibold text-gray-900">Batchable (materials across jobs)</p>
            <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
              Same BOM <em>material</em> needed on 2+ jobs or sales orders within your selected window
              (1 week → 6 months). Finished goods may differ — we consolidate the shared material into one bulk PO.
            </p>
          </div>
        </div>
        <div className="flex gap-3 items-start">
          <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <Package className="w-4 h-4" />
          </div>
          <div>
            <p className="font-semibold text-gray-900">Net required</p>
            <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
              Job demand minus on-hand stock minus incoming PO quantity (never below zero).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
