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
      className={`w-full h-11 rounded-full bg-[#A00000] text-white font-medium text-sm transition-transform active:scale-[0.98] hover:bg-[#8C0000] disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2 ${className ?? ""}`}
    >
      {loading && <Loader2 size={16} className="animate-spin" />}
      {loading ? loadingText ?? "Please wait…" : children}
    </button>
  );
};
