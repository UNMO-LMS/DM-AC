import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { vendorService } from "../../api/vendorService";
import { SearchableVendorSelect } from "../shared/SearchableVendorSelect";

export interface SubcontractPoItem {
  key: string;
  item_title: string;
  vendor_id: number | null;
  price: number;
  quantity: number;
}

interface Props {
  salesOrderId: number;
  salesOrderNumber: string;
  items: SubcontractPoItem[];
  onClose: () => void;
  onCreatePo: (vendorId: number, item: SubcontractPoItem) => void;
  onSkip: () => void;
}

export const SubcontractPoPromptModal: React.FC<Props> = ({
  salesOrderId,
  salesOrderNumber,
  items,
  onClose,
  onCreatePo,
  onSkip,
}) => {
  const primary = items[0];
  const [selectedVendorId, setSelectedVendorId] = useState<number | null>(primary?.vendor_id ?? null);
  const [allVendors, setAllVendors] = useState<any[]>([]);

  useEffect(() => {
    let cancelled = false;
    vendorService
      .getAllVendors()
      .then((res) => {
        if (!cancelled) setAllVendors(res.vendors || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!primary) return null;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative bg-white rounded-[24px] shadow-lg w-full max-w-lg">
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
          <h3 className="text-[20px] font-bold text-gray-900 m-0">Create Purchase Order?</h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <p className="text-sm text-gray-700 m-0 leading-relaxed">
            This sales order includes {items.length} sub-contracted{" "}
            {items.length === 1 ? "item" : "items"}. Do you want to create the Purchase Order for
            this subcontracted job?
          </p>

          <div className="space-y-2 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3">
            <label className="block text-xs font-bold text-amber-900 uppercase tracking-wide">
              Subcontractor Vendor
            </label>
            <SearchableVendorSelect
              vendors={allVendors}
              value={selectedVendorId}
              onChange={(vId) => setSelectedVendorId(vId)}
              placeholder="Select vendor for subcontract PO..."
            />
            <p className="text-xs text-amber-800 mt-2 mb-0">
              Line: {primary.item_title} · Qty {primary.quantity} · £{primary.price.toFixed(2)} unit
            </p>
          </div>

          <p className="text-xs text-gray-500 m-0">
            Sales order {salesOrderNumber} (ID {salesOrderId})
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 px-6 py-5 border-t border-gray-100">
          <button
            type="button"
            onClick={onSkip}
            className="px-5 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-full hover:bg-gray-50"
          >
            Create manually later
          </button>
          <button
            type="button"
            onClick={() => {
              if (selectedVendorId) onCreatePo(selectedVendorId, primary);
              else onSkip();
            }}
            disabled={!selectedVendorId}
            className="px-6 py-2.5 text-sm font-medium text-white bg-[#A00000] rounded-full hover:bg-[#8A0000] disabled:opacity-50"
          >
            Create Purchase Order
          </button>
        </div>
      </div>
    </div>
  );
};
