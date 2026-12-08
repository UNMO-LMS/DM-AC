import React, { useMemo, useState } from "react";
import { QuotationCollapsibleCardHeader } from "../quotations/QuotationCollapsibleCardHeader";
import {
  focusQuotationFieldControl,
  getQuotationFieldFillClass,
} from "../quotations/quotationFieldUtils";
import { QuotationFieldSelect } from "../quotations/QuotationFieldSelect";

const PAYMENT_TERMS = ["Net 7", "Net 15", "Net 30", "Net 60", "Net 90"];

const COMMON_SHIPPING_METHODS = [
  "Standard Delivery",
  "Express Courier",
  "Customer Collection",
  "Freight / Pallet",
  "Next Day Air",
  "Royal Mail Special",
  "CIP - Customer Site",
  "Ex Works (EXW)",
  "FOB",
  "DAP",
  "DDP",
];

type Props = {
  paymentTerms: string;
  shippingMethod: string;
  createdDate: string;
  leadTimeDays: string;
  vendorAddress: string;
  shipTo: string;
  billTo: string;
  readOnly?: boolean;
  fieldErrors?: Record<string, string>;
  defaultCollapsed?: boolean;
  onPaymentTermsChange: (val: string) => void;
  onShippingMethodChange: (val: string) => void;
  onCreatedDateChange: (val: string) => void;
  onLeadTimeDaysChange: (val: string) => void;
  onVendorAddressChange: (val: string) => void;
  onShipToChange: (val: string) => void;
  onBillToChange: (val: string) => void;
};

