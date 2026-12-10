import React, { useEffect, useState } from "react";
import { Eye, Package, Pencil, X } from "lucide-react";
import toast from "react-hot-toast";
import { goodsReceiptService } from "../../api/goodsReceiptService";
import {
  grnDisplayNumber,
  grnDisplayStatus,
  grnTotalsFromItems,
  type GoodsReceipt,
} from "../../types/goodsReceipt.types";

interface Props {
  open: boolean;
  poId: number;
  poNumber: string;
  /** Fully received POs stay view-only. Partial receipts can still be corrected. */
  canEdit?: boolean;
  onClose: () => void;
  onViewGrn: (grnId: number) => void;
}

export const GrnListModal: React.FC<Props> = ({ open, poId, poNumber, canEdit = false, onClose, onViewGrn }) => {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<GoodsReceipt[]>([]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    (async () => {
      setLoading(true);
      try {
        const list = await goodsReceiptService.listByPurchaseOrder(poId);
        if (!cancelled) setRows(list);
      } catch {
        if (!cancelled) {
          toast.error("Failed to load GRN list");
          setRows([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, poId]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[125] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/45" onClick={onClose} />
      <div className="relative bg-white rounded-3xl shadow-2xl w-full max-w-3xl max-h-[88vh] overflow-hidden flex flex-col">
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-gray-200">
          <div>
            <div className="flex items-center gap-2 text-[#A00000] font-bold text-xs uppercase tracking-wide">
              <Package className="w-4 h-4" />
              Goods Receive
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mt-1">GRN List</h2>
            <p className="text-sm text-gray-500 mt-0.5">
              All goods receipts for {poNumber || `PO#${poId}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-gray-50 border border-gray-200 text-gray-500 hover:text-gray-800 flex items-center justify-center"
          >
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-6">
          {loading ? (
            <div className="flex justify-center py-16">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
            </div>
          ) : rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-10 text-center text-sm text-gray-500">
              No GRNs have been created for this purchase order yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-gray-200">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="px-3 py-2.5 text-left text-xs font-bold uppercase text-gray-500">GRN</th>
                    <th className="px-3 py-2.5 text-left text-xs font-bold uppercase text-gray-500">Lot</th>
                    <th className="px-3 py-2.5 text-left text-xs font-bold uppercase text-gray-500">Date</th>
                    <th className="px-3 py-2.5 text-left text-xs font-bold uppercase text-gray-500">Status</th>
                    <th className="px-3 py-2.5 text-left text-xs font-bold uppercase text-gray-500">Items</th>
                    <th className="px-3 py-2.5 text-right text-xs font-bold uppercase text-gray-500">Received</th>
                    <th className="px-3 py-2.5 text-right text-xs font-bold uppercase text-gray-500 w-24">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.map((grn) => {
                    const nums = grnDisplayNumber(grn);
                    const status = grnDisplayStatus(grn);
                    const totals = grnTotalsFromItems(grn);
                    const itemNames = (grn.items || [])
                      .map((it) => (it.itemLabel || "").trim())
                      .filter(Boolean);
                    const uniqueNames = [...new Set(itemNames)];
                    const itemsSummary =
                      uniqueNames.length === 0
                        ? "—"
                        : uniqueNames.length <= 2
                          ? uniqueNames.join(", ")
                          : `${uniqueNames.slice(0, 2).join(", ")} +${uniqueNames.length - 2}`;

                    return (
                      <tr key={grn.id} className="bg-white">
                        <td className="px-3 py-3 font-semibold text-gray-900">{nums.grn}</td>
                        <td className="px-3 py-3 text-gray-600">{nums.lot}</td>
                        <td className="px-3 py-3 text-gray-600">
                          {grn.receivedDate ? String(grn.receivedDate).slice(0, 10) : "—"}
                        </td>
                        <td className="px-3 py-3">
                          <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-700">
                            {status.label}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-gray-700 max-w-[220px]">
                          <span className="line-clamp-2" title={uniqueNames.join(", ")}>
                            {itemsSummary}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right font-semibold text-gray-800">
                          {totals.totalReceived}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onViewGrn(grn.id)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                              canEdit
                                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                                : "bg-gray-100 text-gray-800 hover:bg-gray-200"
                            }`}
                          >
                            {canEdit ? <Pencil className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            {canEdit ? "Edit" : "View"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex justify-end px-6 py-4 border-t border-gray-200">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-full border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
