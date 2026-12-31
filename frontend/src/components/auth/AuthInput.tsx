import React from "react";
import type { LucideIcon } from "lucide-react";

interface Props extends React.InputHTMLAttributes<HTMLInputElement> {
  icon?: LucideIcon;
  label: string;
  labelRight?: React.ReactNode;
  rightSlot?: React.ReactNode;
  containerClassName?: string;
}

export const AuthInput: React.FC<Props> = ({
  icon: Icon,
  label,
  labelRight,
  rightSlot,
  className,
  containerClassName,
  ...inputProps
}) => {
  return (
    <div className={containerClassName ?? ""}>
      <div className="flex justify-between items-center mb-1">
        <label className="text-[12px] font-semibold text-[#1E293B] leading-4">{label}</label>
        {labelRight}
      </div>
      <div className="flex items-center gap-2 border border-[#E2E8F0] rounded-[10px] px-3 h-[40px] bg-white overflow-hidden transition-all focus-within:border-[#990F0F] focus-within:ring-2 focus-within:ring-[#990F0F]/10">
        {Icon && <Icon size={16} strokeWidth={1.75} className="text-[#64748B] shrink-0" />}
        <input
          {...inputProps}
          className={`auth-input-field flex-1 min-w-0 outline-none text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] bg-transparent h-full ${className ?? ""}`}
        />
        {rightSlot && <div className="shrink-0 flex items-center">{rightSlot}</div>}
      </div>
    </div>
  );
};
