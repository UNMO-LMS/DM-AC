import React, { useContext, useEffect, useMemo, useState } from "react";
import { AlertCircle } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "./QuotationCollapsibleCardHeader";
import { QuotationFieldSelect } from "./QuotationFieldSelect";
import { QuotationTextField } from "./design/QuotationTextField";
import { TagField } from "../workflow/TagGate";
import { QuotationDesignContext } from "./design/designContext";

interface Props {
  paymentTerms: string;
  billingAddress: string;
  rfq?: string;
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
  showRequired?: boolean;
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
  rfq = "",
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
  showRequired = false,
}) => {
  const design = useContext(QuotationDesignContext);
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  // auto-open-filled:begin (change1) - reload par filled fields hon to card khud open
  const autoOpenedRef = React.useRef(false);
  const hasAnyValue = [paymentTerms, billingAddress, shippingMethod, showRfq ? rfq : ""].some(
    (v) => Boolean(String(v ?? "").trim())
  );
  React.useEffect(() => {
    if (hasAnyValue && !autoOpenedRef.current) {
      autoOpenedRef.current = true;
      setCollapsed(false);
    }
  }, [hasAnyValue]);
  // auto-open-filled:end
  const isFilled = (key: string) => {
    if (key === "paymentTerms") return Boolean(paymentTerms?.trim());
    if (key === "billingAddress") return Boolean(billingAddress?.trim());
    if (key === "customerPo") return Boolean(rfq?.trim());
    if (key === "shippingMethod") return Boolean(shippingMethod?.trim());
    return false;
  };
  const err = (key: string) =>
    isFilled(key) && fieldErrors[key] === "Missing field" ? undefined : fieldErrors[key];
  const trackedKeys = showRfq
    ? ["paymentTerms", "billingAddress", "customerPo", "shippingMethod"]
    : ["paymentTerms", "billingAddress", "shippingMethod"];
  const missingCount = trackedKeys.filter((k) => Boolean(err(k))).length;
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
        <h2 className="q-card-title">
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
              <TagField sectionKey="quotation_billing" fieldKey="payment_terms" label="Payment Terms">
              <QuotationTextField
                id="q-billing-payment-terms"
                label="Payment Terms"
                required={showRequired}
                value={paymentTerms}
                disabled={readOnly}
                error={err("paymentTerms")}
                onChange={(v) => onPaymentTermsChange?.(v)}
              />
              </TagField>

              <div>
                <TagField sectionKey="quotation_billing" fieldKey="shipping_method" label="Shipping Method">
                <QuotationFieldSelect
                  label="Shipping Method"
                  required={showRequired}
                  clearable
                  value={shippingMethod}
                  options={shippingOptions}
                  onChange={(val) => onShippingMethodChange?.(val)}
                  disabled={readOnly}
                  fieldBoxClassName={err("shippingMethod") ? "q-field-box--error" : ""}
                  error={design ? err("shippingMethod") : undefined}
                />
                </TagField>
                {!design && err("shippingMethod") ? (
                  <span className="q-field-helper">{err("shippingMethod")}</span>
                ) : null}
              </div>

              {showRfq ? (
                <QuotationTextField
                  id="q-billing-rfq"
                  label="RFQ"
                  required={showRequired}
                  value={rfq}
                  disabled={readOnly}
                  error={err("customerPo")}
                  onChange={(v) => onRfqChange?.(v)}
                />
              ) : null}

              <div className="sm:col-span-2 w-full">
                <TagField sectionKey="quotation_billing" fieldKey="billing_address" label="Billing Address">
                <QuotationTextField
                  id="q-billing-address"
                  label="Billing Address"
                  required={showRequired}
                  multiline
                  value={billingAddress}
                  disabled={readOnly}
                  error={err("billingAddress")}
                  onChange={(v) => onBillingAddressChange?.(v)}
                />
                </TagField>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
