import React, { useMemo, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";

export interface LineConfig {
  key: string;
  name: string;
  color: string;
}

type TimeRangeId = "1m" | "3m" | "6m" | "all";

export interface DashboardChartsProps {
  growthTitle: string;
  growthSubtitle: string;
  growthLines: LineConfig[];
  growthData: any[];

  segmentationTitle: string;
  segmentationSubtitle: string;
  segmentationColors: Record<string, string>;
  segmentationOrder: string[];
  segmentationData: any[];
}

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

function formatTotalLabel(total: number): string {
  if (total >= 1000) return `${(total / 1000).toFixed(1)}k`;
  return String(total);
}

function niceYAxisMax(values: number[]): number {
  const max = Math.max(0, ...values);
  if (max <= 5) return 5;
  if (max <= 10) return 10;
  if (max <= 20) return 20;
  if (max <= 50) return 50;
  if (max <= 100) return 100;
  const step = max <= 200 ? 50 : max <= 600 ? 200 : Math.ceil(max / 4 / 100) * 100;
  return Math.ceil(max / step) * step;
}

export const DashboardCharts: React.FC<DashboardChartsProps> = ({
  growthTitle,
  growthSubtitle,
  growthLines,
  growthData,
  segmentationTitle,
  segmentationSubtitle,
  segmentationColors,
  segmentationOrder,
  segmentationData,
}) => {
  const [range, setRange] = useState<TimeRangeId>("all");

  const filteredGrowthData = useMemo(() => {
    const data = Array.isArray(growthData) ? growthData : [];
    const n =
      range === "1m" ? 1 :
      range === "3m" ? 3 :
      range === "6m" ? 6 :
      null;
    if (!n) return data;
    return data.slice(Math.max(0, data.length - n));
  }, [growthData, range]);

  const orderedSegments = useMemo(() => {
    const byName = new Map(segmentationData.map((s) => [s.name, s.value]));
    return segmentationOrder.map((name) => ({
      name,
      value: byName.get(name) ?? 0,
    }));
  }, [segmentationData, segmentationOrder]);

  const pieSegments = orderedSegments.filter((s) => s.value > 0);
  const totalSegments = orderedSegments.reduce((acc, curr) => acc + curr.value, 0);

  const yMax = useMemo(() => {
    const keys = growthLines.map((l) => l.key);
    const values = filteredGrowthData.flatMap((d) => keys.map((k) => Number(d[k]) || 0));
    return niceYAxisMax(values);
  }, [filteredGrowthData, growthLines]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6">
      {/* Growth Chart */}
      <div className="lg:col-span-2 bg-white p-6 rounded-2xl border-2 border-gray-300 shadow-md hover:shadow-lg hover:-translate-y-1 hover:border-gray-400 transition-all duration-300 ease-out">
        <div className="flex justify-between items-start mb-8">
          <div>
            <h3 className="text-lg font-semibold text-[#0F172A] tracking-tight">{growthTitle}</h3>
            <p className="text-sm text-[#94A3B8] font-normal">{growthSubtitle}</p>
          </div>
          <div className="flex flex-col items-end gap-3 mt-1">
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
            <div className="flex items-center space-x-6">
              {growthLines.map((line) => (
                <div key={line.key} className="flex items-center text-sm font-medium text-[#64748B]">
                  <span className="w-4 h-[3px] mr-2 inline-block rounded-full" style={{ backgroundColor: line.color }} />
                  {line.name}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%" debounce={150}>
            <LineChart
              data={filteredGrowthData}
              margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
            >
              <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#E2E8F0" />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                tick={AXIS_TICK}
                dy={10}
              />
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
              {growthLines.map((line) => (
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

      {/* Segmentation Chart */}
      <div className="bg-white p-6 rounded-2xl border-2 border-gray-300 shadow-md hover:shadow-lg hover:-translate-y-1 hover:border-gray-400 transition-all duration-300 ease-out flex flex-col justify-between">
        <div>
          <h3 className="text-lg font-semibold text-[#0F172A] tracking-tight">{segmentationTitle}</h3>
          <p className="text-sm text-[#94A3B8] font-normal mt-0.5">{segmentationSubtitle}</p>
        </div>

        <div className="flex flex-col items-center my-auto py-2">
          <div className="h-[180px] w-[180px] relative shrink-0">
            <ResponsiveContainer width="100%" height="100%" debounce={150}>
              <PieChart>
                <Pie
                  data={pieSegments.length > 0 ? pieSegments : [{ name: "Active", value: 1 }]}
                  innerRadius={58}
                  outerRadius={82}
                  paddingAngle={0}
                  stroke="none"
                  dataKey="value"
                  isAnimationActive
                  animationDuration={1200}
                >
                  {(pieSegments.length > 0 ? pieSegments : [{ name: "Active", value: 1 }]).map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={segmentationColors[entry.name] || "#E2E8F0"}
                      fillOpacity={pieSegments.length > 0 ? 1 : 0.15}
                    />
                  ))}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>

            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-[26px] font-bold text-[#0F172A] leading-none">
                {formatTotalLabel(totalSegments)}
              </span>
              <span className="text-[11px] font-medium text-[#94A3B8] uppercase tracking-wider mt-1">Total</span>
            </div>
          </div>
        </div>

        <div className={`w-full gap-2.5 ${orderedSegments.length <= 2 ? "flex flex-col" : "grid grid-cols-2"}`}>
          {orderedSegments.map((entry) => {
            const pct = totalSegments > 0 ? Math.round((entry.value / totalSegments) * 100) : 0;
            const color = segmentationColors[entry.name] || "#E2E8F0";
            return (
              <div
                key={entry.name}
                className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-gray-50/80 border border-gray-100 transition-all hover:bg-gray-100/70"
              >
                <div className="flex items-center min-w-0 gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 shadow-xs"
                    style={{ backgroundColor: color }}
                  />
                  <span className="text-xs font-semibold text-[#0F172A] truncate">{entry.name}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-bold text-gray-700">{entry.value}</span>
                  <span
                    className="text-[11px] font-extrabold px-2 py-0.5 rounded-md border tabular-nums shadow-2xs transition-colors"
                    style={{
                      backgroundColor: `${color}1A`,
                      color: color,
                      borderColor: `${color}40`,
                    }}
                  >
                    {pct}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
