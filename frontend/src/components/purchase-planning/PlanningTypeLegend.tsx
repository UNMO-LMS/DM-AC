import { ShoppingCart, Factory, Layers, Package, X } from "lucide-react";
import type { ProcurementAction } from "../../types/purchasePlanning.types";

const ACTION_STYLES: Record<ProcurementAction, string> = {
  purchase: "bg-[#EFF6FF] text-[#315CA8]",
  manufacture: "bg-[#F5F0FF] text-[#7041B9]",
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
      className={`inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded text-[10.5px] font-semibold ${ACTION_STYLES[action]}`}
      title={itemType || undefined}
    >
      {ACTION_ICONS[action]}
      {compact ? ACTION_LABELS[action] : `${ACTION_LABELS[action]} · ${itemType || (action === "purchase" ? "Buy material" : "Make item")}`}
    </span>
  );
}

const DEFINITIONS = [
  {
    title: "Purchase (Buy)",
    text: "Raw materials and bought parts ordered on a PO from a vendor.",
    Icon: ShoppingCart,
    tone: "bg-[#EFF6FF] text-[#315CA8]",
  },
  {
    title: "Manufacture (Make)",
    text: "Sub-assemblies produced on the shop floor; plan a production run.",
    Icon: Factory,
    tone: "bg-[#F5F0FF] text-[#7041B9]",
  },
  {
    title: "Batchable",
    text: "Shared BOM material across 2+ jobs/SOs consolidated into one bulk PO.",
    Icon: Layers,
    tone: "bg-[#FFF7E8] text-[#A16207]",
  },
  {
    title: "Net required",
    text: "Job demand minus on-hand stock minus incoming PO quantity (floor 0).",
    Icon: Package,
    tone: "bg-[#EAFBF1] text-[#16834A]",
  },
];

export function PlanningTypeLegend({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <div
      id="pp-how-to-read"
      inert={!open}
      className={`grid transition-all duration-200 ease-out motion-reduce:transition-none ${
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0 -mb-3"
      }`}
    >
      <div className="overflow-hidden min-h-0">
        <div data-tutorial="pp-legend" className="rounded-[4px] border border-[#E9EBEF] bg-white px-3 pt-2.5 pb-3">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <p className="text-[11px] font-bold uppercase tracking-[0.35px] text-[#A8101B]">How to read this screen</p>
            <button
              type="button"
              onClick={onClose}
              className="p-0.5 text-[#777777] hover:text-gray-900 cursor-pointer"
              aria-label="Close how to read"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
            {DEFINITIONS.map(({ title, text, Icon, tone }) => (
              <div key={title} className="flex items-start gap-[9px] min-w-0">
                <div className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${tone}`}>
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11.5px] font-bold leading-4 text-[#252833]">{title}</p>
                  <p className="text-[11px] leading-[15px] text-[#737983]">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
