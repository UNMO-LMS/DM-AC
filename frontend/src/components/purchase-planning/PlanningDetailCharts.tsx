import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  CartesianGrid,
} from "recharts";
import type { DemandLine } from "../../types/purchasePlanning.types";

const BRAND = "#A00000";

function fmtQty(n: number): string {
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(1);
}

export function PlanningSupplyChart({ line }: { line: DemandLine }) {
  const covered = Math.min(line.totalRequiredQty, line.onHandQty + line.incomingQty);
  const data = [
    { name: "Job demand", value: line.totalRequiredQty, fill: "#64748b" },
    { name: "On hand", value: line.onHandQty, fill: "#10b981" },
    { name: "Incoming PO", value: line.incomingQty, fill: "#3b82f6" },
    { name: "Net to action", value: line.netRequiredQty, fill: BRAND },
  ];

  return (
    <div className="rounded-2xl border border-gray-100 bg-gray-50/80 p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-3">Supply vs demand</p>
      <div className="h-[180px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
            <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-12} textAnchor="end" height={50} />
            <YAxis tick={{ fontSize: 10 }} />
            <Tooltip
              formatter={(v) => [`${fmtQty(Number(v ?? 0))} units`, "Qty"]}
              contentStyle={{ borderRadius: 12, fontSize: 12 }}
            />
            <Bar dataKey="value" radius={[6, 6, 0, 0]}>
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.fill} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="text-[11px] text-gray-500 mt-2 leading-relaxed">
        {covered >= line.totalRequiredQty
          ? "Fully covered by stock and incoming orders."
          : `${fmtQty(line.netRequiredQty)} units still needed after inventory and open POs.`}
      </p>
    </div>
  );
}

export function PlanningSoBreakdownChart({ line }: { line: DemandLine }) {
  const bySo = [...new Map(line.linkedSalesOrders.map((o) => [o.soId, o])).values()];
  const data = bySo.map((o) => ({
    name: o.soNumber.replace(/^SO-?/i, ""),
    qty: o.requiredQty,
  }));

  if (data.length === 0) return null;

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-3">Demand by sales order</p>
      <div className="h-[160px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f3f4f6" />
            <XAxis type="number" tick={{ fontSize: 10 }} />
            <YAxis type="category" dataKey="name" width={72} tick={{ fontSize: 10 }} />
            <Tooltip formatter={(v) => [`${fmtQty(Number(v ?? 0))} units`, "Required"]} />
            <Bar dataKey="qty" fill={BRAND} radius={[0, 6, 6, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
