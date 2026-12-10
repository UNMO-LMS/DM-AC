import React from "react";
import { X } from "lucide-react";

type Props = {
  itemTitle: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** Renders inside Lines without jobs — no extra card chrome. */
  embedded?: boolean;
};

export const SalesOrderAddJobConfirmPanel: React.FC<Props> = ({
  itemTitle,
  onConfirm,
  onCancel,
  embedded = false,
}) => {
  const label = itemTitle.trim() || "this line";

  if (embedded) {
    return (
      <div className="so-add-line-jobs__fulfill" role="group" aria-label={`Add job for ${label}`}>
        <div className="so-add-line-jobs__fulfill-head">
          <div className="min-w-0">
            <p className="so-add-line-jobs__fulfill-title m-0">Add to associated jobs?</p>
            <p className="so-add-line-jobs__fulfill-meta m-0">
              Create a production job for <span className="font-semibold text-gray-800">{label}</span>.
            </p>
          </div>
          <button type="button" onClick={onCancel} className="so-add-line-jobs__fulfill-close" aria-label="Close">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="so-add-line-jobs__fulfill-actions">
          <button type="button" onClick={onCancel} className="so-add-line-jobs__fulfill-btn so-add-line-jobs__fulfill-btn--ghost">
            Cancel
          </button>
          <button type="button" onClick={onConfirm} className="so-add-line-jobs__fulfill-btn so-add-line-jobs__action-btn">
            Yes, add job
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="so-inline-production-panel q-quotation-card q-quotation-card--flush mb-4 mt-3">
      <div className="so-inline-production-panel__header border-b border-gray-100">
        <h3 className="q-card-title-lg m-0">Add to associated jobs?</h3>
        <button type="button" onClick={onCancel} className="so-inline-form__close" aria-label="Close">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="so-inline-production-panel__body">
        <p className="text-sm text-gray-700 m-0">
          Create a production job for <span className="font-semibold text-gray-900">{label}</span>?
        </p>
      </div>
      <div className="so-inline-production-panel__footer">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-5 py-2 rounded-xl bg-[#A00000] text-white text-xs font-bold hover:bg-[#8A0000]"
        >
          Yes, add job
        </button>
      </div>
    </div>
  );
};