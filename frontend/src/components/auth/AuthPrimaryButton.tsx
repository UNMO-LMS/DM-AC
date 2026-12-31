import React from "react";
import { Loader2 } from "lucide-react";

interface Props extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingText?: string;
}

export const AuthPrimaryButton: React.FC<Props> = ({
  loading,
  loadingText,
  children,
  disabled,
  className,
  ...rest
}) => {
  return (
    <button
      {...rest}
      disabled={loading || disabled}
      className={`w-full h-[44px] rounded-full bg-[#990F0F] text-white font-semibold text-[13.5px] transition-all active:scale-[0.99] hover:bg-[#7D0C0C] disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-[0_2px_8px_rgba(153,15,15,0.2)] ${className ?? ""}`}
    >
      {loading && <Loader2 size={16} className="animate-spin" />}
      {loading ? loadingText ?? "Please wait…" : children}
    </button>
  );
};
