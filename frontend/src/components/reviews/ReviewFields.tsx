import type React from "react";
import type { YesNo, YesNoNa } from "../../types/contract.types";

const inputClass =
  "mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#A00000] focus:outline-none focus:ring-1 focus:ring-[#A00000]";
const inputErrorClass =
  "mt-1 block w-full rounded-lg border border-red-500 bg-red-50/40 px-3 py-2 text-sm focus:border-red-600 focus:outline-none focus:ring-1 focus:ring-red-500";
const labelClass = "block text-sm font-semibold text-gray-700";
const fieldErrorTextClass = "block text-xs text-red-600 mt-1 font-medium";

export function FieldLabel({ children }: { children: React.ReactNode }) {
  return <label className={labelClass}>{children}</label>;
}

export function TextField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  required,
  hint,
  list,
  readOnly,
  maxLength,
  invalid,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
  hint?: React.ReactNode;
  list?: string;
  readOnly?: boolean;
  maxLength?: number;
  invalid?: boolean;
}) {
  const controlClass = invalid
    ? inputErrorClass
    : readOnly
      ? `${inputClass} bg-gray-50 text-gray-700 cursor-default`
      : inputClass;
  const isNumber = type === "number";
  const handleChange = (raw: string) => {
    if (!isNumber) {
      onChange(raw);
      return;
    }
    // Strip any non-numeric characters while allowing at most one decimal point.
    const cleaned = raw.replace(/[^0-9.]/g, "");
    const parts = cleaned.split(".");
    const sanitized = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join("")}` : cleaned;
    onChange(sanitized);
  };
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isNumber) return;
    if (["e", "E", "+", "-"].includes(e.key)) {
      e.preventDefault();
    }
  };
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <input
        type={type}
        inputMode={isNumber ? "decimal" : undefined}
        min={isNumber ? 0 : undefined}
        step={isNumber ? "any" : undefined}
        required={required}
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        readOnly={readOnly}
        maxLength={maxLength}
        className={controlClass}
        list={list}
        aria-invalid={invalid || undefined}
      />
      {invalid && <span className={fieldErrorTextClass}>Missing</span>}
      {hint && !invalid && <small className="block text-xs text-gray-500 mt-1">{hint}</small>}
    </div>
  );
}

export function TextAreaField({
  label,
  value,
  onChange,
  rows = 3,
  hint,
  invalid,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  hint?: React.ReactNode;
  invalid?: boolean;
}) {
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        className={invalid ? inputErrorClass : inputClass}
        aria-invalid={invalid || undefined}
      />
      {invalid && <span className={fieldErrorTextClass}>Missing</span>}
      {hint && !invalid && <small className="block text-xs text-gray-500 mt-1">{hint}</small>}
    </div>
  );
}

export function YesNoSelect({
  label,
  value,
  onChange,
  hint,
  allowEmpty = false,
  emptyLabel = "—",
  invalid,
}: {
  label: string;
  value?: YesNo | "";
  onChange: (v: YesNo | "") => void;
  hint?: React.ReactNode;
  /** When true, user must pick Yes or No; unset shows as em dash (not counted as an answer). */
  allowEmpty?: boolean;
  emptyLabel?: string;
  invalid?: boolean;
}) {
  const selectValue = allowEmpty ? value ?? "" : value || "No";
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <select
        value={selectValue}
        onChange={(e) => {
          const raw = e.target.value;
          if (allowEmpty && raw === "") onChange("");
          else onChange(raw as YesNo);
        }}
        className={invalid ? inputErrorClass : inputClass}
        aria-invalid={invalid || undefined}
      >
        {allowEmpty && (
          <option value="" disabled>
            {emptyLabel}
          </option>
        )}
        <option value="Yes">Yes</option>
        <option value="No">No</option>
      </select>
      {invalid && <span className={fieldErrorTextClass}>Missing</span>}
      {hint && !invalid && selectValue !== "" && <small className="block text-xs text-gray-500 mt-1">{hint}</small>}
    </div>
  );
}

export function YesNoNaSelect({
  label,
  value,
  onChange,
  hint,
  allowEmpty = false,
  emptyLabel = "—",
  invalid,
}: {
  label: string;
  value?: YesNoNa | "";
  onChange: (v: YesNoNa | "") => void;
  hint?: React.ReactNode;
  allowEmpty?: boolean;
  emptyLabel?: string;
  invalid?: boolean;
}) {
  const selectValue = allowEmpty ? value ?? "" : value || "N/A";
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <select
        value={selectValue}
        onChange={(e) => {
          const raw = e.target.value;
          if (allowEmpty && raw === "") onChange("");
          else onChange(raw as YesNoNa);
        }}
        className={invalid ? inputErrorClass : inputClass}
        aria-invalid={invalid || undefined}
      >
        {allowEmpty && (
          <option value="" disabled>
            {emptyLabel}
          </option>
        )}
        <option value="Yes">Yes</option>
        <option value="No">No</option>
        <option value="N/A">N/A</option>
      </select>
      {invalid && <span className={fieldErrorTextClass}>Missing</span>}
      {hint && !invalid && selectValue !== "" && <small className="block text-xs text-gray-500 mt-1">{hint}</small>}
    </div>
  );
}

export function ReviewGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">{children}</div>;
}

export function PreviewRow({ label, value }: { label: string; value?: React.ReactNode }) {
  const display = value === null || value === undefined || value === "" ? "—" : value;
  return (
    <div className="flex flex-col gap-0.5 py-2 border-b border-gray-100 last:border-0">
      <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{label}</span>
      <span className="text-sm text-gray-900">{display}</span>
    </div>
  );
}
