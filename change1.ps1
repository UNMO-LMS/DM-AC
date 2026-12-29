# change5.ps1 - Analytics Bento (asal data), colour tiles "Needs attention", Status + Due soon (frontend only, change4 ke baad)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir = Join-Path $root 'frontend/src/components/dashboard'
$pagePath = Join-Path $root 'frontend/src/pages/dashboard/DashboardOverview.tsx'
$boardPath = Join-Path $dir 'DashboardBoard.tsx'
if (-not (Test-Path (Join-Path $dir 'SystemCards.tsx'))) { throw 'Pehle change4.ps1 chalayein, aur change5.ps1 ko Code2 mein rakhein.' }

function Read-Text($p) { [IO.File]::ReadAllText($p).Replace("`r`n", "`n") }
function Swap-One($text, $old, $new) {
  if (-not $text.Contains($old)) { throw "Anchor nahi mila: $old (koi file change nahi hui)" }
  return $text.Replace($old, $new)
}

$page = Read-Text $pagePath
if ($page.Contains('BentoCards')) { Write-Host 'change5 pehle se laga hua hai.'; return }

# ---------- Module 1: Needs attention ----------
$attention = @'
import type { ElementType, MouseEvent } from "react";
import { Link } from "react-router-dom";

export type AttentionItem = { value: number | string; label: string; sub: string; to: string; color: string; icon: ElementType };

type Props = { items: AttentionItem[]; onSelect: (item: AttentionItem, e: MouseEvent) => void };

const TILES = [["#8B3DFF", "#fff"], ["#7CFF5B", "#0a0a0a"], ["#FFB800", "#0a0a0a"], ["#22D3EE", "#0a0a0a"], ["#FF5A1F", "#0a0a0a"], ["#FF3DA5", "#0a0a0a"]];

