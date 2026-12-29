import React, { useEffect, useRef, useState } from "react";
import { TagField } from "../workflow/TagGate";
import { AlertCircle, Calendar } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "./QuotationCollapsibleCardHeader";
import { QDatePicker as DateField } from "./design/QDatePicker";
import { getQuotationFieldFillClass } from "./quotationFieldUtils";

interface Props {
  issueDate: string;
  expiryDate: string;
  lowPriorityDate: string;
  moderatePriorityDate: string;
  highPriorityDate: string;
  readOnly?: boolean;
  defaultCollapsed?: boolean;
  fieldErrors?: Record<string, string>;
  emphasizeMissing?: boolean;
  onIssueDateChange?: (val: string) => void;
  onExpiryDateChange?: (val: string) => void;
  onLowPriorityDateChange?: (val: string) => void;
  onModeratePriorityDateChange?: (val: string) => void;
  onHighPriorityDateChange?: (val: string) => void;
}

const toDateInputValue = (d: string) => {
  if (!d) return "";
  const s = String(d).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  try {
    const parsed = new Date(s);
    if (!isNaN(parsed.getTime())) {
      const year = parsed.getFullYear();
      const month = String(parsed.getMonth() + 1).padStart(2, "0");
      const day = String(parsed.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
  } catch {
    /* ignore */
  }
  return "";
};

export function LegacyDateField({
  label,
  value,
  readOnly,
  onChange,
  hasError,
  errorText,
}: {
  label: string;
  value: string;
  readOnly?: boolean;
  onChange?: (val: string) => void;
  hasError?: boolean;
  errorText?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div>
      <div
        role="presentation"
        onClick={() => !readOnly && inputRef.current?.showPicker?.()}
        className={`q-field-box q-field-box--date relative ${getQuotationFieldFillClass(value)} ${hasError ? "q-field-box--error" : ""
          }`}
      >
        <span className="q-field-label">{label}</span>
        <input
          ref={inputRef}
          type="date"
          disabled={readOnly}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          onClick={(e) => e.stopPropagation()}
          className="q-field-input q-field-input--date w-full bg-transparent outline-none pr-5"
        />
        <Calendar className="q-field-chevron" strokeWidth={1.5} aria-hidden />
      </div>
      {hasError && errorText ? <span className="q-field-helper">{errorText}</span> : null}
    </div>
  );
}

export const QuotationDeliverablesTimelineCard: React.FC<Props> = ({
  issueDate,
  expiryDate,
  lowPriorityDate,
  moderatePriorityDate,
  highPriorityDate,
  readOnly = false,
  defaultCollapsed = true,
  fieldErrors = {},
  emphasizeMissing = false,
  onIssueDateChange,
  onExpiryDateChange,
  onLowPriorityDateChange,
  onModeratePriorityDateChange,
  onHighPriorityDateChange,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  // auto-open-filled:begin (change1) - reload par dates filled hon to card khud open
  const autoOpenedRef = React.useRef(false);
  const hasAnyValue = [issueDate, expiryDate, lowPriorityDate, moderatePriorityDate, highPriorityDate].some(
    (v) => Boolean(String(v ?? "").trim())
  );
  React.useEffect(() => {
    if (hasAnyValue && !autoOpenedRef.current) {
      autoOpenedRef.current = true;
      setCollapsed(false);
    }
  }, [hasAnyValue]);
  // auto-open-filled:end
  const formattedIssue = toDateInputValue(issueDate);
  const formattedExpiry = toDateInputValue(expiryDate);
  const formattedLow = toDateInputValue(lowPriorityDate);
  const formattedMod = toDateInputValue(moderatePriorityDate);
  const formattedHigh = toDateInputValue(highPriorityDate);

  const isFilled = (key: string) => {
    if (key === "quotedDate") return Boolean(formattedIssue);
    if (key === "expirationDate") return Boolean(formattedExpiry);
    if (key === "lowPriorityDate") return Boolean(formattedLow);
    if (key === "moderatePriorityDate") return Boolean(formattedMod);
    if (key === "highPriorityDate") return Boolean(formattedHigh);
    return false;
  };
  const err = (key: string) =>
    isFilled(key) && fieldErrors[key] === "Missing field" ? undefined : fieldErrors[key];
  const missingCount = [
    "quotedDate",
    "expirationDate",
    "lowPriorityDate",
    "moderatePriorityDate",
    "highPriorityDate",
  ].filter((k) => Boolean(err(k))).length;
  const hasMissing = missingCount > 0;

  useEffect(() => {
    if (emphasizeMissing && hasMissing) setCollapsed(false);
  }, [emphasizeMissing, hasMissing]);

  return (
    <div className={`q-quotation-card${hasMissing ? " q-quotation-card--missing" : ""}`}>
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        ariaLabel={collapsed ? "Expand Deliverables Timeline" : "Collapse Deliverables Timeline"}
      >
        <h2 className="q-card-title">
          Deliverables Timeline
          {hasMissing ? (
            <span className="q-quotation-card__missing-pill">
              <AlertCircle className="w-3 h-3" aria-hidden />
              {missingCount} missing
            </span>
          ) : null}
        </h2>
      </QuotationCollapsibleCardHeader>

      <div
        className={`q-quotation-card__body-wrap ${collapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}
      >
        <div className="q-quotation-card__body-inner">
          <div className="q-quotation-card__body pt-[6px]">
            <div className="q-deliverables-grid">
              <div className="q-deliverables-row">
                <TagField sectionKey="timeline_commercial_terms" fieldKey="quoted_date" label="Issue Date">
                <DateField
                  label="Issue Date"
                  required
                  value={formattedIssue}
                  readOnly={readOnly}
                  onChange={onIssueDateChange}
                  hasError={Boolean(err("quotedDate"))}
                  errorText={err("quotedDate")}
                />
                </TagField>
                <TagField sectionKey="timeline_commercial_terms" fieldKey="expiration_date" label="Expiry Date">
                <DateField
                  label="Expiry Date"
                  required
                  value={formattedExpiry}
                  readOnly={readOnly}
                  onChange={onExpiryDateChange}
                  hasError={Boolean(err("expirationDate"))}
                  errorText={err("expirationDate")}
                  min={formattedIssue || undefined}
                />
                </TagField>
              </div>

              <div className="q-deliverables-row">
                <TagField sectionKey="timeline_commercial_terms" fieldKey="low_priority_date" label="Low Priority Date">
                <DateField
                  label="Low Priority Date"
                  required
                  value={formattedLow}
                  readOnly={readOnly}
                  onChange={onLowPriorityDateChange}
                  hasError={Boolean(err("lowPriorityDate"))}
                  errorText={err("lowPriorityDate")}
                />
                </TagField>
                <TagField sectionKey="timeline_commercial_terms" fieldKey="moderate_priority_date" label="Moderate Priority Date">
                <DateField
                  label="Moderate Priority Date"
                  required
                  value={formattedMod}
                  readOnly={readOnly}
                  onChange={onModeratePriorityDateChange}
                  hasError={Boolean(err("moderatePriorityDate"))}
                  errorText={err("moderatePriorityDate")}
                />
                </TagField>
              </div>

              <TagField sectionKey="timeline_commercial_terms" fieldKey="high_priority_date" label="High Priority Date">
              <DateField
                label="High Priority Date"
                required
                value={formattedHigh}
                readOnly={readOnly}
                onChange={onHighPriorityDateChange}
                hasError={Boolean(err("highPriorityDate"))}
                errorText={err("highPriorityDate")}
              />
              </TagField>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
