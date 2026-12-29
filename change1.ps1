# change1.ps1 - Naya "Business activity" heatmap card (sirf frontend)
# Code2 folder se:  powershell -ExecutionPolicy Bypass -File .\change1.ps1
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir = Join-Path $root 'frontend/src/components/dashboard'
$page = Join-Path $root 'frontend/src/pages/dashboard/DashboardOverview.tsx'
$board = Join-Path $dir 'DashboardBoard.tsx'
if (-not (Test-Path $page)) { throw 'DashboardOverview.tsx nahi mila. Script Code2 folder mein rakh kar chalayein.' }

function Edit-Once([string]$text, [string]$anchor, [string]$new) {
    $i = $text.IndexOf($anchor, [StringComparison]::Ordinal)
    if ($i -lt 0) { throw "Code nahi mila: $anchor (koi file change nahi hui)" }
    return $text.Remove($i, $anchor.Length).Insert($i, $new)
}

$card = @'
import { useEffect, useId, useMemo, useState, type KeyboardEvent } from "react";
import { motion } from "motion/react";
import { Activity, CalendarDays, TrendingUp } from "lucide-react";
import { quotationService } from "../../api/quotationService";
import { salesOrderService } from "../../api/salesOrderService";
import { purchaseOrderService } from "../../api/purchaseOrderService";

// Design: Activity Heatmap (21st.dev), data: quotations, sales orders aur purchase orders ki created date
const WEEKS = 53;
const LEVELS = ["bg-zinc-100", "bg-emerald-100", "bg-emerald-300", "bg-emerald-500", "bg-emerald-700"];
const SOURCES = [
  { key: "quotations", label: "Quotations", load: () => quotationService.getAll() as Promise<unknown[]> },
  { key: "sales", label: "Sales orders", load: () => salesOrderService.getAll() as Promise<unknown[]> },
  { key: "purchases", label: "Purchase orders", load: () => purchaseOrderService.getAll() as Promise<unknown[]> },
] as const;
type SourceKey = (typeof SOURCES)[number]["key"];
type Filter = SourceKey | "all";

const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const short = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

function createdDates(records: unknown[]): string[] {
  return records.flatMap((record) => {
    const r = record as Record<string, unknown>;
    const raw = r.createdDate ?? r.created_date ?? r.createdAt ?? r.created_at;
    const d = raw ? new Date(String(raw)) : null;
    return d && !Number.isNaN(d.getTime()) ? [dateKey(d)] : [];
  });
}

