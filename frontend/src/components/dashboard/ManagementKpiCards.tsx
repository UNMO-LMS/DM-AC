import React, { useId } from "react";
import { useAnimatedNumber } from "../../hooks/useAnimatedNumber";
import "../../styles/management-animations.css";
import { PeakSparkline } from "./PeakSparkline";

export interface ManagementKpiCardItem {
  /** Filter key synced with the list status filter (e.g. "all", "draft", "submitted"). */
  id: string;
  /** Top-left card label (e.g. "All Quotations", "Draft"). */
  label: string;
  /** Primary metric count displayed below the label. */
  count: number | string;
  /** Top-right secondary metric (e.g. "£3,268.9k"). */
  amount?: string;
  /** Percentage delta shown below the amount (e.g. -89, "-89%", "0%", 14). */
  changePercent?: number | string | null;
  /** Numeric series (or { value }[] from dashboard hooks) rendered as the bottom sparkline. */
  sparklineData: Array<number | { value: number }>;
  /** Accent hex color for inactive count/sparkline and active card fill. */
  accentColor: string;
  /** Optional icon shown beside the label. */
  iconSrc?: string;
  /** Peak Chart style line and text animation. */
  peak?: boolean;
  /** Optional custom active background (solid hex or CSS linear-gradient). */
  activeBackground?: string;
}

interface ManagementKpiCardsProps {
  cards: ManagementKpiCardItem[];
  activeId: string;
  onSelect: (id: string) => void;
  className?: string;
}

