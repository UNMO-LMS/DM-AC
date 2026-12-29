import { useState } from "react";
import type { DashboardMonthly } from "../../api/dashboardService";

const money = (v: number) => `\u00a3${Math.round(v).toLocaleString("en-GB")}`;

function smooth(pts: [number, number][]) {
  return pts.map(([x, y], i) => {
    if (!i) return `M ${x} ${y}`;
    const [px, py] = pts[i - 1];
    const m = (px + x) / 2;
    return `C ${m} ${py}, ${m} ${y}, ${x} ${y}`;
  }).join(" ");
}

export function SalesPurchaseCard({ data }: { data: DashboardMonthly[] }) {
  const [months, setMonths] = useState<6 | 12>(12);
  const [hover, setHover] = useState<number | null>(null);
  const rows = data.slice(-months);
  const sales = rows.map((r) => Number(r.sales) || 0);
  const buys = rows.map((r) => Number(r.purchase) || 0);
  const gaps = sales.map((v, i) => v - buys[i]);
  const max = Math.max(1, ...sales, ...buys);
  const maxGap = Math.max(1, ...gaps.map(Math.abs));
  const x = (i: number) => ((i + 0.5) / Math.max(rows.length, 1)) * 600;
  const points = (list: number[]) => list.map((v, i): [number, number] => [x(i), 170 - (v / max) * 155]);
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  const at = hover !== null && hover < rows.length ? hover : null;
  const s = at === null ? sum(sales) : sales[at];
  const p = at === null ? sum(buys) : buys[at];

  return (
    <section aria-label="Sales versus purchases" className="rounded-3xl border border-slate-200 bg-white p-6 text-slate-800">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold !text-slate-800">Sales vs purchases</h3>
          <p className="text-xs text-slate-500" aria-live="polite">{at === null ? `Last ${rows.length} months` : rows[at].name}</p>
        </div>
        <div className="inline-flex rounded-full bg-slate-50 p-1">
          {([6, 12] as const).map((m) => (
            <button key={m} type="button" aria-pressed={months === m} onClick={() => { setMonths(m); setHover(null); }}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${months === m ? "bg-indigo-100 text-indigo-800" : "text-slate-500"}`}>{m}M</button>
          ))}
        </div>
      </header>

      <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
        {[["Sales", s, "#34d399"], ["Purchases", p, "#fb7185"], ["Difference", s - p, s >= p ? "#34d399" : "#fb7185"]].map(([label, value, color]) => (
          <div key={String(label)}>
            <dt className="flex items-center gap-2 text-xs text-slate-500"><span className="h-2 w-2 rounded-full" style={{ background: String(color) }} />{label}</dt>
            <dd className="text-2xl font-bold tabular-nums">{money(Number(value))}</dd>
          </div>
        ))}
      </dl>

      <div className="relative mt-4" onPointerLeave={() => setHover(null)}>
        <svg viewBox="0 0 600 180" preserveAspectRatio="none" className="h-44 w-full" aria-hidden="true">
          {at !== null && <line x1={x(at)} x2={x(at)} y1="0" y2="180" stroke="#64748b" strokeOpacity="0.2" vectorEffect="non-scaling-stroke" />}
          <path d={smooth(points(sales))} fill="none" stroke="#34d399" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
          <path d={smooth(points(buys))} fill="none" stroke="#fb7185" strokeWidth="2" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="flex h-12 items-end">
          {rows.map((r, i) => (
            <span key={r.ym} className="flex h-full flex-1 items-end justify-center px-0.5">
              <span className="block w-full rounded" style={{ height: `${Math.max(6, (Math.abs(gaps[i]) / maxGap) * 100)}%`, background: gaps[i] >= 0 ? "#34d399" : "#fb7185", opacity: at === null || at === i ? 0.8 : 0.25 }} />
            </span>
          ))}
        </div>
        <div className="mt-1 flex text-[11px] text-gray-500">
          {rows.map((r) => <span key={r.ym} className="min-w-0 flex-1 truncate text-center">{r.name}</span>)}
        </div>
        <div className="absolute inset-0 flex">
          {rows.map((r, i) => (
            <button key={r.ym} type="button" className="flex-1 rounded" onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
              aria-label={`${r.name}: sales ${money(sales[i])}, purchases ${money(buys[i])}`} />
          ))}
        </div>
      </div>
    </section>
  );
}