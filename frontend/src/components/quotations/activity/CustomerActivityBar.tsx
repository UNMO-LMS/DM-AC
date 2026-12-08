import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { CustomerActivityTabs } from "./CustomerActivityTabs";

export function CustomerActivityBar({
  quotationNumber,
  salesOrder,
  linkedJobs,
  linkedPurchaseOrders,
  onManualLinkClick,
  onUnlinkSalesOrder,
  entityType = "quotation",
  entityId,
}: {
  quotationNumber?: string | null;
  salesOrder?: any;
  linkedJobs: { id: number }[];
  linkedPurchaseOrders: { id: number; po_number?: string }[];
  onManualLinkClick?: () => void;
  onUnlinkSalesOrder?: () => void;
  entityType?: string;
  entityId?: string | number;
}) {
  const [expanded, setExpanded] = useState(false);

  const salesOrderLabel = salesOrder ? salesOrder.sales_order_number || `SO-${salesOrder.id}` : "None";
  const jobsLabel = linkedJobs.length ? linkedJobs.map((j) => `#${j.id}`).join(", ") : "None";
  const poLabel = linkedPurchaseOrders.length
    ? linkedPurchaseOrders.map((p) => p.po_number || `PO-${p.id}`).join(", ")
    : "None";

  const hasAnything = Boolean(salesOrder || linkedJobs.length || linkedPurchaseOrders.length);

  const collapsedText = useMemo(() => {
    if (!hasAnything) return "No linkage yet";
    return `Linked Sales Order: ${salesOrderLabel} | Jobs: ${jobsLabel} | Purchase order(s): ${poLabel}`;
  }, [hasAnything, salesOrderLabel, jobsLabel, poLabel]);

  return (
    <div className="mb-4">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between bg-black/40 border border-gray-700/50 backdrop-blur-md rounded-full px-6 py-3 text-white text-[13px] font-semibold hover:bg-black/55 transition-colors shadow-lg cursor-pointer"
      >
        <span className="truncate">{collapsedText}</span>
        <div className="flex items-center gap-3 shrink-0">
          {onManualLinkClick && !salesOrder && (
            <div
              onClick={(e) => {
                e.stopPropagation();
                onManualLinkClick();
              }}
              className="flex items-center gap-1.5 px-3 py-1 bg-[#3b82f6] hover:bg-[#2563eb] text-white rounded-md text-xs font-bold transition shadow cursor-pointer"
            >
              <span className="text-sm">🔗</span> Manual Link
            </div>
          )}
          {onUnlinkSalesOrder && salesOrder && (
            <div
              onClick={(e) => {
                e.stopPropagation();
                onUnlinkSalesOrder();
              }}
              className="flex items-center gap-1.5 px-3 py-1 bg-white/10 hover:bg-red-600 text-white rounded-md text-xs font-bold transition shadow border border-white/20 cursor-pointer"
            >
              Unlink SO
            </div>
          )}
          <span className="flex items-center gap-2 text-gray-200 text-sm pl-3 border-l border-gray-500/50">
            Activity
            <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`} />
          </span>
        </div>
      </button>

      <div
        className="grid transition-[grid-template-rows] duration-300 ease-out"
        style={{ gridTemplateRows: expanded ? "1fr" : "0fr" }}
      >
        <div className="overflow-hidden">
          <div className="pt-4">
            <div className="bg-gradient-to-b from-black/10 to-transparent rounded-[28px] p-3">
              <CustomerActivityTabs
                quotationNumber={quotationNumber}
                salesOrder={salesOrder}
                jobs={linkedJobs}
                purchaseOrders={linkedPurchaseOrders}
                entityType={entityType}
                entityId={entityId}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

