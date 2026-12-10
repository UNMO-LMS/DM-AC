import React, { useEffect, useRef, useState } from "react";
import { Check, Loader2, Search } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "../quotations/QuotationCollapsibleCardHeader";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import type { Vendor } from "../../types/vendor.types";
import { PO_STATUSES, PO_TYPES } from "../../types/purchaseOrder.types";
import { QuotationAnchoredMenu } from "../quotations/QuotationAnchoredMenu";
import { QuotationFieldSelect } from "../quotations/QuotationFieldSelect";
import {
  focusQuotationFieldControl,
  getQuotationFieldFillClass,
} from "../quotations/quotationFieldUtils";

const CURRENCIES = ["GBP", "USD", "EUR", "AED"];
const PRIORITIES = ["Low", "Medium", "High", "Urgent"];

export type PoPocOption = { fullName: string; phoneNumber?: string; email?: string };

type Props = {
  vendorName: string;
  showVendorSearch?: boolean;
  onVendorSelect?: (vendor: Vendor) => void | Promise<void>;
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
  const vendorFieldRef = useRef<HTMLDivElement>(null);
  const [vendorSearchOpen, setVendorSearchOpen] = useState(false);
  const [vendorSearchQuery, setVendorSearchQuery] = useState("");
  const [vendorSearchTyping, setVendorSearchTyping] = useState(false);
  const [vendorOptions, setVendorOptions] = useState<Vendor[]>([]);
  const [loadingVendors, setLoadingVendors] = useState(false);

  const vendorSearchTerm = vendorSearchTyping ? vendorSearchQuery : vendorName;

  useEffect(() => {
    let active = true;
    if (!vendorSearchOpen || !showVendorSearch) {
      setVendorOptions([]);
      return;
    }
    setLoadingVendors(true);
    purchaseOrderService
      .searchVendors(vendorSearchTerm.trim())
      .then((res) => {
        if (active) setVendorOptions(res || []);
      })
      .catch(() => {
        if (active) setVendorOptions([]);
      })
      .finally(() => {
        if (active) setLoadingVendors(false);
      });
    return () => {
      active = false;
    };
  }, [vendorSearchOpen, vendorSearchTerm, showVendorSearch]);

  const closeVendorMenu = () => {
    setVendorSearchOpen(false);
    setVendorSearchTyping(false);
    setVendorSearchQuery("");
  };

  const handleSelectVendor = (v: Vendor) => {
    void Promise.resolve(onVendorSelect?.(v));
    closeVendorMenu();
  };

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
                      <div
                        ref={vendorFieldRef}
                        className={`q-field-box relative ${getQuotationFieldFillClass(
                          vendorSearchTyping ? vendorSearchQuery : vendorName
                        )} ${vendorSearchOpen ? "q-field-box--open" : ""} ${
                          err("vendor") ? "q-field-box--error" : ""
                        }`}
                        onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                      >
                        <label className="q-field-label" htmlFor="po-details-vendor">
                          Vendor
                        </label>
                        <input
                          id="po-details-vendor"
                          type="text"
                          disabled={readOnly}
                          value={
                            vendorSearchOpen && vendorSearchTyping
                              ? vendorSearchQuery
                              : vendorName
                          }
                          onChange={(e) => {
                            setVendorSearchTyping(true);
                            setVendorSearchQuery(e.target.value);
                            setVendorSearchOpen(true);
                          }}
                          onFocus={() => {
                            if (!readOnly && (vendorSearchTyping || vendorSearchQuery.trim())) {
                              setVendorSearchOpen(true);
                            }
                          }}
                          className="w-full q-field-input q-field-input--lg bg-transparent outline-none pr-6"
                        />
                        <Search
                          data-q-field-affordance
                          className="q-field-search cursor-pointer"
                          strokeWidth={2}
                          onClick={() => !readOnly && setVendorSearchOpen(true)}
                        />
                      </div>
                      <QuotationAnchoredMenu
                        anchorRef={vendorFieldRef}
                        isOpen={
                          vendorSearchOpen &&
                          !readOnly &&
                          (loadingVendors || vendorSearchTerm.trim().length > 0)
                        }
                        onClose={closeVendorMenu}
                        maxHeight={224}
                      >
                        {loadingVendors ? (
                          <div className="q-anchored-menu__state flex items-center justify-center gap-2">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8B0000]" />
                            <span>Searching vendors…</span>
                          </div>
                        ) : vendorOptions.length > 0 ? (
                          <div className="q-anchored-menu__list">
                            {vendorOptions.map((v) => {
                              const selected = vendorName === v.vendorName;
                              return (
                                <button
                                  key={v.id}
                                  type="button"
                                  className={`q-anchored-menu__option q-anchored-menu__option--multiline ${
                                    selected ? "q-anchored-menu__option--selected" : ""
                                  }`}
                                  onClick={() => handleSelectVendor(v)}
                                >
                                  <span className="q-anchored-menu__option-stack">
                                    <span className="q-anchored-menu__option-title">
                                      {v.vendorName}
                                    </span>
                                    {(v.speciality || v.emailAddress) && (
                                      <span className="q-anchored-menu__option-sub">
                                        {v.speciality || v.emailAddress}
                                      </span>
                                    )}
                                  </span>
                                  {selected ? (
                                    <Check className="q-anchored-menu__option-check" aria-hidden />
                                  ) : null}
                                </button>
                              );
                            })}
                          </div>
                        ) : vendorSearchTerm.trim() ? (
                          <p className="q-anchored-menu__state m-0">No vendors found.</p>
                        ) : (
                          <p className="q-anchored-menu__state m-0">Start typing to search.</p>
                        )}
                      </QuotationAnchoredMenu>
                    </>
                  ) : (
                    <div
                      className={`q-field-box q-field-box--readonly relative ${getQuotationFieldFillClass(
                        vendorName
                      )} ${err("vendor") ? "q-field-box--error" : ""}`}
                      aria-readonly="true"
                    >
                      <span className="q-field-label">Vendor</span>
                      <span className="q-field-input block w-full truncate" tabIndex={-1}>
                        {vendorName || "—"}
                      </span>
                    </div>
                  )}
                  {err("vendor") ? <span className="q-field-helper">{err("vendor")}</span> : null}
                </div>

                <div>
                  <div
                    className={`q-field-box relative ${getQuotationFieldFillClass(vendorPhone)} ${
                      err("vendorPhone") ? "q-field-box--error" : ""
                    }`}
                    onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                  >
                    <label className="q-field-label" htmlFor="po-details-phone">
                      Phone
                    </label>
                    <input
                      id="po-details-phone"
                      type="text"
                      disabled={readOnly}
                      value={vendorPhone}
                      onChange={(e) => onPhoneChange(e.target.value)}
                      className="w-full q-field-input bg-transparent outline-none"
                    />
                  </div>
                  {err("vendorPhone") ? (
                    <span className="q-field-helper">{err("vendorPhone")}</span>
                  ) : null}
                </div>

                <div>
                  <div
                    className={`q-field-box relative ${getQuotationFieldFillClass(vendorEmail)} ${
                      err("vendorEmail") ? "q-field-box--error" : ""
                    }`}
                    onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                  >
                    <label className="q-field-label" htmlFor="po-details-email">
                      Email
                    </label>
                    <input
                      id="po-details-email"
                      type="email"
                      disabled={readOnly}
                      value={vendorEmail}
                      onChange={(e) => onEmailChange(e.target.value)}
                      className="w-full q-field-input bg-transparent outline-none"
                    />
                  </div>
                  {err("vendorEmail") ? (
                    <span className="q-field-helper">{err("vendorEmail")}</span>
                  ) : null}
                </div>

                <div>
                  <div
                    className={`q-field-box relative ${getQuotationFieldFillClass(quoteRef)} ${
                      err("quoteRef") ? "q-field-box--error" : ""
                    }`}
                    onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                  >
                    <label className="q-field-label" htmlFor="po-details-quote-ref">
                      Quote Ref
                    </label>
                    <input
                      id="po-details-quote-ref"
                      type="text"
                      disabled={readOnly}
                      value={quoteRef}
                      onChange={(e) => onQuoteRefChange(e.target.value)}
                      className="w-full q-field-input bg-transparent outline-none"
                    />
                  </div>
                  {err("quoteRef") ? <span className="q-field-helper">{err("quoteRef")}</span> : null}
                </div>

                <QuotationFieldSelect
                  label="Currency"
                  value={currencyCode || "GBP"}
                  options={CURRENCIES.map((c) => ({ value: c, label: c }))}
                  onChange={onCurrencyChange}
                  disabled={readOnly}
                />

                <QuotationFieldSelect
                  label="PO Type"
                  value={poType || "Standard"}
                  options={resolvedPoTypeOptions}
                  onChange={onPoTypeChange}
                  disabled={readOnly}
                />
              </div>

              <div className="space-y-[9px]">
                <QuotationFieldSelect
                  label="Status"
                  value={status}
                  options={resolvedStatusOptions}
                  onChange={onStatusChange}
                  disabled={readOnly}
                  statusField
                />

                <div
                  className={`q-field-box q-field-box--readonly relative ${getQuotationFieldFillClass(poNumber)}`}
                  aria-readonly="true"
                >
                  <span className="q-field-label">PO Number</span>
                  <span className="q-field-input block w-full truncate" tabIndex={-1}>
                    {poNumber || "—"}
                  </span>
                </div>

                <QuotationFieldSelect
                  label="Priority"
                  value={priority || "Medium"}
                  options={PRIORITIES.map((p) => ({ value: p, label: p }))}
                  onChange={onPriorityChange}
                  disabled={readOnly}
                />

                <div
                  className={`q-field-box q-field-box--readonly relative ${getQuotationFieldFillClass(raisedBy)}`}
                  aria-readonly="true"
                >
                  <span className="q-field-label">Raised By</span>
                  <span className="q-field-input block w-full truncate" tabIndex={-1}>
                    {raisedBy || "—"}
                  </span>
                </div>

                {pocList.length > 0 ? (
                  <QuotationFieldSelect
                    label="Point Of Contact"
                    value={pointOfContact}
                    options={pocOptions}
                    onChange={onPointOfContactChange}
                    disabled={readOnly}
                  />
                ) : (
                  <div>
                    <div
                      className={`q-field-box relative ${getQuotationFieldFillClass(pointOfContact)} ${
                        err("pointOfContact") ? "q-field-box--error" : ""
                      }`}
                      onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                    >
                      <label className="q-field-label" htmlFor="po-details-poc">
                        Point Of Contact
                      </label>
                      <input
                        id="po-details-poc"
                        type="text"
                        disabled={readOnly}
                        value={pointOfContact}
                        onChange={(e) => onPointOfContactChange(e.target.value)}
                        className="w-full q-field-input bg-transparent outline-none"
                      />
                    </div>
                    {err("pointOfContact") ? (
                      <span className="q-field-helper">{err("pointOfContact")}</span>
                    ) : null}
                  </div>
                )}

                <div>
                  <div
                    className={`q-field-box relative ${getQuotationFieldFillClass(vendorSpecialty)} ${
                      err("vendorSpecialty") ? "q-field-box--error" : ""
                    }`}
                    onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                  >
                    <label className="q-field-label" htmlFor="po-details-vendor-specialty">
                      Vendor Specialty
                    </label>
                    <input
                      id="po-details-vendor-specialty"
                      type="text"
                      disabled={readOnly}
                      value={vendorSpecialty}
                      onChange={(e) => onVendorSpecialtyChange(e.target.value)}
                      className="w-full q-field-input bg-transparent outline-none"
                    />
                  </div>
                  {err("vendorSpecialty") ? (
                    <span className="q-field-helper">{err("vendorSpecialty")}</span>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};