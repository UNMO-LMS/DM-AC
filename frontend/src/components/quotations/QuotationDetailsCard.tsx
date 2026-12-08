import React, { useContext, useEffect, useRef, useState } from "react";
import { Search, Check, Loader2 } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "./QuotationCollapsibleCardHeader";
import { CardIcon } from "./design/CardIcon";
import { QuotationDesignContext } from "./design/designContext";
import { CustomerSearchField } from "./design/CustomerSearchField";
import { FocusBeam } from "./design/FocusBeam";
import type { QuotationCustomerLite } from "../../types/quotation.types";
import { quotationService } from "../../api/quotationService";
import { QUOTATION_STATUSES } from "../../types/quotation.types";
import { QuotationAnchoredMenu } from "./QuotationAnchoredMenu";
import { QuotationFieldSelect } from "./QuotationFieldSelect";
import {
  focusQuotationFieldControl,
  getQuotationFieldFillClass,
  getQuotationStatusValueClass,
} from "./quotationFieldUtils";

interface Props {
  customer: QuotationCustomerLite | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  currencyCode: string;
  paymentTerms: string;
  status: string;
  salesOwner: string;
  priority: string;
  customerTier: string;
  pointOfContact: string;
  pocList?: { fullName: string; phoneNumber?: string; email?: string }[];
  isEdit?: boolean;
  readOnly?: boolean;
  fieldErrors?: Record<string, string>;
  defaultCollapsed?: boolean;
  onCustomerSelect: (customer: QuotationCustomerLite) => void;
  onPhoneChange: (val: string) => void;
  onEmailChange: (val: string) => void;
  onCurrencyChange: (val: string) => void;
  onPaymentTermsChange: (val: string) => void;
  onStatusChange: (val: string) => void;
  onSalesOwnerChange: (val: string) => void;
  onPriorityChange: (val: string) => void;
  onCustomerTierChange?: (val: string) => void;
  onPointOfContactChange: (val: string) => void;
  /** Override status options (e.g. sales order statuses). */
  statusOptions?: { value: string; label: string }[];
  /** Override customer tier options (e.g. includes VIP on SO). */
  tierOptions?: { value: string; label: string }[];
  /** Sales order: swap payment terms for PO + payment/shipping status. */
  detailsVariant?: "quotation" | "sales_order";
  paymentStatus?: string;
  paymentStatusOptions?: { value: string; label: string }[];
  shippedStatus?: string;
  shippedStatusOptions?: { value: string; label: string }[];
  shippedLocked?: boolean;
  customerPo?: string;
  onCustomerPoChange?: (val: string) => void;
  onShippedStatusChange?: (val: string) => void;
}

const CURRENCIES = ["GBP", "EUR", "USD", "CAD", "AUD"];
const PRIORITIES = ["Low", "Medium", "High", "Urgent"];
const TIERS = ["Bronze", "Silver", "Gold", "Platinum"];

