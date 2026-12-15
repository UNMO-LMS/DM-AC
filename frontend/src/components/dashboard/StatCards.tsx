import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { TrendingUp, TrendingDown } from "lucide-react";
import { LineChart, Line, ResponsiveContainer } from "recharts";

const AnimatedNumber: React.FC<{ end: number; prefix: string; suffix: string; decimals: number }> = ({ end, prefix, suffix, decimals }) => {
  const [count, setCount] = React.useState(0);
  
  React.useEffect(() => {
    let startTimestamp: number | null = null;
    const duration = 1500;
    
    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
      const easeProgress = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      
      setCount(end * easeProgress);
      
      if (progress < 1) {
        window.requestAnimationFrame(step);
      }
    };
    
    window.requestAnimationFrame(step);
  }, [end]);

  return (
    <>{prefix}{count.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{suffix}</>
  );
};
export interface StatCardData {
  title: string;
  value: string | number;
  subtitle: string;
  percentage: string;
  icon: React.ReactNode;
  iconBgColor: string;
  sparklineData: { value: number }[];
  sparklineColor: string;
  gradientClass: string;
  index?: number;
  /** Tighter padding / less empty space (e.g. Scheduling page KPIs) */
  compact?: boolean;
  /** Optional navigation target when the card is clicked */
  href?: string;
  /** Optional click handler */
  onClick?: () => void;
}

const parseValue = (val: string | number | undefined | null) => {
  if (val === undefined || val === null) return { num: 0, prefix: '', suffix: '', decimals: 0 };
  if (typeof val === 'number') return { num: val, prefix: '', suffix: '', decimals: val % 1 !== 0 ? 2 : 0 };
  const str = String(val).replace(/,/g, '');
  const match = str.match(/^([^0-9\-\.]*)([\-\d\.]+)(.*)$/);
  if (match) {
    const num = parseFloat(match[2]);
    const decimals = match[2].includes('.') ? match[2].split('.')[1].length : 0;
    return {
      prefix: match[1],
      num: isNaN(num) ? 0 : num,
      suffix: match[3],
      decimals: Math.min(decimals, 2)
    };
  }
  return { num: 0, prefix: '', suffix: str, decimals: 0 };
};

