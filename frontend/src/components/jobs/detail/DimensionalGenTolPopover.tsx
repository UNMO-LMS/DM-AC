import React from "react";
import type { GeneralToleranceRuleOption } from "../../../lib/dimensionalGeneralTolerance";

type Props = {
  rules: GeneralToleranceRuleOption[];
  ruleId: GeneralToleranceRuleOption["id"] | "";
  onRuleIdChange: (id: GeneralToleranceRuleOption["id"]) => void;
  onApply: () => void;
  onCancel: () => void;
};

export const DimensionalGenTolPopover: React.FC<Props> = ({
  rules,
  ruleId,
  onRuleIdChange,
  onApply,
  onCancel,
}) => (
  <div
    className="absolute left-0 top-full z-50 mt-1 w-56 max-sm:fixed max-sm:left-3 max-sm:right-3 max-sm:bottom-3 max-sm:top-auto max-sm:w-auto rounded-xl border border-[#e8e8ea] bg-white p-3 shadow-xl"
    role="dialog"
    aria-label="Apply general tolerance"
  >
    <p className="text-[11px] font-semibold text-[#6b6b70] mb-2">General tolerance rule</p>
    <select
      className="w-full rounded-lg border border-[#e8e8ea] px-2 py-1.5 text-xs text-[#1c1c1e] mb-3"
      value={ruleId}
      onChange={(e) => onRuleIdChange(e.target.value as GeneralToleranceRuleOption["id"])}
    >
      {rules.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label} ({o.value})
        </option>
      ))}
    </select>
    <div className="flex gap-2">
      <button
        type="button"
        onClick={onCancel}
        className="flex-1 rounded-lg border border-[#e8e8ea] py-1.5 text-xs font-semibold text-[#6b6b70] hover:bg-[#f5f5f5]"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={onApply}
        className="flex-1 rounded-lg bg-amber-700 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
      >
        Apply
      </button>
    </div>
  </div>
);
