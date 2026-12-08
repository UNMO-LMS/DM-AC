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
import type { FunnelStage, RfqTrendPoint } from "../../hooks/useRfqs";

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
  { key: "sent", name: "Sent", color: "#2563EB" },
  { key: "answered", name: "Answered", color: "#059669" },
];

type TimeRangeId = "1m" | "3m" | "6m" | "all";

interface Props {
  trend: RfqTrendPoint[];
  funnel: FunnelStage[];
}

export const RfqCharts: React.FC<Props> = ({ trend, funnel }) => {
  const [range, setRange] = useState<TimeRangeId>("all");

  const filteredTrend = useMemo(() => {
    const data = Array.isArray(trend) ? trend : [];
    const n = range === "1m" ? 1 : range === "3m" ? 3 : range === "6m" ? 6 : null;
    if (!n) return data;
    return data.slice(Math.max(0, data.length - n));
  }, [trend, range]);

  const yMax = useMemo(() => {
    const max = Math.max(1, ...filteredTrend.flatMap((d) => [d.created, d.sent, d.answered]));
    if (max <= 5) return 5;
    if (max <= 10) return 10;
    if (max <= 20) return 20;
    if (max <= 50) return 50;
    return Math.ceil(max / 100) * 100;
  }, [filteredTrend]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full min-w-0">
      <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6 min-w-0">
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <div>
            <h3 className="text-lg font-bold text-gray-900">RFQ Trend</h3>
            <p className="text-sm text-gray-500">Monthly RFQ activity</p>
          </div>
          <div className="flex items-center gap-1 bg-gray-50 rounded-full p-1">
            {(["1m", "3m", "6m", "all"] as TimeRangeId[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                  range === r ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
                }`}
              >
                {r === "all" ? "All" : r.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <div className="h-[260px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={filteredTrend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
              <XAxis dataKey="name" tick={AXIS_TICK} axisLine={false} tickLine={false} />
              <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} domain={[0, yMax]} allowDecimals={false} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              {TREND_LINES.map((line) => (
                <Line
                  key={line.key}
                  type="monotone"
                  dataKey={line.key}
                  name={line.name}
                  stroke={line.color}
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: line.color }}
                  activeDot={{ r: 5 }}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6 min-w-0">
        <div className="mb-6">
          <h3 className="text-lg font-bold text-gray-900">RFQ Pipeline</h3>
          <p className="text-sm text-gray-500">Status distribution</p>
        </div>
        <div className="space-y-4">
          {funnel.map((stage) => (
            <div key={stage.label}>
              <div className="flex justify-between items-center mb-1.5">
                <span className="text-sm font-semibold text-gray-700">{stage.label}</span>
                <span className="text-sm font-bold text-gray-900">
                  {stage.value} <span className="text-gray-400 font-medium">({stage.pct}%)</span>
                </span>
              </div>
              <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${stage.pct}%`, backgroundColor: stage.color }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