function buildSparklinePaths(
  rawData: Array<number | { value: number }>,
  width: number,
  height: number,
  topPad = 6,
  bottomPad = 4
): { linePath: string; areaPath: string } {
  const numeric = Array.isArray(rawData)
    ? rawData.map((d) => (typeof d === "number" ? d : Number(d?.value ?? 0)))
    : [];
  const safe = numeric.length >= 2 ? numeric : [0, 0, 0, 0];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const range = max - min;
  const usableHeight = Math.max(4, height - topPad - bottomPad);

  const coords = safe.map((val, idx) => {
    const x = safe.length === 1 ? 0 : (idx / (safe.length - 1)) * width;
    const normalized = range === 0 ? 0.15 : (val - min) / range;
    const y = topPad + (1 - normalized) * usableHeight;
    return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
  });

  const linePath = coords
    .map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x},${pt.y}`)
    .join(" ");

  const first = coords[0];
  const last = coords[coords.length - 1];
  const areaPath = `${linePath} L${last.x},${height} L${first.x},${height} Z`;

  return { linePath, areaPath };
}

const SparklineCard: React.FC<{
  card: ManagementKpiCardItem;
  index: number;
  isActive: boolean;
  onSelect: () => void;
}> = ({ card, index, isActive, onSelect }) => {
  const uid = useId().replace(/:/g, "");
  const gradId = `kpi-spark-${uid}`;
  const svgW = 240;
  const svgH = 44;
  const { linePath, areaPath } = buildSparklinePaths(card.sparklineData, svgW, svgH);

  const isNumericCount = typeof card.count === "number";
  const animatedCount = useAnimatedNumber(isNumericCount ? Number(card.count) : 0, card.peak ? 1700 : 1000);
  const displayCount = isNumericCount ? animatedCount.toLocaleString("en-GB") : card.count;

  const rawPct = card.changePercent;
  const numericPct =
    rawPct == null || rawPct === ""
      ? null
      : typeof rawPct === "number"
        ? rawPct
        : Number(String(rawPct).replace(/[^0-9.-]/g, ""));
  const pctLabel =
    rawPct == null || rawPct === ""
      ? null
      : typeof rawPct === "string"
        ? rawPct.includes("%")
          ? rawPct
          : `${rawPct}%`
        : Number.isNaN(rawPct)
          ? null
          : `${rawPct > 0 ? "+" : ""}${rawPct}%`;

  const inactivePctClass =
    numericPct == null || Number.isNaN(numericPct)
      ? "text-gray-400"
      : numericPct < 0
        ? "text-[#C81E1E]"
        : "text-[#15803D]";

  const staggerMs = index * 90;

  const activeStyle: React.CSSProperties = {
    animationDelay: `${staggerMs}ms`,
    ...(isActive
      ? {
          background: card.activeBackground || card.accentColor,
          borderColor: "transparent",
        }
      : {}),
  };

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={isActive}
      style={activeStyle}
      className={`mgmt-card-enter group relative flex flex-col justify-between text-left rounded-[12px] overflow-hidden border transition-all duration-300 ease-out cursor-pointer min-h-[124px] hover:-translate-y-0.5 active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[#9E0000] ${
        isActive
          ? "shadow-[0_8px_22px_rgba(16,24,40,0.16)]"
          : "bg-white border-gray-200/90 shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:border-gray-300 hover:shadow-[0_6px_16px_rgba(16,24,40,0.08)]"
      }`}
    >
      {card.iconSrc && (
        <span
          aria-hidden
          className="kpi-watermark-blur pointer-events-none absolute -right-4 -bottom-5 w-28 h-28 blur-[3px] transition-transform duration-500 ease-out group-hover:scale-110 group-hover:rotate-6 motion-reduce:transition-none"
        >
        <span
          className="kpi-watermark block w-full h-full"
          style={{
            backgroundColor: isActive ? "#FFFFFF" : card.accentColor,
            opacity: isActive ? 0.22 : 0.13,
            WebkitMask: `url("${card.iconSrc}") center / contain no-repeat`,
            mask: `url("${card.iconSrc}") center / contain no-repeat`,
          }}
        />
        </span>
      )}

      {/* Top metric row */}
      <div className={`px-4 pt-3.5 pb-1 flex items-start justify-between gap-2 z-10 w-full ${card.peak ? "peak-text" : ""}`}>
        <div className="min-w-0">
          <div
            className={`text-[12px] font-medium leading-tight ${card.iconSrc ? "whitespace-nowrap" : "truncate"} transition-colors duration-200 ${
              isActive ? "text-white/90" : "text-gray-500"
            }`}
          >
            {card.iconSrc && (
              <span
                aria-hidden
                className="kpi-title-icon inline-block w-[clamp(20px,1.8vw,26px)] aspect-square shrink-0 mr-2 align-middle transition-transform duration-300 ease-out group-hover:scale-110 motion-reduce:transition-none"
                style={{
                  backgroundColor: isActive ? "#FFFFFF" : card.accentColor,
                  WebkitMask: `url("${card.iconSrc}") center / contain no-repeat`,
                  mask: `url("${card.iconSrc}") center / contain no-repeat`,
                }}
              />
            )}
            {card.label}
          </div>
          <div
            className="text-[26px] font-bold leading-[1.15] tracking-tight mt-1 tabular-nums transition-colors duration-200"
            style={{ color: isActive ? "#FFFFFF" : card.accentColor }}
          >
            {displayCount}
          </div>
        </div>

        {(card.amount != null || pctLabel != null) && (
          <div className="text-right shrink-0">
            {card.amount != null && (
              <div
                className={`text-[12.5px] font-bold leading-tight tabular-nums transition-colors duration-200 ${
                  isActive ? "text-white" : "text-gray-900"
                }`}
              >
                {card.amount}
              </div>
            )}
            {pctLabel != null && (
              <div
                className={`text-[11px] font-medium leading-tight mt-0.5 tabular-nums transition-colors duration-200 ${
                  isActive ? "text-white/80" : inactivePctClass
                }`}
              >
                {pctLabel}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom full-bleed area sparkline with left-to-right draw animation */}
      {card.peak ? (
        <PeakSparkline data={card.sparklineData} color={isActive ? "#FFFFFF" : card.accentColor} delay={staggerMs} />
      ) : (
      <div className="w-full h-[44px] mt-auto pointer-events-none select-none">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          preserveAspectRatio="none"
          className="w-full h-full block transition-transform duration-300 ease-out group-hover:scale-y-[1.06] origin-bottom"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              {isActive ? (
                <>
                  <stop offset="0%" stopColor="#000000" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#000000" stopOpacity="0.02" />
                </>
              ) : (
                <>
                  <stop offset="0%" stopColor={card.accentColor} stopOpacity="0.24" />
                  <stop offset="100%" stopColor={card.accentColor} stopOpacity="0.01" />
                </>
              )}
            </linearGradient>
          </defs>
          <path
            d={areaPath}
            fill={`url(#${gradId})`}
            className="mgmt-spark-area"
            style={{ animationDelay: `${staggerMs + 140}ms` }}
          />
          <path
            d={linePath}
            pathLength={1}
            fill="none"
            stroke={isActive ? "rgba(255,255,255,0.88)" : card.accentColor}
            strokeWidth="1.65"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            className="mgmt-spark-line"
            style={{ animationDelay: `${staggerMs + 80}ms` }}
          />
        </svg>
      </div>
      )}
    </button>
  );
};

export const ManagementKpiCards: React.FC<ManagementKpiCardsProps> = ({
  cards,
  activeId,
  onSelect,
  className = "",
}) => {
  return (
    <div
      className={`grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5 w-full min-w-0 ${className}`}
    >
      {cards.map((card, idx) => (
        <SparklineCard
          key={card.id}
          card={card}
          index={idx}
          isActive={activeId === card.id}
          onSelect={() => onSelect(card.id)}
        />
      ))}
    </div>
  );
};
