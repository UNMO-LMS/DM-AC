import React, { useState, useEffect } from "react";
import { FormFieldLabel } from "./FormFieldLabel";
import { AlertCircle } from "lucide-react";

interface PhoneInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange"> {
  label?: string;
  required?: boolean;
  error?: string;
  help?: string;
  compact?: boolean;
  value: string;
  onChange: (value: string) => void;
  dataTutorial?: string;
}

const COUNTRY_CODES = [
  { code: "+1", label: "US (+1)" },
  { code: "+44", label: "UK (+44)" },
  { code: "+92", label: "PK (+92)" },
  { code: "+91", label: "IN (+91)" },
  { code: "+61", label: "AU (+61)" },
  { code: "+49", label: "DE (+49)" },
  { code: "+33", label: "FR (+33)" },
  { code: "+81", label: "JP (+81)" },
  { code: "+86", label: "CN (+86)" },
  { code: "+971", label: "AE (+971)" },
  { code: "+65", label: "SG (+65)" },
  { code: "+852", label: "HK (+852)" },
];

export const PHONE_NUMBER_REGEX = /^\+(\d{1,4})\s+(\d{7,15})$/;

export const isValidPhoneNumber = (value: string): boolean => {
  const trimmed = (value || "").trim();
  if (!trimmed) return true;
  if (!/^\+?[\d\s\-()]+$/.test(trimmed)) return false;
  const match = trimmed.match(/^(\+\d{1,4})\s+(.*)$/);
  const digits = match ? match[2].replace(/\D/g, "") : trimmed.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
};

export const PhoneInput: React.FC<PhoneInputProps> = ({
  label,
  required,
  error: externalError,
  help,
  value,
  onChange,
  className = "",
  compact,
  id,
  name,
  onBlur,
  placeholder = "1234567890",
  disabled,
  ...props
}) => {
  const [countryCode, setCountryCode] = useState("+1");
  const [number, setNumber] = useState("");
  const [isSelectOpen, setIsSelectOpen] = useState(false);
  const [touched, setTouched] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const inputId = id ?? name ?? "phone";

  useEffect(() => {
    if (value) {
      const match = value.match(/^(\+\d{1,4})\s+(.*)$/);
      if (match) {
        setCountryCode(match[1]);
        setNumber(match[2]);
      } else {
        setNumber(value);
      }
    } else {
      setNumber("");
    }
  }, [value]);

  const validatePhone = (numStr: string, isBlurEvent: boolean) => {
    const raw = (numStr || "").trim();
    if (raw && /\D/.test(raw)) {
      return "Invalid phone number. Only numeric digits are allowed.";
    }
    const digits = raw.replace(/\D/g, "");
    if (!digits) {
      if (required && (isBlurEvent || touched)) return "Phone number is required.";
      return null;
    }
    if (digits.length < 7) {
      return `Invalid phone number. Entered only ${digits.length} digit${digits.length === 1 ? "" : "s"} (minimum 7 digits required).`;
    }
    if (digits.length > 15) {
      return `Invalid phone number. Entered ${digits.length} digits (maximum 15 digits allowed).`;
    }
    return null;
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setTouched(true);
    const err = validatePhone(number, true);
    setLocalError(err);
    if (onBlur) {
      onBlur(e);
    }
  };

  const handleCodeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newCode = e.target.value;
    setCountryCode(newCode);
    if (number) {
      onChange(`${newCode} ${number}`);
    } else {
      onChange("");
    }
    if (touched) {
      setLocalError(validatePhone(number, false));
    }
  };

  const handleNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newNumber = e.target.value.replace(/\D/g, "");
    setNumber(newNumber);
    if (newNumber) {
      onChange(`${countryCode} ${newNumber}`);
    } else {
      onChange("");
    }
    if (touched) {
      setLocalError(validatePhone(newNumber, false));
    }
  };

  const activeError = externalError || (touched ? localError : null);

  return (
    <div className={`flex flex-col ${compact ? "gap-1" : "gap-1.5"} ${className}`}>
      {label && <FormFieldLabel label={label} required={required} htmlFor={inputId} help={help} />}
      <div
        className={`flex w-full rounded-lg border-2 transition-shadow focus-within:ring-4 bg-white overflow-hidden relative ${
          activeError
            ? "border-red-400 focus-within:border-red-500 focus-within:ring-red-500/20"
            : "border-gray-300 focus-within:border-[#A00000] focus-within:ring-[#A00000]/20"
        }`}
      >
        <div className="relative flex items-stretch">
          <select
            value={countryCode}
            disabled={disabled}
            onChange={(e) => {
              handleCodeChange(e);
              setIsSelectOpen(false);
            }}
            onClick={() => !disabled && setIsSelectOpen(!isSelectOpen)}
            onBlur={() => setIsSelectOpen(false)}
            className="peer w-[105px] pl-3 pr-7 bg-transparent hover:bg-red-50 border-r border-gray-300 text-sm focus:outline-none transition-all appearance-none cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            {COUNTRY_CODES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
          <div
            className={`absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-gray-800 transition-transform duration-200 ${
              isSelectOpen ? "rotate-180" : ""
            }`}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-4 h-4"
            >
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
          </div>
        </div>
        <input
          id={inputId}
          name={name}
          inputMode="numeric"
          maxLength={15}
          aria-invalid={!!activeError}
          value={number}
          placeholder={placeholder}
          disabled={disabled}
          onChange={handleNumberChange}
          onBlur={handleBlur}
          className="flex-1 min-w-0 px-3 py-2.5 bg-transparent text-sm focus:outline-none disabled:cursor-not-allowed"
          {...props}
        />
        {activeError && (
          <div className="flex items-center pr-3 pointer-events-none text-red-500 shrink-0">
            <AlertCircle className="w-4 h-4" />
          </div>
        )}
      </div>
      {activeError && (
        <div className="flex items-center gap-1.5 mt-0.5 text-[12px] text-red-500 font-semibold animate-fade-in">
          <span>{activeError}</span>
        </div>
      )}
    </div>
  );
};
