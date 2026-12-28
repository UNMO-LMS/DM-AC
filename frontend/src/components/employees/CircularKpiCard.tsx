import { useState, useEffect } from "react";

interface CircularKpiCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  color: string;
  percent: number; // 0 to 100
}

export function CircularKpiCard({
  label,
  value,
  subtitle,
  color,
  percent,
}: CircularKpiCardProps) {
  const radius = 54;
  const strokeWidth = 6;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.max(0, Math.min(100, percent)) / 100) * circumference;

  const [animatedOffset, setAnimatedOffset] = useState(circumference);

  useEffect(() => {
    // Small delay to ensure the animation triggers after mount
    const timer = setTimeout(() => setAnimatedOffset(offset), 50);
    return () => clearTimeout(timer);
  }, [offset]);

  return (
    <div className="flex flex-col items-center justify-between py-5 px-2 bg-white rounded-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.04)] border border-gray-200/90 h-full">
      <div className="text-[13px] font-semibold text-gray-800 text-center mb-3 min-h-[38px] flex items-center justify-center">{label}</div>
      <div className="relative flex items-center justify-center">
        <svg width="130" height="130" className="transform -rotate-90">
          <circle
            cx="65"
            cy="65"
            r={radius}
            stroke="#F3F4F6" // Tailwind gray-100
            strokeWidth={strokeWidth}
            fill="none"
          />
          <circle
            cx="65"
            cy="65"
            r={radius}
            stroke={color}
            strokeWidth={strokeWidth}
            fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={animatedOffset}
            strokeLinecap="round"
            className="transition-all duration-[1500ms] ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <div className="text-[15px] font-bold text-gray-900 leading-none">{value}</div>
          {subtitle && (
            <div className="text-[11px] text-gray-400 mt-1">{subtitle}</div>
          )}
        </div>
      </div>
    </div>
  );
}
