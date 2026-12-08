import React from "react";
import type { LucideIcon } from "lucide-react";

interface Props extends React.InputHTMLAttributes<HTMLInputElement> {
  icon: LucideIcon;
  label: string;
  rightSlot?: React.ReactNode;
  containerClassName?: string;
}

export const AuthInput: React.FC<Props> = ({ icon: Icon, label, rightSlot, className, containerClassName, ...inputProps }) => {
  return (
    <div className={containerClassName ?? "mb-4"}>
      <div className="flex justify-between items-baseline mb-1.5">
        <label className="text-sm font-medium text-gray-700">{label}</label>
      </div>
      <div className="flex items-center gap-2 border border-gray-300 rounded-full px-4 h-11 transition-all focus-within:border-[#A00000] focus-within:ring-4 focus-within:ring-[#A00000]/10">
        <Icon size={16} className="text-gray-400 shrink-0" />
        <input
          {...inputProps}
          className={`flex-1 outline-none text-sm bg-transparent h-full ${className ?? ""}`}
        />
        {rightSlot && <div className="shrink-0 flex items-center">{rightSlot}</div>}
      </div>
    </div>
  );
};
