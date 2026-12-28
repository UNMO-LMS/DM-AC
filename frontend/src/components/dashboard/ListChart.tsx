import { useState } from "react";
import { useReducedMotion } from "motion/react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis } from "recharts";

export type ChartRow = { date: string; name: string; value: number };

type Props = {
  rows: ChartRow[];
  /** doosra tab, e.g. "Vendor" */
  nameLabel: string;
  valueLabel: string;
  format: (n: number) => string;
};

/** Table ke rows ka chota bar chart: date ya naam ke hisaab se total */
export function ListChart({ rows, nameLabel, valueLabel, format }: Props) {
  const [by, setBy] = useState<"date" | "name">("date");
  const still = useReducedMotion();
  const totals = new Map<string, number>();
  rows.forEach((r) => totals.set(r[by] || "-", (totals.get(r[by] || "-") ?? 0) + r.value));
  const data = [...totals].map(([label, value]) => ({ label, value }));
  const total = data.reduce((sum, d) => sum + d.value, 0);

  return (
    <div className="mb-4">
      <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
        <p className="text-xs text-gray-500">
          <span className="mr-1.5 text-xl font-semibold text-gray-900 tabular-nums">{format(total)}</span>
          {valueLabel} in the rows below
        </p>
        <div role="group" aria-label="Group chart by" className="inline-flex rounded-full bg-gray-100 p-1">
          {([["date", "Date"], ["name", nameLabel]] as const).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={by === key} onClick={() => setBy(key)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${by === key ? "bg-white text-gray-900 shadow-sm" : "text-gray-600"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="h-36">
        <ResponsiveContainer width="100%" height="100%" debounce={150}>
          <BarChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#F3F4F6" />
            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#6B7280" }}
              tickFormatter={(v: string) => (v.length > 12 ? `${v.slice(0, 11)}...` : v)} />
            <Tooltip cursor={{ fill: "#F9FAFB" }} formatter={(v) => [format(Number(v)), valueLabel]} />
            <Bar dataKey="value" fill="#A00000" radius={[8, 8, 0, 0]} maxBarSize={44} isAnimationActive={!still} animationDuration={600} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}