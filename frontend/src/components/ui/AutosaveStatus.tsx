import React from "react";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import type { AutosaveState } from "../../hooks/useDebouncedAutosave";

type Props = {
  state: AutosaveState;
  errorMessage?: string | null;
  onRetry?: () => void;
  className?: string;
};

export const AutosaveStatus: React.FC<Props> = ({ state, errorMessage, onRetry, className = "" }) => {
  if (state === "idle") return null;

  if (state === "pending" || state === "saving") {
    return (
      <span
        className={`inline-flex items-center gap-1 text-[11px] font-medium text-[#6b6b70] ${className}`}
        aria-live="polite"
      >
        <Loader2 className="w-3 h-3 animate-spin shrink-0" />
        Saving…
      </span>
    );
  }

  if (state === "saved") {
    return (
      <span
        className={`inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 ${className}`}
        aria-live="polite"
      >
        <Check className="w-3 h-3 shrink-0" />
        Saved
      </span>
    );
  }

  if (state === "error") {
    return (
      <button
        type="button"
        onClick={onRetry}
        className={`inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:underline ${className}`}
      >
        <AlertCircle className="w-3 h-3 shrink-0" />
        {errorMessage ? `Failed to save — retry` : "Failed to save — retry"}
      </button>
    );
  }

  return null;
};