export function ActivityHeatmapCard() {
  const uid = useId();
  const today = useMemo(() => {
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    return t;
  }, []);
  const thisYear = today.getFullYear();
  const [year, setYear] = useState(thisYear);
  const [filter, setFilter] = useState<Filter>("all");
  const [data, setData] = useState<Partial<Record<SourceKey, string[]>> | null>(null);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.allSettled(SOURCES.map((s) => s.load())).then((results) => {
      if (!alive) return;
      const next: Partial<Record<SourceKey, string[]>> = {};
      results.forEach((res, i) => {
        if (res.status === "fulfilled") next[SOURCES[i].key] = createdDates(res.value);
      });
      setData(next);
    });
    return () => {
      alive = false;
    };
  }, []);

  const missing = data ? SOURCES.filter((s) => !data[s.key]).map((s) => s.label) : [];

  const { cells, months, end } = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of SOURCES) {
      if (filter !== "all" && filter !== s.key) continue;
      for (const key of data?.[s.key] ?? []) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const end = year >= thisYear ? today : new Date(year, 11, 31);
    const start = new Date(end);
    start.setDate(end.getDate() + (6 - end.getDay()) - (WEEKS * 7 - 1));
    const cells = Array.from({ length: WEEKS * 7 }, (_, i) => {
      const date = new Date(start);
      date.setDate(start.getDate() + i);
      const future = date > end;
      const key = dateKey(date);
      return { key, date, future, count: future ? 0 : counts.get(key) ?? 0 };
    });
    const months: { col: number; label: string }[] = [];
    for (let col = 0; col < WEEKS; col++) {
      const first = cells[col * 7].date;
      if (col > 0 && first.getMonth() === cells[(col - 1) * 7].date.getMonth()) continue;
      const prev = months[months.length - 1];
      if (prev && col - prev.col < 3) months.pop();
      months.push({ col, label: first.toLocaleDateString("en-GB", { month: "short" }) });
    }
    return { cells, months, end };
  }, [data, filter, year, thisYear, today]);

  const real = cells.filter((c) => !c.future);
  const total = real.reduce((sum, c) => sum + c.count, 0);
  const max = Math.max(...real.map((c) => c.count), 1);
  const level = (n: number) => (n <= 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4)));
  let longest = 0;
  let run = 0;
  for (const c of real) {
    run = c.count > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  const best = real.reduce((b, c) => (c.count > b.count ? c : b), real[0]);
  const selected = active !== null ? cells[active] : null;
  const describe = (c: (typeof cells)[number]) => `${c.count || "No"} record${c.count === 1 ? "" : "s"} on ${short(c.date)}`;

  const move = (e: KeyboardEvent) => {
    const step: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 };
    if (!(e.key in step)) return;
    e.preventDefault();
    setActive((a) => {
      const last = real.length - 1;
      if (a === null) return last;
      const next = a + step[e.key];
      return next < 0 || next > last ? a : next;
    });
  };

  const tabs = (items: { id: string | number; label: string }[], current: string | number, pick: (id: string | number) => void, group: string) => (
    <div className="flex flex-wrap rounded-xl border border-zinc-200 bg-zinc-100/70 p-0.5">
      {items.map((t) => (
        <button key={t.id} type="button" aria-pressed={t.id === current} onClick={() => { pick(t.id); setActive(null); }}
          className={`relative rounded-[10px] px-2.5 py-1 text-xs font-medium tabular-nums ${t.id === current ? "text-zinc-900" : "text-zinc-500 hover:text-zinc-700"}`}>
          {t.id === current && (
            <motion.span layoutId={`${uid}-${group}`} className="absolute inset-0 rounded-[10px] bg-white shadow-sm" transition={{ type: "spring", stiffness: 420, damping: 34 }} />
          )}
          <span className="relative">{t.label}</span>
        </button>
      ))}
    </div>
  );

  return (
    <section aria-label="Business activity" className="rounded-3xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.12)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl border border-zinc-200 bg-zinc-50">
            <Activity className="h-5 w-5 text-zinc-700" />
          </div>
          <div>
            <p className="m-0 text-[11px] font-medium text-zinc-500">Business activity</p>
            <p className="m-0 text-lg font-semibold leading-tight text-zinc-900">
              <span className="tabular-nums">{data ? total.toLocaleString("en-GB") : "..."}</span>
              <span className="ml-1.5 text-xs font-normal text-zinc-400">records in 53 weeks</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {tabs([{ id: "all", label: "All" }, ...SOURCES.map((s) => ({ id: s.key, label: s.label }))], filter, (id) => setFilter(id as Filter), "type")}
          {tabs([thisYear - 2, thisYear - 1, thisYear].map((y) => ({ id: y, label: String(y) })), year, (id) => setYear(Number(id)), "year")}
        </div>
      </div>

      <p className="m-0 mt-3 text-[11px] text-zinc-400">
        {short(cells[0].date)} {cells[0].date.getFullYear()} to {short(end)} {end.getFullYear()}
        {missing.length > 0 && <span className="text-rose-500"> (load nahi hua: {missing.join(", ")})</span>}
      </p>

      <div className="mt-2 overflow-x-auto pt-7">
        <div className="min-w-[640px] px-0.5 pb-1">
          <div className="relative h-4">
            {months.map((m) => (
              <span key={m.col} className="absolute top-0 text-[10px] text-zinc-500" style={{ left: `${(m.col / WEEKS) * 100}%` }}>{m.label}</span>
            ))}
          </div>
          <div tabIndex={0} role="group" aria-label="Daily activity. Use arrow keys to explore days." onKeyDown={move}
            onBlur={() => setActive(null)} onMouseLeave={() => setActive(null)} className="relative mt-1 rounded-md">
            <div className="grid grid-flow-col gap-[3px]" style={{ gridTemplateColumns: `repeat(${WEEKS}, minmax(0, 1fr))`, gridTemplateRows: "repeat(7, auto)" }}>
              {cells.map((c, i) => (
                <div key={c.key} onMouseEnter={() => !c.future && setActive(i)}
                  className={`aspect-square rounded-[3px] transition-colors duration-300 ${c.future ? "invisible" : LEVELS[level(c.count)]} ${active === i ? "ring-2 ring-zinc-900/70 ring-offset-1" : ""}`} />
              ))}
            </div>
            {selected && active !== null && (
              <div className="pointer-events-none absolute z-10 whitespace-nowrap rounded-lg bg-zinc-900 px-2 py-1 text-[11px] font-medium text-white shadow-lg"
                style={{
                  left: `${((Math.floor(active / 7) + 0.5) / WEEKS) * 100}%`,
                  top: `${((active % 7) / 7) * 100}%`,
                  transform: `translate(${active < 42 ? "-10%" : active > (WEEKS - 7) * 7 ? "-90%" : "-50%"}, calc(-100% - 6px))`,
                }}>
                {describe(selected)}
              </div>
            )}
            <span className="sr-only" aria-live="polite">{selected ? describe(selected) : ""}</span>
          </div>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-end gap-1.5 text-[10px] text-zinc-400">
        <span>Less</span>
        {LEVELS.map((l) => <span key={l} className={`h-2.5 w-2.5 rounded-[3px] ${l}`} />)}
        <span>More</span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {[
          { icon: Activity, label: "Current streak", value: `${run} day${run === 1 ? "" : "s"}`, tone: "text-amber-500" },
          { icon: CalendarDays, label: "Longest streak", value: `${longest} day${longest === 1 ? "" : "s"}`, tone: "text-violet-500" },
          { icon: TrendingUp, label: "Best day", value: best.count > 0 ? `${best.count} on ${short(best.date)}` : "-", tone: "text-emerald-500" },
        ].map(({ icon: Icon, label, value, tone }) => (
          <div key={label} className="rounded-2xl border border-zinc-200/70 bg-zinc-50/60 px-3 py-2">
            <span className="flex items-center gap-1 text-[10px] font-medium text-zinc-500">
              <Icon className={`h-3 w-3 ${tone}`} />
              <span className="truncate">{label}</span>
            </span>
            <p className="m-0 mt-0.5 truncate text-[13px] font-semibold tabular-nums text-zinc-900">{value}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
'@

$p = [IO.File]::ReadAllText($page, $utf8).Replace("`r`n", "`n")
$d = [IO.File]::ReadAllText($board, $utf8).Replace("`r`n", "`n")
if (-not $p.Contains('ActivityHeatmapCard')) {
    $p = Edit-Once $p 'import React, { useEffect, useMemo, useState } from "react";' "import React, { useEffect, useMemo, useState } from `"react`";`nimport { ActivityHeatmapCard } from `"../../components/dashboard/ActivityHeatmapCard`";"
    $p = Edit-Once $p '<DashWidget id="arriving" span={6}>' "<DashWidget id=`"heatmap`" span={12}>`n          <ActivityHeatmapCard />`n</DashWidget>`n<DashWidget id=`"arriving`" span={6}>"
}
if (-not $d.Contains('"heatmap"')) {
    $d = Edit-Once $d '"arriving", ' '"heatmap", "arriving", '
}
[IO.File]::WriteAllText((Join-Path $dir 'ActivityHeatmapCard.tsx'), $card.Replace("`r`n", "`n") + "`n", $utf8)
[IO.File]::WriteAllText($page, $p, $utf8)
[IO.File]::WriteAllText($board, $d, $utf8)
Write-Host 'Ho gaya. Dashboard refresh karein.' -ForegroundColor Green