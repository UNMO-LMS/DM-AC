import React from "react";
import { FormFieldLabel } from "./FormFieldLabel";

interface FormTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  required?: boolean;
  error?: string;
  help?: string;
  dataTutorial?: string;
  compact?: boolean;
}

export const FormTextarea: React.FC<FormTextareaProps> = ({
  label,
  required,
  error,
  help,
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
      <FormFieldLabel label={label} required={required} htmlFor={inputId} help={help} compact={compact} />
      <textarea
        id={inputId}
        aria-invalid={!!error}
        className={`w-full rounded-lg text-sm focus:outline-none transition-shadow ${compact ? "px-2.5 py-2 text-[13px] border resize-y min-h-[44px]" : "px-4 py-2.5 border-2 resize-none"
          } ${fieldBorder} ${fieldRing}`}
        name={name}
        {...props}
      />
      {error && <span className="text-[12px] text-red-500 font-medium">{error}</span>}
    </div>
  );
};
