import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { GrnDashboardStats } from "../../hooks/useGoodsReceipts";
import type { GoodsReceipt } from "../../types/goodsReceipt.types";
import { computeVendorPerformance } from "../../types/goodsReceipt.types";

const CHART_FONT = "Inter, sans-serif";
const TOOLTIP_STYLE = {
  borderRadius: "8px",
  border: "none",
  boxShadow: "0 4px 15px -3px rgb(0 0 0 / 0.1)",
  fontFamily: CHART_FONT,
  fontSize: 12,
};

type FunnelRange = "day" | "week" | "month" | "year";

interface Props {
  stats: GrnDashboardStats;
  receipts?: GoodsReceipt[];
}

function rangeStartDate(range: FunnelRange): number {
  const now = Date.now();
  if (range === "day") return now - 24 * 60 * 60 * 1000;
  if (range === "week") return now - 7 * 24 * 60 * 60 * 1000;
  if (range === "month") return now - 30 * 24 * 60 * 60 * 1000;
  return now - 365 * 24 * 60 * 60 * 1000;
}

export const GoodsReceivedCharts: React.FC<Props> = ({ stats, receipts = [] }) => {
  const [range, setRange] = useState<FunnelRange>("month");

  const filteredReceipts = useMemo(() => {
    if (!receipts.length) return [];
    const start = rangeStartDate(range);
    return receipts.filter((r) => {
      const t = new Date(r.receivedDate || r.createdAt || 0).getTime();
      return Number.isFinite(t) && t >= start;
    });
  }, [receipts, range]);

  const qualityData = useMemo(() => {
    if (filteredReceipts.length) {
      const accepted = filteredReceipts.reduce((s, g) => s + Number(g.totalAcceptedQty || 0), 0);
      const rejected = filteredReceipts.reduce((s, g) => s + Number(g.totalRejectedQty || 0), 0);
      const volume = filteredReceipts.reduce((s, g) => s + Number(g.totalReceivedQty || 0), 0);
      const pending = Math.max(0, volume - accepted - rejected);
      return [
        { name: "Accepted", value: accepted, color: "#16A34A" },
        { name: "Rejected", value: rejected, color: "#EF4444" },
        { name: "Pending", value: pending, color: "#E5E7EB" },
      ].filter((d) => d.value > 0 || d.name === "Accepted");
    }

    const { accepted, rejected, volume } = stats.kpis;
    const pending = Math.max(0, volume - accepted - rejected);
    return [
      { name: "Accepted", value: accepted, color: "#16A34A" },
      { name: "Rejected", value: rejected, color: "#EF4444" },
      { name: "Pending", value: pending, color: "#E5E7EB" },
    ].filter((d) => d.value > 0 || d.name === "Accepted");
  }, [filteredReceipts, stats.kpis]);

  const vendorData = useMemo(() => {
    const raw = filteredReceipts.length
      ? computeVendorPerformance(filteredReceipts).slice(0, 5).map((v) => ({ name: v.vendorName, qty: v.receivedQty }))
      : stats.vendorTop5;

    return (raw || []).map((v) => {
      const fullName = String(v.name || "Vendor").trim();
      let shortName = fullName;
      const parts = fullName.split(/\s+/).filter(Boolean);

      if (parts.length >= 2) {
        const first = parts[0];
        const last = parts[parts.length - 1];
        if (first.length > 2 && last.length <= 10) {
          shortName = `${first.charAt(0).toUpperCase()} ${last.charAt(0).toUpperCase()}${last.slice(1)}`;
        } else {
          shortName = fullName.length > 10 ? `${fullName.slice(0, 9)}…` : fullName;
        }
      } else {
        shortName = fullName.length > 10 ? `${fullName.slice(0, 9)}…` : fullName;
      }

      return {
        ...v,
        name: fullName,
        shortName,
      };
    });
  }, [filteredReceipts, stats.vendorTop5]);

  const rangeSelect = (
    <div className="flex items-center gap-3">
      <label className="sr-only" htmlFor="grn-chart-range">
        Chart range
      </label>
      <select
        id="grn-chart-range"
        value={range}
        onChange={(e) => setRange(e.target.value as FunnelRange)}
        className="rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs sm:text-sm font-semibold text-gray-700 shadow-xs focus:border-[#A00000] focus:ring-2 focus:ring-[#A00000]/20"
      >
        <option value="day">Day</option>
        <option value="week">Week</option>
        <option value="month">Month</option>
        <option value="year">Year</option>
      </select>
    </div>
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full min-w-0">
      <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6 min-w-0">
        <div className="flex items-center justify-between gap-4 mb-1 flex-wrap">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Quality Breakdown</h3>
            <p className="text-sm text-gray-500">Accepted vs rejected vs pending</p>
          </div>
          {rangeSelect}
        </div>
        <div className="h-[240px] w-full mt-3">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={qualityData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={90}
                paddingAngle={2}
              >
                {qualityData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip contentStyle={TOOLTIP_STYLE} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="flex flex-wrap justify-center gap-4 mt-2">
          {qualityData.map((d) => (
            <div key={d.name} className="flex items-center gap-2 text-xs font-semibold text-gray-600">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.color }} />
              {d.name}: {d.value.toLocaleString()}
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6 min-w-0 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-4 mb-1 flex-wrap">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Vendor Volume (Top 5)</h3>
            <p className="text-sm text-gray-500">Quantity received by vendor</p>
          </div>
          <div className="flex items-center gap-3">
            <label className="sr-only" htmlFor="grn-vendor-range">
              Vendor chart range
            </label>
            <select
              id="grn-vendor-range"
              value={range}
              onChange={(e) => setRange(e.target.value as FunnelRange)}
              className="rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs sm:text-sm font-semibold text-gray-700 shadow-xs focus:border-[#A00000] focus:ring-2 focus:ring-[#A00000]/20"
            >
              <option value="day">Day</option>
              <option value="week">Week</option>
              <option value="month">Month</option>
              <option value="year">Year</option>
            </select>
          </div>
        </div>
        <div className="h-[250px] w-full mt-3">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={vendorData} margin={{ top: 12, right: 12, left: -20, bottom: 20 }}>
              <defs>
                <linearGradient id="vendorBarGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#A00000" stopOpacity={1} />
                  <stop offset="100%" stopColor="#800000" stopOpacity={0.85} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
              <XAxis
                dataKey="shortName"
                tick={{ fontSize: 11, fill: "#1E293B", fontWeight: 600 }}
                interval={0}
                axisLine={false}
                tickLine={false}
                dy={10}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#94A3B8" }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                formatter={(value: any) => [Number(value).toLocaleString(), "Qty Received"]}
                labelFormatter={(label: any, items: any) => {
                  const item = items?.[0]?.payload;
                  return item?.name || label;
                }}
              />
              <Bar dataKey="qty" name="Qty Received" fill="url(#vendorBarGradient)" radius={[8, 8, 0, 0]} barSize={38} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
