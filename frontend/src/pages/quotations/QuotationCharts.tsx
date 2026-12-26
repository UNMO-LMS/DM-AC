import React, { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { FunnelStage, QuotationTrendPoint } from "../../hooks/useQuotations";

const CHART_FONT = "Inter, sans-serif";
const AXIS_TICK = { fill: "#94A3B8", fontSize: 12, fontWeight: 500, fontFamily: CHART_FONT };
const TOOLTIP_STYLE = {
  borderRadius: "8px",
  border: "none",
  boxShadow: "0 4px 15px -3px rgb(0 0 0 / 0.1)",
  fontFamily: CHART_FONT,
  fontSize: 12,
  color: "#0F172A",
};

const TREND_LINES = [
  { key: "created", name: "Created", color: "#A00000" },
  { key: "approved", name: "Approved", color: "#059669" },
  { key: "won", name: "Won", color: "#1D2398" },
];

type TimeRangeId = "1m" | "3m" | "6m" | "all";

interface Props {
  trend: QuotationTrendPoint[];
  funnel: FunnelStage[];
}

export const QuotationCharts: React.FC<Props> = ({ trend, funnel }) => {
  const [range, setRange] = useState<TimeRangeId>("all");

  const filteredTrend = useMemo(() => {
    const data = Array.isArray(trend) ? trend : [];
    const n =
      range === "1m" ? 1 :
      range === "3m" ? 3 :
      range === "6m" ? 6 :
      null;
    if (!n) return data;
    return data.slice(Math.max(0, data.length - n));
  }, [trend, range]);

  const yMax = useMemo(() => {
    const max = Math.max(1, ...filteredTrend.flatMap((d) => [d.created, d.approved, d.won]));
    if (max <= 5) return 5;
    if (max <= 10) return 10;
    if (max <= 20) return 20;
    if (max <= 50) return 50;
    return Math.ceil(max / 100) * 100;
  }, [filteredTrend]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6">
      {/* Quotation Trend */}
      <div className="lg:col-span-2 min-w-0 bg-white p-4 sm:p-6 rounded-2xl border-2 border-gray-300 shadow-md hover:shadow-lg hover:-translate-y-1 hover:border-gray-400 transition-all duration-300 ease-out">
        <div className="flex flex-wrap justify-between items-start gap-3 mb-8">
          <div>
            <h3 className="text-lg font-semibold text-[#0F172A] tracking-tight">Quotation Trend</h3>
            <p className="text-sm text-[#94A3B8] font-normal">Created vs Approved vs Won</p>
          </div>
          <div className="flex flex-col items-start sm:items-end gap-3 mt-1 max-w-full">
            <div className="inline-flex rounded-full bg-gray-50 border border-gray-200 p-1">
              {(
                [
                  { id: "1m" as const, label: "1M" },
                  { id: "3m" as const, label: "3M" },
                  { id: "6m" as const, label: "6M" },
                  { id: "all" as const, label: "All" },
                ] satisfies { id: TimeRangeId; label: string }[]
              ).map((opt) => {
                const active = range === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRange(opt.id)}
                    className={[
                      "px-3 py-1 text-xs font-semibold rounded-full transition-colors",
                      active ? "bg-[#A00000] text-white shadow-sm" : "text-[#64748B] hover:text-[#0F172A]",
                    ].join(" ")}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {TREND_LINES.map((line) => (
                <div key={line.key} className="flex items-center text-sm font-medium text-[#64748B]">
                  <span className="w-4 h-[3px] mr-2 inline-block rounded-full" style={{ backgroundColor: line.color }} />
                  {line.name}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={filteredTrend} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#E2E8F0" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={AXIS_TICK} dy={10} />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={AXIS_TICK}
                allowDecimals={false}
                domain={[0, yMax]}
                tickCount={5}
                dx={-4}
              />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              {TREND_LINES.map((line) => (
                <Line
                  key={line.key}
                  type="monotone"
                  dataKey={line.key}
                  stroke={line.color}
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 5, fill: line.color, stroke: "#fff", strokeWidth: 2 }}
                  isAnimationActive
                  animationDuration={1200}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Conversion Funnel */}
      <div className="bg-white p-6 rounded-2xl border-2 border-gray-300 shadow-md hover:shadow-lg hover:-translate-y-1 hover:border-gray-400 transition-all duration-300 ease-out">
        <div className="mb-6">
          <h3 className="text-lg font-semibold text-[#0F172A] tracking-tight">Conversion Funnel</h3>
          <p className="text-sm text-[#94A3B8] font-normal mt-1">Draft → Won pipeline</p>
        </div>

        <div className="space-y-5">
          {funnel.map((stage) => (
            <div key={stage.label}>
              <div className="flex items-center justify-between text-sm mb-1.5">
                <span className="font-medium text-[#0F172A]">{stage.label}</span>
                <span className="font-semibold text-[#0F172A] tabular-nums">
                  {stage.value.toLocaleString()}
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-gray-100 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{ width: `${Math.max(4, stage.pct)}%`, backgroundColor: stage.color }}
                />
              </div>
              <p className="text-[11px] text-[#94A3B8] mt-1">{stage.pct}% conversion</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
