import React from "react";
import {
  focusQuotationFieldControl,
  getQuotationFieldFillClass,
} from "./quotationFieldUtils";

interface Props {
  shippingMethod: string;
  shippingCost: number;
  billingAddress: string;
  readOnly?: boolean;
  onShippingMethodChange: (val: string) => void;
  onShippingCostChange: (val: number) => void;
  onBillingAddressChange: (val: string) => void;
}

export const QuotationShippingCard: React.FC<Props> = ({
  shippingMethod,
  shippingCost,
  billingAddress,
  readOnly,
  onShippingMethodChange,
  onShippingCostChange,
  onBillingAddressChange,
}) => {
  return (
    <div className="q-quotation-card">
      <div className="q-quotation-card__header border-b-0 pb-0 min-h-0">
        <h2 className="q-card-title">Shipping &amp; Delivery</h2>
      </div>
      <div className="q-quotation-card__body pt-2 space-y-[9px]">
        <div
          className={`q-field-box relative ${getQuotationFieldFillClass(shippingMethod)}`}
          onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
        >
          <label className="q-field-label" htmlFor="q-shipping-method">
            Shipping Method
          </label>
          <input
            id="q-shipping-method"
            type="text"
            disabled={readOnly}
            value={shippingMethod}
            onChange={(e) => onShippingMethodChange(e.target.value)}
            placeholder="e.g. DHL Express, FedEx, Customer Pickup"
            className="w-full q-field-input bg-transparent outline-none placeholder:text-[#94a3b8]"
          />
        </div>

        <div
          className={`q-field-box relative ${getQuotationFieldFillClass(shippingCost ? String(shippingCost) : "")}`}
          onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
        >
          <label className="q-field-label" htmlFor="q-shipping-cost">
            Shipping Cost
          </label>
          <input
            id="q-shipping-cost"
            type="number"
            min="0"
            step="0.01"
            disabled={readOnly}
            value={shippingCost || ""}
            onChange={(e) => onShippingCostChange(parseFloat(e.target.value) || 0)}
            placeholder="0.00"
            className="w-full q-field-input bg-transparent outline-none placeholder:text-[#94a3b8]"
          />
        </div>

        <div
          className={`q-field-box q-field-box--multiline relative ${getQuotationFieldFillClass(billingAddress)}`}
          onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
        >
          <label className="q-field-label" htmlFor="q-shipping-address">
            Delivery / Billing Address
          </label>
          <textarea
            id="q-shipping-address"
            rows={2}
            disabled={readOnly}
            value={billingAddress}
            onChange={(e) => onBillingAddressChange(e.target.value)}
            placeholder="Enter destination delivery address..."
            className="w-full q-field-input bg-transparent outline-none resize-none placeholder:text-[#94a3b8] mt-0.5"
          />
        </div>
      </div>
    </div>
  );
};
