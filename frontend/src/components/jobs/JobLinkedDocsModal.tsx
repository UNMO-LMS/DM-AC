import React from "react";
import { ChevronRight, FileText, ShoppingCart, X } from "lucide-react";

type LinkedPo = {
  id: number;
  po_number?: string | null;
  status?: string | null;
  receiving_status?: string | null;
  item_quantity?: number | null;
  items_total?: number | null;
};

type LinkedGrn = {
  id: number;
  grn_number?: string | null;
  po_number?: string | null;
  quantity?: number | null;
  received_date?: string | null;
};

type Mode = "po" | "grn";

interface Props {
  mode: Mode;
  salesOrderLabel?: string | null;
  purchaseOrders?: LinkedPo[];
  grns?: LinkedGrn[];
  onClose: () => void;
}

function statusTone(status: string): string {
  const s = status.toLowerCase();
  if (s.includes("received") && !s.includes("partial")) return "bg-[#ECFDF5] text-[#047857]";
  if (s.includes("partial")) return "bg-amber-50 text-amber-800";
  if (s.includes("draft")) return "bg-gray-100 text-gray-700";
  return "bg-[#FEF3C7] text-[#B45309]";
}

export const JobLinkedDocsModal: React.FC<Props> = ({
  mode,
  salesOrderLabel,
  purchaseOrders = [],
  grns = [],
  onClose,
}) => {
  const isPo = mode === "po";
  const count = isPo ? purchaseOrders.length : grns.length;
  const title = isPo ? "Linked Purchase Orders" : "Linked Good Received Notes";
  const sectionTitle = isPo ? "Purchase Orders (POs)" : "Goods Received Notes (GRNs)";
  const sectionDesc = isPo
    ? "Purchase orders for this item"
    : "Records of received goods for this item.";

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <button
        type="button"
        className="absolute inset-0 bg-black/40"
        aria-label="Close"
        onClick={onClose}
      />
      <div className="relative w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="bg-[#A00000] px-5 py-4 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-white text-lg font-bold">{title}</h3>
            {salesOrderLabel ? (
              <p className="text-white/85 text-sm mt-0.5">{salesOrderLabel}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/90 hover:text-white p-1 rounded-lg hover:bg-white/10"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#fdecec] text-[#A00000] flex items-center justify-center shrink-0">
            {isPo ? <ShoppingCart className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-[#1c1c1e]">{sectionTitle}</p>
            <p className="text-xs text-[#6b6b70]">{sectionDesc}</p>
          </div>
          {count > 1 ? (
            <span className="shrink-0 inline-flex items-center justify-center min-w-[24px] h-6 px-1.5 rounded-full bg-[#A00000] text-white text-xs font-bold">
              {count}
            </span>
          ) : null}
        </div>

        <div className="overflow-y-auto p-4 space-y-2.5">
          {isPo
            ? purchaseOrders.map((po) => {
                const status = po.receiving_status || po.status || "Draft";
                const qty = po.item_quantity ?? po.items_total;
                return (
                  <a
                    key={po.id}
                    href={`/purchase-orders/edit/${po.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-3.5 py-3 hover:bg-gray-50 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#A00000] truncate">
                        {po.po_number || `PO #${po.id}`}
                      </p>
                      {qty != null ? (
                        <p className="text-xs text-[#6b6b70] mt-0.5">Qty {qty}</p>
                      ) : null}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${statusTone(
                        String(status)
                      )}`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
                      {status}
                    </span>
                    <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
                  </a>
                );
              })
            : grns.map((grn) => (
                <a
                  key={grn.id}
                  href={`/goods-received/edit/${grn.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-3.5 py-3 hover:bg-gray-50 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#A00000] truncate">
                      {grn.grn_number || `GRN #${grn.id}`}
                    </p>
                    <p className="text-xs text-[#6b6b70] mt-0.5 truncate">
                      {grn.po_number ? `PO # ${grn.po_number}` : "—"}
                      {grn.quantity != null ? ` - Qty ${grn.quantity}` : ""}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#ECFDF5] text-[#047857]">
                    <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
                    Received
                  </span>
                  <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
                </a>
              ))}
        </div>
      </div>
    </div>
  );
};
