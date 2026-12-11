import React, { useState } from "react";
import { AlertCircle, ChevronDown, Plus, Trash2, Users } from "lucide-react";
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
  const [expandedId, setExpandedId] = useState<string | null>(null);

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
      <div className="q-quotation-card__header">
        <h2 className="q-card-title flex items-center gap-2">
          <Users className="w-4 h-4 text-[#A00000]" aria-hidden />
          Point of Contact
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
        {contacts.length === 0 ? (
          <div className="space-y-2">
            <div className="grid grid-cols-[28px_1fr_1.15fr_1.15fr_24px] items-center gap-2 px-2 text-[11px] font-semibold text-slate-600">
              <span />
              <span>Full Name</span>
              <span>Phone Number</span>
              <span>Email</span>
              <span />
            </div>
            <button
              type="button"
              disabled={disabled}
              onClick={handleCreate}
              className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50/50 hover:bg-slate-50 hover:border-[#A00000]/40 px-2.5 py-2.5 flex items-center gap-2 text-left transition-colors cursor-pointer"
            >
              <span className="w-6 h-6 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center shrink-0">
                <Plus className="w-3.5 h-3.5" />
              </span>
              <span className="text-[12px] text-slate-400">
                Click to add primary or additional contacts…
              </span>
            </button>
          </div>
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
                  className="rounded-lg border border-slate-200 bg-white overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId((prev) => (prev === contact.id ? null : contact.id))
                    }
                    className="cp-acc-bar !border-0 !rounded-none"
                  >
                    <span className="min-w-0 flex-1 truncate text-[13px]">
                      <span className="font-bold text-slate-900">{titleName}</span>
                      {roleLabel ? (
                        <span className="font-normal text-slate-500 ml-1.5">
                          {roleLabel}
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
                    <div className="p-3 border-t border-slate-100 space-y-2 bg-white">
                      <div className="hidden sm:grid sm:grid-cols-[26px_minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1.15fr)_24px] items-center gap-2 px-1 text-[11px] font-semibold text-slate-600">
                        <span />
                        <span>Full Name</span>
                        <span>Phone Number</span>
                        <span>Email</span>
                        <span />
                      </div>

                      <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/40 p-2 grid grid-cols-1 sm:grid-cols-[26px_minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1.15fr)_24px] items-center gap-2">
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={handleCreate}
                          title="Add another contact"
                          className="hidden sm:flex w-6 h-6 rounded-full bg-slate-200 hover:bg-[#A00000] hover:text-white text-slate-600 items-center justify-center transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>

                        <input
                          type="text"
                          disabled={disabled}
                          value={contact.fullName}
                          placeholder="Full Name"
                          aria-label="Contact Full Name"
                          onChange={(e) =>
                            handlePatch(contact.id, { fullName: e.target.value })
                          }
                          className="w-full h-9 rounded-md border border-slate-200 bg-white px-2.5 text-[12px] text-slate-800 outline-none focus:border-[#A00000]"
                        />

                        <div className="flex items-center h-9 rounded-md border border-slate-200 bg-white px-2 gap-1 focus-within:border-[#A00000] min-w-0">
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
                            className="text-[11px] font-medium text-slate-600 bg-transparent outline-none shrink-0"
                          >
                            {PHONE_COUNTRY_CODES.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                          <input
                            type="tel"
                            disabled={disabled}
                            value={phoneSplit.digits}
                            placeholder="1234567890"
                            aria-label="Contact Phone Number"
                            onChange={(e) =>
                              handlePhoneChange(
                                contact.id,
                                phoneSplit.countryCode,
                                e.target.value
                              )
                            }
                            className="min-w-0 flex-1 text-[12px] text-slate-800 bg-transparent outline-none"
                          />
                        </div>

                        <input
                          type="email"
                          disabled={disabled}
                          value={contact.email}
                          placeholder="contact@company.com"
                          aria-label="Contact Email"
                          onChange={(e) =>
                            handlePatch(contact.id, { email: e.target.value })
                          }
                          className="w-full h-9 rounded-md border border-slate-200 bg-white px-2.5 text-[12px] text-slate-800 outline-none focus:border-[#A00000]"
                        />

                        <button
                          type="button"
                          disabled={disabled}
                          aria-label="Delete contact"
                          onClick={() => handleRemove(contact.id)}
                          className="p-1 text-slate-400 hover:text-red-600 transition-colors justify-self-end sm:justify-self-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-0.5">
                        <input
                          type="text"
                          disabled={disabled}
                          value={contact.role || ""}
                          placeholder="Role / Title (e.g. Owner, Buyer)"
                          onChange={(e) =>
                            handlePatch(contact.id, { role: e.target.value })
                          }
                          className="h-7 rounded border border-slate-200 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-[#A00000] w-44"
                        />
                        <button
                          type="button"
                          disabled={disabled || Boolean(contact.isPrimary)}
                          onClick={() =>
                            onChange(
                              contacts.map((c) => ({
                                ...c,
                                isPrimary: c.id === contact.id,
                              }))
                            )
                          }
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                            contact.isPrimary
                              ? "bg-[#A00000] text-white"
                              : "bg-slate-100 text-slate-600 hover:bg-red-50 hover:text-[#A00000]"
                          }`}
                        >
                          {contact.isPrimary ? "Primary Contact" : "Make Primary"}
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
    </div>
  );
};
