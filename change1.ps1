# change13 - Item-view typography + ledger style table + animations (frontend only)
# Pehle change10, change11, change12 lagay hone chahiye.
# Code2 folder se:  powershell -ExecutionPolicy Bypass -File .\change13.ps1
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { $root = $PSScriptRoot }
$mp = Join-Path $root 'frontend/src/pages/machinistPortal'
$tsxPath = Join-Path $mp 'MachinistDashboard.tsx'
$cardPath = Join-Path $mp 'ProductionTrendCard.tsx'
$cssPath = Join-Path $mp 'machinistDashboard.css'
foreach ($p in $tsxPath, $cardPath, $cssPath) { if (-not (Test-Path $p)) { throw "File nahi mili: $p (pehle change10-12 chalayen, Code2 folder se)" } }
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Lf($s) { $s.Replace("`r`n", "`n") }
$t = Lf ([IO.File]::ReadAllText($tsxPath))
$k = Lf ([IO.File]::ReadAllText($cardPath))
$c = Lf ([IO.File]::ReadAllText($cssPath))
if ($t.Contains('DashboardBits')) { Write-Host 'change13 pehle se laga hua hai.'; return }
if (-not ($t.Contains('mp-bulk') -and $t.Contains('const CountUp'))) { throw 'Pehle change11 aur change12 chalayen.' }

function Sub($text, $pattern, $new) {
    $re = [regex]$pattern
    if ($re.Matches($text).Count -ne 1) { throw "Anchor nahi mila, koi file change nahi hui: $pattern" }
    $value = Lf $new
    return $re.Replace($text, [Text.RegularExpressions.MatchEvaluator]{ param($m) $value })
}
function Edit($pattern, $new) { $script:t = Sub $script:t $pattern $new }
function Swap($old, $new) { Edit ([regex]::Escape((Lf $old))) $new }
function CardSwap($old, $new) { $script:k = Sub $script:k ([regex]::Escape((Lf $old))) $new }
$bits = @'
import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, Check } from "lucide-react";

/** Messages ek ke baad ek fade in / out hote hain */
export const FadeTicker: React.FC<{ items: string[] }> = ({ items }) => {
  const [i, setI] = useState(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return;
    const id = setInterval(() => setI((n) => n + 1), 3500);
    return () => clearInterval(id);
  }, [reduced]);
  const text = items[i % items.length];
  return (
    <AnimatePresence mode="wait">
      <motion.p key={i % items.length} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
        {text}
      </motion.p>
    </AnimatePresence>
  );
};

export const RowsMenu: React.FC<{ value: number; onChange: (n: number) => void }> = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <div className="mp-menu" ref={box}>
      <button type="button" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>
        {value} / page <ChevronDown className="w-3.5 h-3.5" style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .2s" }} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul initial={{ opacity: 0, y: 6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.96 }} transition={{ duration: 0.15 }}>
            {[7, 10, 25, 50].map((n) => (
              <li key={n}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(n);
                    setOpen(false);
                  }}
                >
                  {n} / page {n === value && <Check className="w-3.5 h-3.5" />}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
};

