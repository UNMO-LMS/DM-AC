import React, { useState } from "react";
import { AlertCircle, ChevronDown, CreditCard, Trash2, Truck } from "lucide-react";
import { QInput } from "../quotations/design/QField";
import toast from "react-hot-toast";
import {
  addressSummaryTitle,
  formatCustomerAddress,
  setAddressPrimaryBilling,
  setAddressPrimaryShipping,
  type CustomerAddressRecord,
} from "../../lib/customerProfileUtils";

interface Props {
  addresses: CustomerAddressRecord[];
  error?: string;
  disabled?: boolean;
  onChange: (next: CustomerAddressRecord[]) => void;
  onSameAsBillingSync?: (synced: boolean) => void;
}

export const CustomerAddressesCard: React.FC<Props> = ({
  addresses,
  error,
  disabled = false,
  onChange,
  onSameAsBillingSync,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(() => {
    const first = addresses.find((a) => a.primaryBilling) || addresses[0];
    return first ? first.id : null;
  });

  const handleCreate = () => {
    if (disabled) return;
    const newId = `addr-${Date.now()}`;
    const isFirst = addresses.length === 0;
    const created: CustomerAddressRecord = {
      id: newId,
      addressName: "",
      address1: "",
      address2: "",
      primaryBilling: isFirst,
      primaryShipping: false,
    };
    onChange([...addresses, created]);
    setExpandedId(newId);
  };

  const handlePatch = (id: string, patch: Partial<CustomerAddressRecord>) => {
    onChange(addresses.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  };

  const handleTogglePrimaryBilling = (addr: CustomerAddressRecord) => {
    if (disabled) return;
    const nextEnabled = !addr.primaryBilling;
    onChange(setAddressPrimaryBilling(addresses, addr.id, nextEnabled));
    onSameAsBillingSync?.(Boolean(nextEnabled && addr.primaryShipping));
  };

  const handleTogglePrimaryShipping = (addr: CustomerAddressRecord) => {
    if (disabled) return;
    const nextEnabled = !addr.primaryShipping;
    const nextList = setAddressPrimaryShipping(addresses, addr.id, nextEnabled);
    onChange(nextList);
    if (onSameAsBillingSync) {
      onSameAsBillingSync(Boolean(addr.primaryBilling && nextEnabled));
    }
  };

  const handleDelete = (id: string) => {
    if (disabled) return;
    const remaining = addresses.filter((a) => a.id !== id);
    if (remaining.length > 0 && !remaining.some((a) => a.primaryBilling)) {
      remaining[0] = { ...remaining[0], primaryBilling: true };
    }
    onChange(remaining);
    if (expandedId === id) {
      setExpandedId(remaining[0]?.id ?? null);
    }
  };

  const handleCardSave = (addr: CustomerAddressRecord) => {
    if (!formatCustomerAddress(addr)) {
      toast.error("Enter an Address Name or Address1 before saving.");
      return;
    }
    setExpandedId(null);
    toast.success("Address updated");
  };

  return (
    <div
      data-tutorial="entity-billing-address"
      className={`q-quotation-card overflow-hidden ${
        error ? "q-quotation-card--missing" : ""
      }`}
    >
      <div className="q-quotation-card__header">
        <h2 className="q-card-title flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-[#A00000]" aria-hidden />
          Billing Address
        </h2>
        <button
          type="button"
          disabled={disabled}
          onClick={handleCreate}
          className="cp-btn-red"
        >
          Create
        </button>
      </div>

      <div className="q-quotation-card__body space-y-3">
        {addresses.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center">
            <p className="text-[12px] text-slate-500">
              No billing address added yet. Click <strong>Create</strong> to add one.
            </p>
          </div>
        ) : (
          addresses.map((addr) => {
            const isOpen = expandedId === addr.id;
            return (
              <div
                key={addr.id}
                className="rounded-lg border border-slate-200 bg-white overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : addr.id)}
                  className={`cp-acc-bar !border-0 !rounded-none ${
                    isOpen ? "cp-acc-bar--open border-b border-slate-100" : ""
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-slate-900">
                    {addressSummaryTitle(addr)}
                  </span>
                  <span className="flex items-center gap-2 shrink-0 text-slate-600">
                    {addr.primaryBilling ? (
                      <span
                        title="Primary Billing Address"
                        className="inline-flex items-center justify-center text-slate-700"
                      >
                        <CreditCard className="w-4 h-4" />
                      </span>
                    ) : null}
                    {addr.primaryShipping ? (
                      <span
                        title="Primary Shipping Address"
                        className="inline-flex items-center justify-center text-slate-700"
                      >
                        <Truck className="w-4 h-4" />
                      </span>
                    ) : null}
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </span>
                </button>

                {isOpen ? (
                  <div className="p-3.5 pt-3 space-y-3.5 bg-white border-t border-slate-100">
                    <QInput
                      id={`cp-addr-name-${addr.id}`}
                      label="Address Name"
                      value={addr.addressName}
                      disabled={disabled}
                      placeholder="e.g. Unit 10 Wellheads Cres"
                      onChange={(val) => handlePatch(addr.id, { addressName: val })}
                    />

                    <div className="flex flex-wrap items-center gap-5 py-0.5">
                      <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                        <span className="text-[12px] font-semibold text-slate-700">
                          Primary Billing
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={addr.primaryBilling}
                          aria-label="Primary Billing"
                          disabled={disabled}
                          onClick={() => handleTogglePrimaryBilling(addr)}
                          className="cp-toggle"
                        >
                          <span className="cp-toggle__thumb" />
                        </button>
                      </label>

                      <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                        <span className="text-[12px] font-semibold text-slate-700">
                          Primary Shipping
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={addr.primaryShipping}
                          aria-label="Primary Shipping"
                          disabled={disabled}
                          onClick={() => handleTogglePrimaryShipping(addr)}
                          className="cp-toggle"
                        >
                          <span className="cp-toggle__thumb" />
                        </button>
                      </label>
                    </div>

                    <QInput
                      id={`cp-addr-1-${addr.id}`}
                      label="Address1"
                      value={addr.address1}
                      disabled={disabled}
                      placeholder="e.g. Aberdeen"
                      onChange={(val) => handlePatch(addr.id, { address1: val })}
                    />

                    <QInput
                      id={`cp-addr-2-${addr.id}`}
                      label="Address2"
                      value={addr.address2}
                      disabled={disabled}
                      placeholder="City, postcode, country (optional)"
                      onChange={(val) => handlePatch(addr.id, { address2: val })}
                    />

                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleDelete(addr.id)}
                        className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#DC2626] hover:text-[#B91C1C] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleCardSave(addr)}
                        className="cp-btn-red"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })
        )}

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
