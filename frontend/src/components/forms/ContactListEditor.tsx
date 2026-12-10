import React, { useState } from "react";
import { Trash2, AlertCircle } from "lucide-react";
import type { PointOfContact } from "./EntityForm";

interface ContactListEditorProps {
  contacts: PointOfContact[];
  onChange: (contacts: PointOfContact[]) => void;
}

export const ContactListEditor: React.FC<ContactListEditorProps> = ({ contacts, onChange }) => {
  const [touchedIndices, setTouchedIndices] = useState<Record<number, boolean>>({});

  const handleContactChange = (index: number, field: keyof PointOfContact, value: string) => {
    const updated = [...contacts];
    if (index >= updated.length) {
      updated.push({ fullName: "", phoneNumber: "", email: "" });
    }
    updated[index][field] = value;
    onChange(updated);
  };

  const removeContact = (index: number) => {
    onChange(contacts.filter((_, i) => i !== index));
    setTouchedIndices((prev) => {
      const next = { ...prev };
      delete next[index];
      return next;
    });
  };

  const getPhoneError = (phone?: string, touched?: boolean) => {
    if (!touched) return null;
    const digits = (phone || "").replace(/\D/g, "");
    if (!digits) return null;
    if (digits.length < 7) {
      return `Invalid phone number. Entered ${digits.length} digits (minimum 7 digits required).`;
    }
    if (digits.length > 15) {
      return `Invalid phone number. Entered ${digits.length} digits (maximum 15 digits allowed).`;
    }
    return null;
  };

  return (
    <div className="w-full">
      <div className="hidden sm:grid sm:grid-cols-[1fr_1fr_1fr_auto] gap-4 mb-3 px-4">
        <div className="text-[12px] font-bold text-gray-500">Full Name</div>
        <div className="text-[12px] font-bold text-gray-500">Phone Number</div>
        <div className="text-[12px] font-bold text-gray-500">Email</div>
        <div className="w-10"></div>
      </div>
      
      <div className="flex flex-col gap-3">
        {contacts.map((contact, index) => {
          const isEmpty = !contact.fullName && !contact.phoneNumber && !contact.email;
          const phoneErr = getPhoneError(contact.phoneNumber, touchedIndices[index]);

          return (
            <div key={index} className="flex flex-col">
              <div 
                className={`flex flex-col sm:grid sm:grid-cols-[1fr_1fr_1fr_auto] gap-3 sm:gap-6 items-stretch sm:items-center p-3.5 sm:p-3 rounded-xl transition-colors ${
                  phoneErr
                    ? "bg-red-50/40 border border-red-300"
                    : isEmpty 
                    ? "bg-gray-50/30 border border-gray-200 border-dashed" 
                    : "bg-[#F9FAFB] border border-gray-200"
                }`}
              >
                <div className="flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 font-bold text-sm ${
                    isEmpty ? "bg-gray-200 text-gray-500" : "bg-[#A00000] text-white"
                  }`}>
                    {isEmpty ? "+" : (contact.fullName ? contact.fullName.charAt(0).toUpperCase() : "U")}
                  </div>
                  <input 
                    type="text" 
                    value={contact.fullName}
                    onChange={(e) => handleContactChange(index, 'fullName', e.target.value)}
                    placeholder="Full Name" 
                    className={`w-full bg-transparent px-2 py-2 text-sm focus:outline-none transition-colors ${
                      isEmpty 
                        ? "bg-white border border-gray-200 rounded-lg focus:ring-1 focus:ring-gray-200" 
                        : "border-b border-gray-200 focus:border-gray-400 font-bold text-gray-900"
                    }`}
                  />
                </div>
                <div className={`flex relative w-full ${
                  phoneErr
                    ? "bg-white border border-red-400 rounded-lg focus-within:ring-1 focus-within:ring-red-300"
                    : isEmpty 
                    ? "bg-white border border-gray-200 rounded-lg focus-within:ring-1 focus-within:ring-gray-200" 
                    : "border-b border-gray-200 focus-within:border-gray-400"
                }`}>
                  <select
                    value={contact.phoneNumber?.match(/^(\+\d{1,4})\s+/)?.[1] ?? "+44"}
                    onChange={(e) => {
                      const newCode = e.target.value;
                      const match = contact.phoneNumber ? contact.phoneNumber.match(/^(\+\d{1,4})\s+(.*)$/) : null;
                      const num = match ? match[2] : (contact.phoneNumber || "");
                      handleContactChange(index, 'phoneNumber', `${newCode} ${num}`);
                    }}
                    className="absolute inset-y-0 left-0 w-[85px] pl-1 pr-2 bg-transparent text-[13px] focus:outline-none appearance-none z-10 text-gray-500 cursor-pointer"
                    style={{ backgroundImage: 'url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'currentColor\' stroke-width=\'2\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3e%3cpolyline points=\'6 9 12 15 18 9\'%3e%3c/polyline%3e%3c/svg%3e")', backgroundRepeat: 'no-repeat', backgroundPosition: 'right 0.25rem center', backgroundSize: '0.8em' }}
                  >
                    <option value="+44">UK (+44)</option>
                    <option value="+1">US (+1)</option>
                    <option value="+92">PK (+92)</option>
                    <option value="+91">IN (+91)</option>
                    <option value="+61">AU (+61)</option>
                    <option value="+49">DE (+49)</option>
                    <option value="+33">FR (+33)</option>
                    <option value="+81">JP (+81)</option>
                    <option value="+86">CN (+86)</option>
                    <option value="+971">AE (+971)</option>
                    <option value="+65">SG (+65)</option>
                    <option value="+852">HK (+852)</option>
                  </select>
                  <input 
                    type="text" 
                    value={contact.phoneNumber ? (contact.phoneNumber.match(/^(\+\d{1,4})\s+(.*)$/)?.[2] ?? contact.phoneNumber) : ""}
                    onChange={(e) => {
                      const num = e.target.value.replace(/\D/g, "");
                      const codeMatch = contact.phoneNumber ? contact.phoneNumber.match(/^(\+\d{1,4})\s+/) : null;
                      const code = codeMatch ? codeMatch[1] : "+44";
                      handleContactChange(index, 'phoneNumber', `${code} ${num}`);
                    }}
                    onBlur={() => setTouchedIndices(prev => ({ ...prev, [index]: true }))}
                    placeholder="1234567890" 
                    className="w-full pl-[90px] pr-2 py-2 bg-transparent text-sm focus:outline-none text-gray-700"
                  />
                </div>
                <input 
                  type="email" 
                  value={contact.email}
                  onChange={(e) => handleContactChange(index, 'email', e.target.value)}
                  placeholder="contact@company.com" 
                  className={`w-full bg-transparent px-2 py-2 text-sm focus:outline-none transition-colors ${
                    isEmpty 
                      ? "bg-white border border-gray-200 rounded-lg focus:ring-1 focus:ring-gray-200" 
                      : "border-b border-gray-200 focus:border-gray-400 text-gray-700"
                  }`}
                />
                <button 
                  type="button"
                  onClick={() => removeContact(index)}
                  className="w-9 h-9 flex items-center justify-center rounded-full bg-white border border-gray-200 text-gray-600 hover:text-red-600 hover:border-red-200 transition-colors shadow-sm"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              {phoneErr && (
                <div className="flex items-center gap-1 mt-1 px-1 text-[11px] text-red-500 font-semibold">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>{phoneErr}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
