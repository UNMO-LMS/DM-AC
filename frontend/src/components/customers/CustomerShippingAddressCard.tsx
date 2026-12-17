import React, { useState } from "react";
import { AlertCircle, Truck } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "../quotations/QuotationCollapsibleCardHeader";
import { QuotationTextField } from "../quotations/design/QuotationTextField";
import {
  formatCustomerAddress,
  setAddressPrimaryShipping,
  type CustomerAddressRecord,
} from "../../lib/customerProfileUtils";

interface Props {
  addresses: CustomerAddressRecord[];
  sameAsBilling: boolean;
  shippingAddressText: string;
  billingAddressText: string;
  error?: string;
  disabled?: boolean;
  onSameAsBillingChange: (checked: boolean) => void;
  onShippingAddressTextChange: (val: string) => void;
  onAddressesChange: (next: CustomerAddressRecord[]) => void;
}

export const CustomerShippingAddressCard: React.FC<Props> = ({
  addresses,
  sameAsBilling,
  shippingAddressText,
  billingAddressText,
  error,
  disabled = false,
  onSameAsBillingChange,
  onShippingAddressTextChange,
  onAddressesChange,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const primaryShippingRecord = addresses.find((a) => a.primaryShipping);
  const effectiveDisplayValue = sameAsBilling
    ? billingAddressText
    : shippingAddressText || formatCustomerAddress(primaryShippingRecord);

  const handleToggleSameAsBilling = (checked: boolean) => {
    onSameAsBillingChange(checked);
    if (checked) {
      const primaryBill =
        addresses.find((a) => a.primaryBilling) || addresses[0];
      if (primaryBill) {
        onAddressesChange(
          setAddressPrimaryShipping(addresses, primaryBill.id, true)
        );
      }
      onShippingAddressTextChange(billingAddressText);
    } else {
      const shippingOnly = addresses.find(
        (a) => a.primaryShipping && !a.primaryBilling
      );
      if (shippingOnly) {
        onShippingAddressTextChange(formatCustomerAddress(shippingOnly));
      } else {
        onAddressesChange(
          addresses.map((a) =>
            a.primaryBilling ? { ...a, primaryShipping: false } : a
          )
        );
      }
    }
  };

  const handleTextareaChange = (val: string) => {
    onShippingAddressTextChange(val);
    const shippingOnly = addresses.find(
      (a) => a.primaryShipping && !a.primaryBilling
    );
    if (shippingOnly) {
      onAddressesChange(
        addresses.map((a) =>
          a.id === shippingOnly.id
            ? { ...a, addressName: val, address1: "", address2: "" }
            : a
        )
      );
    } else if (val.trim()) {
      const cleared = addresses.map((a) => ({ ...a, primaryShipping: false }));
      onAddressesChange([
        ...cleared,
        {
          id: "ship-primary",
          addressName: val,
          address1: "",
          address2: "",
          primaryBilling: false,
          primaryShipping: true,
        },
      ]);
    }
  };

  return (
    <div
      data-tutorial="entity-shipping-address"
      className={`q-quotation-card ${
        error ? "q-quotation-card--missing" : ""
      }`}
    >
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
        ariaLabel={collapsed ? "Expand Shipping Address" : "Collapse Shipping Address"}
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <h2 className="q-card-title">
            <span
              aria-hidden
              className="q-anim-icon mr-3 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg align-middle"
            >
              <Truck size={18} strokeWidth={2} />
            </span>
            Shipping Address
          </h2>
          <label
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1.5 mr-2 cursor-pointer select-none text-[12px] font-medium text-slate-600"
          >
            <input
              type="checkbox"
              checked={sameAsBilling}
              disabled={disabled}
              onChange={(e) => handleToggleSameAsBilling(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 accent-[#A00000] cursor-pointer"
            />
            <span>Same as Billing</span>
          </label>
        </div>
      </QuotationCollapsibleCardHeader>

      {!collapsed ? (
        <div className="q-quotation-card__body space-y-3">
          <QuotationTextField
            id="cp-shipping-address"
            label="Address"
            multiline
            value={effectiveDisplayValue}
            disabled={disabled || sameAsBilling}
            error={error}
            onChange={handleTextareaChange}
          />

          {error ? (
            <div
              role="alert"
              className="flex items-center gap-1.5 text-[12px] font-medium text-[#DC2626] error-message"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
