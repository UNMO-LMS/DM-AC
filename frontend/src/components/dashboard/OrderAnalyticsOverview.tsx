import React, { useId, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useAnimatedNumber } from "../../hooks/useAnimatedNumber";
import "../../styles/management-animations.css";

export interface StackedKpiItem {
  id: string;
  label: string;
  count: number | string;
  amount: string;
  changePercent?: string | number | null;
  icon: React.ReactNode;
  accentColor: string;
  activeBg?: string;
}

export interface FunnelStageItem {
  id: string;
  label: string;
  count: number;
  color: string;
}

export interface MonthlyTrendPoint {
  month: string;
  count: number;
}

interface OrderAnalyticsOverviewProps {
  /** Two stacked clickable KPI cards on the left (e.g. All Orders + Pending). */
  leftCards: [StackedKpiItem, StackedKpiItem];
  /** Currently active filter id (synced with table status filter). */
  activeFilter: string;
  /** Called when a left KPI card or funnel bar is clicked. */
  onSelectFilter: (id: string) => void;

  /** Middle card: Fulfillment Funnel. */
  funnelTitle?: string;
  funnelTotalCount: number;
  funnelTotalValueLabel?: string;
  funnelTotalValue: string;
  funnelStages: FunnelStageItem[];

  /** Right card: Monthly trend area chart. */
  trendTitle: string;
  trendSubtitle: string;
  trendPoints: MonthlyTrendPoint[];
}

type TrendWindow = "all" | "6m" | "3m";

