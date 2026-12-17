import React, { useState } from "react";
import { AlertCircle, ChevronDown, Plus, Trash2 } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "../quotations/QuotationCollapsibleCardHeader";
import { CardIcon } from "../quotations/design/CardIcon";
import { QFieldShell, QInput } from "../quotations/design/QField";
import {
  PHONE_COUNTRY_CODES,
  splitPhoneNumber,
  type CustomerContactRecord,
} from "../../lib/customerProfileUtils";

interface Props {
  contacts: CustomerContactRecord[];
  error?: string;
  disabled?: boolean;
  onChange: (next: CustomerContactRecord[]) => void;
}

export const CustomerContactsCard: React.FC<Props> = ({
  contacts,
  error,
  disabled = false,
  onChange,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(() => contacts[0]?.id ?? null);

  const handleCreate = () => {
    if (disabled) return;
    const newId = `poc-${Date.now()}`;
    const next: CustomerContactRecord = {
      id: newId,
      fullName: "",
      role: "",
      phoneNumber: "",
      email: "",
      isPrimary: contacts.length === 0,
    };
    onChange([...contacts, next]);
    setCollapsed(false);
    setExpandedId(newId);
  };

  const handlePatch = (id: string, patch: Partial<CustomerContactRecord>) => {
    onChange(contacts.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const handleRemove = (id: string) => {
    if (disabled) return;
    const remaining = contacts.filter((c) => c.id !== id);
    if (remaining.length > 0 && !remaining.some((c) => c.isPrimary)) {
      remaining[0] = { ...remaining[0], isPrimary: true };
    }
    onChange(remaining);
    if (expandedId === id) {
      setExpandedId(remaining[0]?.id ?? null);
    }
  };

  const handlePhoneChange = (id: string, countryCode: string, digits: string) => {
    const clean = digits.replace(/\D/g, "");
    handlePatch(id, { phoneNumber: clean ? `${countryCode} ${clean}` : "" });
  };

  return (
    <div
      data-tutorial="entity-poc-section"
      className={`q-quotation-card overflow-hidden ${
        error ? "q-quotation-card--missing" : ""
      }`}
    >
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
        ariaLabel={collapsed ? "Expand Point of Contact" : "Collapse Point of Contact"}
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <h2 className="q-card-title">
            <CardIcon name="details" />
            Point of Contact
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
          {contacts.length === 0 ? (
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
                Add primary or additional point of contact…
              </span>
            </button>
          ) : (
            <div className="space-y-2.5">
              {contacts.map((contact, idx) => {
                const isOpen = expandedId === contact.id;
                const phoneSplit = splitPhoneNumber(contact.phoneNumber, "+44");
                const titleName = contact.fullName.trim() || `Contact ${idx + 1}`;
                const roleLabel =
                  contact.role?.trim() || (contact.isPrimary || idx === 0 ? "Primary" : "");

                return (
                  <div
                    key={contact.id}
                    className="rounded-[var(--q-radius,10px)] border border-slate-200 bg-white overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId((prev) => (prev === contact.id ? null : contact.id))
                      }
                      className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-50/60 hover:bg-slate-50 text-left transition-colors"
                    >
                      <span className="min-w-0 flex-1 truncate text-[13px]">
                        <span className="font-semibold text-slate-900">{titleName}</span>
                        {roleLabel ? (
                          <span className="font-normal text-slate-500 ml-1.5 text-[12px]">
                            · {roleLabel}
                          </span>
                        ) : null}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 transition-transform duration-200 shrink-0 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {isOpen ? (
                      <div className="p-3.5 border-t border-slate-100 space-y-3 bg-white">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <QInput
                            id={`cp-poc-name-${contact.id}`}
                            label="Full Name"
                            value={contact.fullName}
                            disabled={disabled}
                            placeholder="e.g. Jane Doe"
                            onChange={(val) => handlePatch(contact.id, { fullName: val })}
                          />
                          <QInput
                            id={`cp-poc-role-${contact.id}`}
                            label="Role"
                            value={contact.role}
                            disabled={disabled}
                            placeholder="e.g. Buyer, Accounts"
                            onChange={(val) => handlePatch(contact.id, { role: val })}
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <QFieldShell
                            id={`cp-poc-phone-${contact.id}`}
                            label="Phone Number"
                          >
                            <div className="cp-phone-box flex items-center rounded-[6px] border border-[#CBD5E1] bg-white gap-1.5 focus-within:border-[#A00000] focus-within:ring-[3px] focus-within:ring-[#A00000]/12">
                              <select
                                aria-label="Contact country code"
                                disabled={disabled}
                                value={phoneSplit.countryCode}
                                onChange={(e) =>
                                  handlePhoneChange(
                                    contact.id,
                                    e.target.value,
                                    phoneSplit.digits
                                  )
                                }
                                className="text-[12px] font-medium text-slate-700 bg-transparent outline-none cursor-pointer pr-1 border-r border-slate-200 shrink-0"
                              >
                                {PHONE_COUNTRY_CODES.map((c) => (
                                  <option key={c.code} value={c.code}>
                                    {c.label}
                                  </option>
                                ))}
                              </select>
                              <input
                                id={`cp-poc-phone-${contact.id}`}
                                type="tel"
                                disabled={disabled}
                                value={phoneSplit.digits}
                                placeholder="1234567890"
                                onChange={(e) =>
                                  handlePhoneChange(
                                    contact.id,
                                    phoneSplit.countryCode,
                                    e.target.value
                                  )
                                }
                                className="flex-1 min-w-0 bg-transparent border-none outline-none text-[13px] text-slate-900 placeholder:text-slate-400"
                              />
                            </div>
                          </QFieldShell>

                          <QInput
                            id={`cp-poc-email-${contact.id}`}
                            label="Email"
                            type="email"
                            value={contact.email}
                            disabled={disabled}
                            placeholder="name@company.com"
                            onChange={(val) => handlePatch(contact.id, { email: val })}
                          />
                        </div>

                        <div className="flex items-center justify-between pt-1">
                          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={Boolean(contact.isPrimary)}
                              disabled={disabled}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                onChange(
                                  contacts.map((c) => ({
                                    ...c,
                                    isPrimary: c.id === contact.id ? checked : false,
                                  }))
                                );
                              }}
                              className="h-3.5 w-3.5 rounded border-slate-300 accent-[#A00000]"
                            />
                            <span className="text-[12px] font-medium text-slate-600">
                              Primary Contact
                            </span>
                          </label>

                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => handleRemove(contact.id)}
                            className="inline-flex items-center gap-1 text-[12px] font-medium text-slate-500 hover:text-red-600 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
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
