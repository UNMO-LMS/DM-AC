import type React from "react";
import { Loader2, Plus } from "lucide-react";
import "./shiny-button.css";

interface ShinyButtonProps {
  children: React.ReactNode;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  className?: string;
  type?: "button" | "submit" | "reset";
  form?: string;
  disabled?: boolean;
  loading?: boolean;
}

export function ShinyButton({
  children,
  onClick,
  className = "",
  type = "button",
  form,
  disabled = false,
  loading = false,
}: ShinyButtonProps) {
  return (
    <button
      type={type}
      form={form}
      disabled={disabled || loading}
      aria-busy={loading}
      className={`shiny-cta ${className}`}
      onClick={onClick}
    >
      <span className="shiny-cta__content">
        {loading ? (
          <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
        ) : (
          <Plus aria-hidden="true" className="shiny-cta__plus" strokeWidth={3} />
        )}
        {children}
      </span>
    </button>
  );
}