import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Delete, Loader2, RotateCcw, ShieldCheck } from "lucide-react";
import type { ClockMode } from "../../types/clock.types";

interface Props {
  onSubmit: (pin: string) => void;
  error?: string;
  maxLength?: number;
  disabled?: boolean;
  mode?: ClockMode;
  loading?: boolean;
}

const KEY_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
];

const MODE_ACCENT: Record<ClockMode, { dot: string; ring: string; btn: string; label: string }> = {
  in: {
    dot: "bg-[#9E0000]",
    ring: "ring-[#9E0000]/15 border-[#9E0000]/50",
    btn: "bg-[#9E0000] hover:bg-[#820000]",
    label: "Authorize Clock-In",
  },
  out: {
    dot: "bg-[#9E0000]",
    ring: "ring-[#9E0000]/15 border-[#9E0000]/50",
    btn: "bg-[#9E0000] hover:bg-[#820000]",
    label: "Authorize Clock-Out",
  },
  machine_check: {
    dot: "bg-[#111827]",
    ring: "ring-gray-300/60 border-gray-400",
    btn: "bg-[#111827] hover:bg-gray-800",
    label: "Record Machine Check",
  },
};

export const PinPad: React.FC<Props> = ({
  onSubmit,
  error,
  maxLength = 4,
  disabled = false,
  mode = "in",
  loading = false,
}) => {
  const [pin, setPin] = useState("");
  const accent = MODE_ACCENT[mode];

  const handleKey = useCallback(
    (digit: string) => {
      if (disabled) return;
      setPin((prev) => (prev.length >= maxLength ? prev : prev + digit));
    },
    [disabled, maxLength]
  );

  const handleClear = useCallback(() => {
    if (disabled) return;
    setPin("");
  }, [disabled]);

  const handleBack = useCallback(() => {
    if (disabled) return;
    setPin((prev) => prev.slice(0, -1));
  }, [disabled]);

  const handleAuthorize = useCallback(() => {
    if (disabled || pin.length < 4) return;
    onSubmit(pin);
    setPin("");
  }, [disabled, onSubmit, pin]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (disabled) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleKey(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleBack();
      } else if (e.key === "Escape") {
        e.preventDefault();
        handleClear();
      } else if (e.key === "Enter" && pin.length >= 4) {
        e.preventDefault();
        handleAuthorize();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [disabled, handleAuthorize, handleBack, handleClear, handleKey, pin.length]);

  const dots = Array.from({ length: maxLength }, (_, idx) => idx < pin.length);

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      {/* PIN Dot Display */}
      <motion.div
        key={error ? `err-${error}` : "ok"}
        animate={error ? { x: [0, -7, 7, -5, 5, -2, 2, 0] } : { x: 0 }}
        transition={{ duration: 0.32 }}
        className={`w-full h-14 rounded-lg border bg-gray-50 flex items-center justify-center gap-5 transition-all ${
          error
            ? "border-red-300 bg-red-50/50 ring-2 ring-red-100"
            : pin.length > 0
              ? `${accent.ring} ring-2 bg-white`
              : "border-gray-200"
        }`}
        aria-label={`PIN entry: ${pin.length} of ${maxLength} digits entered`}
      >
        {dots.map((filled, idx) => (
          <div
            key={idx}
            className="w-4 h-4 rounded-full border border-gray-300 flex items-center justify-center bg-white"
          >
            <AnimatePresence>
              {filled && (
                <motion.span
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 520, damping: 24 }}
                  className={`w-2.5 h-2.5 rounded-full ${accent.dot}`}
                />
              )}
            </AnimatePresence>
          </div>
        ))}
      </motion.div>

      <AnimatePresence mode="wait">
        {error ? (
          <motion.p
            key="pin-err"
            initial={{ opacity: 0, y: -3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            className="text-[#C81E1E] text-xs font-medium bg-red-50 border border-red-200 px-3 py-2 rounded-lg text-center w-full"
          >
            {error}
          </motion.p>
        ) : (
          <motion.p
            key="pin-hint"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="text-xs text-gray-500 text-center"
          >
            Enter your {maxLength}-digit PIN using the keypad or keyboard
          </motion.p>
        )}
      </AnimatePresence>

      {/* Numeric Keypad */}
      <div className="grid grid-cols-3 gap-2.5 w-full max-w-[296px]">
        {KEY_ROWS.flat().map((key) => (
          <motion.button
            key={key}
            type="button"
            disabled={disabled}
            whileTap={{ scale: 0.95 }}
            onClick={() => handleKey(key)}
            className="h-14 rounded-lg border border-gray-200 bg-white text-xl font-semibold text-[#111827] shadow-[0_1px_2px_rgba(16,24,40,0.03)] hover:bg-gray-50 hover:border-[#9E0000]/35 active:bg-[#9E0000]/[0.05] disabled:opacity-45 disabled:cursor-not-allowed transition-colors select-none cursor-pointer"
          >
            {key}
          </motion.button>
        ))}

        <motion.button
          type="button"
          disabled={disabled || pin.length === 0}
          whileTap={{ scale: 0.95 }}
          onClick={handleClear}
          className="h-14 rounded-lg border border-gray-200 bg-gray-50 text-gray-600 text-[11px] font-semibold uppercase tracking-wide hover:bg-red-50 hover:text-[#9E0000] hover:border-red-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex flex-col items-center justify-center gap-0.5 select-none cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Clear</span>
        </motion.button>

        <motion.button
          type="button"
          disabled={disabled}
          whileTap={{ scale: 0.95 }}
          onClick={() => handleKey("0")}
          className="h-14 rounded-lg border border-gray-200 bg-white text-xl font-semibold text-[#111827] shadow-[0_1px_2px_rgba(16,24,40,0.03)] hover:bg-gray-50 hover:border-[#9E0000]/35 active:bg-[#9E0000]/[0.05] disabled:opacity-45 disabled:cursor-not-allowed transition-colors select-none cursor-pointer"
        >
          0
        </motion.button>

        <motion.button
          type="button"
          disabled={disabled || pin.length === 0}
          whileTap={{ scale: 0.95 }}
          onClick={handleBack}
          aria-label="Delete last digit"
          className="h-14 rounded-lg border border-gray-200 bg-gray-50 text-gray-600 text-[11px] font-semibold uppercase tracking-wide hover:bg-gray-100 hover:text-[#111827] disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex flex-col items-center justify-center gap-0.5 select-none cursor-pointer"
        >
          <Delete className="w-3.5 h-3.5" />
          <span>Del</span>
        </motion.button>
      </div>

      {/* Authorize CTA */}
      <motion.button
        type="button"
        disabled={disabled || pin.length < 4}
        whileTap={disabled || pin.length < 4 ? undefined : { scale: 0.985 }}
        onClick={handleAuthorize}
        className={`w-full h-11 rounded-lg text-white font-semibold text-[13px] tracking-wide shadow-[0_1px_2px_rgba(16,24,40,0.08)] transition-colors flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer ${accent.btn}`}
      >
        {loading || disabled ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Verifying PIN…</span>
          </>
        ) : (
          <>
            <ShieldCheck className="w-4 h-4" />
            <span>{accent.label}</span>
          </>
        )}
      </motion.button>
    </div>
  );
};
