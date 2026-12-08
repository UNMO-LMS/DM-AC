import React from "react";
import { FormFieldLabel } from "./FormFieldLabel";

interface FormSelectProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder?: string;
  required?: boolean;
  error?: string;
  help?: string;
  dataTutorial?: string;
  className?: string;
  compact?: boolean;
  disabled?: boolean;
  hint?: string | null;
}

export const FormSelect: React.FC<FormSelectProps> = ({
  label,
  value,
  onChange,
  options,
  placeholder,
  required,
  error,
  help,
  dataTutorial,
  className = "",
  compact,
  disabled,
  hint,
}) => {
  const fieldBorder = error
    ? "border-red-400 focus:border-red-500 focus:ring-red-500/20"
    : compact
      ? "border-[#e6e4e2] focus:border-[#A00000]"
      : "border-gray-300 focus:border-[#A00000]";
  const fieldRing = compact
    ? "focus:ring-2 focus:ring-[#A00000]/10"
    : "focus:ring-4 focus:ring-[#A00000]/20";

  return (
    <div className={`flex flex-col ${compact ? "gap-1" : "gap-1.5"} ${className}`} data-tutorial={dataTutorial}>
      <FormFieldLabel label={label} required={required} help={help} compact={compact} />
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error}
        className={`w-full rounded-lg text-sm focus:outline-none transition-shadow ${
          disabled ? "bg-gray-50 text-gray-500 cursor-not-allowed" : "bg-white"
        } ${compact ? "px-2.5 py-2 text-[13px] border" : "px-4 py-2.5 border-2"} ${fieldBorder} ${fieldRing}`}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
      {hint ? <p className="text-[11px] text-amber-700 font-medium leading-snug">{hint}</p> : null}
      {error && <span className="text-[12px] text-red-500 font-medium">{error}</span>}
    </div>
  );
};
