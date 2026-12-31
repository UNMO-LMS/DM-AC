import React from "react";
import { motion } from "framer-motion";

type KpiVariant = "hours" | "leave" | "screentime" | "tasks";

export interface ProfileKpiItem {
  id: string;
  label: string;
  value: string;
  subtitle: string;
  variant: KpiVariant;
}

/** Exact solid/cutout watermark icons matching the Figma KPI cards */
const ClockWatermark: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
    <circle cx="44" cy="48" r="34" fill="#BCC6DF" />
    <path
      d="M44 26V48L57 59"
      stroke="#EEF2FC"
      strokeWidth="6.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const CalendarCheckWatermark: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
    <rect x="24" y="8" width="7" height="14" rx="3.5" fill="#CFE4D5" />
    <rect x="53" y="8" width="7" height="14" rx="3.5" fill="#CFE4D5" />
    <rect x="10" y="16" width="64" height="58" rx="9" fill="#CFE4D5" />
    <rect x="18" y="31" width="48" height="35" rx="4" fill="#FFFFFF" fillOpacity="0.65" />
    <path
      d="M32 49.5L40 57.5L54 41.5"
      stroke="#CFE4D5"
      strokeWidth="6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const MonitorWatermark: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 84 80" fill="none" className={className} aria-hidden="true">
    <rect x="6" y="18" width="72" height="46" rx="9" fill="#BEDDF1" />
    <rect x="34" y="62" width="16" height="12" fill="#BEDDF1" />
    <rect x="22" y="72" width="40" height="6" rx="3" fill="#BEDDF1" />
  </svg>
);

const CheckCircleWatermark: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 84 84" fill="none" className={className} aria-hidden="true">
    <circle cx="46" cy="48" r="32" stroke="#E0C3C3" strokeWidth="7" />
    <path
      d="M31 48.5L41.5 59L61 36.5"
      stroke="#E0C3C3"
      strokeWidth="7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const VARIANT_STYLES: Record<
  KpiVariant,
  {
    bg: string;
    border: string;
    labelColor: string;
    valueColor: string;
    subtitleColor: string;
    Watermark: React.FC<{ className?: string }>;
    watermarkPos: string;
  }
> = {
  hours: {
    bg: "bg-[#EEF2FC]",
    border: "border-[#E1E7F6]",
    labelColor: "text-[#2D4570]",
    valueColor: "text-[#0F2B5C]",
    subtitleColor: "text-[#3B598C]",
    Watermark: ClockWatermark,
    watermarkPos: "right-1 -bottom-3 h-[76px] w-[76px]",
  },
  leave: {
    bg: "bg-gradient-to-br from-white to-[#F2FAF5]",
    border: "border-[#E6F2EA]",
    labelColor: "text-[#475569]",
    valueColor: "text-[#15803D]",
    subtitleColor: "text-[#16A34A]",
    Watermark: CalendarCheckWatermark,
    watermarkPos: "-right-1 -bottom-2 h-[74px] w-[74px]",
  },
  screentime: {
    bg: "bg-gradient-to-br from-white to-[#F0F7FD]",
    border: "border-[#E2ECF7]",
    labelColor: "text-[#475569]",
    valueColor: "text-[#0F172A]",
    subtitleColor: "text-[#2E5288]",
    Watermark: MonitorWatermark,
    watermarkPos: "right-1 -bottom-1 h-[72px] w-[76px]",
  },
  tasks: {
    bg: "bg-[#FEF5F5]",
    border: "border-[#F6E0E0]",
    labelColor: "text-[#991B1B]",
    valueColor: "text-[#7F1D1D]",
    subtitleColor: "text-[#991B1B]/90",
    Watermark: CheckCircleWatermark,
    watermarkPos: "-right-1.5 -bottom-4 h-[84px] w-[84px]",
  },
};

export const ProfileKpiCards: React.FC<{ items: ProfileKpiItem[] }> = ({ items }) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {items.map((item, idx) => {
        const style = VARIANT_STYLES[item.variant];
        const Watermark = style.Watermark;
        return (
          <motion.div
            key={item.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: idx * 0.04, ease: [0.22, 1, 0.36, 1] }}
            whileHover={{ y: -2 }}
            className={`relative overflow-hidden rounded-[14px] border px-5 py-4 min-h-[106px] flex flex-col justify-between transition-shadow hover:shadow-[0_6px_18px_rgba(15,23,42,0.05)] ${style.bg} ${style.border}`}
          >
            <p className={`text-[12px] font-semibold leading-4 relative z-10 ${style.labelColor}`}>
              {item.label}
            </p>
            <div className="relative z-10 mt-2">
              <p
                className={`text-[22px] sm:text-[24px] font-bold tracking-[-0.02em] leading-tight ${style.valueColor}`}
              >
                {item.value}
              </p>
              <p className={`text-[12px] font-medium mt-0.5 ${style.subtitleColor}`}>
                {item.subtitle}
              </p>
            </div>
            <Watermark className={`pointer-events-none absolute ${style.watermarkPos}`} />
          </motion.div>
        );
      })}
    </div>
  );
};
