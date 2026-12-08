import React, { useEffect, useState } from "react";
import { Package, X } from "lucide-react";
import { api } from "../../../lib/api";
import type { GoodsReceipt } from "../../../types/goodsReceipt.types";
import { GrnAttachmentList } from "../../goodsReceived/GrnAttachmentList";

interface Props {
  grnNumber: string;
  onClose: () => void;
}

function Field({
  label,
  value,
  hint,
  valueClassName = "text-sm font-semibold text-gray-900",
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  valueClassName?: string;
}) {
  return (
    <div className="min-w-0">
      <span className="block text-[11px] font-semibold text-gray-500 mb-1">{label}</span>
      <div className={valueClassName}>{value}</div>
      {hint ? <div className="mt-0.5 text-[11px] text-gray-500 font-medium">{hint}</div> : null}
    </div>
  );
}

export const ViewGrnModal: React.FC<Props> = ({ grnNumber, onClose }) => {
  const [loading, setLoading] = useState(true);
  const [grn, setGrn] = useState<GoodsReceipt | null>(null);

  useEffect(() => {
    let cancelled = false;
    const fetchGrn = async () => {
      setLoading(true);
      try {
        const detailRes = await api.get(`/api/goods-receipts/${encodeURIComponent(grnNumber)}`);
        if (!cancelled && detailRes.data?.data) {
          setGrn(detailRes.data.data);
        } else if (!cancelled && detailRes.data?.id) {
          setGrn(detailRes.data);
        }
      } catch {
        try {
          const res = await api.get("/api/goods-receipts");
          const list = (res.data || []) as GoodsReceipt[];
          const found = list.find((g) => g.grnNumber === grnNumber || g.lotNumber === grnNumber);
          if (!cancelled && found) {
            setGrn(found);
          }
        } catch {
          // ignore
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchGrn();
    return () => {
      cancelled = true;
    };
  }, [grnNumber]);

  const vendorName =
    grn?.purchaseOrder?.vendor?.vendorName ||
    (grn?.purchaseOrder as any)?.vendorName ||
    (grn as any)?.vendorName ||
    null;
  const customerName =
    (grn as any)?.customerName ||
    (grn?.purchaseOrder as any)?.customer?.customerName ||
    (grn?.purchaseOrder as any)?.customer_name ||
    null;
  const isFreeIssue =
    !!grn?.isFreeIssue ||
    !grn?.poId ||
    String(grn?.grnNumber || "").toUpperCase().startsWith("GRN-FREE");
  const poNumber = grn?.purchaseOrder?.poNumber || null;
  const statusLabel = grn?.status || "Received";
  const statusLower = String(statusLabel).toLowerCase();
  const statusTone = statusLower.includes("partial")
    ? "bg-amber-50 text-amber-800 border-amber-200"
    : "bg-emerald-50 text-emerald-800 border-emerald-200";

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/45" onClick={onClose} />
      <div className="relative bg-[#F8FAFC] rounded-3xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-hidden flex flex-col border border-gray-100">
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-gray-200 bg-white">
          <div>
            <div className="flex items-center gap-2 text-[#A00000] font-bold text-xs uppercase tracking-wide">
              <Package className="w-4 h-4" />
              Goods Receipt
            </div>
            <h2 className="text-xl font-bold text-gray-900 mt-1">GRN Details</h2>
            <p className="text-sm text-gray-500 mt-0.5">{grnNumber}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-gray-50 border border-gray-200 text-gray-500 hover:text-gray-800 flex items-center justify-center"
          >
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-6 space-y-4">
          {loading ? (
            <div className="flex justify-center py-16">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#A00000]" />
            </div>
          ) : !grn ? (
            <div className="rounded-2xl border border-gray-200 bg-white px-4 py-10 text-center text-sm text-gray-500">
              GRN details not found.
            </div>
          ) : (
            <>
              <div className="bg-white rounded-2xl border border-gray-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="GRN Number" value={grn.grnNumber} />
                <Field label="LOT Number" value={grn.lotNumber || "—"} />
                <Field
                  label={isFreeIssue ? "Customer Name" : "Vendor Name"}
                  value={isFreeIssue ? customerName || "—" : vendorName || "—"}
                  hint={
                    isFreeIssue
                      ? "Customer free issue"
                      : poNumber || undefined
                  }
                />
                <Field
                  label="Status"
                  value={
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-xs font-bold ${statusTone}`}
                    >
                      {statusLabel}
                    </span>
                  }
                />
                <Field
                  label="Received Date"
                  value={grn.receivedDate || grn.createdAt?.slice(0, 10) || "—"}
                  valueClassName="text-sm font-medium text-gray-800"
                />
                <Field
                  label="Received By"
                  value={grn.receivedBy || "—"}
                  valueClassName="text-sm font-medium text-gray-800"
                />
              </div>

              <div className="bg-white rounded-2xl border border-gray-200 p-4">
                <h3 className="text-sm font-bold text-gray-900 mb-2">Notes / Delivery Details</h3>
                <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-wrap">
                  {grn.notes || "No notes recorded."}
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                <div className="px-4 py-3 border-b border-gray-100">
                  <h3 className="text-sm font-bold text-gray-900">Received Items</h3>
                </div>
                <div className="hidden sm:grid grid-cols-[1fr_100px] gap-3 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-gray-500 bg-gray-50/80">
                  <span>Item / Component</span>
                  <span className="text-right">Received Qty</span>
                </div>
                {(grn.items || []).length > 0 ? (
                  <div className="divide-y divide-gray-100">
                    {(grn.items || []).map((item, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 sm:grid-cols-[1fr_100px] gap-1 sm:gap-3 px-4 py-3 items-center"
                      >
                        <span className="text-sm font-semibold text-gray-900">
                          {item.itemLabel ||
                            (item as any).itemName ||
                            (item.itemId ? `Item #${item.itemId}` : "Material")}
                        </span>
                        <span className="text-sm font-bold text-gray-900 sm:text-right">
                          {item.receivedQty}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="px-4 py-6 text-center text-sm text-gray-500">
                    {grn.totalReceivedQty
                      ? `Total received: ${grn.totalReceivedQty} unit(s)`
                      : "No items listed."}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-gray-200 p-4">
                <h3 className="text-sm font-bold text-gray-900 mb-2">Attachments</h3>
                <GrnAttachmentList
                  attachments={Array.isArray(grn.attachments) ? grn.attachments : []}
                  poId={grn.poId}
                  readOnly
                />
              </div>
            </>
          )}
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-200 bg-white">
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
