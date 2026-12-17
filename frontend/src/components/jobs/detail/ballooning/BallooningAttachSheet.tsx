import React from "react";
import { createPortal } from "react-dom";
import { FileUp, FolderOpen, Loader2, X } from "lucide-react";
import type { UnifiedJobAttachment } from "../JobAttachmentsTab";

type Props = {
  open: boolean;
  busy?: boolean;
  jobPdfFiles: UnifiedJobAttachment[];
  onClose: () => void;
  onUploadNew: () => void;
  onPickJobFile: (att: UnifiedJobAttachment) => void;
};

export const BallooningAttachSheet: React.FC<Props> = ({
  open,
  busy,
  jobPdfFiles,
  onClose,
  onUploadNew,
  onPickJobFile,
}) => {
  if (!open) return null;

  return createPortal(
    <div
      className="ui-backdrop fixed inset-0 z-[500] flex items-end justify-center bg-black/40 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ballooning-attach-title"
      data-testid="ballooning-attach-sheet"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ui-modal w-full max-w-md rounded-2xl border border-[#e6e1dd] bg-white shadow-xl dark:border-[#332e2c] dark:bg-[#1f1c1b]">
        <div className="flex items-center justify-between border-b border-[#e6e1dd] px-4 py-3 dark:border-[#332e2c]">
          <h2 id="ballooning-attach-title" className="text-sm font-bold text-[#1d1b1a] dark:text-[#f1ece9]">
            Attach drawing
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#756f6b] hover:bg-[#f0ebe8] dark:hover:bg-[#2a2625]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-2 p-4">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onClose();
              onUploadNew();
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#A00000] bg-[#A00000] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            data-testid="ballooning-attach-upload-new"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}
            Upload new PDF
          </button>

          <div className="mt-2">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#756f6b] dark:text-[#a39a95]">
              <FolderOpen className="h-3.5 w-3.5" />
              From job files
            </p>
            {jobPdfFiles.length === 0 ? (
              <p
                className="rounded-xl border border-dashed border-[#e6e1dd] bg-[#fafafa] px-3 py-4 text-center text-xs text-[#756f6b] dark:border-[#332e2c] dark:bg-[#161413]"
                data-testid="ballooning-attach-no-pdfs"
              >
                No PDFs on this job yet. Upload a new file or add PDFs to the catalog item.
              </p>
            ) : (
              <ul className="max-h-48 space-y-1 overflow-y-auto" data-testid="ballooning-attach-pdf-list">
                {jobPdfFiles.map((att) => (
                  <li key={att.key}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        onPickJobFile(att);
                        onClose();
                      }}
                      className="w-full truncate rounded-lg border border-[#e6e1dd] bg-white px-3 py-2 text-left text-sm font-medium text-[#1d1b1a] hover:border-[#A00000] disabled:opacity-50 dark:border-[#332e2c] dark:bg-[#1f1c1b] dark:text-[#f1ece9]"
                    >
                      {att.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
