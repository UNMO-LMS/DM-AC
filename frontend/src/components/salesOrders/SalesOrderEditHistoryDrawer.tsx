import { useEffect } from "react";
import { createPortal } from "react-dom";
import {
  SalesOrderEditHistoryPanel,
  type SalesOrderHistoryVersion,
} from "./SalesOrderEditHistoryPanel";

type Props = {
  open: boolean;
  onClose: () => void;
  salesOrderId: number;
  onHighlightFields?: (payload: {
    itemIds: number[];
    fields: string[];
    orderFields: string[];
  }) => void;
  onRestoreDraft?: (version: SalesOrderHistoryVersion) => boolean | void;
  /** Line keys that already have a job — qty/price cannot be restored. */
  lockedItemKeys?: ReadonlySet<string>;
  readOnly?: boolean;
};

/**
 * Slide-over drawer matching CommentDrawer — full-height edit history for a sales order.
 */
export const SalesOrderEditHistoryDrawer = ({
  open,
  onClose,
  salesOrderId,
  onHighlightFields,
  onRestoreDraft,
  lockedItemKeys,
  readOnly,
}: Props) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <>
      <div className="fixed inset-0 bg-black/20 z-[1000]" onClick={onClose} />
      <div className="fixed top-0 right-0 bottom-0 z-[1001] w-[400px] max-w-full bg-white shadow-[-8px_0_32px_rgba(0,0,0,0.08)] flex flex-col">
        <div className="px-5 py-4 border-b border-gray-100 flex items-start justify-between gap-3 shrink-0">
          <div>
            <h3 className="m-0 text-[15px] font-semibold text-gray-900">Edit history</h3>
            <p className="m-0 mt-1 text-[12px] text-gray-500 leading-snug">
              Select a change to highlight it. Restore loads the old values into the form — save the sales order to keep them.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 w-8 h-8 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700"
            aria-label="Close edit history"
          >
            ✕
          </button>
        </div>
        <div className="flex-1 min-h-0">
          <SalesOrderEditHistoryPanel
            salesOrderId={salesOrderId}
            onHighlightFields={onHighlightFields}
            onRestoreDraft={onRestoreDraft}
            onEntrySelect={onClose}
            lockedItemKeys={lockedItemKeys}
            readOnly={readOnly}
          />
        </div>
      </div>
    </>,
    document.body
  );
};
