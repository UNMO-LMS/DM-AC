import React from "react";
import { CheckCircle2, FileText, X } from "lucide-react";

export type SalesOrderInvoiceCreatedToastProps = {
  visible: boolean;
  invoiceNumber: string;
  onViewInvoice: () => void;
  onDismiss: () => void;
  isQueuedForXero?: boolean;
};

export const SalesOrderInvoiceCreatedToast: React.FC<SalesOrderInvoiceCreatedToastProps> = ({
  visible,
  invoiceNumber,
  onViewInvoice,
  onDismiss,
  isQueuedForXero = true,
}) => {
  return (
    <div
      className={`pointer-events-auto w-full max-w-[390px] transition-all duration-200 ease-out ${
        visible ? "opacity-100 translate-y-0 scale-100" : "opacity-0 -translate-y-2 scale-95"
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-[0_16px_40px_-8px_rgba(0,0,0,0.18),0_4px_16px_-4px_rgba(0,0,0,0.06)] p-4 flex gap-3.5 items-start">
        {/* Top-aligned Success Icon Badge */}
        <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center shrink-0 text-emerald-600 shadow-xs mt-0.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
        </div>

        {/* Content Body */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[13px] font-bold text-gray-900 tracking-tight font-mono">
                  {invoiceNumber}
                </span>
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Created
                </span>
              </div>
              <p className="text-[12px] text-gray-500 mt-0.5 leading-snug">
                {isQueuedForXero
                  ? "Invoice created and queued for Xero sync."
                  : "Invoice created successfully."}
              </p>
            </div>

            <button
              type="button"
              onClick={onDismiss}
              className="text-gray-400 hover:text-gray-600 p-1 -mr-1 -mt-1 rounded-lg hover:bg-gray-100 transition-colors shrink-0 cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Action Row */}
          <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-gray-100">
            <button
              type="button"
              onClick={onViewInvoice}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#a11111] hover:bg-[#850e0e] text-white text-[12px] font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              View invoice
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
