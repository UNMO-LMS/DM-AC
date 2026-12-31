import React, { useState } from "react";
import { ChevronDown, Phone, Plus, Trash2 } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "../quotations/QuotationCollapsibleCardHeader";
import { CardIcon } from "../quotations/design/CardIcon";
import { QFieldShell, QInput, QTextArea } from "../quotations/design/QField";
import { QuotationFieldSelect } from "../quotations/QuotationFieldSelect";
import { FocusBeam } from "../quotations/design/FocusBeam";
import { TagMultiSelect, type Tag } from "../forms/TagMultiSelect";
import {
  CUSTOMER_STATUS_OPTIONS,
  PHONE_COUNTRY_CODES,
  setPrimaryPhone,
  splitPhoneNumber,
  type CustomerPhoneRecord,
} from "../../lib/customerProfileUtils";
import { TagField } from "../workflow/TagGate";

export interface VendorDetailsProps {
  vendorName: string;
  phoneNumbers: CustomerPhoneRecord[];
  emailAddress: string;
  shippingMethod: string;
  paymentTerms: string;
  speciality: string;
  leadTimeDays: number | null;
  creditLimit: number | null;
  address: string;
  status: string;
  notes: string;
  vendorTags: Tag[];
  allTags: Tag[];
  recentShippingMethods?: string[];
  recentPaymentTerms?: string[];
  errors?: Record<string, string>;
  disabled?: boolean;
  onVendorNameChange: (val: string) => void;
  onPhoneNumbersChange: (next: CustomerPhoneRecord[]) => void;
  onEmailChange: (val: string) => void;
  onShippingMethodChange: (val: string) => void;
  onPaymentTermsChange: (val: string) => void;
  onSpecialityChange: (val: string) => void;
  onLeadTimeDaysChange: (val: number | null) => void;
  onCreditLimitChange: (val: number | null) => void;
  onAddressChange: (val: string) => void;
  onStatusChange: (val: string) => void;
  onNotesChange: (val: string) => void;
  onVendorTagsChange: (tags: Tag[]) => void;
  onCreateTag: (label: string) => Promise<Tag>;
}

