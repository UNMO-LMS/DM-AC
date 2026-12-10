import React, { useState } from "react";
import { Loader2, Package, X } from "lucide-react";

interface Props {
  jobTitle?: string;
  resourcesAlreadyAllocated?: boolean;
  onCancel: () => void;
  onConfirm: (issueMaterials: boolean) => Promise<void> | void;
}

/**
 * Standard (non–free-issue) jobs only: send existing BOM / warehouse stock to the vendor with the PO?
 */
export const SubcontractIssueMaterialsModal: React.FC<Props> = ({
  jobTitle,
  onCancel,
  onConfirm,
}) => {
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);

  const run = async (issue: boolean) => {
    setBusy(issue ? "yes" : "no");
    try {
      await onConfirm(issue);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30" onClick={busy ? undefined : onCancel} />
      <div className="relative bg-white rounded-[24px] shadow-lg w-full max-w-md">
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
          <h3 className="text-[18px] font-bold text-gray-900 m-0">Send warehouse material to the vendor?</h3>
          <button type="button" onClick={onCancel} disabled={!!busy} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>
        {jobTitle && (
          <div className="px-6 py-5">
            <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3 text-sm text-gray-800 flex items-start gap-2">
              <Package className="w-4 h-4 text-[#A00000] mt-0.5 shrink-0" />
              <span className="font-semibold">{jobTitle}</span>
            </div>
          </div>
        )}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 px-6 py-5 border-t border-gray-100">
          <button
            type="button"
            disabled={!!busy}
            onClick={() => run(false)}
            className="px-5 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-full hover:bg-gray-50 disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            {busy === "no" && <Loader2 className="w-4 h-4 animate-spin" />}
            No, vendor sources material
          </button>
          <button
            type="button"
            disabled={!!busy}
            onClick={() => run(true)}
            className="px-6 py-2.5 text-sm font-medium text-white bg-[#A00000] rounded-full hover:bg-[#8A0000] disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            {busy === "yes" && <Loader2 className="w-4 h-4 animate-spin" />}
            Yes, send warehouse stock
          </button>
        </div>
      </div>
    </div>
  );
};
