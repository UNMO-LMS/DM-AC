import React, { useState } from "react";
import { createPortal } from "react-dom";
import { X, Search } from "lucide-react";
import toast from "react-hot-toast";
import { purchaseOrderService } from "../../../api/purchaseOrderService";
import { salesOrderService } from "../../../api/salesOrderService";
import type { PurchaseOrder } from "../../../types/purchaseOrder.types";

interface Props {
  salesOrderId: number;
  isOpen: boolean;
  onClose: () => void;
  onLinked: () => void;
}

export function ManualLinkPoModal({ salesOrderId, isOpen, onClose, onLinked }: Props) {
  const [searchTerm, setSearchTerm] = useState("");
  const [results, setResults] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [linking, setLinking] = useState(false);

  if (!isOpen) return null;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) {
      const all = await purchaseOrderService.getAll();
      setResults(all.slice(0, 10)); // Just show recent 10 if empty search
      return;
    }
    setLoading(true);
    try {
      const all = await purchaseOrderService.getAll();
      const filtered = all.filter(
        (po) =>
          po.poNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          String(po.id).includes(searchTerm)
      );
      setResults(filtered.slice(0, 10));
    } catch (err) {
      toast.error("Failed to search POs");
    } finally {
      setLoading(false);
    }
  };

  const handleLink = async (poId: number) => {
    setLinking(true);
    try {
      await salesOrderService.linkPurchaseOrder(salesOrderId, poId);
      toast.success("Successfully linked Purchase Order!");
      onLinked();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to link PO");
    } finally {
      setLinking(false);
    }
  };

  const modal = (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-lg overflow-hidden flex flex-col my-auto relative z-[100000]">
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <div>
            <h3 className="text-xl font-bold text-gray-900">Link Purchase Order</h3>
            <p className="text-sm text-gray-500 mt-1">Search for an existing PO to attach to this Sales Order</p>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:bg-gray-100 rounded-full transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6">
          <form onSubmit={handleSearch} className="relative mb-6">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              autoFocus
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by PO Number or ID..."
              className="w-full pl-10 pr-24 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000] transition-all"
            />
            <button
              type="submit"
              disabled={loading}
              className="absolute right-2 top-1/2 -translate-y-1/2 px-4 py-1.5 bg-[#A00000] text-white text-xs font-bold rounded-lg hover:bg-[#8A0000] transition-colors disabled:opacity-50"
            >
              Search
            </button>
          </form>

          <div className="space-y-2 max-h-[300px] overflow-y-auto">
            {results.length === 0 && !loading && (
              <div className="text-center py-8 text-gray-400 text-sm">
                No Purchase Orders found. Try a different search.
              </div>
            )}
            {loading && <div className="text-center py-8 text-gray-400 text-sm">Searching...</div>}
            {results.map((po) => (
              <div key={po.id} className="flex items-center justify-between p-4 border border-gray-100 rounded-xl hover:bg-gray-50 transition-colors">
                <div>
                  <div className="font-semibold text-gray-900">{po.poNumber || `PO-${po.id}`}</div>
                  <div className="text-xs text-gray-500 mt-0.5">{po.vendor?.vendorName || "Unknown Vendor"} • {po.status || "Open"}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleLink(po.id)}
                  disabled={linking}
                  className="px-4 py-2 bg-white border border-gray-200 text-gray-700 text-sm font-semibold rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
                >
                  Link
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