export const VendorDetailsCard: React.FC<VendorDetailsProps> = ({
  vendorName,
  phoneNumbers,
  emailAddress,
  shippingMethod,
  paymentTerms,
  speciality,
  leadTimeDays,
  creditLimit,
  address,
  status,
  notes,
  vendorTags,
  allTags,
  recentShippingMethods: _recentShippingMethods = [],
  recentPaymentTerms: _recentPaymentTerms = [],
  errors = {},
  disabled = false,
  onVendorNameChange,
  onPhoneNumbersChange,
  onEmailChange,
  onShippingMethodChange,
  onPaymentTermsChange,
  onSpecialityChange,
  onLeadTimeDaysChange,
  onCreditLimitChange,
  onAddressChange,
  onStatusChange,
  onNotesChange,
  onVendorTagsChange,
  onCreateTag,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [phonesExpanded, setPhonesExpanded] = useState(false);

  const primaryPhone =
    phoneNumbers.find((p) => p.isPrimary) ||
    phoneNumbers[0] || { id: "phone-1", label: "Primary", number: "", isPrimary: true };

  const primarySplit = splitPhoneNumber(primaryPhone.number, "+44");

  const handleUpdatePhoneNumber = (id: string, countryCode: string, digits: string) => {
    const cleanDigits = digits.replace(/\D/g, "");
    const combined = cleanDigits ? `${countryCode} ${cleanDigits}` : "";
    if (!phoneNumbers.length) {
      onPhoneNumbersChange([
        { id: "phone-1", label: "Primary", number: combined, isPrimary: true },
      ]);
      return;
    }
    onPhoneNumbersChange(
      phoneNumbers.map((p) => (p.id === id ? { ...p, number: combined } : p))
    );
  };

  const handleAddSecondaryPhone = () => {
    const nextIdx = phoneNumbers.length;
    const next: CustomerPhoneRecord = {
      id: `phone-${Date.now()}-${nextIdx}`,
      label: nextIdx === 0 ? "Primary" : nextIdx === 1 ? "Secondary" : `Secondary ${nextIdx}`,
      number: "",
      isPrimary: phoneNumbers.length === 0,
    };
    onPhoneNumbersChange([...phoneNumbers, next]);
    setPhonesExpanded(true);
  };

  const handleDeletePhone = (id: string) => {
    if (phoneNumbers.length <= 1) return;
    const filtered = phoneNumbers.filter((p) => p.id !== id);
    if (!filtered.some((p) => p.isPrimary) && filtered[0]) {
      filtered[0] = { ...filtered[0], isPrimary: true, label: "Primary" };
    }
    onPhoneNumbersChange(filtered);
  };

  return (
    <div className="q-quotation-card relative">
      <FocusBeam />
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
        ariaLabel={collapsed ? "Expand Details" : "Collapse Details"}
      >
        <h2 className="q-card-title">
          <CardIcon name="details" />
          Details
        </h2>
      </QuotationCollapsibleCardHeader>

      <div
        className={`q-quotation-card__body-wrap ${
          collapsed ? "q-quotation-card__body-wrap--collapsed" : ""
        }`}
      >
        <div className="q-quotation-card__body-inner">
          <div className="q-quotation-card__body space-y-[14px]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[14px]">
              <TagField sectionKey="vendor_information" fieldKey="vendor_name" label="Vendor Name">
              <div data-tutorial="entity-name">
                <QInput
                  id="vp-vendor-name"
                  label="Vendor Name"
                  required
                  value={vendorName}
                  disabled={disabled}
                  error={errors.name}
                  placeholder="e.g. Steel Industry Ltd"
                  onChange={onVendorNameChange}
                />
              </div>
              </TagField>

              {/* Phone Number — 50px box matching QInput + expandable Primary/Secondary */}
              <TagField sectionKey="vendor_information" fieldKey="phone" label="Phone Number">
              <div data-tutorial="entity-phone" className="min-w-0">
                <QFieldShell
                  id="vp-primary-phone"
                  label={
                    <span className="inline-flex items-center gap-1.5">
                      <span>Phone Number</span>
                      {phoneNumbers.length > 1 ? (
                        <span className="text-[10px] font-semibold text-[#A00000]">
                          ({phoneNumbers.length})
                        </span>
                      ) : null}
                    </span>
                  }
                  required
                  error={errors.phoneNumber}
                >
                  <div
                    className={`cp-phone-box flex items-center rounded-[6px] border bg-white gap-1.5 focus-within:border-[#A00000] focus-within:ring-[3px] focus-within:ring-[#A00000]/12 ${
                      errors.phoneNumber ? "border-[#DC2626]" : "border-[#CBD5E1]"
                    }`}
                  >
                    <select
                      aria-label="Primary phone country code"
                      disabled={disabled}
                      value={primarySplit.countryCode}
                      onChange={(e) =>
                        handleUpdatePhoneNumber(
                          primaryPhone.id,
                          e.target.value,
                          primarySplit.digits
                        )
                      }
                      className="text-[12px] font-semibold text-slate-600 bg-transparent outline-none cursor-pointer pr-0.5 shrink-0"
                    >
                      {PHONE_COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code}
                        </option>
                      ))}
                    </select>
                    <input
                      id="vp-primary-phone"
                      type="tel"
                      disabled={disabled}
                      value={primarySplit.digits}
                      placeholder="12345 67890"
                      onChange={(e) =>
                        handleUpdatePhoneNumber(
                          primaryPhone.id,
                          primarySplit.countryCode,
                          e.target.value
                        )
                      }
                      className="min-w-0 flex-1 text-[14px] font-medium text-[#0F172A] bg-transparent outline-none placeholder:font-light placeholder:text-[#94A3B8]"
                    />
                    <button
                      type="button"
                      onClick={() => setPhonesExpanded((v) => !v)}
                      title="Manage primary & secondary phone numbers"
                      aria-label="Manage primary and secondary phone numbers"
                      aria-expanded={phonesExpanded}
                      className="p-1 -mt-2 rounded hover:bg-slate-100 text-slate-400 hover:text-[#A00000] transition-colors shrink-0"
                    >
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-200 ${
                          phonesExpanded ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </div>
                </QFieldShell>

                {phonesExpanded ? (
                  <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50/90 p-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <Phone className="w-3 h-3 text-[#A00000]" />
                        Numbers
                      </span>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={handleAddSecondaryPhone}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#A00000] hover:underline"
                      >
                        <Plus className="w-3 h-3" /> Add Secondary
                      </button>
                    </div>

                    {phoneNumbers.map((ph, idx) => {
                      const split = splitPhoneNumber(ph.number, "+44");
                      return (
                        <div
                          key={ph.id}
                          className="flex flex-wrap items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1.5"
                        >
                          <select
                            aria-label={`Phone ${idx + 1} country code`}
                            disabled={disabled}
                            value={split.countryCode}
                            onChange={(e) =>
                              handleUpdatePhoneNumber(ph.id, e.target.value, split.digits)
                            }
                            className="text-[11px] font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded px-1 py-0.5 outline-none"
                          >
                            {PHONE_COUNTRY_CODES.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                          <input
                            type="tel"
                            disabled={disabled}
                            value={split.digits}
                            placeholder="Phone digits"
                            onChange={(e) =>
                              handleUpdatePhoneNumber(ph.id, split.countryCode, e.target.value)
                            }
                            className="min-w-[90px] flex-1 text-[12px] font-medium text-slate-800 border border-slate-200 rounded px-2 py-1 outline-none focus:border-[#A00000]"
                          />
                          <button
                            type="button"
                            disabled={disabled || ph.isPrimary}
                            onClick={() => onPhoneNumbersChange(setPrimaryPhone(phoneNumbers, ph.id))}
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                              ph.isPrimary
                                ? "bg-[#A00000] text-white"
                                : "bg-slate-100 text-slate-600 hover:bg-red-50 hover:text-[#A00000]"
                            }`}
                          >
                            {ph.isPrimary ? "Primary" : "Set Primary"}
                          </button>
                          {phoneNumbers.length > 1 ? (
                            <button
                              type="button"
                              disabled={disabled}
                              aria-label="Remove phone number"
                              onClick={() => handleDeletePhone(ph.id)}
                              className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
              </TagField>

              <TagField sectionKey="vendor_information" fieldKey="email" label="Email Address">
              <div data-tutorial="entity-email">
                <QInput
                  id="vp-email"
                  label="Email Address"
                  type="email"
                  required
                  value={emailAddress}
                  disabled={disabled}
                  error={errors.emailAddress}
                  placeholder="contact@company.com"
                  onChange={onEmailChange}
                />
              </div>
              </TagField>

              <TagField sectionKey="vendor_information" fieldKey="shipping_method" label="Shipping Method">
              <div data-tutorial="entity-shipping-method">
                <QInput
                  id="vp-shipping-method"
                  label="Shipping Method"
                  required
                  value={shippingMethod}
                  disabled={disabled}
                  error={errors.shippingMethod}
                  placeholder="Select shipping method"
                  onChange={onShippingMethodChange}
                />
              </div>
              </TagField>

              <TagField sectionKey="vendor_information" fieldKey="payment_terms" label="Payment Terms">
              <div data-tutorial="entity-payment-terms">
                <QInput
                  id="vp-payment-terms"
                  label="Payment Terms"
                  value={paymentTerms}
                  disabled={disabled}
                  placeholder="Select payment terms"
                  onChange={onPaymentTermsChange}
                />
              </div>
              </TagField>

              <TagField sectionKey="vendor_information" fieldKey="speciality" label="Speciality">
              <div>
                <QInput
                  id="vp-speciality"
                  label="Speciality"
                  value={speciality}
                  disabled={disabled}
                  placeholder="e.g. CNC machining, sheet metal"
                  onChange={onSpecialityChange}
                />
              </div>
              </TagField>

              <TagField sectionKey="vendor_information" fieldKey="lead_time_days" label="Lead Time (Days)">
              <div>
                <QInput
                  id="vp-lead-time"
                  label="Lead Time (Days)"
                  type="number"
                  value={leadTimeDays != null ? String(leadTimeDays) : ""}
                  disabled={disabled}
                  placeholder="e.g. 10"
                  onChange={(val) =>
                    onLeadTimeDaysChange(val.trim() === "" ? null : Number(val))
                  }
                />
              </div>
              </TagField>

              <TagField sectionKey="vendor_information" fieldKey="credit_limit" label="Credit Limit">
              <div>
                <QInput
                  id="vp-credit-limit"
                  label="Credit Limit"
                  type="number"
                  value={creditLimit != null ? String(creditLimit) : ""}
                  disabled={disabled}
                  placeholder="e.g. 10000"
                  onChange={(val) =>
                    onCreditLimitChange(val.trim() === "" ? null : Number(val))
                  }
                />
              </div>
              </TagField>

              <TagField sectionKey="vendor_information" fieldKey="vendor_address" label="Vendor Address">
              <div>
                <QInput
                  id="vp-vendor-address"
                  label="Vendor Address"
                  value={address}
                  disabled={disabled}
                  placeholder="Street, city, postcode"
                  onChange={onAddressChange}
                />
              </div>
              </TagField>

              <TagField sectionKey="vendor_information" fieldKey="status" label="Status">
              <div>
                <QuotationFieldSelect
                  label="Status"
                  value={status}
                  options={CUSTOMER_STATUS_OPTIONS}
                  placeholder="Select Status"
                  disabled={disabled}
                  statusField
                  clearable
                  onChange={(val) => onStatusChange(val)}
                />
              </div>
              </TagField>
            </div>

            {/* Vendor Tags (full-width clean block outside .q-f so pills & search input stay clean) */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-[11px] font-semibold text-slate-600">
                  Vendor Tags
                </label>
                <span className="text-[11px] text-slate-400">
                  3-letter codes (e.g. WOO, GRA) for Linked Items &amp; subcontract suggestions
                </span>
              </div>
              <TagMultiSelect
                selectedTags={vendorTags}
                allTags={allTags}
                onChange={onVendorTagsChange}
                onCreateTag={onCreateTag}
                disabled={disabled}
              />
            </div>

            <TagField sectionKey="vendor_information" fieldKey="notes" label="Notes">
            <div>
              <QTextArea
                id="vp-notes"
                label="Notes"
                value={notes}
                disabled={disabled}
                placeholder="Special instructions"
                autoSize={{ minRows: 3, maxRows: 8 }}
                onChange={onNotesChange}
              />
            </div>
            </TagField>
          </div>
        </div>
      </div>
    </div>
  );
};
