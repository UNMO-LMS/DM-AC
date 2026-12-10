import React from "react";
import { SearchableEmployeeSelect } from "../shared/SearchableEmployeeSelect";
import { QuotationFieldSelect } from "../quotations/QuotationFieldSelect";
import type { Employee } from "../../types/employee.types";
import {
  focusQuotationFieldControl,
  getQuotationFieldFillClass,
  getQuotationStatusFieldBoxClass,
  getQuotationStatusValueClass,
} from "../quotations/quotationFieldUtils";

const GRN_STATUS_OPTIONS = [
  { value: "Partially Received", label: "Partially Received" },
  { value: "Received", label: "Received" },
];

type Props = {
  isBlankPo?: boolean;
  vendorName?: string | null;
  customerName?: string | null;
  poNumber: string;
  sourceLabel: string;
  grnNumber: string;
  onGrnNumberChange: (value: string) => void;
  receivedBy: string;
  onReceivedByChange: (name: string, employee?: Employee | null) => void;
  employees: Employee[];
  employeesLoading?: boolean;
  receivedDate: string;
  onReceivedDateChange: (value: string) => void;
  status: string;
  onStatusChange: (value: string) => void;
  lotNumber: string;
  onLotNumberChange: (value: string) => void;
  notes: string;
  onNotesChange: (value: string) => void;
  formLocked?: boolean;
};

function ReadonlyField({ label, value }: { label: string; value: string }) {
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

export const GrnFormDetailsGrid: React.FC<Props> = ({
  isBlankPo = false,
  vendorName,
  customerName,
  poNumber,
  sourceLabel,
  grnNumber,
  onGrnNumberChange,
  receivedBy,
  onReceivedByChange,
  employees,
  employeesLoading = false,
  receivedDate,
  onReceivedDateChange,
  status,
  onStatusChange,
  lotNumber,
  onLotNumberChange,
  notes,
  onNotesChange,
  formLocked = false,
}) => {
  const statusValue = String(status || "").toLowerCase().includes("partial")
    ? "Partially Received"
    : "Received";

  return (
    <div className="q-grn-modal-form q-quotation-card q-quotation-card--flush">
      <div className="q-quotation-card__body">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[9px] sm:gap-3">
          <ReadonlyField
            label={isBlankPo ? "Customer Name" : "Vendor Name"}
            value={isBlankPo ? customerName || "—" : vendorName || "—"}
          />
          <ReadonlyField label="Purchase Order" value={poNumber || "—"} />
          <ReadonlyField label="Source" value={sourceLabel} />

          <div>
            <div
              className={`q-field-box relative ${getQuotationFieldFillClass(grnNumber)}`}
              onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
            >
              <label className="q-field-label" htmlFor="grn-modal-grn-number">
                GRN Number <span className="text-red-500">*</span>
              </label>
              <input
                id="grn-modal-grn-number"
                type="text"
                disabled={formLocked}
                value={grnNumber}
                placeholder=" "
                onChange={(e) => onGrnNumberChange(e.target.value)}
                className="w-full q-field-input bg-transparent outline-none"
              />
            </div>
          </div>

          <div>
            <div
              className={`q-field-box relative q-field-box--select ${getQuotationFieldFillClass(receivedBy)} ${
                formLocked ? "q-field-box--readonly" : ""
              }`}
            >
              <span className="q-field-label">Received By</span>
              <SearchableEmployeeSelect
                employees={employees}
                loading={employeesLoading}
                value={receivedBy}
                onChange={onReceivedByChange}
                disabled={formLocked}
                dropdownPortal
                placeholder=" "
                className="q-grn-employee-field"
              />
            </div>
          </div>

          <div>
            <div
              className={`q-field-box q-field-box--date relative ${getQuotationFieldFillClass(receivedDate)}`}
              onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
            >
              <label className="q-field-label" htmlFor="grn-modal-received-date">
                Received Date <span className="text-red-500">*</span>
              </label>
              <input
                id="grn-modal-received-date"
                type="date"
                disabled={formLocked}
                value={receivedDate}
                onChange={(e) => onReceivedDateChange(e.target.value)}
                className="w-full q-field-input q-field-input--date bg-transparent outline-none"
              />
            </div>
          </div>

          <QuotationFieldSelect
            label="Status"
            value={statusValue}
            options={GRN_STATUS_OPTIONS}
            onChange={onStatusChange}
            disabled={formLocked}
            statusField
            fieldBoxClassName={getQuotationStatusFieldBoxClass(statusValue)}
            inputClassName={getQuotationStatusValueClass(statusValue)}
          />

          <div>
            <div
              className={`q-field-box relative ${getQuotationFieldFillClass(lotNumber)}`}
              onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
            >
              <label className="q-field-label" htmlFor="grn-modal-lot">
                LOT Number
              </label>
              <input
                id="grn-modal-lot"
                type="text"
                disabled={formLocked}
                value={lotNumber}
                placeholder=" "
                onChange={(e) => onLotNumberChange(e.target.value)}
                className="w-full q-field-input bg-transparent outline-none"
              />
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-4">
            <div
              className={`q-field-box q-field-box--multiline relative min-h-0 h-auto items-start py-2 ${getQuotationFieldFillClass(
                notes
              )}`}
              onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
            >
              <label className="q-field-label" htmlFor="grn-modal-notes">
                Notes
              </label>
              <textarea
                id="grn-modal-notes"
                rows={2}
                disabled={formLocked}
                value={notes}
                placeholder=" "
                onChange={(e) => onNotesChange(e.target.value)}
                className="w-full q-field-input bg-transparent outline-none resize-none min-h-[44px]"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};