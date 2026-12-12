import React, { useMemo, useState } from "react";
import { QuotationCollapsibleCardHeader } from "../quotations/QuotationCollapsibleCardHeader";
import { QuotationTextField } from "../quotations/design/QuotationTextField";
import { QDatePicker } from "../quotations/design/QDatePicker";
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px] sm:gap-x-3">
              <div>
                <QuotationFieldSelect
                  label="Payment Terms"
                  clearable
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
                  clearable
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

              <QDatePicker
                label="Created Date"
                value={createdDate}
                readOnly={readOnly}
                onChange={onCreatedDateChange}
                hasError={Boolean(err("createdDate"))}
                errorText={err("createdDate")}
              />

              <QuotationTextField
                id="po-billing-lead-time"
                label="Lead Time (days)"
                value={leadTimeDays}
                disabled={readOnly}
                error={err("leadTimeDays")}
                onChange={onLeadTimeDaysChange}
              />

              <div className="sm:col-span-2">
                <QuotationTextField
                  id="po-billing-vendor-address"
                  label="Vendor Address"
                  value={vendorAddress}
                  disabled={readOnly}
                  error={err("vendorAddress")}
                  onChange={onVendorAddressChange}
                />
              </div>

              <div className="sm:col-span-2">
                <QuotationTextField
                  id="po-billing-ship-to"
                  label="Ship To"
                  value={shipTo}
                  disabled={readOnly}
                  error={err("shipTo")}
                  onChange={onShipToChange}
                />
              </div>

              <div className="sm:col-span-2">
                <QuotationTextField
                  id="po-billing-bill-to"
                  label="Bill To"
                  value={billTo}
                  disabled={readOnly}
                  error={err("billTo")}
                  onChange={onBillToChange}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};