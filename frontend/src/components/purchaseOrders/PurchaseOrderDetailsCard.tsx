import React, { useState } from "react";
import { QuotationCollapsibleCardHeader } from "../quotations/QuotationCollapsibleCardHeader";
import { VendorSearchField } from "./VendorSearchField";
import type { Vendor } from "../../types/vendor.types";
import { PO_STATUSES, PO_TYPES } from "../../types/purchaseOrder.types";
import { QuotationFieldSelect } from "../quotations/QuotationFieldSelect";
import { QuotationTextField } from "../quotations/design/QuotationTextField";
import { TagGate } from "../workflow/TagGate";

const CURRENCIES = ["GBP", "USD", "EUR", "AED"];
const PRIORITIES = ["Low", "Medium", "High", "Urgent"];

export type PoPocOption = { fullName: string; phoneNumber?: string; email?: string };

type Props = {
  vendorName: string;
  showVendorSearch?: boolean;
  onVendorSelect?: (vendor: Vendor) => void | Promise<void>;
  onVendorClear?: () => void;
  selectedVendorId?: number;
  vendorPhone: string;
  vendorEmail: string;
  quoteRef: string;
  currencyCode: string;
  poType: string;
  status: string;
  poNumber: string;
  priority: string;
  raisedBy: string;
  raisedByAvatarUrl?: string | null;
  raisedByAvatarPresetId?: string | null;
  pointOfContact: string;
  pocList?: PoPocOption[];
  vendorSpecialty: string;
  readOnly?: boolean;
  fieldErrors?: Record<string, string>;
  vendorNdaMessage?: string | null;
  defaultCollapsed?: boolean;
  statusOptions?: { value: string; label: string }[];
  poTypeOptions?: { value: string; label: string }[];
  onPhoneChange: (val: string) => void;
  onEmailChange: (val: string) => void;
  onQuoteRefChange: (val: string) => void;
  onCurrencyChange: (val: string) => void;
  onPoTypeChange: (val: string) => void;
  onStatusChange: (val: string) => void;
  onPriorityChange: (val: string) => void;
  onPointOfContactChange: (val: string) => void;
  onVendorSpecialtyChange: (val: string) => void;
};

export const PurchaseOrderDetailsCard: React.FC<Props> = ({
  vendorName,
  showVendorSearch = false,
  onVendorSelect,
  onVendorClear,
  selectedVendorId,
  vendorPhone,
  vendorEmail,
  quoteRef,
  currencyCode,
  poType,
  status,
  poNumber,
  priority,
  raisedBy,
  pointOfContact,
  pocList = [],
  vendorSpecialty,
  readOnly = false,
  fieldErrors = {},
  vendorNdaMessage = null,
  defaultCollapsed = false,
  statusOptions,
  poTypeOptions,
  onPhoneChange,
  onEmailChange,
  onQuoteRefChange,
  onCurrencyChange,
  onPoTypeChange,
  onStatusChange,
  onPriorityChange,
  onPointOfContactChange,
  onVendorSpecialtyChange,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const err = (key: string) => fieldErrors[key];
  const resolvedStatusOptions =
    statusOptions ?? PO_STATUSES.map((s) => ({ value: s, label: s }));
  const resolvedPoTypeOptions =
    poTypeOptions ?? PO_TYPES.map((t) => ({ value: t, label: t }));
  const pocOptions = pocList.map((poc) => ({
    value: poc.fullName,
    label: `${poc.fullName}${poc.email ? ` (${poc.email})` : ""}`,
  }));

  return (
    <div className="q-quotation-card">
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        ariaLabel={collapsed ? "Expand details" : "Collapse details"}
      >
        <h2 className="q-card-title">Details</h2>
      </QuotationCollapsibleCardHeader>

      <div
        className={`q-quotation-card__body-wrap ${collapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}
      >
        <div className="q-quotation-card__body-inner">
          <div className="q-quotation-card__body">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px] sm:gap-3">
              <div className="space-y-[9px]">
                <div>
                  {showVendorSearch && onVendorSelect ? (
                    <>
                      <VendorSearchField
                        vendorName={vendorName}
                        selectedId={selectedVendorId}
                        disabled={readOnly}
                        hasError={Boolean(err("vendor") || vendorNdaMessage)}
                        onSelect={(v) => void onVendorSelect(v)}
                        onClear={onVendorClear}
                      />
                      {vendorNdaMessage ? (
                        <p className="text-xs text-[#A00000] font-medium mt-1">{vendorNdaMessage}</p>
                      ) : null}
                    </>
                  ) : (
                    <QuotationTextField
                      id="po-details-vendor-locked"
                      label="Vendor"
                      value={vendorName}
                      error={err("vendor")}
                      locked
                    />
                  )}
                </div>

                <QuotationTextField
                  id="po-details-phone"
                  label="Phone"
                  value={vendorPhone}
                  disabled={readOnly}
                  error={err("vendorPhone")}
                  onChange={(v) => onPhoneChange(v.replace(/[^0-9+\s\-()]/g, ""))}
                />

                <QuotationTextField
                  id="po-details-email"
                  label="Email"
                  type="email"
                  value={vendorEmail}
                  disabled={readOnly}
                  error={err("vendorEmail")}
                  onChange={onEmailChange}
                />

                <QuotationTextField
                  id="po-details-quote-ref"
                  label="Quote Ref"
                  value={quoteRef}
                  disabled={readOnly}
                  error={err("quoteRef")}
                  onChange={onQuoteRefChange}
                />

                <QuotationFieldSelect
                  label="Currency"
                  clearable
                  value={currencyCode}
                  options={CURRENCIES.map((c) => ({ value: c, label: c }))}
                  onChange={onCurrencyChange}
                  disabled={readOnly}
                />

                <QuotationFieldSelect
                  label="PO Type"
                  clearable
                  value={poType}
                  options={resolvedPoTypeOptions}
                  onChange={onPoTypeChange}
                  disabled={readOnly}
                />
              </div>

              <div className="space-y-[9px]">
                <TagGate sectionKey="po_status" label="Status" chipPlacement="field">
                <QuotationFieldSelect
                  label="Status"
                  value={status}
                  options={resolvedStatusOptions}
                  clearable={showVendorSearch}
                  onChange={onStatusChange}
                  disabled={readOnly}
                  statusField
                />
                </TagGate>

                <QuotationTextField id="po-details-number" label="PO Number" value={poNumber} locked />

                <QuotationFieldSelect
                  label="Priority"
                  clearable
                  value={priority}
                  options={PRIORITIES.map((p) => ({ value: p, label: p }))}
                  onChange={onPriorityChange}
                  disabled={readOnly}
                />

                <QuotationTextField id="po-details-raised-by" label="Raised By" value={raisedBy} locked />

                {pocList.length > 0 ? (
                  <QuotationFieldSelect
                    label="Point Of Contact"
                    clearable
                    value={pointOfContact}
                    options={pocOptions}
                    onChange={onPointOfContactChange}
                    disabled={readOnly}
                  />
                ) : (
                  <QuotationTextField
                    id="po-details-poc"
                    label="Point Of Contact"
                    value={pointOfContact}
                    disabled={readOnly}
                    error={err("pointOfContact")}
                    onChange={onPointOfContactChange}
                  />
                )}

                <QuotationTextField
                  id="po-details-vendor-specialty"
                  label="Vendor Specialty"
                  value={vendorSpecialty}
                  disabled={readOnly}
                  error={err("vendorSpecialty")}
                  onChange={onVendorSpecialtyChange}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};