import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

type Props = {
  open: boolean;
  title?: string;
  onClose: () => void;
  children: React.ReactNode;
};

/** Full-viewport workspace shell so the grid + drawing are not cramped in the job tab column. */
export const DimensionalInspectionWorkspaceModal: React.FC<Props> = ({
  open,
  title = "Balloon Drawing",
  onClose,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[450] flex items-stretch justify-center bg-black/50 backdrop-blur-[2px] p-0"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="flex h-[100dvh] w-full max-w-none min-h-0 flex-col overflow-hidden rounded-none border-0 bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#ebebeb] px-3 py-2.5 sm:px-5 sm:py-3">
          <h2 className="text-sm sm:text-base font-bold text-[#1c1c1e] truncate min-w-0 pr-2">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#e8e8ea] text-[#6b6b70] hover:bg-[#f5f5f5]"
            aria-label="Close dimensional workspace"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-3 py-3 md:px-5 md:py-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
};
