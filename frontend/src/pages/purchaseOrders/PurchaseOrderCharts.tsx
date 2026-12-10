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
import type { FunnelStage, PurchaseOrderTrendPoint } from "../../hooks/usePurchaseOrders";
import type { PurchaseOrder } from "../../types/purchaseOrder.types";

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
  { key: "ordered", name: "Ordered", color: "#D97706" },
  { key: "received", name: "Received", color: "#059669" },
];

type TimeRangeId = "1m" | "3m" | "6m" | "all";
type FunnelRange = "day" | "week" | "month";

interface Props {
  trend: PurchaseOrderTrendPoint[];
  funnel: FunnelStage[];
  orders?: PurchaseOrder[];
}

function rangeStartDate(range: FunnelRange): number {
  const now = Date.now();
  if (range === "day") return now - 24 * 60 * 60 * 1000;
  if (range === "week") return now - 7 * 24 * 60 * 60 * 1000;
  return now - 30 * 24 * 60 * 60 * 1000;
}

function bucketOf(status?: string | null) {
  return (status || "draft").toLowerCase();
}

export const PurchaseOrderCharts: React.FC<Props> = ({ trend, funnel, orders = [] }) => {
  const [range, setRange] = useState<TimeRangeId>("all");
  const [funnelRange, setFunnelRange] = useState<FunnelRange>("month");

  const filteredTrend = useMemo(() => {
    const data = Array.isArray(trend) ? trend : [];
    const n = range === "1m" ? 1 : range === "3m" ? 3 : range === "6m" ? 6 : null;
    if (!n) return data;
    return data.slice(Math.max(0, data.length - n));
  }, [trend, range]);

  const yMax = useMemo(() => {
    const max = Math.max(1, ...filteredTrend.flatMap((d) => [d.created, d.ordered, d.received]));
    if (max <= 5) return 5;
    if (max <= 10) return 10;
    if (max <= 20) return 20;
    if (max <= 50) return 50;
    return Math.ceil(max / 100) * 100;
  }, [filteredTrend]);

  const filteredFunnel = useMemo(() => {
    if (!orders.length) return funnel;

    const start = rangeStartDate(funnelRange);
    const filtered = orders.filter((order) => {
      const created = new Date(order.createdDate || order.createdAt || 0).getTime();
      return Number.isFinite(created) && created >= start;
    });

    const total = filtered.length;
    const counts = { draft: 0, pending: 0, received: 0, cancelled: 0 };
    for (const o of filtered) {
      const s = bucketOf(o.status);
      if (s === "draft") counts.draft++;
      else if (["received", "partially received"].includes(s) || o.receivingStatus?.toLowerCase() === "received") {
        counts.received++;
      } else if (s === "cancelled") counts.cancelled++;
      else counts.pending++;
    }

    const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
    return [
      { label: "PO created", value: total, pct: total > 0 ? 100 : 0, color: "#A00000" },
      { label: "Draft", value: counts.draft, pct: pct(counts.draft), color: "#64748b" },
      { label: "Pending", value: counts.pending, pct: pct(counts.pending), color: "#f59e0b" },
      { label: "Received", value: counts.received, pct: pct(counts.received), color: "#10b981" },
      { label: "Cancelled", value: counts.cancelled, pct: pct(counts.cancelled), color: "#ef4444" },
    ] satisfies FunnelStage[];
  }, [orders, funnel, funnelRange]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full min-w-0">
      <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6 min-w-0">
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Purchase Order Trend</h3>
            <p className="text-sm text-gray-500">Monthly PO activity</p>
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
            <LineChart data={filteredTrend} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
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
                  dot={false}
                  activeDot={{ r: 5 }}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6 min-w-0">
        <div className="flex items-center justify-between gap-4 mb-3 flex-wrap">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Receiving Funnel</h3>
            <p className="text-sm text-gray-500">PO lifecycle breakdown</p>
          </div>
          <div className="flex items-center gap-3">
            <label className="sr-only" htmlFor="po-funnel-range-select">
              Funnel range
            </label>
            <select
              id="po-funnel-range-select"
              value={funnelRange}
              onChange={(event) => setFunnelRange(event.target.value as FunnelRange)}
              className="rounded-full border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm focus:border-[#A00000] focus:ring-2 focus:ring-[#A00000]/20"
            >
              <option value="day">Day</option>
              <option value="week">Week</option>
              <option value="month">Month</option>
            </select>
          </div>
        </div>
        <div className="space-y-4">
          {filteredFunnel.map((stage) => (
            <div key={stage.label}>
              <div className="flex items-center justify-between text-sm mb-1.5">
                <span className="font-medium text-gray-700">{stage.label}</span>
                <span className="text-gray-500">
                  {stage.value} <span className="text-gray-400">({stage.pct}%)</span>
                </span>
              </div>
              <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${stage.pct}%`, background: stage.color }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
