import React from "react";
import { Loader2, Wrench } from "lucide-react";

interface Props {
  open: boolean;
  submitting?: boolean;
  issueTitle?: string | null;
  onNo: () => void;
  onYes: () => void;
}

/** Confirm resolve for Warning / Machine Down / Quality Alert (machine-level). */
export const ResolveMachineIssueConfirmModal: React.FC<Props> = ({
  open,
  submitting = false,
  onNo,
  onYes,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[9995] bg-black/45 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-sm w-full px-8 py-8 shadow-xl border border-gray-200 text-center">
        <div className="mx-auto w-14 h-14 rounded-full bg-[#FDECEC] flex items-center justify-center mb-4">
          <Wrench className="w-7 h-7 text-[#A00000] -rotate-45" strokeWidth={2.25} />
        </div>
        <h3 className="text-lg font-bold text-[#1F192F]">Resolve Machine Issue?</h3>
        <p className="mt-2 text-sm text-gray-500 leading-relaxed">
          Are you sure you want to resolve this machine issue? Selecting Yes will allow jobs to
          run on the machine.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={onNo}
            className="min-w-[104px] px-5 py-2.5 rounded-full border border-gray-300 bg-white text-sm font-semibold text-[#1F192F] hover:bg-gray-50 disabled:opacity-50"
          >
            No
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onYes}
            className="min-w-[104px] px-5 py-2.5 rounded-full bg-[#A00000] hover:bg-[#8A0000] text-white text-sm font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Yes
          </button>
        </div>
      </div>
    </div>
  );
};