const StackedKpiButton: React.FC<{
  card: StackedKpiItem;
  index: number;
  isActive: boolean;
  onClick: () => void;
}> = ({ card, index, isActive, onClick }) => {
  const isNumeric = typeof card.count === "number";
  const animatedCount = useAnimatedNumber(isNumeric ? Number(card.count) : 0, 1000);
  const displayCount = isNumeric ? animatedCount.toLocaleString("en-GB") : card.count;

  const pctStr =
    card.changePercent == null || card.changePercent === ""
      ? null
      : typeof card.changePercent === "string"
        ? card.changePercent.includes("%")
          ? card.changePercent
          : `${card.changePercent}%`
        : `${card.changePercent > 0 ? "+" : ""}${card.changePercent}%`;

  const pctNum = pctStr != null ? Number(pctStr.replace(/[^0-9.-]/g, "")) : null;
  const inactivePctClass =
    pctNum != null && pctNum < 0 ? "text-[#C81E1E]" : "text-[#15803D]";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={isActive}
      style={{
        animationDelay: `${index * 110}ms`,
        ...(isActive
          ? {
              background: card.activeBg || card.accentColor,
              borderColor: "transparent",
            }
          : {}),
      }}
      className={`mgmt-card-enter group flex-1 min-h-[88px] px-4 py-3.5 rounded-[12px] border flex items-center justify-between gap-3 text-left transition-all duration-300 ease-out cursor-pointer hover:-translate-y-0.5 active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[#9E0000] ${
        isActive
          ? "shadow-[0_8px_20px_rgba(16,24,40,0.16)]"
          : "bg-white border-gray-200/90 shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:border-gray-300 hover:shadow-[0_6px_14px_rgba(16,24,40,0.07)]"
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="w-11 h-11 rounded-[8px] shrink-0 flex items-center justify-center transition-transform duration-300 group-hover:scale-105"
          style={
            isActive
              ? { background: "#FFFFFF", color: card.accentColor }
              : { background: card.accentColor, color: "#FFFFFF" }
          }
        >
          {card.icon}
        </div>
        <div className="min-w-0">
          <div
            className={`text-[12px] font-medium leading-tight truncate transition-colors duration-200 ${
              isActive ? "text-white/90" : "text-gray-500"
            }`}
          >
            {card.label}
          </div>
          <div
            className={`text-[22px] font-bold leading-tight mt-0.5 tabular-nums transition-colors duration-200 ${
              isActive ? "text-white" : "text-[#111827]"
            }`}
          >
            {displayCount}
          </div>
        </div>
      </div>

      <div className="text-right shrink-0">
        {pctStr && (
          <div
            className={`text-[11.5px] font-semibold leading-tight tabular-nums transition-colors duration-200 ${
              isActive ? "text-white/90" : inactivePctClass
            }`}
          >
            {pctStr}
          </div>
        )}
        <div
          className={`text-[12px] font-medium leading-tight mt-0.5 tabular-nums transition-colors duration-200 ${
            isActive ? "text-white/85" : "text-gray-500"
          }`}
        >
          {card.amount}
        </div>
      </div>
    </button>
  );
};

export const OrderAnalyticsOverview: React.FC<OrderAnalyticsOverviewProps> = ({
  leftCards,
  activeFilter,
  onSelectFilter,
  funnelTitle = "Fulfillment Funnel",
  funnelTotalCount,
  funnelTotalValueLabel = "Total Value",
  funnelTotalValue,
  funnelStages,
  trendTitle,
  trendSubtitle,
  trendPoints,
}) => {
  const uid = useId().replace(/:/g, "");
  const gradId = `order-trend-grad-${uid}`;
  const [trendWindow, setTrendWindow] = useState<TrendWindow>("all");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [hoveredStageId, setHoveredStageId] = useState<string | null>(null);

  const animatedFunnelTotal = useAnimatedNumber(funnelTotalCount, 1000);

  const visibleTrend = useMemo(() => {
    if (!trendPoints.length) return [];
    if (trendWindow === "3m") return trendPoints.slice(-3);
    if (trendWindow === "6m") return trendPoints.slice(-6);
    return trendPoints;
  }, [trendPoints, trendWindow]);

  const maxFunnelCount = useMemo(
    () => Math.max(1, ...funnelStages.map((s) => s.count)),
    [funnelStages]
  );

  // Build SVG coordinates for the monochrome area chart
  const svgW = 320;
  const svgH = 92;
  const padTop = 10;
  const padBottom = 6;
  const usableH = svgH - padTop - padBottom;

  const trendGeometry = useMemo(() => {
    const pts =
      visibleTrend.length >= 2
        ? visibleTrend
        : [
            { month: visibleTrend[0]?.month || "—", count: visibleTrend[0]?.count ?? 0 },
            { month: "", count: visibleTrend[0]?.count ?? 0 },
          ];
    const maxVal = Math.max(1, ...pts.map((p) => p.count));
    const coords = pts.map((p, i) => {
      const x = pts.length === 1 ? 0 : (i / (pts.length - 1)) * svgW;
      const y = padTop + (1 - p.count / maxVal) * usableH;
      return {
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        month: p.month,
        count: p.count,
      };
    });
    const linePath = coords
      .map((c, i) => `${i === 0 ? "M" : "L"}${c.x},${c.y}`)
      .join(" ");
    const first = coords[0];
    const last = coords[coords.length - 1];
    const areaPath = `${linePath} L${last.x},${svgH} L${first.x},${svgH} Z`;
    return { coords, linePath, areaPath };
  }, [visibleTrend]);

  const xLabels = useMemo(() => {
    if (visibleTrend.length <= 6) return visibleTrend.map((p) => p.month);
    const step = Math.ceil(visibleTrend.length / 6);
    return visibleTrend.map((p, i) => (i % step === 0 ? p.month : ""));
  }, [visibleTrend]);

  const hoveredPoint = hoveredIdx != null ? trendGeometry.coords[hoveredIdx] : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 w-full min-w-0">
      {/* Left Column: 2 Stacked Clickable KPI Cards */}
      <div className="lg:col-span-3 flex flex-col gap-3 min-w-0">
        {leftCards.map((card, idx) => (
          <StackedKpiButton
            key={card.id}
            card={card}
            index={idx}
            isActive={card.id !== "all" && activeFilter === card.id}
            onClick={() =>
              onSelectFilter(activeFilter === card.id && card.id !== "all" ? "all" : card.id)
            }
          />
        ))}
      </div>

      {/* Middle Column: Fulfillment Funnel */}
      <div
        className="mgmt-card-enter lg:col-span-5 bg-white border border-gray-200/90 rounded-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:shadow-[0_4px_14px_rgba(16,24,40,0.06)] transition-shadow duration-300 px-5 py-4 flex flex-col justify-between min-w-0"
        style={{ animationDelay: "180ms" }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[12px] font-medium text-gray-500">{funnelTitle}</div>
            <div className="text-[22px] font-bold text-[#111827] leading-tight mt-0.5 tabular-nums">
              {animatedFunnelTotal.toLocaleString("en-GB")}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[12px] font-medium text-gray-500">
              {funnelTotalValueLabel}
            </div>
            <div className="text-[22px] font-bold text-[#111827] leading-tight mt-0.5 tabular-nums">
              {funnelTotalValue}
            </div>
          </div>
        </div>

        {/* 4 Clickable Bar Columns with staggered grow-up animation */}
        <div className="grid grid-cols-4 gap-2.5 items-end mt-4 pt-1">
          {funnelStages.map((stage, idx) => {
            const pct = Math.round((stage.count / maxFunnelCount) * 100);
            const barHeightPx =
              stage.count === 0 ? 6 : Math.max(12, Math.round((pct / 100) * 64));
            const isSelected = activeFilter === stage.id;
            const isHovered = hoveredStageId === stage.id;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => onSelectFilter(isSelected ? "all" : stage.id)}
                onMouseEnter={() => setHoveredStageId(stage.id)}
                onMouseLeave={() => setHoveredStageId(null)}
                title={`Filter by ${stage.label} (${stage.count})`}
                className={`group flex flex-col items-center text-center focus:outline-none cursor-pointer transition-opacity duration-200 ${
                  activeFilter !== "all" && !isSelected
                    ? "opacity-55 hover:opacity-100"
                    : "opacity-100"
                }`}
              >
                <div className="w-full h-[68px] flex items-end relative">
                  <div
                    className={`mgmt-funnel-bar w-full rounded-t-[6px] transition-all duration-200 ${
                      isSelected
                        ? "ring-2 ring-offset-1 ring-gray-900/30"
                        : isHovered
                          ? "brightness-95 -translate-y-0.5"
                          : ""
                    }`}
                    style={{
                      height: `${barHeightPx}px`,
                      backgroundColor: stage.color,
                      animationDelay: `${240 + idx * 120}ms`,
                    }}
                  />
                </div>
                <span className="text-[11.5px] font-medium text-gray-700 mt-2 truncate max-w-full">
                  {stage.label}
                </span>
                <span className="text-[11px] font-medium text-gray-400 tabular-nums leading-tight">
                  {stage.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Column: Monthly Trend Area Chart */}
      <div
        className="mgmt-card-enter lg:col-span-4 bg-white border border-gray-200/90 rounded-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:shadow-[0_4px_14px_rgba(16,24,40,0.06)] transition-shadow duration-300 px-5 py-4 flex flex-col justify-between min-w-0"
        style={{ animationDelay: "280ms" }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[14.5px] font-bold text-[#111827] leading-tight truncate">
              {trendTitle}
            </div>
            <div className="text-[11.5px] text-gray-400 mt-0.5 truncate">
              {trendSubtitle}
            </div>
          </div>

          <div className="relative shrink-0">
            <select
              value={trendWindow}
              onChange={(e) => {
                setTrendWindow(e.target.value as TrendWindow);
                setHoveredIdx(null);
              }}
              aria-label="Trend timeframe"
              className="appearance-none h-7 pl-2.5 pr-7 rounded-md bg-white border border-gray-200 text-[11.5px] font-medium text-gray-600 hover:border-gray-300 focus:outline-none focus:border-gray-400 cursor-pointer transition-colors"
            >
              <option value="all">All Months</option>
              <option value="6m">Last 6 Months</option>
              <option value="3m">Last 3 Months</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-gray-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        {/* Monochrome Area Chart with animated draw + interactive crosshair */}
        <div className="mt-3 relative">
          {hoveredPoint && (
            <div className="absolute -top-1 right-0 text-[11px] font-semibold text-white bg-[#111827] px-2 py-0.5 rounded-md tabular-nums pointer-events-none shadow-sm transition-opacity duration-150">
              {hoveredPoint.month}: {hoveredPoint.count}
            </div>
          )}

          <svg
            key={trendWindow}
            viewBox={`0 0 ${svgW} ${svgH}`}
            preserveAspectRatio="none"
            className="w-full h-[92px] block overflow-visible"
            onMouseLeave={() => setHoveredIdx(null)}
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4B5563" stopOpacity="0.38" />
                <stop offset="100%" stopColor="#9CA3AF" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <path
              d={trendGeometry.areaPath}
              fill={`url(#${gradId})`}
              className="mgmt-spark-area"
              style={{ animationDelay: "280ms" }}
            />
            <path
              d={trendGeometry.linePath}
              pathLength={1}
              fill="none"
              stroke="#1F2937"
              strokeWidth="1.65"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              className="mgmt-spark-line"
              style={{ animationDelay: "120ms" }}
            />

            {/* Vertical dashed crosshair on hover */}
            {hoveredPoint && (
              <line
                x1={hoveredPoint.x}
                y1={hoveredPoint.y}
                x2={hoveredPoint.x}
                y2={svgH}
                stroke="#6B7280"
                strokeWidth="1"
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
              />
            )}

            {trendGeometry.coords.map((pt, i) => (
              <g key={i}>
                {hoveredIdx === i && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={6.5}
                    fill="#111827"
                    fillOpacity={0.14}
                    className="pointer-events-none"
                  />
                )}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={hoveredIdx === i ? 3.5 : 9}
                  fill={hoveredIdx === i ? "#111827" : "transparent"}
                  stroke={hoveredIdx === i ? "#FFFFFF" : "none"}
                  strokeWidth={hoveredIdx === i ? 1.5 : 0}
                  className="cursor-pointer transition-all duration-150"
                  onMouseEnter={() => setHoveredIdx(i)}
                />
              </g>
            ))}
          </svg>

          {/* Month X-Axis Labels */}
          <div className="flex items-center justify-between text-[10.5px] text-gray-400 mt-1 px-0.5 select-none">
            {xLabels.map((lbl, idx) => (
              <span key={idx} className="truncate">
                {lbl}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