export const PurchaseOrderBillingInfoCard: React.FC<Props> = ({
  paymentTerms,
  shippingMethod,
  createdDate,
  leadTimeDays,
  vendorAddress,
  shipTo,
  billTo,
  readOnly = false,
  fieldErrors = {},
  defaultCollapsed = true,
  onPaymentTermsChange,
  onShippingMethodChange,
  onCreatedDateChange,
  onLeadTimeDaysChange,
  onVendorAddressChange,
  onShipToChange,
  onBillToChange,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const err = (key: string) => fieldErrors[key];

  const paymentTermsOptions = useMemo(() => {
    const list = [...PAYMENT_TERMS];
    const trimmed = (paymentTerms || "").trim();
    if (trimmed && !list.includes(trimmed)) {
      list.unshift(trimmed);
    }
    return list.map((t) => ({ value: t, label: t }));
  }, [paymentTerms]);

  const shippingOptions = useMemo(() => {
    const list = [...COMMON_SHIPPING_METHODS];
    const trimmed = (shippingMethod || "").trim();
    if (trimmed && !list.includes(trimmed)) {
      list.unshift(trimmed);
    }
    return list.map((m) => ({ value: m, label: m }));
  }, [shippingMethod]);

  return (
    <div className="q-quotation-card">
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        ariaLabel={collapsed ? "Expand Billing Info" : "Collapse Billing Info"}
      >
        <h2 className="q-card-title">Billing Info</h2>
      </QuotationCollapsibleCardHeader>

      <div
        className={`q-quotation-card__body-wrap ${collapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}
      >
        <div className="q-quotation-card__body-inner">
          <div className="q-quotation-card__body">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px]">
              <div>
                <QuotationFieldSelect
                  label="Payment Terms"
                  value={paymentTerms}
                  options={paymentTermsOptions}
                  onChange={onPaymentTermsChange}
                  disabled={readOnly}
                  fieldBoxClassName={err("paymentTerms") ? "q-field-box--error" : ""}
                />
                {err("paymentTerms") ? (
                  <span className="q-field-helper">{err("paymentTerms")}</span>
                ) : null}
              </div>

              <div>
                <QuotationFieldSelect
                  label="Shipping Method"
                  value={shippingMethod}
                  options={shippingOptions}
                  onChange={onShippingMethodChange}
                  disabled={readOnly}
                  fieldBoxClassName={err("shippingMethod") ? "q-field-box--error" : ""}
                />
                {err("shippingMethod") ? (
                  <span className="q-field-helper">{err("shippingMethod")}</span>
                ) : null}
              </div>

              <div>
                <div
                  className={`q-field-box q-field-box--date relative ${getQuotationFieldFillClass(createdDate)} ${
                    err("createdDate") ? "q-field-box--error" : ""
                  }`}
                  onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                >
                  <label className="q-field-label" htmlFor="po-billing-created-date">
                    Created Date
                  </label>
                  <input
                    id="po-billing-created-date"
                    type="date"
                    disabled={readOnly}
                    value={createdDate}
                    onChange={(e) => onCreatedDateChange(e.target.value)}
                    className="w-full q-field-input q-field-input--date bg-transparent outline-none"
                  />
                </div>
                {err("createdDate") ? (
                  <span className="q-field-helper">{err("createdDate")}</span>
                ) : null}
              </div>

              <div>
                <div
                  className={`q-field-box relative ${getQuotationFieldFillClass(leadTimeDays)} ${
                    err("leadTimeDays") ? "q-field-box--error" : ""
                  }`}
                  onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                >
                  <label className="q-field-label" htmlFor="po-billing-lead-time">
                    Lead Time (days)
                  </label>
                  <input
                    id="po-billing-lead-time"
                    type="text"
                    inputMode="numeric"
                    disabled={readOnly}
                    value={leadTimeDays}
                    onChange={(e) => onLeadTimeDaysChange(e.target.value)}
                    className="w-full q-field-input bg-transparent outline-none"
                  />
                </div>
                {err("leadTimeDays") ? (
                  <span className="q-field-helper">{err("leadTimeDays")}</span>
                ) : null}
              </div>

              <div className="sm:col-span-2">
                <div
                  className={`q-field-box relative ${getQuotationFieldFillClass(vendorAddress)} ${
                    err("vendorAddress") ? "q-field-box--error" : ""
                  }`}
                  onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                >
                  <label className="q-field-label" htmlFor="po-billing-vendor-address">
                    Vendor Address
                  </label>
                  <input
                    id="po-billing-vendor-address"
                    type="text"
                    disabled={readOnly}
                    value={vendorAddress}
                    onChange={(e) => onVendorAddressChange(e.target.value)}
                    className="w-full q-field-input bg-transparent outline-none"
                  />
                </div>
                {err("vendorAddress") ? (
                  <span className="q-field-helper">{err("vendorAddress")}</span>
                ) : null}
              </div>

              <div className="sm:col-span-2">
                <div
                  className={`q-field-box relative min-h-0 h-auto items-start py-2 ${getQuotationFieldFillClass(
                    shipTo
                  )} ${err("shipTo") ? "q-field-box--error" : ""}`}
                  onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                >
                  <label className="q-field-label" htmlFor="po-billing-ship-to">
                    Ship To
                  </label>
                  <textarea
                    id="po-billing-ship-to"
                    rows={2}
                    disabled={readOnly}
                    value={shipTo}
                    onChange={(e) => onShipToChange(e.target.value)}
                    className="w-full q-field-input bg-transparent outline-none resize-none min-h-[48px]"
                  />
                </div>
                {err("shipTo") ? <span className="q-field-helper">{err("shipTo")}</span> : null}
              </div>

              <div className="sm:col-span-2">
                <div
                  className={`q-field-box relative min-h-0 h-auto items-start py-2 ${getQuotationFieldFillClass(
                    billTo
                  )} ${err("billTo") ? "q-field-box--error" : ""}`}
                  onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                >
                  <label className="q-field-label" htmlFor="po-billing-bill-to">
                    Bill To
                  </label>
                  <textarea
                    id="po-billing-bill-to"
                    rows={2}
                    disabled={readOnly}
                    value={billTo}
                    onChange={(e) => onBillToChange(e.target.value)}
                    className="w-full q-field-input bg-transparent outline-none resize-none min-h-[48px]"
                  />
                </div>
                {err("billTo") ? <span className="q-field-helper">{err("billTo")}</span> : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};