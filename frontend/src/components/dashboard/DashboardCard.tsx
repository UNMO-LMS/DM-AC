import React from "react";

interface DashboardCardProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children?: React.ReactNode;
  isEmpty?: boolean;
  emptyState?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function DashboardCard({
  title,
  subtitle,
  action,
  children,
  isEmpty = false,
  emptyState,
  className = "",
  bodyClassName = "",
}: DashboardCardProps) {
  return (
    <div className={`bg-white rounded-2xl border-2 border-gray-200 shadow-sm p-5 sm:p-6 h-full flex flex-col ${className}`}>
      <div className="flex justify-between items-start gap-3 mb-4 shrink-0">
        <div>
          <h3 className="text-base font-semibold text-gray-900">{title}</h3>
          {subtitle && <p className="text-xs text-gray-400">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div
        className={`flex-1 min-h-0 flex flex-col ${isEmpty ? "items-center justify-center" : ""} ${bodyClassName}`}
      >
        {isEmpty ? emptyState : children}
      </div>
    </div>
  );
}
