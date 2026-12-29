import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { salesOrderService } from "../../api/salesOrderService";
import { invoiceService } from "../../api/invoiceService";
import { quotationService } from "../../api/quotationService";
import type { DashboardMonthly } from "../../api/dashboardService";
import { ListBones } from "./CardSkeleton";

const money = (v: number) => `\u00a3${Math.round(v).toLocaleString("en-GB")}`;
const isGbp = (code?: string | null) => !code || code.toUpperCase() === "GBP";
const COLORS = ["#34d399", "#60a5fa", "#c084fc", "#fbbf24", "#fb923c", "#fb7185", "#22d3ee", "#a3e635"];

function useLoad<T>(load: () => Promise<T[]>) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    load()
      .then((r) => { if (alive) setRows(r); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [load]);
  return { rows, failed };
}

const loadOrders = () => salesOrderService.getAll();
const loadInvoices = () => invoiceService.list();
const loadQuotes = () => quotationService.getAll();

function Shell({ title, note, to, action, children }: { title: string; note: string; to?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex h-full flex-col rounded-3xl border border-slate-200 bg-white p-5 text-slate-800">
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold !text-slate-800">{title}</h3>
          <p className="text-xs text-slate-500">{note}</p>
        </div>
        {to && <Link to={to} className="text-xs font-semibold text-slate-600 hover:text-slate-900">View all</Link>}
        {action}
      </header>
      {children}
    </section>
  );
}

const Wait = ({ failed }: { failed: boolean }) =>
  failed ? <p className="py-10 text-center text-sm text-slate-500">Could not load. Refresh the page to retry.</p> : <ListBones />;
const Empty = ({ text }: { text: string }) => <p className="py-10 text-center text-sm text-slate-500">{text}</p>;

type Box = { name: string; value: number; x: number; y: number; w: number; h: number };

/** Treemap: list ko do barabar hisson mein baant kar box banata hai */
function split(list: { name: string; value: number }[], x: number, y: number, w: number, h: number): Box[] {
  if (list.length <= 1) return list.map((i) => ({ ...i, x, y, w, h }));
  const total = list.reduce((s, i) => s + i.value, 0);
  let cut = 1;
  let sum = list[0].value;
  while (cut < list.length - 1 && sum + list[cut].value / 2 < total / 2) sum += list[cut++].value;
  const f = sum / total;
  const a = list.slice(0, cut);
  const b = list.slice(cut);
  return w * 1.8 >= h
    ? [...split(a, x, y, w * f, h), ...split(b, x + w * f, y, w * (1 - f), h)]
    : [...split(a, x, y, w, h * f), ...split(b, x, y + h * f, w, h * (1 - f))];
}

export function CustomersCard() {
  const { rows, failed } = useLoad(loadOrders);
  const [hover, setHover] = useState<string | null>(null);
  const orders = (rows ?? []).filter((o) => !/cancel/i.test(o.status ?? ""));
  const local = orders.filter((o) => isGbp(o.currency_code));
  const totals = new Map<string, number>();
  local.forEach((o) => {
    const name = o.customer_name || "Unknown customer";
    totals.set(name, (totals.get(name) ?? 0) + (Number(o.total_amount) || 0));
  });
  const top = [...totals].map(([name, value]) => ({ name, value })).filter((c) => c.value > 0).sort((a, b) => b.value - a.value).slice(0, 8);
  const all = local.reduce((s, o) => s + (Number(o.total_amount) || 0), 0);
  const shown = top.find((c) => c.name === hover);
  const other = orders.length - local.length;
  return (
    <Shell title="Sales by customer" to="/sales-orders"
      note={shown ? `${shown.name}: ${money(shown.value)} (${Math.round((shown.value / all) * 100)}%)` : `Top ${top.length} of all GBP sales orders${other ? `, ${other} in other currencies left out` : ""}`}>
      {!rows ? <Wait failed={failed} /> : top.length === 0 ? <Empty text="No sales order values yet." /> : (
        <div className="relative min-h-[260px] flex-1" onPointerLeave={() => setHover(null)}>
          {split(top, 0, 0, 100, 100).map((b, i) => (
            <button key={b.name} type="button" onPointerEnter={() => setHover(b.name)} onFocus={() => setHover(b.name)} onBlur={() => setHover(null)}
              aria-label={`${b.name}: ${money(b.value)}`} className="absolute p-[2px]" style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%` }}>
              <span className="flex h-full w-full flex-col justify-end overflow-hidden rounded-xl p-2 text-left text-gray-950" style={{ background: COLORS[i], opacity: hover && hover !== b.name ? 0.35 : 1 }}>
                {b.w > 18 && b.h > 20 && <><span className="truncate text-[11px] font-semibold">{b.name}</span><span className="truncate text-sm font-bold">{money(b.value)}</span></>}
              </span>
            </button>
          ))}
        </div>
      )}
    </Shell>
  );
}

const METRICS = [["sales", "Sales", "#34d399"], ["quoted", "Quoted", "#fbbf24"], ["purchase", "Purchase", "#60a5fa"]] as const;

export function SeasonCard({ data }: { data: DashboardMonthly[] }) {
  const [metric, setMetric] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const [key, label, color] = METRICS[metric];
  const rows = data.slice(-12);
  const values = rows.map((r) => Number(r[key]) || 0);
  const max = Math.max(1, ...values);
  const at = (i: number, radius: number): [number, number] => {
    const a = (i / Math.max(rows.length, 1)) * Math.PI * 2 - Math.PI / 2;
    return [150 + Math.cos(a) * radius, 150 + Math.sin(a) * radius];
  };
  const shape = values.map((v, i) => at(i, 16 + (v / max) * 94).join(",")).join(" ");
  const best = values.indexOf(Math.max(...values));
  const i = hover !== null && hover < rows.length ? hover : best;
  return (
    <Shell title="Seasonality" note={rows[i] ? `${hover === null ? "Best month, " : ""}${rows[i].name}: ${money(values[i])}` : "No monthly data"}
      action={
        <div className="inline-flex rounded-full bg-slate-50 p-1">
          {METRICS.map((m, n) => (
            <button key={m[0]} type="button" aria-pressed={n === metric} onClick={() => setMetric(n)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${n === metric ? "bg-indigo-100 text-indigo-800" : "text-slate-500"}`}>{m[1]}</button>
          ))}
        </div>
      }>
      <svg viewBox="0 0 300 300" className="mx-auto w-full max-w-[300px]" role="img" aria-label={`${label} by month`} onPointerLeave={() => setHover(null)}>
        {[40, 75, 110].map((r) => <circle key={r} cx="150" cy="150" r={r} fill="none" stroke="#64748b" strokeOpacity="0.09" />)}
        <polygon points={shape} fill={color} fillOpacity="0.2" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
        {rows.map((r, n) => {
          const [x, y] = at(n, 130);
          const [px, py] = at(n, 16 + (values[n] / max) * 94);
          return (
            <g key={r.ym} onPointerEnter={() => setHover(n)}>
              <circle cx={x} cy={y} r="16" fill="transparent" />
              <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize="11" fill={n === i ? "#0f172a" : "#64748b"}>{r.name}</text>
              <circle cx={px} cy={py} r={n === i ? 5 : 2.5} fill={color} />
            </g>
          );
        })}
      </svg>
    </Shell>
  );
}

