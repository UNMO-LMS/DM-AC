import React, { useContext, useEffect, useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "./QuotationCollapsibleCardHeader";
import { QuotationDesignContext } from "./design/designContext";
import { CustomerSearchField } from "./design/CustomerSearchField";
import { QuotationTextField } from "./design/QuotationTextField";
import { FocusBeam } from "./design/FocusBeam";
import type { QuotationCustomerLite } from "../../types/quotation.types";
import { quotationService } from "../../api/quotationService";
import { QUOTATION_STATUSES } from "../../types/quotation.types";
import { QuotationAnchoredMenu } from "./QuotationAnchoredMenu";
import { QuotationFieldSelect } from "./QuotationFieldSelect";
import { TagField } from "../workflow/TagGate";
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
  rfq?: string;
  pointOfContact: string;
  pocList?: { fullName: string; phoneNumber?: string; email?: string }[];
  isEdit?: boolean;
  readOnly?: boolean;
  fieldErrors?: Record<string, string>;
  defaultCollapsed?: boolean;
  onCustomerSelect: (customer: QuotationCustomerLite) => void;
  onCustomerClear?: () => void;
  onPhoneChange: (val: string) => void;
  onEmailChange: (val: string) => void;
  onCurrencyChange: (val: string) => void;
  onPaymentTermsChange: (val: string) => void;
  onStatusChange: (val: string) => void;
  onSalesOwnerChange: (val: string) => void;
  onPriorityChange: (val: string) => void;
  onRfqChange?: (val: string) => void;
  onPointOfContactChange: (val: string) => void;
  /** Override status options (e.g. sales order statuses). */
  statusOptions?: { value: string; label: string }[];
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
  /** Show the red * on fields this form requires. */
  showRequired?: boolean;
}

