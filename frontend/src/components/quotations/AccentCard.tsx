import type React from "react";

export function AccentCard({
  accentColor,
  title,
  icon,
  children,
}: {
  accentColor: string;
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl shadow-sm overflow-hidden" style={{ borderLeft: `6px solid ${accentColor}` }}>
      <div className="p-6">
        <div className="flex items-center gap-3 mb-4">
          <div
            className="w-10 h-10 rounded-full flex items-center justify-center"
            style={{ backgroundColor: `${accentColor}1F` }}
          >
            {icon}
          </div>
          <h3 className="text-[22px] font-bold text-gray-800">{title}</h3>
        </div>
        {children}
      </div>
    </div>
  );
}