const StatCardBase: React.FC<StatCardData> = ({
  title,
  value,
  subtitle,
  percentage,
  icon,
  iconBgColor,
  sparklineData,
  sparklineColor,
  gradientClass,
  index = 0,
  compact = false,
  href,
  onClick,
}) => {
  const isNegative = useMemo(() => {
    if (!percentage || percentage === "—" || percentage === "0%" || percentage === "0.0%") return false;
    const clean = String(percentage).trim();
    if (clean.includes("-")) return true;
    const num = parseFloat(clean.replace(/[^0-9\.-]/g, ""));
    return !isNaN(num) && num < 0;
  }, [percentage]);

  const markerId = `arrow-${(sparklineColor || "").replace("#", "")}-${index}-${isNegative ? "down" : "up"}`;
  const parsedValue = parseValue(value);

  // Line stroke color: if negative, use vibrant red (#DC2626) to match the percentage drop badge
  const strokeColor = isNegative
    ? "#DC2626"
    : sparklineColor === "#D93F3C"
      ? "#A00000"
      : sparklineColor || "#10B981";

  // Normalize sparkline data so line direction matches percentage trend
  const effectiveSparklineData = useMemo(() => {
    if (!sparklineData || sparklineData.length < 2) return sparklineData;

    const values = sparklineData.map((d) => Number(d.value) || 0);
    const first = values[0];
    const last = values[values.length - 1];
    const isGraphUp = last >= first;

    if (isNegative && isGraphUp) {
      // Metric dropped (-%), so force the sparkline to trend downwards towards the end
      const maxVal = Math.max(...values, 1);
      const minVal = Math.min(...values, 0);
      return sparklineData.map((d) => ({
        value: maxVal - ((Number(d.value) || 0) - minVal),
      }));
    } else if (!isNegative && !isGraphUp && percentage && percentage !== "—") {
      // Metric rose (+%), so force the sparkline to trend upwards towards the end
      const maxVal = Math.max(...values, 1);
      const minVal = Math.min(...values, 0);
      return sparklineData.map((d) => ({
        value: maxVal - ((Number(d.value) || 0) - minVal),
      }));
    }

    return sparklineData;
  }, [sparklineData, isNegative, percentage]);

  const body = (
    <div 
      onClick={onClick}
      className={`relative overflow-hidden bg-white rounded-2xl border-2 border-gray-300 shadow-md hover:shadow-lg hover:-translate-y-1 hover:border-gray-400 transition-all duration-300 ease-out min-w-0 w-full h-full animate-in fade-in slide-in-from-bottom-4 fill-mode-both ${gradientClass} ${
        compact ? "p-3 sm:p-3.5" : "p-3.5 sm:p-4 lg:p-5"
      } ${href || onClick ? "cursor-pointer" : "cursor-default"}`}
      style={{ animationDelay: `${index * 100}ms` }}
    >
      <div className="relative z-10 flex flex-col justify-between h-full min-w-0">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1.5 mb-2 min-w-0">
            {icon ? (
              <div className={`shrink-0 rounded-full flex items-center justify-center ${iconBgColor} ${
                compact ? "h-7 w-7 sm:h-8 sm:w-8" : "h-8 w-8 sm:h-10 sm:w-10 lg:h-11 lg:w-11"
              }`}>
                {icon}
              </div>
            ) : <div />}
            {percentage ? (
              <div className={`flex items-center shrink-0 px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-bold tracking-tight whitespace-nowrap ${
                isNegative ? "bg-red-50 text-[#DC2626] border border-red-200" : "bg-[#EAF5F0] text-[#10B981]"
              }`}>
                {isNegative ? (
                  <TrendingDown className="w-3 h-3 mr-0.5 shrink-0" strokeWidth={2.5} />
                ) : (
                  <TrendingUp className="w-3 h-3 mr-0.5 shrink-0" strokeWidth={2.5} />
                )}
                <span>{percentage}</span>
              </div>
            ) : null}
          </div>

          <div className={compact ? "mt-1 sm:mt-2" : "mt-2 sm:mt-3 lg:mt-4"}>
            <h3 className={`font-bold text-gray-900 tracking-tight truncate ${
              compact ? "text-[18px] sm:text-[22px]" : "text-[20px] sm:text-[24px] lg:text-[28px]"
            }`}>
              <AnimatedNumber 
                end={parsedValue.num} 
                prefix={parsedValue.prefix} 
                suffix={parsedValue.suffix} 
                decimals={parsedValue.decimals} 
              />
            </h3>
            <p className="text-[11px] sm:text-[12px] lg:text-[13px] text-slate-600 font-semibold mt-0.5 truncate">{title}</p>
          </div>
        </div>

        <div className={`flex flex-col gap-1.5 min-w-0 ${compact ? "mt-2 sm:mt-3" : "mt-3 sm:mt-4 lg:mt-5"}`}>
          <p
            className="text-[10px] sm:text-[11px] lg:text-[12px] text-slate-500 font-medium leading-snug"
            title={subtitle}
          >
            {subtitle}
          </p>
          {effectiveSparklineData?.length > 0 ? (
            <div className={`w-full ${compact ? "h-7" : "h-9 sm:h-10"}`}>
              <ResponsiveContainer width="100%" height="100%" debounce={150}>
                <LineChart data={effectiveSparklineData}>
                  <defs>
                    <marker
                      id={markerId}
                      viewBox="0 0 10 10"
                      refX="6"
                      refY="5"
                      markerWidth="5"
                      markerHeight="5"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 2 L 8 5 L 0 8 z" fill={strokeColor} stroke="none" />
                    </marker>
                  </defs>
                  <Line
                    type="linear"
                    dataKey="value"
                    stroke={strokeColor}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    dot={false}
                    activeDot={false}
                    isAnimationActive={false} /* change5: resize par sparkline dobara animate na ho */
                    animationDuration={1500}
                    markerEnd={`url(#${markerId})`}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );

  if (href) {
    return (
      <Link to={href} className="block min-w-0 w-full h-full no-underline text-inherit">
        {body}
      </Link>
    );
  }
  return body;
};

export const StatCard = React.memo(StatCardBase);

export const StatCardGrid: React.FC<{ cards: StatCardData[] }> = ({ cards }) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4 lg:gap-5 w-full min-w-0">
      {cards.map((card, idx) => (
        <StatCard key={idx} {...card} index={idx} />
      ))}
    </div>
  );
};