const CURRENCIES = ["GBP", "EUR", "USD", "CAD", "AUD"];
const PRIORITIES = ["Low", "Medium", "High", "Urgent"];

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
  rfq = "",
  pointOfContact,
  pocList = [],
  isEdit = false,
  readOnly = false,
  fieldErrors = {},
  defaultCollapsed = false,
  onCustomerSelect,
  onCustomerClear,
  onPhoneChange,
  onEmailChange,
  onCurrencyChange,
  onPaymentTermsChange,
  onStatusChange,
  onSalesOwnerChange,
  onPriorityChange,
  onRfqChange,
  onPointOfContactChange,
  statusOptions,
  detailsVariant = "quotation",
  paymentStatus = "",
  paymentStatusOptions = [],
  shippedStatus = "",
  shippedStatusOptions = [],
  shippedLocked = false,
  customerPo = "",
  onCustomerPoChange,
  onShippedStatusChange,
  showRequired = false,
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

  const resolvedStatusOptions =
    statusOptions ??
    QUOTATION_STATUSES.map((st) => ({ value: st, label: st }));
  const pocOptions = pocList.map((poc) => ({
    value: poc.fullName,
    label: `${poc.fullName}${poc.email ? ` (${poc.email})` : ""}`,
  }));

  const hidePaymentTerms = useContext(QuotationDesignContext);
  const err = (key: string) => fieldErrors[key];
  const salesOwnerLocked = true; // Sales Owner login user se aata hai, kabhi editable nahi
  const pocField = pocList.length > 0 ? (
                  <QuotationFieldSelect
                    label="Point Of Contact"
                    clearable
                    required={showRequired}
                    value={pointOfContact}
                    options={pocOptions}
                    onChange={onPointOfContactChange}
                    disabled={readOnly}
                    placeholder="Select point of contact"
                  />
                ) : (
                  <QuotationTextField
                    id="q-details-poc"
                    label="Point Of Contact"
                    value={pointOfContact}
                    required={showRequired && pocList.length > 0}
                    disabled={readOnly}
                    error={err("selectedPoc")}
                    onChange={onPointOfContactChange}
                  />
                );

  return (
    <div className="q-quotation-card">
      <FocusBeam />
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
                <TagField sectionKey="quotation_information" fieldKey="customer_name" label="Customer">
                {hidePaymentTerms ? (
                  <CustomerSearchField
                    required={showRequired}
                    customerName={displayCustomerName}
                    selectedId={customer?.id}
                    disabled={readOnly}
                    hasError={Boolean(err("customer"))}
                    onSelect={onCustomerSelect}
                    onClear={onCustomerClear}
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
                      className="w-full q-field-input q-field-input--lg bg-transparent outline-none"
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
                </TagField>

                <TagField sectionKey="quotation_information" fieldKey="customer_phone" label="Phone Number">
                <QuotationTextField
                  id="q-details-phone"
                  label="Phone Number"
                  required
                  value={customerPhone}
                  disabled={readOnly}
                  error={err("customerPhone")}
                  onChange={onPhoneChange}
                />
                </TagField>

                <TagField sectionKey="quotation_information" fieldKey="customer_email" label="Email Address">
                <QuotationTextField
                  id="q-details-email"
                  label="Email Address"
                  type="email"
                  required
                  value={customerEmail}
                  disabled={readOnly}
                  error={err("customerEmail")}
                  onChange={onEmailChange}
                />
                </TagField>

                <TagField sectionKey="quotation_information" fieldKey="currency_code" label="Currency">
                <QuotationFieldSelect
                  label="Currency"
                  value={currencyCode}
                  placeholder="Select currency"
                  clearable
                  options={CURRENCIES.map((c) => ({ value: c, label: c }))}
                  onChange={onCurrencyChange}
                  disabled={readOnly}
                />
                </TagField>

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
                      placeholder="Select shipping status"
                      clearable={!isEdit}
                      onChange={onShippedStatusChange ?? (() => {})}
                      disabled={readOnly || shippedLocked || String(shippedStatus).toLowerCase() === "shipped"}
                    />
                  </>
                ) : hidePaymentTerms ? null : (
                  <QuotationTextField
                    id="q-details-payment-terms"
                    label="Payment Terms"
                    value={paymentTerms}
                    disabled={readOnly}
                    error={err("paymentTerms")}
                    onChange={onPaymentTermsChange}
                  />
                )}
              </div>

              <div className="space-y-[9px]">
                <TagField sectionKey="quotation_information" fieldKey="status" label="Status">
                <QuotationFieldSelect
                  label={
                    <span className={isPartiallyWon ? "!text-[#f19b13]" : ""}>Status</span>
                  }
                  labelClassName={isPartiallyWon ? "!text-[#f19b13]" : ""}
                  value={status}
                  placeholder="Select status"
                  clearable={!isEdit}
                  options={resolvedStatusOptions}
                  onChange={onStatusChange}
                  disabled={readOnly}
                  statusField
                  statusPartial={isPartiallyWon}
                  inputClassName={getQuotationStatusValueClass(status)}
                />
                </TagField>

                <TagField sectionKey="quotation_information" fieldKey="sales_person" label="Sales Owner">
                <QuotationTextField
                  id="q-details-sales-owner"
                  label="Sales Owner"
                  value={salesOwner}
                  locked={salesOwnerLocked || readOnly}
                  onChange={onSalesOwnerChange}
                />
                </TagField>

                <TagField sectionKey="quotation_information" fieldKey="priority" label="Priority">
                <QuotationFieldSelect
                  label="Priority"
                  value={priority}
                  placeholder="Select priority"
                  clearable
                  options={PRIORITIES.map((p) => ({ value: p, label: p }))}
                  onChange={onPriorityChange}
                  disabled={readOnly}
                />
                </TagField>

                {hidePaymentTerms && detailsVariant !== "sales_order" ? null : (
                  <TagField sectionKey="quotation_information" fieldKey="customer_contact" label="Point of Contact">
                    {pocField}
                  </TagField>
                )}

                {detailsVariant === "sales_order" ? (
                  <TagField sectionKey="quotation_information" fieldKey="customer_po" label="Customer PO">
                    <QuotationTextField
                      id="q-details-customer-po"
                      label="Customer PO"
                      value={customerPo}
                      disabled={readOnly}
                      onChange={(v) => onCustomerPoChange?.(v)}
                    />
                  </TagField>
                ) : onRfqChange ? (
                  <TagField sectionKey="quotation_information" fieldKey="rfq_number" label="RFQ">
                  <QuotationTextField
                    id="q-details-rfq"
                    label="RFQ"
                    value={rfq}
                    disabled={readOnly}
                    error={err("customerPo")}
                    onChange={onRfqChange}
                  />
                  </TagField>
                ) : null}
              </div>

              {hidePaymentTerms && detailsVariant !== "sales_order" ? (
                <div className="sm:col-span-2">
                  <TagField sectionKey="quotation_information" fieldKey="customer_contact" label="Point of Contact">
                    {pocField}
                  </TagField>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
