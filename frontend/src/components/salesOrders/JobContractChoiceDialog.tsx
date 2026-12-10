import React from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, FileText } from "lucide-react";

export type JobContractChoiceLine = {
  id: number;
  label: string;
};

type Props = {
  lines: JobContractChoiceLine[];
  onCancel: () => void;
  onCreateReview: () => void;
  onCreateJobWithoutReview: () => void;
};

export const JobContractChoiceDialog: React.FC<Props> = ({
  lines,
  onCancel,
  onCreateReview,
  onCreateJobWithoutReview,
}) => {
  const many = lines.length > 1;

  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onCancel} />
      <div className="relative bg-white rounded-[24px] shadow-xl w-full max-w-md">
        <div className="px-6 pt-6 pb-2 flex flex-col items-center text-center">
          <div className="w-12 h-12 rounded-full bg-[#FDF4F6] flex items-center justify-center text-[#A00000] mb-3">
            <FileText className="w-5 h-5" />
          </div>
          <h3 className="text-[20px] font-bold text-gray-900 m-0">
            {many ? "Create jobs" : "Create job"}
          </h3>
          <p className="text-sm text-gray-600 m-0 mt-2 leading-relaxed">
            {many
              ? "These lines have no contract review yet."
              : `${lines[0]?.label || "This line"} has no contract review yet.`}
          </p>
        </div>

        <div className="px-6 py-4">
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-left">
            <div className="flex items-center gap-2 text-[#A00000]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <p className="text-[13px] font-bold m-0">Contract review</p>
            </div>
            <p className="text-[12px] text-gray-700 m-0 mt-1.5 leading-relaxed">
              Create the review before the job. If the job is created now, this review cannot be started later.
            </p>
            <ul className="mt-2 space-y-1">
              {lines.map((line) => (
                <li key={line.id} className="text-[12px] font-semibold text-[#A00000]">
                  • {line.label}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="px-6 pb-6 flex flex-col gap-3">
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-5 py-2.5 text-sm font-semibold text-gray-700 bg-white border border-gray-200 rounded-full hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onCreateReview}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#A00000] rounded-full hover:bg-[#8A0000]"
            >
              Create review
            </button>
          </div>
          <button
            type="button"
            onClick={onCreateJobWithoutReview}
            className="self-center text-[12px] font-semibold text-gray-500 hover:text-[#A00000] underline underline-offset-2"
          >
            {many ? "Create the jobs without a review" : "Create the job without a review"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
