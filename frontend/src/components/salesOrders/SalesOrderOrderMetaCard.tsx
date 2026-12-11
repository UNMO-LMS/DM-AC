import React, { useState } from "react";
import { QuotationCollapsibleCardHeader } from "../quotations/QuotationCollapsibleCardHeader";
import { QuotationFieldSelect } from "../quotations/QuotationFieldSelect";
import {
  focusQuotationFieldControl,
  getQuotationFieldFillClass,
  getQuotationStatusValueClass,
} from "../quotations/quotationFieldUtils";
import { AutosaveStatus } from "../ui/AutosaveStatus";
import {
  countInternalNoteWords,
  INTERNAL_NOTE_MAX_WORDS,
  restrictInternalNoteInput,
  shouldBlockInternalNoteInsert,
} from "../../lib/internalNoteLimits";

type Props = {
  isBlankSo: boolean;
  isEdit: boolean;
  salesOrderId?: number | string;
  readOnly?: boolean;
  salesOrderNumber: string;
  onSalesOrderNumberChange: (val: string) => void;
  salesOrderNumberError?: string;
  soNumberAutosaveState?: "idle" | "pending" | "saving" | "saved" | "error";
  soNumberAutosaveError?: string | null;
  onRetrySoNumberAutosave?: () => void;
  status: string;
  statusOptions: { value: string; label: string }[];
  onStatusChange: (val: string) => void;
  /** Blank SO only */
  priority?: string;
  priorityOptions?: { value: string; label: string }[];
  onPriorityChange?: (val: string) => void;
  internalNotes?: string;
  onInternalNotesChange?: (val: string) => void;
  onSwitchToStandardSo?: () => void;
  onSwitchToBlankSo?: () => void;
  showBlankSoSwitcher?: boolean;
  defaultCollapsed?: boolean;
  fieldRingClass?: (field: string) => string;
};

/**
 * Sales-order-only header fields in quotation card chrome (SO number, payment/shipping status, Blank SO).
 */
