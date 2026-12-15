import React, { useMemo, useState } from "react";
import { AlertCircle } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "./QuotationCollapsibleCardHeader";
import {
  countInternalNoteWords,
  INTERNAL_NOTE_MAX_WORDS,
  restrictInternalNoteInput,
  shouldBlockInternalNoteInsert,
} from "../../lib/internalNoteLimits";

type Props = {
  note: string;
  readOnly?: boolean;
  defaultCollapsed?: boolean;
  fieldErrors?: Record<string, string>;
  emphasizeMissing?: boolean;
  required?: boolean;
  onNoteChange: (val: string) => void;
};

/** Header-level Internal Note (PDF-facing). Matches Item Notes field chrome. */
export const QuotationInternalNoteCard: React.FC<Props> = ({
  note,
  readOnly = false,
  defaultCollapsed = false,
  fieldErrors = {},
  emphasizeMissing = false,
  onNoteChange,
  required = false,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  // auto-open-filled:begin (change1) - reload par note filled ho to card khud open
  const autoOpenedRef = React.useRef(false);
  const hasAnyValue = Boolean(String(note ?? "").trim());
  React.useEffect(() => {
    if (hasAnyValue && !autoOpenedRef.current) {
      autoOpenedRef.current = true;
      setCollapsed(false);
    }
  }, [hasAnyValue]);
  // auto-open-filled:end
  const hasMissing = Boolean(fieldErrors.notes);
  const wordCount = useMemo(() => countInternalNoteWords(note), [note]);

  React.useEffect(() => {
    if (emphasizeMissing && hasMissing) setCollapsed(false);
  }, [emphasizeMissing, hasMissing]);

  return (
    <div className={`q-quotation-card${hasMissing ? " q-quotation-card--missing" : ""}`}>
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        ariaLabel={collapsed ? "Expand Internal Note" : "Collapse Internal Note"}
      >
        <h2 className="q-card-title">
          Internal Note
          {required ? <span className="text-red-500"> *</span> : null}
          {hasMissing ? (
            <span className="q-quotation-card__missing-pill">
              <AlertCircle className="w-3 h-3" aria-hidden />
              Missing
            </span>
          ) : null}
        </h2>
      </QuotationCollapsibleCardHeader>

      <div
        className={`q-quotation-card__body-wrap ${collapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}
      >
        <div className="q-quotation-card__body-inner">
          <div className="q-quotation-card__body">
            <div className="q-insp-internal-note q-insp-internal-note--header" style={{ marginTop: 0 }}>
              <textarea
                id="q-header-internal-note"
                aria-label="Internal Note"
                className={`q-insp-internal-note__box q-insp-internal-note__box--header${hasMissing ? " border-red-400" : ""}`}
                rows={6}
                readOnly={readOnly}
                value={note}
                aria-describedby="q-header-internal-note-count"
                onChange={(e) => onNoteChange(restrictInternalNoteInput(note, e.target.value))}
                onBeforeInput={(e) => {
                  const t = e.currentTarget;
                  if (
                    shouldBlockInternalNoteInsert(
                      note,
                      t.selectionStart,
                      t.selectionEnd,
                      e.nativeEvent.inputType
                    )
                  ) {
                    e.preventDefault();
                  }
                }}
              />
              {!readOnly ? (
                <div className="q-insp-internal-note__count">
                  <span
                    id="q-header-internal-note-count"
                    className="q-insp-internal-note__count-text"
                    aria-live="polite"
                  >
                    {wordCount}/{INTERNAL_NOTE_MAX_WORDS}
                  </span>
                </div>
              ) : null}
            </div>
            {hasMissing ? (
              <span className="q-field-helper mt-2 block">
                {fieldErrors.notes || "Internal Note is required."}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};
