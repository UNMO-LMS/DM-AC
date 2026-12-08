import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "./QuotationCollapsibleCardHeader";
import { CardIcon } from "./design/CardIcon";
import {
  focusQuotationFieldControl,
  getQuotationFieldFillClass,
} from "./quotationFieldUtils";
import { QuotationFieldSelect } from "./QuotationFieldSelect";

interface Props {
  paymentTerms: string;
  billingAddress: string;
  rfq: string;
  shippingMethod: string;
  readOnly?: boolean;
  fieldErrors?: Record<string, string>;
  defaultCollapsed?: boolean;
  /** When true, expand the card so missing fields are visible. */
  emphasizeMissing?: boolean;
  onPaymentTermsChange?: (val: string) => void;
  onBillingAddressChange?: (val: string) => void;
  onRfqChange?: (val: string) => void;
  onShippingMethodChange?: (val: string) => void;
  /** Hide RFQ row when captured elsewhere (e.g. sales order Details). */
  showRfq?: boolean;
}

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

export const QuotationBillingInfoCard: React.FC<Props> = ({
  paymentTerms,
  billingAddress,
  rfq,
  shippingMethod,
  readOnly = false,
  fieldErrors = {},
  defaultCollapsed = true,
  emphasizeMissing = false,
  onPaymentTermsChange,
  onBillingAddressChange,
  onRfqChange,
  onShippingMethodChange,
  showRfq = true,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const isFilled = (key: string) => {
    if (key === "paymentTerms") return Boolean(paymentTerms?.trim());
    if (key === "billingAddress") return Boolean(billingAddress?.trim());
    if (key === "customerPo") return Boolean(rfq?.trim());
    if (key === "shippingMethod") return Boolean(shippingMethod?.trim());
    return false;
  };
  const err = (key: string) =>
    isFilled(key) && fieldErrors[key] === "Missing field" ? undefined : fieldErrors[key];
  const missingCount = ["paymentTerms", "billingAddress", "customerPo", "shippingMethod"].filter(
    (k) => Boolean(err(k))
  ).length;
  const hasMissing = missingCount > 0;

  const shippingOptions = useMemo(() => {
    const list = [...COMMON_SHIPPING_METHODS];
    const trimmed = (shippingMethod || "").trim();
    if (trimmed && !list.includes(trimmed)) {
      list.unshift(trimmed);
    }
    return list.map((m) => ({ value: m, label: m }));
  }, [shippingMethod]);

  useEffect(() => {
    if (emphasizeMissing && hasMissing) setCollapsed(false);
  }, [emphasizeMissing, hasMissing]);

  return (
    <div className={`q-quotation-card${hasMissing ? " q-quotation-card--missing" : ""}`}>
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        ariaLabel={collapsed ? "Expand Billing Info" : "Collapse Billing Info"}
      >
        <h2 className="q-card-title"><CardIcon name="billing" />
          Billing Info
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
          <div className="q-quotation-card__body pt-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px]">
              <div>
                <div
                  className={`q-field-box relative ${getQuotationFieldFillClass(paymentTerms)} ${
                    err("paymentTerms") ? "q-field-box--error" : ""
                  }`}
                  onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                >
                  <label className="q-field-label" htmlFor="q-billing-payment-terms">
                    Payment Terms
                  </label>
                  <input
                    id="q-billing-payment-terms"
                    type="text"
                    disabled={readOnly}
                    value={paymentTerms}
                    onChange={(e) => onPaymentTermsChange?.(e.target.value)}
                    className="w-full q-field-input bg-transparent outline-none"
                  />
                </div>
              </div>

              <div>
                <div
                  className={`q-field-box relative ${getQuotationFieldFillClass(billingAddress)} ${
                    err("billingAddress") ? "q-field-box--error" : ""
                  }`}
                  onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                >
                  <label className="q-field-label" htmlFor="q-billing-address">
                    Billing Address
                  </label>
                  <input
                    id="q-billing-address"
                    type="text"
                    disabled={readOnly}
                    value={billingAddress}
                    onChange={(e) => onBillingAddressChange?.(e.target.value)}
                    className="w-full q-field-input bg-transparent outline-none"
                  />
                </div>
              </div>

              {showRfq ? (
                <div>
                  <div
                    className={`q-field-box relative ${getQuotationFieldFillClass(rfq)} ${
                      err("customerPo") ? "q-field-box--error" : ""
                    }`}
                    onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                  >
                    <label className="q-field-label" htmlFor="q-billing-rfq">
                      RFQ
                    </label>
                    <input
                      id="q-billing-rfq"
                      type="text"
                      disabled={readOnly}
                      value={rfq}
                      onChange={(e) => onRfqChange?.(e.target.value)}
                      className="w-full q-field-input bg-transparent outline-none"
                    />
                  </div>
                </div>
              ) : null}

              <div>
                <QuotationFieldSelect
                  label="Shipping Method"
                  value={shippingMethod}
                  options={shippingOptions}
                  onChange={(val) => onShippingMethodChange?.(val)}
                  disabled={readOnly}
                  fieldBoxClassName={err("shippingMethod") ? "q-field-box--error" : ""}
                />
                {err("shippingMethod") ? (
                  <span className="q-field-helper">{err("shippingMethod")}</span>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
