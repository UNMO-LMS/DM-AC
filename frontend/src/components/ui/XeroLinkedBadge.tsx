import React from "react";
import { Link2 } from "lucide-react";

type Props = {
  className?: string;
  /** Compact chip for tables; md for form headers */
  size?: "sm" | "md";
  /** Optional custom label */
  label?: string;
  title?: string;
};

/**
 * Small “liked”-style chip showing the record is linked to Xero.
 */
export const XeroLinkedBadge: React.FC<Props> = ({
  className = "",
  size = "sm",
  label = "Xero",
  title = "Linked to Xero",
}) => {
  const sizeCls =
    size === "md"
      ? "text-[12px] px-2.5 py-1 gap-1.5"
      : "text-[10px] px-1.5 py-0.5 gap-1";
  return (
    <span
      title={title}
      className={`inline-flex items-center rounded-full font-semibold border border-[#13B5EA]/40 bg-[#E8F8FC] text-[#0B6E8A] shadow-sm ${sizeCls} ${className}`}
    >
      <Link2 className={size === "md" ? "w-3.5 h-3.5" : "w-3 h-3"} strokeWidth={2.5} />
      {label}
    </span>
  );
};

/** Hero-safe linked pill: white text on solid teal (readable on dark FormHeroShell). */
export const xeroLinkedHeroPillClass =
  "flex items-center justify-center gap-2 text-[14px] font-semibold text-white px-4 py-2.5 bg-[#0B6E8A] border border-[#13B5EA]/60 backdrop-blur-md rounded-full shadow-lg cursor-default";