export const SalesOrderOrderMetaCard: React.FC<Props> = ({
  isBlankSo,
  isEdit,
  readOnly = false,
  salesOrderNumber,
  onSalesOrderNumberChange,
  salesOrderNumberError,
  soNumberAutosaveState = "idle",
  soNumberAutosaveError,
  onRetrySoNumberAutosave,
  status,
  statusOptions,
  onStatusChange,
  internalNotes = "",
  onInternalNotesChange,
  priority,
  priorityOptions,
  onPriorityChange,
  onSwitchToStandardSo,
  onSwitchToBlankSo,
  showBlankSoSwitcher = false,
  defaultCollapsed = false,
  fieldRingClass,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const ring = (key: string) => fieldRingClass?.(key) ?? "";

  const numberLabel = isBlankSo ? "Internal Order Number" : "Sales Order Number";

  return (
    <div className="q-quotation-card">
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        ariaLabel={collapsed ? "Expand order reference" : "Collapse order reference"}
      >
        <h2 className="q-card-title">{isBlankSo ? "Production order" : "Order reference"}</h2>
      </QuotationCollapsibleCardHeader>
      <div
        className={`q-quotation-card__body-wrap ${collapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}
      >
        <div className="q-quotation-card__body-inner">
          <div className="q-quotation-card__body space-y-3">
            {isBlankSo && (
              <div className="p-3 bg-purple-50 border border-purple-200 rounded-md text-xs flex flex-wrap items-center justify-between gap-2">
                <p className="m-0 text-purple-900 font-medium">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-purple-200 text-purple-800 mr-2">
                    Blank SO
                  </span>
                  Internal sub-assembly production — no customer shipping or invoicing
                </p>
                {!isEdit && onSwitchToStandardSo ? (
                  <button
                    type="button"
                    onClick={onSwitchToStandardSo}
                    className="text-[11px] font-bold text-purple-700 hover:text-purple-900 underline"
                  >
                    Switch to standard SO
                  </button>
                ) : null}
              </div>
            )}
            {!isBlankSo && !isEdit && showBlankSoSwitcher && onSwitchToBlankSo ? (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onSwitchToBlankSo}
                  className="text-[11px] font-medium text-gray-500 hover:text-purple-700 underline"
                >
                  Internal production? Switch to Blank SO
                </button>
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px] sm:gap-3">
              <div className={`space-y-[9px] ${ring("sales_order_number")}`}>
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <span className="text-[11px] font-semibold text-gray-600">{numberLabel}</span>
                  {isEdit ? (
                    <AutosaveStatus
                      state={soNumberAutosaveState}
                      errorMessage={soNumberAutosaveError || undefined}
                      onRetry={onRetrySoNumberAutosave}
                    />
                  ) : null}
                </div>
                <div
                  className={`q-field-box relative ${getQuotationFieldFillClass(salesOrderNumber)} ${
                    salesOrderNumberError || soNumberAutosaveError ? "q-field-box--error" : ""
                  }`}
                  onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                >
                  <label className="q-field-label" htmlFor="so-meta-number">
                    {numberLabel} <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="so-meta-number"
                    type="text"
                    disabled={readOnly}
                    value={salesOrderNumber}
                    onChange={(e) => onSalesOrderNumberChange(e.target.value)}
                    placeholder="e.g. SO-0091"
                    className="w-full q-field-input bg-transparent outline-none"
                    data-tutorial="so-field-number"
                  />
                </div>
                {salesOrderNumberError || soNumberAutosaveError ? (
                  <span className="q-field-helper">
                    {salesOrderNumberError || soNumberAutosaveError}
                  </span>
                ) : null}
              </div>

              {isBlankSo ? (
                <div className={ring("status")}>
                  <QuotationFieldSelect
                    label="Production Order Status"
                    value={status}
                    options={statusOptions}
                    onChange={onStatusChange}
                    disabled={readOnly}
                    statusField
                    inputClassName={getQuotationStatusValueClass(status)}
                  />
                </div>
              ) : null}

              {isBlankSo && priority != null && priorityOptions && onPriorityChange ? (
                <div className={ring("priority")}>
                  <QuotationFieldSelect
                    label="Shop Floor Priority"
                    value={priority}
                    options={priorityOptions}
                    onChange={onPriorityChange}
                    disabled={readOnly}
                  />
                </div>
              ) : null}

            </div>

            {isBlankSo && onInternalNotesChange ? (
              <div>
                <div
                  className={`q-field-box q-field-box--textarea relative ${getQuotationFieldFillClass(internalNotes)}`}
                  onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                >
                  <label className="q-field-label" htmlFor="so-blank-notes">
                    Internal Production Notes
                  </label>
                  <textarea
                    id="so-blank-notes"
                    disabled={readOnly}
                    value={internalNotes}
                    onChange={(e) =>
                      onInternalNotesChange(
                        restrictInternalNoteInput(internalNotes || "", e.target.value)
                      )
                    }
                    onBeforeInput={(e) => {
                      const t = e.currentTarget;
                      if (
                        shouldBlockInternalNoteInsert(
                          internalNotes || "",
                          t.selectionStart,
                          t.selectionEnd,
                          e.nativeEvent.inputType
                        )
                      ) {
                        e.preventDefault();
                      }
                    }}
                    rows={3}
                    className="w-full q-field-input bg-transparent outline-none resize-y min-h-[4.5rem]"
                    placeholder="Shop floor instructions…"
                    data-tutorial="so-field-notes"
                  />
                  {!readOnly ? (
                    <div className="mt-1 flex justify-end">
                      <span className="text-[11px] font-medium tabular-nums text-gray-400">
                        {countInternalNoteWords(internalNotes || "")}/{INTERNAL_NOTE_MAX_WORDS}
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};