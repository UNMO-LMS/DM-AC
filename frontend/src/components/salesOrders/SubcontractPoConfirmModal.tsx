import React from "react";
import { X } from "lucide-react";

interface Props {
  itemTitle: string;
  vendorName?: string;
  onConfirm: () => void;
  onSkip: () => void;
  onClose: () => void;
}

/** Prompt shown when a sub-contract line is added to Associated Jobs. */
export const SubcontractPoConfirmModal: React.FC<Props> = ({
  itemTitle,
  vendorName,
  onConfirm,
  onSkip,
  onClose,
}) => (
  <div className="fixed inset-0 z-[125] flex items-center justify-center p-4">
    <div className="absolute inset-0 bg-black/30" onClick={onClose} />
    <div className="relative bg-white rounded-[24px] shadow-lg w-full max-w-md">
      <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
        <h3 className="text-[18px] font-bold text-gray-900 m-0">Create Purchase Order?</h3>
        <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600">
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="px-6 py-5 space-y-3">
        <p className="text-sm text-gray-700 m-0 leading-relaxed">
          Do you want to create a Purchase Order for this vendor?
        </p>
        <div className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-bold m-0 mb-1">{itemTitle}</p>
          {vendorName && <p className="m-0 text-xs">Vendor: {vendorName}</p>}
        </div>
        <p className="text-xs text-gray-500 m-0">
          If you close the purchase order without saving, this item will not remain linked as an associated job.
        </p>
      </div>
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 px-6 py-5 border-t border-gray-100">
        <button
          type="button"
          onClick={onSkip}
          className="px-5 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-full hover:bg-gray-50"
        >
          No
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-6 py-2.5 text-sm font-medium text-white bg-[#A00000] rounded-full hover:bg-[#8A0000]"
        >
          Yes, create PO
        </button>
      </div>
    </div>
  </div>
);
