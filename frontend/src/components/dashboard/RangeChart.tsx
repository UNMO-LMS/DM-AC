import React, { useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { EmptyState } from "../shared/EmptyState";

export type RangeId = "1m" | "3m" | "6m" | "all";

export interface SeriesConfig {
  key: string;
  name: string;
  color: string;
}

interface RangeChartProps {
  title: string;
  subtitle?: string;
  data: any[];
  series: SeriesConfig[];
  variant?: "line" | "bar";
  height?: number;
  footer?: React.ReactNode;
}

const RANGES: { id: RangeId; label: string; months: number | null }[] = [
  { id: "1m", label: "1M", months: 1 },
  { id: "3m", label: "3M", months: 3 },
  { id: "6m", label: "6M", months: 6 },
  { id: "all", label: "All", months: null },
];

const AXIS_TICK = { fill: "#94A3B8", fontSize: 11 };
const compactTick = (v: number) => new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 }).format(v);

const RangeChartBase: React.FC<RangeChartProps> = ({
  title,
  subtitle,
  data,
  series,
  variant = "line",
  height = 180,
  footer,
}) => {
  const [range, setRange] = useState<RangeId>("6m");

  // change5: chart sirf pehli baar animate hota hai; sidebar resize par dobara animate nahi (stutter khatam)
  const [animate, setAnimate] = useState(true);
  useEffect(() => {
    const t = window.setTimeout(() => setAnimate(false), 1500);
    return () => window.clearTimeout(t);
  }, []);

  const sliced = useMemo(() => {
    const arr = Array.isArray(data) ? data : [];
    const months = RANGES.find((r) => r.id === range)?.months ?? null;
    if (!months) return arr;
    return arr.slice(Math.max(0, arr.length - months));
  }, [data, range]);

  const hasChartData = useMemo(() => {
    if (!sliced.length) return false;
    return sliced.some((row) =>
      series.some((s) => {
        const v = Number(row[s.key]);
        return Number.isFinite(v) && v !== 0;
      })
    );
  }, [sliced, series]);

  return (
    <div className="bg-white rounded-2xl border-2 border-gray-200 shadow-sm p-5 h-full flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3 shrink-0">
        <div>
          <h3 className="text-base font-semibold text-gray-900">{title}</h3>
          {subtitle && <p className="text-xs text-gray-400">{subtitle}</p>}
        </div>
        <div className="inline-flex rounded-full bg-gray-50 border border-gray-200 p-1">
          {RANGES.map((r) => {
            const active = range === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setRange(r.id)}
                className={[
                  "px-2.5 py-1 text-xs font-semibold rounded-full transition-colors",
                  active ? "bg-[#A00000] text-white shadow-sm" : "text-[#64748B] hover:text-[#0F172A]",
                ].join(" ")}
              >
                {r.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className={`flex-1 min-h-0 flex flex-col ${hasChartData ? "" : "items-center justify-center"}`} style={{ minHeight: height }}>
        {hasChartData ? (
          <ResponsiveContainer width="100%" height="100%" debounce={150}>
            {variant === "line" ? (
              <LineChart data={sliced} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#EEF2F6" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={AXIS_TICK} />
                <YAxis width={48} tickFormatter={compactTick} axisLine={false} tickLine={false} tick={AXIS_TICK} />
                <Tooltip />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                {series.map((s) => (
                  <Line key={s.key} isAnimationActive={animate} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2.5} dot={false} />
                ))}
              </LineChart>
            ) : (
              <BarChart data={sliced} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#EEF2F6" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={AXIS_TICK} />
                <YAxis width={48} tickFormatter={compactTick} axisLine={false} tickLine={false} tick={AXIS_TICK} />
                <Tooltip />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                {series.map((s) => (
                  <Bar key={s.key} isAnimationActive={animate} dataKey={s.key} name={s.name} fill={s.color} radius={[4, 4, 0, 0]} />
                ))}
              </BarChart>
            )}
          </ResponsiveContainer>
        ) : (
          <EmptyState message="No data for this period" subtext="Activity will appear here as records are created" />
        )}
      </div>

      {footer && <div className="mt-3 pt-3 border-t border-gray-100 shrink-0">{footer}</div>}
    </div>
  );
};

export const RangeChart = React.memo(RangeChartBase);