export const QueueMix: React.FC<{ running: number; ready: number; pending: number; complete: number }> = (c) => {
  const parts = [
    { label: "Running", n: c.running, color: "#0284c7" },
    { label: "Ready", n: c.ready, color: "#7c3aed" },
    { label: "Pending", n: c.pending, color: "#d97706" },
    { label: "Completed", n: c.complete, color: "#059669" },
  ];
  const total = parts.reduce((s, p) => s + p.n, 0);
  if (!total) return null;
  return (
    <div className="mp-mix">
      <div className="mp-mix__bar" aria-hidden>
        {parts.map((p) => (
          <span key={p.label} style={{ width: `${(p.n / total) * 100}%`, background: p.color }} />
        ))}
      </div>
      <ul>
        {parts.map((p) => (
          <li key={p.label}>
            <i style={{ background: p.color }} />
            {p.label} <b>{p.n}</b>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const TableShimmer: React.FC = () => (
  <div className="mp-shimmer" role="status" aria-label="Loading jobs">
    {Array.from({ length: 6 }, (_, r) => (
      <div key={r}>
        {[14, 22, 12, 10, 18, 8].map((w, i) => (
          <span key={i} style={{ width: `${w}%` }} />
        ))}
      </div>
    ))}
  </div>
);
'@
$foot = @'
          {/* Pagination */}
          {!loading && !error && filtered.length > 0 && (
            <div className="mp-foot relative z-10">
              <div>
                <span>
                  Showing {(page - 1) * pageSize + 1}-{Math.min(page * pageSize, filtered.length)} of {filtered.length} jobs
                </span>
                <RowsMenu
                  value={pageSize}
                  onChange={(n) => {
                    setPageSize(n);
                    setPage(1);
                  }}
                />
              </div>
              <div>
                <BoxedPager
                  page={page}
                  total={pageCount}
                  onPage={setPage}
                  items={Array.from({ length: pageCount }, (_, i) => i + 1)
                    .filter((n) => n === 1 || n === pageCount || Math.abs(n - page) <= 1)
                    .map((n) => ({ label: n, targetPage: n }))}
                />
              </div>
            </div>
          )}
'@
$css = @'

/* change13: item-view typography, ledger table, motion */
.mp-dash { font-family: Inter, ui-sans-serif, system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
.mp-dash .mp-machinebar { padding: 0; overflow: hidden; }
.mp-dash .mp-machinebar > p { padding: .75rem .9rem; }
.mp-dash .mp-machinebar > div:first-child, .mp-dash .mp-head, .mp-dash .mp-cardhead { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; min-height: 57px; margin: 0; padding: .625rem .9rem; border-bottom: 1px solid rgba(160,0,0,.12); background: linear-gradient(90deg, rgba(160,0,0,.09), rgba(160,0,0,.03)); }
.mp-dash .mp-machinebar h2, .mp-dash .mp-head h2, .mp-dash .mp-cardhead h2 { display: flex; align-items: center; gap: .5rem; font-size: 16px; line-height: 24px; font-weight: 600; color: #0f172a; }
.mp-dash .mp-head h2 svg, .mp-dash .mp-cardhead h2 svg { color: #a00000; }
.mp-dash .mp-head p, .mp-dash .mp-machinebar p { font-size: 12px; font-weight: 400; color: #64748b; }
.mp-dash .mp-head__stat { display: flex; align-items: center; gap: .75rem; }
.mp-dash .mp-refresh { display: inline-flex; align-items: center; gap: .35rem; padding: .35rem .8rem; border-radius: .5rem; background: #a00000; color: #fff; font-size: 13px; font-weight: 600; }
.mp-dash .mp-refresh:hover { background: #8a0000; }
.mp-dash .mp-refresh:active svg { animation: mp-spin .6s linear; }
.mp-dash .mp-trend { display: block; padding: 0; overflow: hidden; }
.mp-dash .mp-trend__body { display: flex; gap: 1.5rem; padding: 1rem .9rem; }
.mp-dash .mp-trend__summary, .mp-dash .mp-trend__main { animation: mp-rise .5s ease both; }
.mp-dash .mp-trend__cols span { transform-origin: bottom; animation: mp-grow .5s ease both; }
.mp-dash .mp-mix { padding: .8rem 1.25rem 0; }
.mp-dash .mp-mix__bar { display: flex; height: 8px; overflow: hidden; border-radius: 99px; background: #f1f5f9; }
.mp-dash .mp-mix__bar span { transform-origin: left; animation: mp-wide .8s ease both; transition: width .5s; }
.mp-dash .mp-mix ul { display: flex; flex-wrap: wrap; gap: 1rem; margin-top: .45rem; font-size: 12px; color: #475569; }
.mp-dash .mp-mix li { display: flex; align-items: center; gap: .35rem; }
.mp-dash .mp-mix i { width: 8px; height: 8px; border-radius: 2px; }
.mp-dash .mp-mix b { color: #0f172a; font-weight: 600; }
.mp-dash .mp-tabs button { display: inline-flex; align-items: center; gap: .35rem; font-weight: 600; }
.mp-dash .mp-table { overflow: visible; }
.mp-dash .mp-head { border-radius: 1rem 1rem 0 0; }
.mp-dash .mp-head + div { padding-top: .8rem; padding-bottom: .5rem; }
.mp-dash .mp-scroll { border-color: #cbd5e1; }
.mp-dash .mp-table table { font-size: 14px; }
.mp-dash .mp-table thead tr { background: #f8fafc; border-bottom: 1px solid #cbd5e1; color: #64748b; font-size: 12px; letter-spacing: 0; }
.mp-dash .mp-table thead th, .mp-dash .mp-table tbody > tr > td { border-right: 1px solid #e2e8f0; padding: .75rem .9rem; }
.mp-dash .mp-table thead th:last-child, .mp-dash .mp-table tbody > tr > td:last-child { border-right: 0; }
.mp-dash .mp-table thead th { font-weight: 600; }
.mp-dash .mp-table th:is([aria-sort="ascending"], [aria-sort="descending"]) { background: rgba(160,0,0,.1); box-shadow: inset 0 -2px 0 #a00000; }
.mp-dash .mp-table th:is([aria-sort="ascending"], [aria-sort="descending"]) .mp-sort { color: #a00000; }
.mp-dash table:has(th:nth-child(3):is([aria-sort="ascending"], [aria-sort="descending"])) tbody > tr > td:nth-child(3),
.mp-dash table:has(th:nth-child(5):is([aria-sort="ascending"], [aria-sort="descending"])) tbody > tr > td:nth-child(5),
.mp-dash table:has(th:nth-child(10):is([aria-sort="ascending"], [aria-sort="descending"])) tbody > tr > td:nth-child(10),
.mp-dash table:has(th:nth-child(11):is([aria-sort="ascending"], [aria-sort="descending"])) tbody > tr > td:nth-child(11) { background: rgba(160,0,0,.05); }
.mp-dash .mp-table tbody > tr { animation: mp-rise .35s ease both; }
.mp-dash .mp-table tbody > tr:nth-child(2) { animation-delay: .04s; }
.mp-dash .mp-table tbody > tr:nth-child(3) { animation-delay: .08s; }
.mp-dash .mp-table tbody > tr:nth-child(4) { animation-delay: .12s; }
.mp-dash .mp-table tbody > tr:nth-child(n+5) { animation-delay: .16s; }
.mp-dash .mp-foot { flex-wrap: wrap; padding-right: 5.5rem; border-color: #cbd5e1; background: #fff; font-size: 14px; }
.mp-dash .mp-foot nav { margin: 0; width: auto; }
.mp-dash .mp-menu { position: relative; }
.mp-dash .mp-menu ul { position: absolute; bottom: calc(100% + 6px); left: 0; z-index: 30; min-width: 8.5rem; padding: 4px; background: #fff; border: 1px solid #e2e8f0; border-radius: .6rem; box-shadow: 0 10px 24px rgba(15,23,42,.14); transform-origin: bottom left; }
.mp-dash .mp-foot .mp-menu ul button { width: 100%; justify-content: space-between; border: 0; }
.mp-dash .mp-kpis .mp-stat::after { content: ""; position: absolute; inset: 0; background: linear-gradient(110deg, transparent 35%, rgba(255,255,255,.22) 50%, transparent 65%); transform: translateX(-100%); pointer-events: none; }
.mp-dash .mp-kpis > :hover.mp-stat::after, .mp-dash .mp-kpis > :hover .mp-stat::after { transform: translateX(100%); transition: transform .8s ease; }
.mp-dash .mp-shimmer { padding: 0 1.25rem 1.25rem; }
.mp-dash .mp-shimmer > div { display: flex; justify-content: space-between; padding: 1.1rem .5rem; border-bottom: 1px solid #f1f5f9; }
.mp-dash .mp-shimmer span { height: 12px; border-radius: 6px; background: linear-gradient(90deg, #eef2f6 25%, #f8fafc 50%, #eef2f6 75%); background-size: 200% 100%; animation: mp-shim 1.2s linear infinite; }
@keyframes mp-shim { from { background-position: 200% 0; } to { background-position: -200% 0; } }
@keyframes mp-rise { from { opacity: 0; transform: translateY(6px); } }
@keyframes mp-grow { from { transform: scaleY(0); } }
@keyframes mp-wide { from { transform: scaleX(0); } }
@keyframes mp-spin { to { transform: rotate(360deg); } }
@media (max-width: 767px) { .mp-dash .mp-trend__body { flex-direction: column; } }
@media (prefers-reduced-motion: reduce) { .mp-dash *, .mp-dash *::after { animation: none !important; transition: none !important; } }
'@

# ---------- Module 1: imports + rows per page ----------
$line = 'import "./machinistDashboard.css";'
Swap $line ($line + "`n" + 'import { FadeTicker, QueueMix, RowsMenu, TableShimmer } from "./DashboardBits";' + "`n" + 'import { BoxedPager } from "../../components/ui/pagination";')
Swap "  Download,`n" "  Download,`n  ClipboardList,`n  RefreshCw,`n  Zap,`n"
Swap '  const [page, setPage] = useState(1);' "  const [page, setPage] = useState(1);`n  const [pageSize, setPageSize] = useState(PAGE_SIZE);"
Swap 'Math.ceil(filtered.length / PAGE_SIZE)' 'Math.ceil(filtered.length / pageSize)'
Swap 'slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)' 'slice((page - 1) * pageSize, page * pageSize)'

# ---------- Module 2: card header, fade text, refresh, queue mix ----------
Swap '<h2>Production Jobs</h2>' '<h2><ClipboardList className="w-4 h-4" />Production Jobs</h2>'
Swap '<p>Every operation in this queue, with status and progress.</p>' '<FadeTicker items={[`${statusCounts.running} jobs running now`, `${statusCounts.pending} waiting to start`, `${efficiency}% of this queue completed`]} />'
Edit '(?s)<p>Open jobs</p>\n +<strong>.*?</strong>\n' "<button type=`"button`" className=`"mp-refresh`" onClick={() => refetch()}>`n                <RefreshCw className=`"w-3.5 h-3.5`" /> Refresh`n              </button>`n"
Edit '(?=          \{loading \? \()' "          <QueueMix {...statusCounts} />`n"

# ---------- Module 3: tab icons, shimmer, tab change animation ----------
$i = 'className="w-3.5 h-3.5" />'
Swap 'All ({assignments.length})' "<Layers $i All ({assignments.length})"
Edit '\S+ Runnable \(\{runnableCount\}\)' "<Zap $i Runnable ({runnableCount})"
Swap 'Running ({statusCounts.running})' "<PlayCircle $i Running ({statusCounts.running})"
Swap 'Pending ({statusCounts.pending})' "<Clock $i Pending ({statusCounts.pending})"
Swap 'Completed ({statusCounts.complete})' "<CheckCircle2 $i Completed ({statusCounts.complete})"
Swap 'Late ({lateJobs})' "<AlertTriangle $i Late ({lateJobs})"
Swap '<div className="flex justify-center py-16"><Loader2 className="w-7 h-7 text-[#A00000] animate-spin" /></div>' '<TableShimmer />'
Edit '<tbody>(?=\n +\{pageRows\.map)' '<tbody key={`${tableFilter}-${page}`}>'

# ---------- Module 4: ledger jaisa pager ----------
Edit '(?s) +\{/\* Pagination \*/\}.*?(?=        </div>\n      </div>\n\n      <MachinistAddMachineModal)' $foot

# ---------- Module 5: trend card header ----------
CardSwap 'import React, { useMemo, useState } from "react";' "import React, { useMemo, useState } from `"react`";`nimport { TrendingUp } from `"lucide-react`";"
CardSwap 'useState<"curve" | "bars">("curve")' 'useState<"curve" | "bars">("bars")'
$ctl = [regex]::Match($k, '(?s) +<div className="mp-trend__controls">.*?\n        </div>\n(?=\n +<div className="mp-trend__plot")')
if (-not $ctl.Success) { throw 'Anchor nahi mila (trend controls), koi file change nahi hui.' }
$k = $k.Remove($ctl.Index, $ctl.Length)
CardSwap '      <div className="mp-trend__summary">
        <h2>Completed operations</h2>' ("      <header className=`"mp-cardhead`">`n        <h2><TrendingUp className=`"w-4 h-4`" />Completed operations</h2>`n" + $ctl.Value + "      </header>`n      <div className=`"mp-trend__body`">`n      <div className=`"mp-trend__summary`">")
CardSwap "    </section>" "      </div>`n    </section>"

# ---------- Sab anchors OK: backup, phir likho ----------
foreach ($p in $tsxPath, $cardPath, $cssPath) { Copy-Item $p "$p.change13.bak" -Force }
[IO.File]::WriteAllText((Join-Path $mp 'DashboardBits.tsx'), (Lf $bits), $utf8)
[IO.File]::WriteAllText($tsxPath, $t, $utf8)
[IO.File]::WriteAllText($cardPath, $k, $utf8)
[IO.File]::WriteAllText($cssPath, $c + (Lf $css), $utf8)
Write-Host 'change13 lag gaya. Frontend refresh karein.' -ForegroundColor Green