export const QuotationDetailsCard: React.FC<Props> = ({
  customer,
  customerName,
  customerPhone,
  customerEmail,
  currencyCode,
  paymentTerms,
  status,
  salesOwner,
  priority,
  customerTier,
  pointOfContact,
  pocList = [],
  isEdit = false,
  readOnly = false,
  fieldErrors = {},
  defaultCollapsed = false,
  onCustomerSelect,
  onPhoneChange,
  onEmailChange,
  onCurrencyChange,
  onPaymentTermsChange,
  onStatusChange,
  onSalesOwnerChange,
  onPriorityChange,
  onCustomerTierChange,
  onPointOfContactChange,
  statusOptions,
  tierOptions: tierOptionsProp,
  detailsVariant = "quotation",
  paymentStatus = "",
  paymentStatusOptions = [],
  shippedStatus = "",
  shippedStatusOptions = [],
  shippedLocked = false,
  customerPo = "",
  onCustomerPoChange,
  onShippedStatusChange,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  const [customerSearchOpen, setCustomerSearchOpen] = useState(false);
  const [customerSearchQuery, setCustomerSearchQuery] = useState("");
  const [customerSearchTyping, setCustomerSearchTyping] = useState(false);
  const [customerOptions, setCustomerOptions] = useState<QuotationCustomerLite[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const customerFieldRef = useRef<HTMLDivElement>(null);

  const isPartiallyWon = status.toLowerCase() === "partially won";
  const displayCustomerName = customerName || (customer as any)?.customerName || "";
  const customerSearchTerm = customerSearchTyping
    ? customerSearchQuery
    : displayCustomerName;

  useEffect(() => {
    let active = true;
    if (customerSearchOpen) {
      setLoadingCustomers(true);
      quotationService
        .searchCustomers(customerSearchTerm.trim())
        .then((res) => {
          if (active) setCustomerOptions(res || []);
        })
        .catch(() => {
          if (active) setCustomerOptions([]);
        })
        .finally(() => {
          if (active) setLoadingCustomers(false);
        });
    }
    return () => {
      active = false;
    };
  }, [customerSearchOpen, customerSearchTerm]);

  const closeCustomerMenu = () => {
    setCustomerSearchOpen(false);
    setCustomerSearchTyping(false);
    setCustomerSearchQuery("");
  };

  const handleSelectCustomer = (c: QuotationCustomerLite) => {
    onCustomerSelect(c);
    closeCustomerMenu();
  };

  const tierOptions = tierOptionsProp ?? TIERS.map((t) => ({ value: t, label: t }));
  const resolvedStatusOptions =
    statusOptions ??
    QUOTATION_STATUSES.map((st) => ({ value: st, label: st }));
  const pocOptions = pocList.map((poc) => ({
    value: poc.fullName,
    label: `${poc.fullName}${poc.email ? ` (${poc.email})` : ""}`,
  }));

  const hidePaymentTerms = useContext(QuotationDesignContext);
  const err = (key: string) => fieldErrors[key];
  const salesOwnerLocked = isEdit;
  const pocField = pocList.length > 0 ? (
                  <QuotationFieldSelect
                    label="Point Of Contact"
                    value={pointOfContact}
                    options={pocOptions}
                    onChange={onPointOfContactChange}
                    disabled={readOnly}
                    placeholder="Select point of contact"
                  />
                ) : (
                  <div>
                    <div
                      className={`q-field-box relative ${getQuotationFieldFillClass(pointOfContact)} ${
                        err("selectedPoc") ? "q-field-box--error" : ""
                      }`}
                      onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                    >
                      <label className="q-field-label" htmlFor="q-details-poc">
                        Point Of Contact
                      </label>
                      <input
                        id="q-details-poc"
                        type="text"
                        disabled={readOnly}
                        value={pointOfContact}
                        onChange={(e) => onPointOfContactChange(e.target.value)}
                        placeholder=" "
                        className="w-full q-field-input bg-transparent outline-none"
                      />
                    </div>
                  </div>
                );

  return (
    <div className="q-quotation-card">
      <FocusBeam />
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        ariaLabel={collapsed ? "Expand details" : "Collapse details"}
      >
        <h2 className="q-card-title"><CardIcon name="details" />Details</h2>
      </QuotationCollapsibleCardHeader>

      <div
        className={`q-quotation-card__body-wrap ${collapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}
      >
        <div className="q-quotation-card__body-inner">
          <div className="q-quotation-card__body">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px] sm:gap-3">
              <div className="space-y-[9px]">
                {hidePaymentTerms ? (
                  <CustomerSearchField
                    customerName={displayCustomerName}
                    selectedId={customer?.id}
                    disabled={readOnly}
                    hasError={Boolean(err("customer"))}
                    onSelect={onCustomerSelect}
                  />
                ) : (
                <div>
                  <div
                    ref={customerFieldRef}
                    className={`q-field-box relative ${getQuotationFieldFillClass(
                      customerSearchTyping ? customerSearchQuery : displayCustomerName
                    )} ${
                      customerSearchOpen ? "q-field-box--open" : ""
                    } ${err("customer") ? "q-field-box--error" : ""}`}
                    onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                  >
                    <label className="q-field-label" htmlFor="q-details-customer">
                      Customer
                    </label>
                    <input
                      id="q-details-customer"
                      type="text"
                      disabled={readOnly}
                      value={
                        customerSearchOpen && customerSearchTyping
                          ? customerSearchQuery
                          : displayCustomerName
                      }
                      onChange={(e) => {
                        setCustomerSearchTyping(true);
                        setCustomerSearchQuery(e.target.value);
                        if (!customerSearchOpen) setCustomerSearchOpen(true);
                      }}
                      onFocus={() => {
                        if (!readOnly) {
                          setCustomerSearchOpen(true);
                        }
                      }}
                      placeholder=" "
                      className="w-full q-field-input q-field-input--lg bg-transparent outline-none pr-6"
                    />
                    <Search
                      data-q-field-affordance
                      className="q-field-search cursor-pointer"
                      strokeWidth={2}
                      onClick={() => !readOnly && setCustomerSearchOpen(true)}
                    />
                  </div>

                  <QuotationAnchoredMenu
                    anchorRef={customerFieldRef}
                    isOpen={customerSearchOpen && !readOnly}
                    onClose={closeCustomerMenu}
                    maxHeight={224}
                  >
                    {loadingCustomers ? (
                      <div className="q-anchored-menu__state flex items-center justify-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8B0000]" />
                        <span>Searching customers...</span>
                      </div>
                    ) : customerOptions.length > 0 ? (
                      <div className="q-anchored-menu__list">
                        {customerOptions.map((c) => {
                          const selected =
                            customer?.id === c.id || customerName === c.customerName;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              className={`q-anchored-menu__option q-anchored-menu__option--multiline ${
                                selected ? "q-anchored-menu__option--selected" : ""
                              }`}
                              onClick={() => handleSelectCustomer(c)}
                            >
                              <span className="q-anchored-menu__option-stack">
                                <span className="q-anchored-menu__option-title">{c.customerName}</span>
                                {c.company ? (
                                  <span className="q-anchored-menu__option-sub">{c.company}</span>
                                ) : null}
                              </span>
                              {selected ? (
                                <Check className="q-anchored-menu__option-check" aria-hidden />
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="q-anchored-menu__state">
                        {customerSearchTerm.trim()
                          ? `No customers found matching "${customerSearchTerm}"`
                          : "Type to search customers"}
                      </div>
                    )}
                  </QuotationAnchoredMenu>
                </div>
                )}

                <div>
                  <div
                    className={`q-field-box relative ${getQuotationFieldFillClass(customerPhone)} ${
                      err("customerPhone") ? "q-field-box--error" : ""
                    }`}
                    onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                  >
                    <label className="q-field-label" htmlFor="q-details-phone">
                      Phone Number <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="q-details-phone"
                      type="text"
                      disabled={readOnly}
                      value={customerPhone}
                      onChange={(e) => onPhoneChange(e.target.value)}
                      placeholder=" "
                      className="w-full q-field-input bg-transparent outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div
                    className={`q-field-box relative ${getQuotationFieldFillClass(customerEmail)} ${
                      err("customerEmail") ? "q-field-box--error" : ""
                    }`}
                    onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                  >
                    <label className="q-field-label" htmlFor="q-details-email">
                      Email Address <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="q-details-email"
                      type="email"
                      disabled={readOnly}
                      value={customerEmail}
                      onChange={(e) => onEmailChange(e.target.value)}
                      placeholder=" "
                      className="w-full q-field-input bg-transparent outline-none"
                    />
                  </div>
                </div>

                <QuotationFieldSelect
                  label="Currency"
                  value={currencyCode || "GBP"}
                  options={CURRENCIES.map((c) => ({ value: c, label: c }))}
                  onChange={onCurrencyChange}
                  disabled={readOnly}
                />

                {detailsVariant === "sales_order" ? (
                  <>
                    <QuotationFieldSelect
                      label="Payment Status"
                      value={paymentStatus}
                      options={paymentStatusOptions}
                      onChange={() => {}}
                      disabled
                    />
                    <QuotationFieldSelect
                      label="Shipping Status"
                      value={shippedStatus}
                      options={shippedStatusOptions}
                      onChange={onShippedStatusChange ?? (() => {})}
                      disabled={readOnly || shippedLocked || String(shippedStatus).toLowerCase() === "shipped"}
                    />
                  </>
                ) : hidePaymentTerms ? pocField : (
                  <div>
                    <div
                      className={`q-field-box relative ${getQuotationFieldFillClass(paymentTerms)} ${
                        err("paymentTerms") ? "q-field-box--error" : ""
                      }`}
                      onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                    >
                      <label className="q-field-label" htmlFor="q-details-payment-terms">
                        Payment Terms
                      </label>
                      <input
                        id="q-details-payment-terms"
                        type="text"
                        disabled={readOnly}
                        value={paymentTerms}
                        onChange={(e) => onPaymentTermsChange(e.target.value)}
                        placeholder=" "
                        className="w-full q-field-input bg-transparent outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-[9px]">
                <QuotationFieldSelect
                  label={
                    <span className={isPartiallyWon ? "!text-[#f19b13]" : ""}>Status</span>
                  }
                  labelClassName={isPartiallyWon ? "!text-[#f19b13]" : ""}
                  value={status}
                  options={resolvedStatusOptions}
                  onChange={onStatusChange}
                  disabled={readOnly}
                  statusField
                  statusPartial={isPartiallyWon}
                  inputClassName={getQuotationStatusValueClass(status)}
                />

                {salesOwnerLocked || readOnly ? (
                  <div
                    className={`q-field-box q-field-box--readonly relative ${getQuotationFieldFillClass(salesOwner)}`}
                    aria-readonly="true"
                  >
                    <span className="q-field-label">Sales Owner</span>
                    <span className="q-field-input block w-full truncate" tabIndex={-1}>
                      {salesOwner || "—"}
                    </span>
                  </div>
                ) : (
                  <div
                    className={`q-field-box relative ${getQuotationFieldFillClass(salesOwner)}`}
                    onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                  >
                    <label className="q-field-label" htmlFor="q-details-sales-owner">
                      Sales Owner
                    </label>
                    <input
                      id="q-details-sales-owner"
                      type="text"
                      value={salesOwner}
                      onChange={(e) => onSalesOwnerChange(e.target.value)}
                      placeholder=" "
                      className="w-full q-field-input bg-transparent outline-none"
                    />
                  </div>
                )}

                <QuotationFieldSelect
                  label="Priority"
                  value={priority || "Medium"}
                  options={PRIORITIES.map((p) => ({ value: p, label: p }))}
                  onChange={onPriorityChange}
                  disabled={readOnly}
                />

                <div>
                  <QuotationFieldSelect
                    label="Customer Tier"
                    value={customerTier}
                    options={tierOptions}
                    onChange={(v) => onCustomerTierChange?.(v)}
                    disabled={readOnly}
                    tierField
                    placeholder="Select tier"
                    fieldBoxClassName={err("customerTier") ? "q-field-box--error" : ""}
                  />
                </div>

                {hidePaymentTerms ? null : pocField}

                {detailsVariant === "sales_order" ? (
                  <div>
                    <div
                      className={`q-field-box relative ${getQuotationFieldFillClass(customerPo)}`}
                      onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                    >
                      <label className="q-field-label" htmlFor="q-details-customer-po">
                        Customer PO
                      </label>
                      <input
                        id="q-details-customer-po"
                        type="text"
                        disabled={readOnly}
                        value={customerPo}
                        onChange={(e) => onCustomerPoChange?.(e.target.value)}
                        placeholder=" "
                        className="w-full q-field-input bg-transparent outline-none"
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
