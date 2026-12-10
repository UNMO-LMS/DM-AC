import { AlertCircle, Loader2 } from "lucide-react";
import overlayIcon from "../../assets/Overlay.svg";

export type FormAutosaveInlineState = "saved" | "saving" | "pending" | "error";

type Props = {
  saveState: FormAutosaveInlineState;
  className?: string;
  /** Quotation header: cloud-save icon instead of checkmark. */
  quotationStyle?: boolean;
  /** Optional retry handler rendered as a clickable Retry Save button on error. */
  onRetry?: () => void;
};

/**
 * Compact one-line autosave status (no banner). Fits in page headers / subtitles.
 */
export function FormAutosaveInline({
  saveState,
  className = "",
  quotationStyle = false,
  onRetry,
}: Props) {
  const base =
    "inline-flex items-center gap-1 min-w-[13.5rem] text-[12px] font-normal leading-4 transition-opacity duration-150 q-autosave-inline";

  if (saveState === "error") {
    return (
      <span key="error" className={`${base} text-red-600 ${className}`} aria-live="polite">
        <AlertCircle className="h-3 w-3 shrink-0" aria-hidden />
        {onRetry ? (
          <>
            <span>Autosave failed —</span>
            <button
              type="button"
              onClick={onRetry}
              className="underline font-semibold text-red-700 hover:text-red-900 cursor-pointer"
            >
              Retry Save
            </button>
          </>
        ) : (
          <span>Autosave failed — use Retry Save</span>
        )}
      </span>
    );
  }

  if (saveState === "saving") {
    return (
      <span key="saving" className={`${base} text-[#64748b] ${className}`} aria-live="polite">
        <Loader2 className="h-3 w-3 shrink-0 animate-spin" aria-hidden />
        <span>Saving…</span>
      </span>
    );
  }

  if (saveState === "pending") {
    return (
      <span key="pending" className={`${base} text-amber-700 ${className}`} aria-live="polite">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden />
        <span>Unsaved changes</span>
      </span>
    );
  }

  return (
    <span key="saved" className={`${base} text-emerald-700 ${className}`} aria-live="polite">
      {quotationStyle ? (
        <span className="q-autosave-cloud-badge shrink-0" aria-hidden>
          <img src={overlayIcon} alt="" width={18} height={18} className="q-autosave-cloud-badge__img" />
        </span>
      ) : null}
      <span>All changes saved</span>
    </span>
  );
}
