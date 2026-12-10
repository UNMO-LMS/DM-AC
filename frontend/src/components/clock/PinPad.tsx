import React, { useState } from "react";

interface Props {
  onSubmit: (pin: string) => void;
  error?: string;
  maxLength?: number;
  disabled?: boolean;
}

export const PinPad: React.FC<Props> = ({ onSubmit, error, maxLength = 6, disabled = false }) => {
  const [pin, setPin] = useState("");

  const handleKey = (digit: string) => {
    if (disabled || pin.length >= maxLength) return;
    const next = pin + digit;
    setPin(next);
  };

  const handleClear = () => setPin("");
  const handleBack = () => setPin((prev) => prev.slice(0, -1));

  const handleAuthorize = () => {
    if (pin.length < 4) return;
    onSubmit(pin);
    setPin("");
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <input
        type="password"
        readOnly
        value={pin}
        className="w-full h-14 rounded-[16px] border border-slate-200 bg-slate-50/50 text-center text-2xl tracking-[0.5em] outline-none"
        placeholder="••••"
      />

      {error && <p className="text-red-600 text-sm font-medium">{error}</p>}

      <div className="grid grid-cols-3 gap-3 w-full max-w-xs">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((key) => (
          <button
            key={key}
            type="button"
            disabled={disabled}
            onClick={() => handleKey(key)}
            className="w-16 h-16 mx-auto rounded-full border border-gray-200 bg-white text-xl font-medium hover:bg-[#FFF7F7] hover:border-red-200 disabled:opacity-50"
          >
            {key}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          onClick={handleClear}
          className="w-16 h-16 mx-auto rounded-full border border-transparent text-gray-500 text-sm font-medium hover:text-[#A00000]"
        >
          Clear
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => handleKey("0")}
          className="w-16 h-16 mx-auto rounded-full border border-gray-200 bg-white text-xl font-medium hover:bg-[#FFF7F7] disabled:opacity-50"
        >
          0
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={handleBack}
          className="w-16 h-16 mx-auto rounded-full border border-transparent text-gray-500 text-sm font-medium hover:text-gray-800"
        >
          Del
        </button>
      </div>

      <button
        type="button"
        disabled={disabled || pin.length < 4}
        onClick={handleAuthorize}
        className="w-full h-14 rounded-[16px] bg-slate-800 text-white font-bold uppercase tracking-widest hover:bg-slate-900 disabled:opacity-40"
      >
        Authorize
      </button>
    </div>
  );
};
