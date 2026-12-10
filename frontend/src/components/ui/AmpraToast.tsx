import React from "react";
import { Check, Loader2, X } from "lucide-react";

export type AmpraToastVariant = "success" | "error" | "info" | "loading" | "default";

export type AmpraToastProps = {
  visible: boolean;
  message: string;
  subtitle?: string;
  variant?: AmpraToastVariant;
  /** Login-style success with check badge (Figma). Most app toasts omit this. */
  showIcon?: boolean;
  onDismiss?: () => void;
};

const shellBase =
  "relative flex items-center justify-between gap-3 min-w-[200px] max-w-[min(420px,calc(100vw-2rem))] p-[17px] rounded-[16px] border border-[rgba(185,28,28,0.4)] bg-[#a11111] shadow-[0_20px_25px_-5px_rgba(0,0,0,0.1),0_8px_10px_-6px_rgba(0,0,0,0.1)]";

export const AmpraToast: React.FC<AmpraToastProps> = ({
  visible,
  message,
  subtitle,
  variant = "default",
  showIcon = false,
  onDismiss,
}) => {
  const showCheck = showIcon && variant === "success";
  const showSpinner = variant === "loading";

  return (
    <div
      className={`ampra-toast-shell pointer-events-auto ${visible ? "" : "ampra-toast-shell--exit"}`}
      role="status"
      aria-live="polite"
    >
      <div className="ampra-toast-iris" aria-hidden />
      <div className={`${shellBase} ampra-toast-panel`}>
        <div className="ampra-toast-content flex items-center gap-3 min-w-0 flex-1">
          {showSpinner ? (
            <span
              className="flex shrink-0 items-center justify-center size-9 rounded-full border border-white/20 bg-white/15"
              aria-hidden
            >
              <Loader2 className="size-5 text-white animate-spin" />
            </span>
          ) : showCheck ? (
            <span
              className="flex shrink-0 items-center justify-center size-9 rounded-full border border-white/20 bg-white/15 p-px"
              aria-hidden
            >
              <Check className="size-5 text-white" strokeWidth={2.5} />
            </span>
          ) : null}
          <div className="min-w-0 flex flex-col gap-0.5">
            <p className="text-[14px] font-semibold text-white leading-[19px] tracking-[0.35px] [word-break:break-word]">
              {message}
            </p>
            {subtitle ? (
              <p className="text-[12px] font-normal text-white/80 leading-4 [word-break:break-word]">
                {subtitle}
              </p>
            ) : null}
          </div>
        </div>
        {onDismiss && variant !== "loading" ? (
          <button
            type="button"
            onClick={onDismiss}
            className="ampra-toast-content shrink-0 p-1 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Dismiss"
          >
            <X className="size-4" />
          </button>
        ) : null}
      </div>
    </div>
  );
};
