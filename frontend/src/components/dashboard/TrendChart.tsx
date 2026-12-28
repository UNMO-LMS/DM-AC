import { useState } from "react";
import type { DashboardMonthly } from "../../api/dashboardService";

const TABS = [
  { key: "sales", label: "Sales", color: "#A00000" },
  { key: "purchase", label: "Purchase", color: "#1D4ED8" },
  { key: "quoted", label: "Quoted", color: "#B45309" },
] as const;
type Key = (typeof TABS)[number]["key"];
const ROWS = 12;

const gbp = (v: number) => `\u00a3${Math.round(v).toLocaleString("en-GB")}`;
const short = (v: number) => new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 }).format(v);

/** Axis ka round maximum */
function niceMax(max: number) {
  if (!(max > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  return ([1, 2, 4, 6, 8, 10].find((m) => m * p >= max) ?? 10) * p;
}

export function TrendChart({ data }: { data: DashboardMonthly[] }) {
  const [tab, setTab] = useState<Key>("sales");
  const [months, setMonths] = useState<6 | 12>(12);
  const [hover, setHover] = useState<number | null>(null);
  const rows = data.slice(-months);
  const active = TABS.find((t) => t.key === tab)!;
  const value = (m: DashboardMonthly | undefined) => Number(m?.[tab]) || 0;
  const total = (key: Key) => rows.reduce((sum, m) => sum + (Number(m[key]) || 0), 0);
  const top = niceMax(Math.max(0, ...rows.map(value)));
  const shown = rows[hover ?? rows.length - 1];
  const previous = value(rows[rows.length - 2]);
  const change = previous ? ((value(rows[rows.length - 1]) - previous) / previous) * 100 : null;

  return (
    <div className="h-full flex flex-col overflow-hidden rounded-2xl border border-gray-300 bg-white shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2 px-5 pt-4">
        <div>
          <h3 className="text-base font-semibold text-gray-900">Business Trend</h3>
          <p className="text-sm text-gray-600" aria-live="polite">
            {shown ? <>{shown.name}: <b className="text-gray-900">{gbp(value(shown))}</b></> : "No data"}
            {hover === null && change !== null && (
              <span className={change < 0 ? "text-red-700" : "text-emerald-700"}> ({change < 0 ? "" : "+"}{change.toFixed(1)}% vs last month)</span>
            )}
          </p>
        </div>
        <div className="inline-flex rounded-full border border-gray-300 p-1">
          {([6, 12] as const).map((m) => (
            <button key={m} type="button" aria-pressed={months === m} onClick={() => { setMonths(m); setHover(null); }}
              className={`px-3 py-1 text-xs font-semibold rounded-full ${months === m ? "bg-gray-900 text-white" : "text-gray-600"}`}>
              {m}M
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-1 gap-2 px-5 pt-4 pb-3 min-h-[240px]">
        <div className="flex flex-col justify-between pb-5 text-right text-[11px] text-gray-500" aria-hidden="true">
          {[1, 0.75, 0.5, 0.25, 0].map((f) => <span key={f}>{short(top * f)}</span>)}
        </div>
        <div className="flex min-w-0 flex-1 gap-1" onPointerLeave={() => setHover(null)}>
          {rows.map((m, i) => {
            const v = value(m);
            const level = v > 0 ? Math.max(1, Math.round((v / top) * ROWS)) : 0;
            return (
              <button key={m.ym} type="button" aria-label={`${m.name}: ${gbp(v)}`}
                onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                className="flex min-w-0 flex-1 flex-col gap-1 rounded">
                <span className="flex flex-1 flex-col-reverse gap-[3px]">
                  {Array.from({ length: ROWS }, (_, r) => (
                    <span key={r} className="flex-1 rounded-[3px] transition-colors"
                      style={{ background: r < level ? active.color : "#EEF0F3", opacity: hover === null || hover === i ? 1 : 0.4 }} />
                  ))}
                </span>
                <span className={`truncate text-center text-[11px] ${hover === i ? "font-bold text-gray-900" : "text-gray-500"}`}>{m.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-3 border-t border-gray-200">
        {TABS.map((t) => (
          <button key={t.key} type="button" aria-pressed={tab === t.key} onClick={() => setTab(t.key)}
            className={`min-w-0 px-4 py-3 text-left ${tab === t.key ? "bg-gray-900 text-white" : "text-gray-700 hover:bg-gray-100"}`}>
            <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide">
              <span className="w-2 h-2 rounded-full ring-1 ring-white" style={{ background: t.color }} />{t.label}
            </span>
            <span className="block truncate text-lg font-bold">{gbp(total(t.key))}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
