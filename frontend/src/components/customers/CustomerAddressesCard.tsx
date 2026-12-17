import React, { useState } from "react";
import { AlertCircle, Plus, Trash2 } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "../quotations/QuotationCollapsibleCardHeader";
import { CardIcon } from "../quotations/design/CardIcon";
import { QInput } from "../quotations/design/QField";
import {
  addressSummaryTitle,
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
  const [collapsed, setCollapsed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const first = addresses.find((a) => a.primaryBilling) || addresses[0];
    return first ? first.id : null;
  });

  const activeAddress =
    addresses.find((a) => a.id === selectedId) ||
    addresses.find((a) => a.primaryBilling) ||
    addresses[0] ||
    null;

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
    setCollapsed(false);
    setSelectedId(newId);
  };

  const handlePatch = (id: string, patch: Partial<CustomerAddressRecord>) => {
    onChange(addresses.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  };

  const handleTogglePrimaryBilling = (addr: CustomerAddressRecord, checked: boolean) => {
    if (disabled) return;
    onChange(setAddressPrimaryBilling(addresses, addr.id, checked));
    onSameAsBillingSync?.(Boolean(checked && addr.primaryShipping));
  };

  const handleTogglePrimaryShipping = (addr: CustomerAddressRecord, checked: boolean) => {
    if (disabled) return;
    const nextList = setAddressPrimaryShipping(addresses, addr.id, checked);
    onChange(nextList);
    onSameAsBillingSync?.(Boolean(addr.primaryBilling && checked));
  };

  const handleDelete = (id: string) => {
    if (disabled) return;
    const remaining = addresses.filter((a) => a.id !== id);
    if (remaining.length > 0 && !remaining.some((a) => a.primaryBilling)) {
      remaining[0] = { ...remaining[0], primaryBilling: true };
    }
    onChange(remaining);
    if (selectedId === id) {
      setSelectedId(remaining[0]?.id ?? null);
    }
  };

  return (
    <div
      data-tutorial="entity-billing-address"
      className={`q-quotation-card overflow-hidden ${
        error ? "q-quotation-card--missing" : ""
      }`}
    >
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
        ariaLabel={collapsed ? "Expand Billing Address" : "Collapse Billing Address"}
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <h2 className="q-card-title">
            <CardIcon name="billing" />
            Billing Address
          </h2>
          <button
            type="button"
            disabled={disabled}
            onClick={(e) => {
              e.stopPropagation();
              handleCreate();
            }}
            className="mr-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#cbd5e1] bg-white hover:border-[#A00000]/50 hover:text-[#A00000] text-[12px] font-semibold text-slate-700 transition-colors disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>
      </QuotationCollapsibleCardHeader>

      {!collapsed ? (
        <div className="q-quotation-card__body space-y-3">
          {addresses.length === 0 ? (
            <button
              type="button"
              disabled={disabled}
              onClick={handleCreate}
              className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50/50 hover:bg-white hover:border-[#A00000]/45 px-3 py-3 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
            >
              <span className="w-6 h-6 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center shrink-0">
                <Plus className="w-3.5 h-3.5" />
              </span>
              <span className="text-[12px] text-slate-500">
                Add billing or office address…
              </span>
            </button>
          ) : (
            <>
              {addresses.length > 1 ? (
                <div className="flex flex-wrap gap-1.5 pb-1">
                  {addresses.map((addr, idx) => {
                    const isSelected = activeAddress?.id === addr.id;
                    return (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => setSelectedId(addr.id)}
                        className={`px-2.5 py-1 rounded-md text-[12px] font-semibold border transition-colors ${
                          isSelected
                            ? "border-[#A00000] bg-[#A00000]/8 text-[#A00000]"
                            : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300"
                        }`}
                      >
                        {addressSummaryTitle(addr) || `Address ${idx + 1}`}
                        {addr.primaryBilling ? " (Primary)" : ""}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {activeAddress ? (
                <div className="space-y-3">
                  <QInput
                    id={`cp-addr-name-${activeAddress.id}`}
                    label="Address Name / Label"
                    value={activeAddress.addressName}
                    disabled={disabled}
                    placeholder="e.g. Head Office, Unit 10"
                    onChange={(val) => handlePatch(activeAddress.id, { addressName: val })}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <QInput
                      id={`cp-addr-1-${activeAddress.id}`}
                      label="Address Line 1"
                      value={activeAddress.address1}
                      disabled={disabled}
                      placeholder="Street address"
                      onChange={(val) => handlePatch(activeAddress.id, { address1: val })}
                    />
                    <QInput
                      id={`cp-addr-2-${activeAddress.id}`}
                      label="Address Line 2 / City & Postcode"
                      value={activeAddress.address2}
                      disabled={disabled}
                      placeholder="City, Postcode, Country"
                      onChange={(val) => handlePatch(activeAddress.id, { address2: val })}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={activeAddress.primaryBilling}
                          disabled={disabled}
                          onChange={(e) =>
                            handleTogglePrimaryBilling(activeAddress, e.target.checked)
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300 accent-[#A00000] cursor-pointer"
                        />
                        <span className="text-[12px] font-medium text-slate-600">
                          Primary Billing
                        </span>
                      </label>

                      <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={activeAddress.primaryShipping}
                          disabled={disabled}
                          onChange={(e) =>
                            handleTogglePrimaryShipping(activeAddress, e.target.checked)
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300 accent-[#A00000] cursor-pointer"
                        />
                        <span className="text-[12px] font-medium text-slate-600">
                          Primary Shipping
                        </span>
                      </label>
                    </div>

                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => handleDelete(activeAddress.id)}
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-slate-500 hover:text-red-600 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              ) : null}
            </>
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
      ) : null}
    </div>
  );
};
