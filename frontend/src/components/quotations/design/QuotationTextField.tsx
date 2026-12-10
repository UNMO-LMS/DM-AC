import React, { useContext } from "react";
import { QuotationDesignContext } from "./designContext";
import { QInput, QTextArea } from "./QField";
import {
  focusQuotationFieldControl,
  getQuotationFieldFillClass,
} from "../quotationFieldUtils";

type Props = {
  id: string;
  label: string;
  value: string;
  onChange?: (value: string) => void;
  type?: string;
  required?: boolean;
  disabled?: boolean;
  /** Read-only display (e.g. Sales Owner on an existing quotation). */
  locked?: boolean;
  error?: string;
  /** Multi-line input area (grows as you type, Enter = new line). */
  multiline?: boolean;
};

/**
 * Text field for the Details / Billing cards.
 * Inside the quotation design (Ant Design) it is a plain antd Input; the
 * Sales Order form, which has no design provider, keeps the old markup.
 */
export const QuotationTextField: React.FC<Props> = ({
  id,
  label,
  value,
  onChange,
  type = "text",
  required,
  disabled,
  locked,
  error,
  multiline = false,
}) => {
  const design = useContext(QuotationDesignContext);

  if (design && multiline) {
    return (
      <QTextArea
        id={id}
        label={label}
        required={required}
        value={value}
        disabled={disabled}
        error={error}
        onChange={onChange}
        autoComplete="off"
      />
    );
  }

  if (design) {
    return (
      <QInput
        id={id}
        label={label}
        required={required}
        type={type}
        value={locked ? value || "—" : value}
        readOnly={locked}
        disabled={disabled}
        error={error}
        onChange={onChange}
        autoComplete="off"
      />
    );
  }

  if (locked) {
    return (
      <div
        className={`q-field-box q-field-box--readonly relative ${getQuotationFieldFillClass(value)}`}
        aria-readonly="true"
      >
        <span className="q-field-label">{label}</span>
        <span className="q-field-input block w-full truncate" tabIndex={-1}>
          {value || "—"}
        </span>
      </div>
    );
  }

  return (
    <div>
      <div
        className={`q-field-box${multiline ? " q-field-box--multiline" : ""} relative ${getQuotationFieldFillClass(value)} ${
          error ? "q-field-box--error" : ""
        }`}
        onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
      >
        <label className="q-field-label" htmlFor={id}>
          {label}
          {required ? <span className="text-red-500"> *</span> : null}
        </label>
        {multiline ? (
          <textarea
            id={id}
            rows={2}
            disabled={disabled}
            value={value}
            onChange={(e) => onChange?.(e.target.value)}
            placeholder=" "
            className="w-full q-field-input bg-transparent outline-none resize-none"
          />
        ) : (
          <input
            id={id}
            type={type}
            disabled={disabled}
            value={value}
            onChange={(e) => onChange?.(e.target.value)}
            placeholder=" "
            className="w-full q-field-input bg-transparent outline-none"
          />
        )}
      </div>
    </div>
  );
};
