import type { ComponentType } from "react";
import { Inbox } from "lucide-react";

interface EmptyStateProps {
  icon?: ComponentType<{ size?: number; className?: string }>;
  message: string;
  subtext?: string;
  className?: string;
  compact?: boolean;
}

export function EmptyState({
  icon: Icon = Inbox,
  message,
  subtext,
  className = "",
  compact = false,
}: EmptyStateProps) {
  if (compact) {
    return (
      <div className={`flex flex-col items-center justify-center py-2.5 px-3 text-center my-1 bg-gray-50/60 rounded-xl border border-dashed border-gray-200 ${className}`}>
        <div className="w-7 h-7 rounded-full bg-gray-100/80 flex items-center justify-center mb-1">
          <Icon size={14} className="text-gray-400" />
        </div>
        {message ? <p className="text-xs font-semibold text-gray-600">{message}</p> : null}
        {subtext && <p className="text-[11px] text-gray-400 font-medium">{subtext}</p>}
      </div>
    );
  }

  return (
    <div className={`flex flex-col items-center justify-center py-6 text-center ${className}`}>
      <div className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center mb-2">
        <Icon size={18} className="text-gray-300" />
      </div>
      {message ? <p className="text-sm font-medium text-gray-500">{message}</p> : null}
      {subtext && <p className="text-xs text-gray-400 mt-0.5">{subtext}</p>}
    </div>
  );
}
