import React, { useCallback, useEffect, useRef } from "react";
import { FormFieldLabel } from "./FormFieldLabel";
import { armNativeDatePickerSession } from "../../lib/nativeDatePicker";

interface FormDateFieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  error?: string;
  help?: string;
  dataTutorial?: string;
  className?: string;
  compact?: boolean;
  disabled?: boolean;
  /**
   * SO deliverable timeline: uncontrolled native date input; commit to React after idle
   * so month ↑/↓ does not push controlled `value` on every Chrome `change` event.
   */
  commitOnBlur?: boolean;
  /** Remount uncontrolled input when line/context changes (use with commitOnBlur). */
  inputKey?: string;
}

const DEBOUNCE_MS = 500;
const BLUR_COMMIT_MS = 120;

export const FormDateField: React.FC<FormDateFieldProps> = ({
  label,
  value,
  onChange,
  required,
  error,
  help,
  dataTutorial,
  className = "",
  compact = false,
  disabled = false,
  commitOnBlur = false,
  inputKey,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const focusedRef = useRef(false);
  const lastCommittedRef = useRef(value || "");
  const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const flushCommit = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    const v = el.value;
    if (v === lastCommittedRef.current) return;
    lastCommittedRef.current = v;
    onChangeRef.current(v);
  }, []);

  const scheduleCommit = useCallback((delayMs: number) => {
    if (commitTimerRef.current != null) clearTimeout(commitTimerRef.current);
    commitTimerRef.current = setTimeout(() => {
      commitTimerRef.current = null;
      flushCommit();
    }, delayMs);
  }, [flushCommit]);

  useEffect(() => {
    return () => {
      if (commitTimerRef.current != null) clearTimeout(commitTimerRef.current);
    };
  }, []);

  useEffect(() => {
    lastCommittedRef.current = value || "";
    if (!commitOnBlur) return;
    if (focusedRef.current) return;
    const el = inputRef.current;
    if (el && el.value !== (value || "")) el.value = value || "";
  }, [value, commitOnBlur]);

  const fieldBorder = error
    ? "border-red-400 focus:border-red-500 focus:ring-red-500/20"
    : compact
      ? "border-[#e6e4e2] focus:border-[#A00000]"
      : "border-gray-300 focus:border-[#A00000]";
  const fieldRing = compact
    ? "focus:ring-2 focus:ring-[#A00000]/10"
    : "focus:ring-4 focus:ring-[#A00000]/20";

  const inputClassName = `w-full rounded-lg text-[#1c1c1e] bg-white focus:outline-none transition-shadow ${
    compact ? "px-2.5 py-2 text-[13px] border" : "px-4 py-2.5 border-2 text-sm"
  } ${fieldBorder} ${fieldRing} ${disabled ? "opacity-60 cursor-not-allowed bg-gray-50" : ""}`;

  const sharedHandlers = {
    disabled,
    onFocus: () => {
      focusedRef.current = true;
      armNativeDatePickerSession();
    },
    onClick: armNativeDatePickerSession,
    onMouseDown: (e: React.MouseEvent) => e.stopPropagation(),
    "aria-invalid": !!error,
    className: inputClassName,
  };

  return (
    <div className={`flex flex-col ${compact ? "gap-1" : "gap-1.5"} ${className}`} data-tutorial={dataTutorial}>
      <FormFieldLabel label={label} required={required} help={help} compact={compact} />
      {commitOnBlur ? (
        <input
          key={inputKey}
          ref={inputRef}
          type="date"
          defaultValue={value || ""}
          {...sharedHandlers}
          onBlur={() => {
            focusedRef.current = false;
            armNativeDatePickerSession();
            scheduleCommit(BLUR_COMMIT_MS);
          }}
          onChange={() => {
            armNativeDatePickerSession();
            scheduleCommit(DEBOUNCE_MS);
          }}
          onInput={() => armNativeDatePickerSession()}
        />
      ) : (
        <input
          type="date"
          value={value}
          {...sharedHandlers}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {error && <span className="text-[12px] text-red-500 font-medium">{error}</span>}
    </div>
  );
};