export function InvoicesCard() {
  const { rows, failed } = useLoad(loadInvoices);
  const today = new Date().toISOString().slice(0, 10);
  const open = (rows ?? []).filter((v) => !/void|cancel|draft|delete/i.test(String((v as { status?: string }).status ?? "")) && Number(v.amount_due) > 0);
  const local = open.filter((v) => isGbp(v.currency_code));
  const late = local.filter((v) => v.due_date && v.due_date.slice(0, 10) < today).sort((a, b) => Number(b.amount_due) - Number(a.amount_due));
  const sum = (list: typeof local) => list.reduce((s, v) => s + Number(v.amount_due), 0);
  const owed = sum(local);
  const overdue = sum(late);
  const other = open.length - local.length;
  return (
    <Shell title="Money owed to you" to="/invoices" note={`${local.length} unpaid GBP invoices${other ? `, ${other} in other currencies left out` : ""}`}>
      {!rows ? <Wait failed={failed} /> : local.length === 0 ? <Empty text="No unpaid invoices." /> : (
        <>
          <p className="text-4xl font-bold tracking-tighter tabular-nums">{money(owed)}</p>
          <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-emerald-400" aria-hidden="true">
            <span className="bg-rose-400" style={{ width: `${owed ? (overdue / owed) * 100 : 0}%` }} />
          </div>
          <p className="mt-2 text-xs text-slate-500"><b className="text-rose-700">{money(overdue)}</b> overdue, {money(owed - overdue)} not yet overdue</p>
          <ul className="mt-4 divide-y divide-slate-100">
            {late.slice(0, 4).map((v) => (
              <li key={v.id} className="flex justify-between gap-3 py-2 text-xs">
                <span className="min-w-0 truncate">{v.invoice_number}<span className="text-slate-500"> {v.customer_name}</span></span>
                <span className="shrink-0 font-semibold tabular-nums">{money(Number(v.amount_due))}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Shell>
  );
}

export function QuotesCard() {
  const { rows, failed } = useLoad(loadQuotes);
  const groups = new Map<string, number>();
  (rows ?? []).forEach((q) => {
    const status = q.status || "No status";
    groups.set(status, (groups.get(status) ?? 0) + 1);
  });
  const list = [...groups].sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...list.map((g) => g[1]));
  return (
    <Shell title="Quotation pipeline" to="/quotations" note={rows ? `${rows.length} quotations by status` : "By status"}>
      {!rows ? <Wait failed={failed} /> : list.length === 0 ? <Empty text="No quotations yet." /> : (
        <ul className="space-y-3">
          {list.slice(0, 7).map(([status, count], i) => (
            <li key={status}>
              <div className="flex justify-between text-xs"><span className="capitalize">{status.replace(/_/g, " ")}</span><span className="font-bold tabular-nums">{count}</span></div>
              <div className="mt-1 h-2.5 rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${(count / max) * 100}%`, background: COLORS[i] }} /></div>
            </li>
          ))}
        </ul>
      )}
    </Shell>
  );
}