export function AttentionCards({ items, onSelect }: Props) {
  const total = items.reduce((s, i) => s + (Number(i.value) || 0), 0);
  return (
    <div className="grid grid-cols-2 gap-2 rounded-3xl bg-[#111113] p-3 lg:grid-cols-3">
      {items.map((item, i) => {
        const { value, label, sub, to, icon: Icon } = item;
        const count = Number(value) || 0;
        const [bg, ink] = count ? TILES[i % TILES.length] : ["#3f3f46", "#fff"];
        return (
          <Link key={label} to={to} onClick={(e) => onSelect(item, e)} style={{ background: bg, color: ink }}
            className="flex min-h-[170px] min-w-0 flex-col justify-between rounded-2xl p-4 no-underline transition-[filter,transform] duration-200 hover:brightness-110 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide"><Icon size={16} className="shrink-0" /><span className="truncate">{label}</span></span>
            <span>
              <span className="flex items-end justify-between gap-2">
                <span className="font-mono text-4xl font-medium leading-none tracking-tighter sm:text-5xl">{count.toLocaleString("en-GB")}</span>
                <span className="rounded-md bg-black/80 px-1.5 py-1 font-mono text-[11px] text-white" title="Share of all open items">{total ? ((count / total) * 100).toFixed(1) : 0}%</span>
              </span>
              <span className="mt-2 block truncate text-xs font-medium">{count ? sub : "All clear"}</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}
'@

# ---------- Module 2-6: Bento cards ----------
$bento = @'
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { salesOrderService } from "../../api/salesOrderService";
import { quotationService } from "../../api/quotationService";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import { invoiceService } from "../../api/invoiceService";
import { jobService } from "../../api/jobService";

const DAY = 86400000;
const money = (v: number) => `\u00a3${Math.round(v).toLocaleString("en-GB")}`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const COLORS = ["#8B3DFF", "#7CFF5B", "#FFB800", "#22D3EE", "#FF5A1F", "#FF3DA5", "#60a5fa", "#a1a1aa"];

/** Ek hi list kai cards mein chahiye: 1 minute cache */
function cached<T>(load: () => Promise<T>) {
  let at = 0;
  let hit: Promise<T> | null = null;
  return () => {
    if (!hit || Date.now() - at > 60000) {
      at = Date.now();
      hit = load().catch((e) => { hit = null; throw e; });
    }
    return hit;
  };
}
const orders = cached(() => salesOrderService.getAll());
const quotes = cached(() => quotationService.getAll());
const purchases = cached(() => purchaseOrderService.getAll());
const invoices = cached(() => invoiceService.list());
const jobs = cached(() => jobService.getAll());

function useData<T>(load: () => Promise<T[]>) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setFailed(false);
    load()
      .then((r) => { if (alive) setRows(r); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [load]);
  return { rows, failed };
}

type Sale = { name: string; value: number; at: number };
/** Sirf GBP aur cancel na huay sales orders */
const toSales = (rows: Awaited<ReturnType<typeof orders>>): Sale[] =>
  rows
    .filter((o) => !/cancel/i.test(o.status ?? "") && (!o.currency_code || o.currency_code.toUpperCase() === "GBP"))
    .map((o) => ({ name: o.customer_name || "Unknown customer", value: Number(o.total_amount) || 0, at: new Date(o.created_at ?? "").getTime() }))
    .filter((o) => Number.isFinite(o.at));
const sum = (list: Sale[]) => list.reduce((s, o) => s + o.value, 0);
const between = (list: Sale[], fromDays: number, toDays: number) => {
  const now = Date.now();
  return list.filter((o) => o.at > now - fromDays * DAY && o.at <= now - toDays * DAY);
};

function Delta({ now, before }: { now: number; before: number }) {
  if (!before) return null;
  const d = ((now - before) / before) * 100;
  return <span className={`ml-2 text-xs font-bold ${d >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{d >= 0 ? "\u2191" : "\u2193"}{Math.abs(d).toFixed(1)}%</span>;
}

function Card({ title, note, action, children }: { title: string; note?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex h-full min-w-0 flex-col rounded-[28px] border border-white/10 bg-[#141416] p-5 text-white">
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold !text-white">{title}</h3>
          {note && <p className="text-xs text-gray-400">{note}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
const Note = ({ children }: { children: ReactNode }) => <p className="py-10 text-center text-sm text-gray-400">{children}</p>;
const wait = (failed: boolean) => <Note>{failed ? "Could not load. Refresh the page to retry." : "Loading..."}</Note>;

function Tabs({ items, value, onChange }: { items: string[]; value: number; onChange: (i: number) => void }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-xl bg-white/5 p-1">
      {items.map((t, i) => (
        <button key={t} type="button" aria-pressed={i === value} onClick={() => onChange(i)}
          className={`rounded-lg px-3 py-1 text-xs font-semibold ${i === value ? "bg-white text-gray-900" : "text-gray-400 hover:text-white"}`}>{t}</button>
      ))}
    </div>
  );
}

function smooth(P: [number, number][]) {
  return P.map(([x, y], i) => {
    if (!i) return `M${x},${y}`;
    const [px, py] = P[i - 1];
    const m = (px + x) / 2;
    return `C${m},${py} ${m},${y} ${x},${y}`;
  }).join("");
}

export function RevenueCard() {
  const { rows, failed } = useData(orders);
  const [hover, setHover] = useState<number | null>(null);
  const all = toSales(rows ?? []);
  const month = between(all, 30, 0);
  const total = sum(month);
  let running = 0;
  const points = Array.from({ length: 30 }, (_, i) => {
    running += sum(between(month, 30 - i, 29 - i));
    return { value: running, date: new Date(Date.now() - (29 - i) * DAY).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) };
  });
  const max = Math.max(1, total);
  const P = points.map((p, i): [number, number] => [(i / 29) * 600, 150 - (p.value / max) * 135]);
  return (
    <Card title="Order value" note="Sales orders entered in the last 30 days, GBP">
      {!rows ? wait(failed) : (
        <>
          <p className="font-mono text-4xl font-medium tracking-tighter">{money(total)}<Delta now={total} before={sum(between(all, 60, 30))} /></p>
          <p className="mt-1 text-xs text-gray-400">Average order {money(month.length ? total / month.length : 0)} across {month.length} orders</p>
          <div className="relative mt-4" onPointerLeave={() => setHover(null)}>
            <svg viewBox="0 0 600 160" preserveAspectRatio="none" className="h-40 w-full" aria-hidden="true">
              <path d={`${smooth(P)}L600,160L0,160Z`} fill="#3BF08C" fillOpacity="0.1" />
              <path d={smooth(P)} fill="none" stroke="#3BF08C" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
              {hover !== null && <line x1={P[hover][0]} x2={P[hover][0]} y1="0" y2="160" stroke="#fff" strokeOpacity="0.3" vectorEffect="non-scaling-stroke" />}
            </svg>
            <div className="absolute inset-0 flex">
              {points.map((p, i) => <span key={p.date} className="flex-1" onPointerEnter={() => setHover(i)} />)}
            </div>
          </div>
          <p className="mt-2 text-xs text-gray-400" aria-live="polite">{hover === null ? "Running total" : `${points[hover].date}: ${money(points[hover].value)}`}</p>
        </>
      )}
    </Card>
  );
}

const perMonth = (dates: (string | null | undefined)[], year: number) => {
  const out = Array<number>(12).fill(0);
  dates.forEach((s) => { const d = new Date(s ?? ""); if (d.getFullYear() === year) out[d.getMonth()]++; });
  return out;
};

export function WavesCard() {
  const so = useData(orders);
  const qu = useData(quotes);
  const [hover, setHover] = useState<number | null>(null);
  const year = new Date().getFullYear();
  const soDates = (so.rows ?? []).map((o) => o.created_at);
  const quDates = (qu.rows ?? []).map((q) => (q as { created_at?: string }).created_at ?? q.quoted_date);
  const up = [0, 1, 2].map((n) => perMonth(soDates, year - n));
  const down = [0, 1, 2].map((n) => perMonth(quDates, year - n));
  const max = Math.max(1, ...up.flat(), ...down.flat());
  const x = (i: number) => 10 + (i / 11) * 580;
  const line = (list: number[], dir: number) => smooth(list.map((v, i): [number, number] => [x(i), 110 + dir * (3 + (v / max) * 95)]));
  const total = (list: number[]) => list.reduce((a, b) => a + b, 0);
  return (
    <Card title="Orders and quotations" note={hover === null ? `${year} by month, faded lines are the two years before` : `${MONTHS[hover]} ${year}: ${up[0][hover]} orders, ${down[0][hover]} quotations`}>
      {!so.rows || !qu.rows ? wait(so.failed || qu.failed) : (
        <>
          <div className="flex flex-wrap gap-x-8">
            <p className="font-mono text-3xl tracking-tighter text-sky-400">{total(up[0])}<span className="ml-2 font-sans text-xs text-gray-400">sales orders</span></p>
            <p className="font-mono text-3xl tracking-tighter text-pink-400">{total(down[0])}<span className="ml-2 font-sans text-xs text-gray-400">quotations</span></p>
          </div>
          <div className="relative mt-3" onPointerLeave={() => setHover(null)}>
            <svg viewBox="0 0 600 220" preserveAspectRatio="none" className="h-52 w-full" aria-hidden="true">
              <line x1="0" x2="600" y1="110" y2="110" stroke="#fff" strokeOpacity="0.12" />
              {[2, 1, 0].map((n) => (
                <g key={n} fill="none" strokeWidth={n ? 1.5 : 2.5} opacity={[1, 0.45, 0.22][n]}>
                  <path d={line(up[n], -1)} stroke="#38bdf8" vectorEffect="non-scaling-stroke" />
                  <path d={line(down[n], 1)} stroke="#FF3DA5" vectorEffect="non-scaling-stroke" />
                </g>
              ))}
              {hover !== null && <line x1={x(hover)} x2={x(hover)} y1="0" y2="220" stroke="#fff" strokeOpacity="0.3" vectorEffect="non-scaling-stroke" />}
            </svg>
            <div className="absolute inset-0 flex">
              {MONTHS.map((m, i) => <span key={m} className="flex-1" onPointerEnter={() => setHover(i)} />)}
            </div>
          </div>
        </>
      )}
    </Card>
  );
}

type Box = { name: string; value: number; x: number; y: number; w: number; h: number };
function split(list: { name: string; value: number }[], x: number, y: number, w: number, h: number): Box[] {
  if (list.length <= 1) return list.map((i) => ({ ...i, x, y, w, h }));
  const total = list.reduce((s, i) => s + i.value, 0);
  let cut = 1;
  let part = list[0].value;
  while (cut < list.length - 1 && part + list[cut].value / 2 < total / 2) part += list[cut++].value;
  const f = part / total;
  const a = list.slice(0, cut);
  const b = list.slice(cut);
  return w * 1.4 >= h
    ? [...split(a, x, y, w * f, h), ...split(b, x + w * f, y, w * (1 - f), h)]
    : [...split(a, x, y, w, h * f), ...split(b, x, y + h * f, w, h * (1 - f))];
}

const PERIODS = [["Weekly", 7], ["Monthly", 30], ["Yearly", 365]] as const;

export function CustomerMapCard() {
  const { rows, failed } = useData(orders);
  const [period, setPeriod] = useState(2);
  const all = toSales(rows ?? []);
  const inRange = between(all, PERIODS[period][1], 0);
  const by = new Map<string, number>();
  inRange.forEach((o) => by.set(o.name, (by.get(o.name) ?? 0) + o.value));
  const top = [...by].map(([name, value]) => ({ name, value })).filter((c) => c.value > 0).sort((a, b) => b.value - a.value).slice(0, 8);
  const total = sum(inRange);
  return (
    <Card title="Sales by customer" note="Top 8, GBP sales orders">
      {!rows ? wait(failed) : (
        <>
          <div className="mb-4 grid grid-cols-3 gap-2">
            {PERIODS.map(([label, days], i) => (
              <button key={label} type="button" aria-pressed={i === period} onClick={() => setPeriod(i)} className={`min-w-0 rounded-2xl p-3 text-left ${i === period ? "bg-white/10" : "hover:bg-white/5"}`}>
                <span className="block text-xs font-semibold">{label}</span>
                <span className="mt-1 block truncate font-mono text-lg tracking-tighter sm:text-2xl">{money(sum(between(all, days, 0)))}</span>
                <span className="block text-xs text-gray-400">vs previous<Delta now={sum(between(all, days, 0))} before={sum(between(all, days * 2, days))} /></span>
              </button>
            ))}
          </div>
          {top.length === 0 ? <Note>No sales in this period.</Note> : (
            <div className="relative h-80">
              {split(top, 0, 0, 100, 100).map((b, i) => (
                <div key={b.name} title={`${b.name}: ${money(b.value)}`} className="absolute p-[3px]" style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%` }}>
                  <div className={`flex h-full flex-col justify-between overflow-hidden rounded-2xl p-2.5 ${i === 0 ? "text-white" : "text-neutral-950"}`} style={{ background: COLORS[i] }}>
                    {b.w > 14 && b.h > 14 && <span className="truncate text-[11px] font-bold uppercase">{b.name}</span>}
                    {b.w > 20 && b.h > 32 && (
                      <span className="flex flex-wrap items-end justify-between gap-1">
                        <span className="font-mono text-lg tracking-tighter">{money(b.value)}</span>
                        <span className="rounded-md bg-black/80 px-1.5 py-0.5 font-mono text-[10px] text-white">{((b.value / total) * 100).toFixed(1)}%</span>
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          {top.length > 0 && (
            <table className="mt-4 w-full text-xs">
              <thead><tr className="text-gray-400"><th className="pb-2 text-left font-medium">Customer</th>{PERIODS.map(([l]) => <th key={l} className="pb-2 text-right font-medium">{l}</th>)}</tr></thead>
              <tbody>
                {top.slice(0, 3).map((c) => (
                  <tr key={c.name} className="border-t border-white/10">
                    <td className="max-w-0 truncate py-2">{c.name}</td>
                    {PERIODS.map(([l, days]) => <td key={l} className="py-2 pl-3 text-right font-mono">{money(sum(between(all, days, 0).filter((o) => o.name === c.name)))}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </Card>
  );
}

export function RadarCard() {
  const { rows, failed } = useData(orders);
  const [pick, setPick] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const all = toSales(rows ?? []);
  const years = [...new Set(all.map((o) => new Date(o.at).getFullYear()))].sort((a, b) => b - a).slice(0, 3);
  const year = years[pick] ?? new Date().getFullYear();
  const inYear = all.filter((o) => new Date(o.at).getFullYear() === year);
  const values = MONTHS.map((_, m) => sum(inYear.filter((o) => new Date(o.at).getMonth() === m)));
  const max = Math.max(1, ...values);
  const at = (i: number, r: number): [number, number] => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    return [150 + Math.cos(a) * r, 150 + Math.sin(a) * r];
  };
  const radius = (v: number) => 22 + (v / max) * 88;
  const total = sum(inYear);
  const elapsed = year === new Date().getFullYear() ? new Date().getMonth() + 1 : 12;
  return (
    <Card title="Sales seasonality" note={hover === null ? "Point at a month" : `${MONTHS[hover]} ${year}: ${money(values[hover])}`}
      action={years.length > 1 ? <Tabs items={years.map(String)} value={pick} onChange={setPick} /> : undefined}>
      {!rows ? wait(failed) : (
        <>
          <svg viewBox="0 0 300 300" className="mx-auto w-full max-w-[320px]" role="img" aria-label={`Sales by month, ${year}`} onPointerLeave={() => setHover(null)}>
            {[44, 77, 110].map((r) => <circle key={r} cx="150" cy="150" r={r} fill="none" stroke="#fff" strokeOpacity="0.09" />)}
            <path d={`${MONTHS.map((_, i) => `${i ? "L" : "M"}${at(i, radius(values[i])).join(",")}`).join("")}Z`} fill="#3BF08C" fillOpacity="0.12" stroke="#3BF08C" strokeWidth="2.5" strokeLinejoin="round" />
            {MONTHS.map((m, i) => {
              const [x, y] = at(i, 132);
              const [px, py] = at(i, radius(values[i]));
              return (
                <g key={m} onPointerEnter={() => setHover(i)}>
                  <circle cx={x} cy={y} r="16" fill="transparent" />
                  <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize="11" fill={i === hover ? "#fff" : "#9ca3af"}>{m}</text>
                  <circle cx={px} cy={py} r={i === hover ? 5 : 2.5} fill="#3BF08C" />
                </g>
              );
            })}
          </svg>
          <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-white/10 pt-3">
            {[["Monthly average", money(total / elapsed)], ["Year total", money(total)], ["Orders", String(inYear.length)]].map(([k, v]) => (
              <div key={k} className="min-w-0"><dt className="text-[11px] text-gray-400">{k}</dt><dd className="truncate font-mono text-lg tracking-tighter">{v}</dd></div>
            ))}
          </dl>
        </>
      )}
    </Card>
  );
}

const MODULES = [
  { name: "Sales", to: "/sales-orders", load: async () => (await orders()).map((o) => o.status ?? "") },
  { name: "Purchase", to: "/purchase-orders", load: async () => (await purchases()).map((o) => o.status ?? "") },
  { name: "Jobs", to: "/jobs", load: async () => (await jobs()).map((o) => o.status ?? "") },
  { name: "Quotations", to: "/quotations", load: async () => (await quotes()).map((o) => o.status ?? "") },
  { name: "Invoices", to: "/invoices", load: async () => (await invoices()).map((o) => String((o as { status?: string }).status ?? "")) },
];

export function StatusCard() {
  const [tab, setTab] = useState(0);
  const mod = MODULES[tab];
  return (
    <Card title="Status overview" note="Where every record stands" action={<Tabs items={MODULES.map((m) => m.name)} value={tab} onChange={setTab} />}>
      <StatusTiles key={mod.name} load={mod.load} to={mod.to} />
    </Card>
  );
}

function StatusTiles({ load, to }: { load: () => Promise<string[]>; to: string }) {
  const { rows, failed } = useData(load);
  if (!rows) return wait(failed);
  if (!rows.length) return <Note>Nothing here yet.</Note>;
  const by = new Map<string, number>();
  rows.forEach((s) => { const k = s.replace(/_/g, " ").trim() || "No status"; by.set(k, (by.get(k) ?? 0) + 1); });
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {[...by].sort((a, b) => b[1] - a[1]).map(([status, count], i) => (
        <Link key={status} to={to} className="min-w-0 rounded-2xl bg-white/5 p-3 text-white no-underline hover:bg-white/10 hover:text-white">
          <span className="flex items-center gap-2 text-xs capitalize text-gray-300"><i className="h-2 w-2 shrink-0 rounded-sm" style={{ background: COLORS[i % COLORS.length] }} /><span className="truncate">{status}</span></span>
          <span className="mt-2 block font-mono text-3xl tracking-tighter">{count}</span>
          <span className="mt-2 block h-1 overflow-hidden rounded-full bg-white/10"><span className="block h-full" style={{ width: `${(count / rows.length) * 100}%`, background: COLORS[i % COLORS.length] }} /></span>
        </Link>
      ))}
    </div>
  );
}

type Due = { key: string; kind: string; title: string; to: string; date: string };
const DONE = /complete|shipped|closed|cancel|paid|accepted|rejected|void/i;

const loadDue = async (): Promise<Due[]> => {
  const [j, i, q] = await Promise.allSettled([jobs(), invoices(), quotes()]);
  if ([j, i, q].every((r) => r.status === "rejected")) throw new Error("load failed");
  const out: Due[] = [];
  const add = (kind: string, key: string, title: string, to: string, date?: string | null) => { if (date) out.push({ kind, key, title, to, date: date.slice(0, 10) }); };
  if (j.status === "fulfilled") j.value.filter((x) => !DONE.test(x.status ?? "")).forEach((x) => add("Job due", `j${x.id}`, x.job_number || `Job ${x.id}`, `/jobs/edit/${x.id}`, x.due_date));
  if (i.status === "fulfilled") i.value.filter((x) => Number(x.amount_due) > 0 && !DONE.test(String((x as { status?: string }).status ?? ""))).forEach((x) => add("Payment due", `i${x.id}`, `${x.invoice_number} ${x.customer_name ?? ""}`, "/invoices", x.due_date));
  if (q.status === "fulfilled") q.value.filter((x) => !DONE.test(x.status ?? "")).forEach((x) => add("Quote expires", `q${x.id}`, `${x.quotation_number} ${x.customer_name ?? ""}`, "/quotations", x.expiration_date));
  const from = new Date().toISOString().slice(0, 10);
  const until = new Date(Date.now() + 14 * DAY).toISOString().slice(0, 10);
  return out.filter((d) => d.date >= from && d.date <= until).sort((a, b) => a.date.localeCompare(b.date));
};

export function DueSoonCard() {
  const { rows, failed } = useData(loadDue);
  return (
    <Card title="Due in the next 14 days" note={rows ? `${rows.length} items: jobs, payments and quotations` : undefined}>
      {!rows ? wait(failed) : rows.length === 0 ? <Note>Nothing due in the next 14 days.</Note> : (
        <ul className="max-h-96 divide-y divide-white/10 overflow-y-auto">
          {rows.map((d) => (
            <li key={d.key}>
              <Link to={d.to} className="flex items-center gap-3 py-2.5 text-white no-underline hover:text-white hover:opacity-80">
                <span className="w-14 shrink-0 font-mono text-xs text-gray-400">{new Date(d.date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
                <span className="min-w-0 flex-1 truncate text-sm">{d.title}</span>
                <span className="shrink-0 rounded-md bg-white/10 px-2 py-0.5 text-[11px]">{d.kind}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
'@

# ---------- Wiring ----------
$page = Swap-One $page '<CustomersCard />' '<CustomerMapCard />'
$page = Swap-One $page '<SeasonCard data={data.monthly ?? []} />' '<RadarCard />'
$page = Swap-One $page '<QuotesCard />' '<StatusCard />'
$widgets = ''
foreach ($w in @(@('ordervalue', 'RevenueCard'), @('waves', 'WavesCard'), @('due', 'DueSoonCard'))) {
  $widgets += "<DashWidget id=`"$($w[0])`" span={6}>`n          <$($w[1]) />`n</DashWidget>`n"
}
$anchor = '<DashWidget id="activity"'
$page = Swap-One $page $anchor ($widgets + $anchor)
$page = Swap-One $page 'import { CustomersCard, SeasonCard, InvoicesCard, QuotesCard } from' 'import { InvoicesCard } from'
$page = Swap-One $page 'const BRAND =' "import { RevenueCard, WavesCard, CustomerMapCard, RadarCard, StatusCard, DueSoonCard } from `"../../components/dashboard/BentoCards`";`n`nconst BRAND ="
$board = Swap-One (Read-Text $boardPath) '"customers",' '"ordervalue", "waves", "due", "customers",'

[IO.File]::WriteAllText((Join-Path $dir 'BentoCards.tsx'), $bento, $utf8)
[IO.File]::WriteAllText((Join-Path $dir 'AttentionCards.tsx'), $attention, $utf8)
[IO.File]::WriteAllText($pagePath, $page, $utf8)
[IO.File]::WriteAllText($boardPath, $board, $utf8)
Write-Host 'change5 lag gaya: Bento cards, colour tiles, Status aur Due soon.'