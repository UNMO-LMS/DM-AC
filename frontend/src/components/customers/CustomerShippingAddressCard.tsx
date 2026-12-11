import React, { useState } from "react";
import { AlertCircle, ChevronDown, Truck } from "lucide-react";
import {
  addressSummaryTitle,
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
  const [bodyExpanded, setBodyExpanded] = useState(true);

  const primaryShippingRecord = addresses.find((a) => a.primaryShipping);
  const effectiveDisplayValue = sameAsBilling
    ? billingAddressText
    : shippingAddressText || formatCustomerAddress(primaryShippingRecord);

  const handleCreateDedicatedShipping = () => {
    if (disabled) return;
    onSameAsBillingChange(false);
    setBodyExpanded(true);
    onShippingAddressTextChange("");

    const nextId = `ship-${Date.now()}`;
    const cleared = addresses.map((a) => ({ ...a, primaryShipping: false }));
    onAddressesChange([
      ...cleared,
      {
        id: nextId,
        addressName: "",
        address1: "",
        address2: "",
        primaryBilling: false,
        primaryShipping: true,
      },
    ]);
  };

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
        // Clear primaryShipping flag on the billing-only row so user enters/chooses shipping separately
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
      className={`q-quotation-card overflow-hidden ${
        error ? "q-quotation-card--missing" : ""
      }`}
    >
      <div className="q-quotation-card__header">
        <h2 className="q-card-title flex items-center gap-2">
          <Truck className="w-4 h-4 text-[#A00000]" aria-hidden />
          Shipping Address
        </h2>
        <button
          type="button"
          disabled={disabled}
          onClick={handleCreateDedicatedShipping}
          className="cp-btn-red"
        >
          Create
        </button>
      </div>

      <div className="q-quotation-card__body space-y-3">
        {primaryShippingRecord ? (
          <button
            type="button"
            onClick={() => setBodyExpanded((v) => !v)}
            className="cp-acc-bar"
          >
            <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-slate-900">
              {addressSummaryTitle(primaryShippingRecord)}
            </span>
            <span className="flex items-center gap-2 shrink-0 text-slate-700">
              <Truck className="w-4 h-4" />
              <ChevronDown
                className={`w-4 h-4 text-slate-500 transition-transform duration-200 ${
                  bodyExpanded ? "rotate-180" : ""
                }`}
              />
            </span>
          </button>
        ) : null}

        {bodyExpanded ? (
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden focus-within:border-[#A00000] focus-within:ring-[3px] focus-within:ring-[#A00000]/12 transition-shadow">
            <div className="px-3.5 py-2.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={sameAsBilling}
                  disabled={disabled}
                  onChange={(e) => handleToggleSameAsBilling(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#0F172A] accent-[#0F172A] cursor-pointer"
                />
                <span className="text-[12px] font-medium text-slate-700">
                  Same as Billing Address
                </span>
              </label>
              <span className="text-[11px] text-slate-400">
                {sameAsBilling ? "Synced with Primary Billing" : "Separate shipping"}
              </span>
            </div>
            <textarea
              name="shippingAddress"
              value={effectiveDisplayValue}
              disabled={disabled || sameAsBilling}
              onChange={(e) => handleTextareaChange(e.target.value)}
              placeholder="City, Street, Zip, Country"
              rows={3}
              className="w-full px-3.5 py-2.5 text-[13px] text-slate-800 placeholder:text-slate-400 border-none outline-none resize-none disabled:bg-slate-50/60 disabled:text-slate-500"
            />
          </div>
        ) : null}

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
    </div>
  );
};
