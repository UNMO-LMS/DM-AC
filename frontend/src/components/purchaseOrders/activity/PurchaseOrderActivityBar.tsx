import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, FileText, Link2, Settings, ShoppingCart, Activity as ActivityIcon } from "lucide-react";
import { ManualLinkSoModal } from "./ManualLinkSoModal";
import { RecordActivityList } from "../../ui/EditHistoryDropdown";

type TabId = "activity" | "salesOrders" | "jobs" | "quotations";

interface Props {
  poId?: number | null;
  poNumber?: string | null;
  linkedSalesOrder?: { id: number; sales_order_number?: string } | null;
  linkedJobId?: number | null;
  linkedQuotation?: { id: number; quotation_number?: string } | null;
  onLinkChanged?: (data: {
    salesOrder?: { id: number; sales_order_number?: string } | null;
    jobId?: number | null;
  }) => void;
}

export function PurchaseOrderActivityBar({
  poId,
  poNumber,
  linkedSalesOrder,
  linkedJobId,
  linkedQuotation,
  onLinkChanged,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const [active, setActive] = useState<TabId>("activity");
  const [showLinkModal, setShowLinkModal] = useState(false);

  const hasAnything = Boolean(linkedSalesOrder || linkedJobId || linkedQuotation);
  const collapsed = hasAnything
    ? `SO: ${linkedSalesOrder?.sales_order_number || "—"} | Job: ${linkedJobId ? `#${linkedJobId}` : "—"} | QT: ${linkedQuotation?.quotation_number || "—"}`
    : `PO ${poNumber || ""} · No linkage yet`.trim();

  const handleLinked = (result: {
    salesOrder?: { id: number; sales_order_number?: string } | null;
    jobId?: number | null;
  }) => {
    setShowLinkModal(false);
    onLinkChanged?.(result);
  };

  return (
    <>
      <div className="mb-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex-1 flex items-center justify-between bg-black/40 border border-gray-700/50 backdrop-blur-md rounded-full px-6 py-3 text-white text-[13px] font-semibold hover:bg-black/55 transition-colors shadow-lg cursor-pointer"
          >
            <span className="truncate">{collapsed}</span>
            <span className="flex items-center gap-2 text-gray-200 text-sm shrink-0 pl-4 border-l border-gray-600/50">
              Activity <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
            </span>
          </button>
          {poId && (
            <button
              type="button"
              onClick={() => setShowLinkModal(true)}
              title="Manually link to Sales Order or Job"
              className="flex items-center gap-1.5 shrink-0 bg-black/40 border border-gray-700/50 backdrop-blur-md rounded-full px-4 py-3 text-white text-[12px] font-bold hover:bg-black/60 transition-colors shadow-lg cursor-pointer"
            >
              <Link2 className="w-4 h-4" />
              Link
            </button>
          )}
        </div>
        <div className="grid transition-[grid-template-rows] duration-300 ease-out" style={{ gridTemplateRows: expanded ? "1fr" : "0fr" }}>
          <div className="overflow-hidden">
            <div className="pt-4">
              <div className="bg-gradient-to-b from-black/10 to-transparent rounded-[28px] p-3">
                <div className="bg-white rounded-[24px] shadow-sm border border-gray-100 p-4">
                  <div className="flex gap-2 mb-4 flex-wrap">
                    {([
                      { id: "activity" as TabId, label: "Activity Log", icon: ActivityIcon, count: null },
                      { id: "salesOrders" as TabId, label: "Sales Order", icon: ShoppingCart, count: linkedSalesOrder ? 1 : 0 },
                      { id: "jobs" as TabId, label: "Job", icon: Settings, count: linkedJobId ? 1 : 0 },
                      { id: "quotations" as TabId, label: "Quotation", icon: FileText, count: linkedQuotation ? 1 : 0 },
                    ]).map(({ id, label, icon: Icon, count }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setActive(id)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold transition-colors cursor-pointer ${active === id ? "bg-[#A00000] text-white shadow-xs" : "text-gray-600 bg-gray-50 hover:bg-gray-100"}`}
                      >
                        <Icon className="w-4 h-4" />{label} {count !== null && <span className="text-xs opacity-80">({count})</span>}
                      </button>
                    ))}
                  </div>

                  {active === "activity" && (
                    <RecordActivityList entityType="purchase_order" entityId={poId ?? undefined} />
                  )}
                  {active === "salesOrders" && (
                    linkedSalesOrder ? (
                      <Link to={`/sales-orders/edit/${linkedSalesOrder.id}`} className="block border border-gray-100 rounded-2xl p-4 hover:bg-gray-50">
                        <div className="text-sm font-semibold text-gray-900">{linkedSalesOrder.sales_order_number || `SO-${linkedSalesOrder.id}`}</div>
                        <div className="text-xs text-gray-400 mt-0.5">Click to open Sales Order</div>
                      </Link>
                    ) : (
                      <div className="text-center py-6">
                        <p className="text-sm text-gray-400 mb-3">No linked sales order.</p>
                        {poId && (
                          <button
                            type="button"
                            onClick={() => setShowLinkModal(true)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#A00000] border border-[#A00000]/30 rounded-full hover:bg-[#fdecec] transition-colors"
                          >
                            <Link2 className="w-3.5 h-3.5" /> Link to Sales Order
                          </button>
                        )}
                      </div>
                    )
                  )}
                  {active === "jobs" && (
                    linkedJobId ? (
                      <Link to={`/jobs/edit/${linkedJobId}`} className="block border border-gray-100 rounded-2xl p-4 hover:bg-gray-50">
                        <div className="text-sm font-semibold text-gray-900">Job #{linkedJobId}</div>
                        <div className="text-xs text-gray-400 mt-0.5">Click to open Job</div>
                      </Link>
                    ) : (
                      <div className="text-center py-6">
                        <p className="text-sm text-gray-400 mb-3">No linked job.</p>
                        {poId && (
                          <button
                            type="button"
                            onClick={() => { setShowLinkModal(true); }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#A00000] border border-[#A00000]/30 rounded-full hover:bg-[#fdecec] transition-colors"
                          >
                            <Link2 className="w-3.5 h-3.5" /> Link to Job
                          </button>
                        )}
                      </div>
                    )
                  )}
                  {active === "quotations" && (
                    linkedQuotation ? (
                      <Link to={`/quotations/edit/${linkedQuotation.id}`} className="block border border-gray-100 rounded-2xl p-4 hover:bg-gray-50">
                        <div className="text-sm font-semibold text-gray-900">{linkedQuotation.quotation_number || `QT-${linkedQuotation.id}`}</div>
                        <div className="text-xs text-gray-400 mt-0.5">Click to open Quotation</div>
                      </Link>
                    ) : (
                      <p className="text-sm text-gray-400 text-center py-6">
                        No linked quotation. Quotations are linked indirectly via Sales Orders.
                      </p>
                    )
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showLinkModal && poId && (
        <ManualLinkSoModal
          poId={poId}
          currentSoId={linkedSalesOrder?.id ?? null}
          currentSoNumber={linkedSalesOrder?.sales_order_number ?? null}
          currentJobId={linkedJobId ?? null}
          onClose={() => setShowLinkModal(false)}
          onLinked={handleLinked}
        />
      )}
    </>
  );
}
