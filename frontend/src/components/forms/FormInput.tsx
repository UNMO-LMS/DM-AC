import React from "react";
import { FormFieldLabel } from "./FormFieldLabel";

interface FormInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  required?: boolean;
  error?: string;
  help?: string;
  tags?: string[];
  onTagClick?: (tag: string) => void;
  /** Tour spotlight target on the field wrapper */
  dataTutorial?: string;
  /** Shorter field height for dense grids (Sales Order, etc.). */
  compact?: boolean;
}

export const FormInput: React.FC<FormInputProps> = ({
  label,
  required,
  error,
  help,
  tags,
  onTagClick,
  className = "",
  id,
  name,
  dataTutorial,
  compact,
  ...props
}) => {
  const inputId = id ?? name;
  const fieldRing = compact
    ? "focus:ring-2 focus:ring-[#A00000]/10"
    : "focus:ring-4 focus:ring-[#A00000]/20";
  const fieldBorder = error
    ? "border-red-400 focus:border-red-500 focus:ring-red-500/20"
    : compact
      ? "border-[#e6e4e2] focus:border-[#A00000]"
      : "border-gray-300 focus:border-[#A00000]";

  return (
    <div className={`flex flex-col ${compact ? "gap-1" : "gap-1.5"} ${className}`} data-tutorial={dataTutorial}>
      {(label || help) && (
        <FormFieldLabel label={label} required={required} htmlFor={inputId} help={help} compact={compact} />
      )}
      <input
        id={inputId}
        aria-invalid={!!error}
        className={`w-full rounded-lg text-sm focus:outline-none transition-shadow ${compact ? "px-2.5 py-2 text-[13px] border" : "px-4 py-2.5 border-2"
          } ${fieldBorder} ${fieldRing}`}
        name={name}
        {...props}
      />
      {tags && tags.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-1">
          {tags.map((tag, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onTagClick?.(tag)}
              className="px-3 py-1 bg-gray-50 border border-gray-200 rounded-full text-xs text-gray-600 hover:bg-gray-100 transition-colors"
            >
              {tag}
            </button>
          ))}
        </div>
      )}
      {error && <span className="text-[12px] text-red-500 font-medium">{error}</span>}
    </div>
  );
};
