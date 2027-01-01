import React, { useState } from "react";
import { GrnAttachmentViewer } from "./GrnAttachmentViewer";
import { ExternalLink, Paperclip, Trash2 } from "lucide-react";

interface Props {
  attachments: string[];
  poId?: number | null;
  readOnly?: boolean;
  onRemove?: (index: number) => void;
}

export function formatGrnAttachmentUrl(a: string, poId?: number | null): string {
  if (!a) return "#";
  if (a.startsWith("http://") || a.startsWith("https://")) return a;
  if (a.startsWith("/uploads/") || a.startsWith("uploads/")) {
    return a.startsWith("/") ? a : `/${a}`;
  }
  const filename = a.split("/").pop() || a;
  if (poId) {
    return `/api/purchase-orders/${poId}/grn/attachments/serve?file=${encodeURIComponent(filename)}`;
  }
  return `/api/goods-receipts/attachments/serve?file=${encodeURIComponent(filename)}`;
}

export const GrnAttachmentList: React.FC<Props> = ({
  attachments,
  poId,
  readOnly = false,
  onRemove,
}) => {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  if (!attachments || attachments.length === 0) {
    return readOnly ? <p className="text-sm text-gray-500">No attachments uploaded.</p> : null;
  }

  return (
    <div className="space-y-2 mt-3">
      {attachments.map((a, index) => {
        const filename = a.split("/").pop() || a;
        
        return (
          <div
            key={`${a}-${index}`}
            className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100/80 transition-colors"
          >
            <button
              type="button"
              onClick={() => setOpenIndex(index)}
              className="flex items-center gap-2.5 min-w-0 flex-1 group text-left"
              title={`Click to view/download ${filename}`}
            >
              <Paperclip className="w-4 h-4 text-[#A00000] group-hover:scale-110 transition-transform shrink-0" />
              <span className="text-sm font-semibold text-blue-700 group-hover:text-blue-900 group-hover:underline truncate">
                {filename}
              </span>
            </button>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setOpenIndex(index)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg border border-blue-200 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                View
              </button>
              {!readOnly && onRemove && (
                <button
                  type="button"
                  onClick={() => onRemove(index)}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                  title="Remove attachment"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        );
      })}
      {openIndex !== null && (
        <GrnAttachmentViewer
          files={attachments.map((a) => ({ name: a.split("/").pop() || a, url: formatGrnAttachmentUrl(a, poId) }))}
          start={openIndex}
          onClose={() => setOpenIndex(null)}
        />
      )}
    </div>
  );
};
