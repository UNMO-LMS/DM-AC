import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { CommentPanel } from "../CommentPanel";

interface CommentDrawerProps {
  open: boolean;
  onClose: () => void;
  entityId: number | string;
  entityType: string;
  title?: string;
  onCountChange?: (count: number) => void;
}

/**
 * Slide-over drawer for the edit page. Wraps the same CommentPanel used on the
 * view page, so the comment UX is identical in both places.
 */
export const CommentDrawer = ({
  open,
  onClose,
  entityId,
  entityType,
  title = "Comments",
  onCountChange,
}: CommentDrawerProps) => {
  // Close on Escape for keyboard users.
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
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/20 backdrop-blur-[1px] z-[1000]"
      />
      <div
        className="fixed right-0 top-0 bottom-0 w-[min(420px,100vw)] bg-white z-[1001] shadow-[-8px_0_28px_rgba(0,0,0,0.12)] flex flex-col border-l border-gray-200"
      >
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between shrink-0 bg-white">
          <h3 className="m-0 text-[15px] font-semibold text-gray-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comments"
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 min-h-0 flex flex-col">
          <CommentPanel entityId={entityId} entityType={entityType} onCountChange={onCountChange} />
        </div>
      </div>
    </>,
    document.body
  );
};
