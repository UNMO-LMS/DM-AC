import React, { useEffect, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import { invoiceService } from "../../api/invoiceService";
import type { SalesOrderForConnect } from "../../types/invoice.types";

interface Props {
  invoiceId: number;
  invoiceNumber?: string | null;
  suggestedSalesOrderId?: number | null;
  onClose: () => void;
  onConnected: () => void;
}

export const ConnectInvoiceToSalesOrderModal: React.FC<Props> = ({
  invoiceId,
  invoiceNumber,
  suggestedSalesOrderId,
  onClose,
  onConnected,
}) => {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [orders, setOrders] = useState<SalesOrderForConnect[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(suggestedSalesOrderId ?? null);
  const [saving, setSaving] = useState(false);
  const [creatingSo, setCreatingSo] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const rows = await invoiceService.listSalesOrdersForConnect(search.trim() || undefined);
        if (!cancelled) setOrders(rows);
      } catch (err: any) {
        if (!cancelled) toast.error(err?.message || "Failed to load sales orders");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, search ? 250 : 0);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [search]);

  const handleConfirm = async () => {
    if (!selectedId) {
      toast.error("Select a sales order");
      return;
    }
    setSaving(true);
    try {
      const result = await invoiceService.connectToSalesOrder(invoiceId, selectedId);
      if (!result?.ok) {
        toast.error(result?.error || "Failed to connect");
        return;
      }
      toast.success("Invoice linked to sales order");
      onConnected();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to connect");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateSalesOrder = async () => {
    setCreatingSo(true);
    try {
      const result = await invoiceService.createSalesOrderFromInvoice(invoiceId);
      if (!result?.ok) {
        toast.error(result?.error || "Failed to create sales order");
        return;
      }
      toast.success(`Created ${result.sales_order_number} and linked invoice`);
      onConnected();
      onClose();
      if (result.sales_order_id) {
        navigate(`/sales-orders/edit/${result.sales_order_id}`);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to create sales order");
    } finally {
      setCreatingSo(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Connect to Sales Order</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              {invoiceNumber ? `Invoice ${invoiceNumber}` : `Invoice #${invoiceId}`} — links this invoice to
              the selected sales order (Xero is not modified)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full border border-gray-100 text-gray-400 hover:text-gray-700 flex items-center justify-center"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-gray-50 space-y-2">
          <button
            type="button"
            disabled={creatingSo || saving}
            onClick={handleCreateSalesOrder}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#A00000]/30 bg-[#FEF2F2] text-sm font-semibold text-[#A00000] hover:bg-[#FEE2E2] disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {creatingSo ? "Creating…" : "Create new Sales Order from this invoice"}
          </button>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Or search existing sales orders…"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto min-h-[240px]">
          {loading ? (
            <div className="flex justify-center items-center py-16">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#A00000]" />
            </div>
          ) : orders.length === 0 ? (
            <p className="text-center text-sm text-gray-500 py-12">No sales orders found</p>
          ) : (
            <ul className="divide-y divide-gray-50">
              {orders.map((o) => {
                const selected = selectedId === o.id;
                return (
                  <li key={o.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(o.id)}
                      className={`w-full text-left px-5 py-3 hover:bg-gray-50 transition-colors ${
                        selected ? "bg-[#FEF2F2]" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-gray-900 truncate">
                            {o.sales_order_number}
                          </p>
                          <p className="text-xs text-gray-500 truncate">
                            {o.customer_name || "—"} · {o.payment_status || "—"}
                          </p>
                        </div>
                        <span className="text-sm font-semibold text-gray-800 shrink-0">
                          £{Number(o.total_amount).toLocaleString("en-GB")}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-gray-100 bg-gray-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-white"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!selectedId || saving || creatingSo}
            onClick={handleConfirm}
            className="px-5 py-2 rounded-full bg-[#A00000] text-white text-sm font-semibold hover:bg-[#8A0000] disabled:opacity-50"
          >
            {saving ? "Connecting…" : "Connect selected SO"}
          </button>
        </div>
      </div>
    </div>
  );
};
