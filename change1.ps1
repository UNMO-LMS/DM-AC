# change9 - Machinist Dashboard behtar (frontend only, backend untouched)
# Code2 folder se:  powershell -ExecutionPolicy Bypass -File .\change9.ps1
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { $root = $PSScriptRoot }
$mp = Join-Path $root 'frontend/src/pages/machinistPortal'
$tsxPath = Join-Path $mp 'MachinistDashboard.tsx'
if (-not (Test-Path $tsxPath)) { throw "File nahi mili: $tsxPath (Code2 folder se chalayen)" }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$t = [IO.File]::ReadAllText($tsxPath).Replace("`r`n", "`n")

function Lf($s) { $s.Replace("`r`n", "`n") }
function Swap($old, $new) {
    $old = Lf $old
    if (-not $script:t.Contains($old)) { throw "Anchor nahi mila, koi file change nahi hui: $old" }
    $script:t = $script:t.Replace($old, (Lf $new))
}

if (-not $t.Contains('machinistDashboard.css')) {
    # ---------- Module 1: imports ----------
    Swap '  TrendingUp,
  TrendingDown,
' '  ArrowUp,
  ArrowDown,
  ChevronsUpDown,
'
    Swap 'import { readTerminalSession } from "./shopFloor/terminalSession";' 'import { readTerminalSession } from "./shopFloor/terminalSession";
import { classifyOpJobStatusIcon, jobStatusIconFromKey } from "../../lib/jobStatusIcon";
import "./machinistDashboard.css";'

    # ---------- Module 2: KPI cards (hardcoded +8/-8 hataye) ----------
    $card = Lf @'
const StatCard: React.FC<{
  icon: React.ElementType;
  color: string;
  bg: string;
  value: string | number;
  label: string;
  sub: string;
}> = ({ icon: Icon, color, bg, value, label, sub }) => (
  <div className="mp-stat">
    <span className="mp-stat__icon" style={{ background: bg }}>
      <Icon className="w-4 h-4" style={{ color }} />
    </span>
    <p className="mp-stat__value">{value}</p>
    <p className="mp-stat__label">{label}</p>
    <p className="mp-stat__sub">{sub}</p>
  </div>
);
'@
    $re = [regex]'(?s)const StatCard: React\.FC<\{.*?\n\);\n'
    if (-not $re.IsMatch($t)) { throw "Anchor nahi mila (StatCard), koi file change nahi hui." }
    $t = $re.Replace($t, { param($m) $card + "`n" }, 1)
    $t = $t -replace ' delta=\{-?8\}', ''
    Swap 'sub="This Month"' 'sub="In this queue"'
    Swap 'sub="vs last week"' 'sub="Completed of total"'
    $t = [regex]::Replace($t, '<div onClick=\{\(\) => setTableFilter\("(\w+)"\)\} className="cursor-pointer">', {
        param($m)
        $k = $m.Groups[1].Value
        "<div role=`"button`" tabIndex={0} onClick={() => setTableFilter(`"$k`")} onKeyDown={(e) => e.key === `"Enter`" && setTableFilter(`"$k`")} className={``mp-kpi`${tableFilter === `"$k`" ? `" is-active`" : `"`"}``}>"
    })

    # ---------- Module 3: sorting ----------
    Swap '  const [page, setPage] = useState(1);' '  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ key: "job" | "machine" | "progress" | "eta"; dir: 1 | -1 } | null>(null);'
    Swap '  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageRows = filtered.slice(' '  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const value = (a: (typeof filtered)[number]): string | number => {
      if (sort.key === "job") return String(a.job?.job_number || a.job_number || a.job_id);
      if (sort.key === "machine") return a.machine_name || "";
      if (sort.key === "progress") return bucketOf(a) === "complete" ? 100 : (a.operation_progress ?? 0);
      return a.production_due_date ? new Date(a.production_due_date).getTime() : Number.MAX_SAFE_INTEGER;
    };
    return [...filtered].sort(
      (a, b) => sort.dir * String(value(a)).localeCompare(String(value(b)), undefined, { numeric: true }),
    );
  }, [filtered, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageRows = sorted.slice('
    Swap '[tableFilter, search, dropdownMode]);' '[tableFilter, search, dropdownMode, sort]);'
    Swap '  if (!authChecked) {' '  // Click: ascending, phir descending, phir default order
  const sortTh = (key: NonNullable<typeof sort>["key"], label: string) => {
    const on = sort?.key === key ? sort.dir : 0;
    const Icon = on === 1 ? ArrowUp : on === -1 ? ArrowDown : ChevronsUpDown;
    return (
      <th className="px-3 py-3 font-semibold" aria-sort={on === 1 ? "ascending" : on === -1 ? "descending" : "none"}>
        <button
          type="button"
          className="mp-sort"
          onClick={() => setSort(on === 0 ? { key, dir: 1 } : on === 1 ? { key, dir: -1 } : null)}
        >
          {label}
          <Icon className="w-3 h-3" />
        </button>
      </th>
    );
  };

  if (!authChecked) {'
    Swap '<th className="px-3 py-3 font-semibold">Job ID</th>' '{sortTh("job", "Job ID")}'
    Swap '<th className="px-3 py-3 font-semibold">Machine</th>' '{sortTh("machine", "Machine")}'
    Swap '<th className="px-3 py-3 font-semibold">Progress</th>' '{sortTh("progress", "Progress")}'
    Swap '<th className="px-3 py-3 font-semibold">ETA</th>' '{sortTh("eta", "ETA")}'

    # ---------- Module 4: status icon (Scheduling wale) + class hooks ----------
    Swap '{statusPill(a)}' '<span className="mp-status">
                                {(() => {
                                  const key = classifyOpJobStatusIcon(a as Parameters<typeof classifyOpJobStatusIcon>[0]);
                                  return key ? <img src={jobStatusIconFromKey(key).src} alt="" width={16} height={16} /> : null;
                                })()}
                                {statusPill(a)}
                              </span>'
    Swap '<div className="p-5 space-y-5">' '<div className="mp-dash p-5 space-y-5">'
    Swap '<div className="bg-white rounded-2xl border-2 border-gray-200 shadow-sm p-5">' '<div className="mp-machinebar bg-white rounded-2xl border-2 border-gray-200 shadow-sm p-5">'
    Swap '<div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">' '<div className="mp-kpis">'
    Swap '<div className="bg-white rounded-2xl border-2 border-gray-200 shadow-sm">' '<div className="mp-table bg-white rounded-2xl border-2 border-gray-200 shadow-sm">'
    Swap '<div className="flex items-center gap-1.5 flex-wrap bg-gray-50 p-1 rounded-xl border border-gray-200 text-xs">' '<div className="mp-tabs flex items-center gap-1.5 flex-wrap bg-gray-50 p-1 rounded-xl border border-gray-200 text-xs">'
}

# ---------- Module 5: CSS ----------
$css = @'
.mp-dash .mp-machinebar { padding: .85rem 1.25rem; border-width: 1px; }
.mp-dash .mp-machinebar > div:first-child { margin-bottom: 0; }
.mp-dash .mp-kpis { display: grid; gap: .75rem; grid-template-columns: repeat(4, minmax(0, 1fr)); }
@media (min-width: 1600px) { .mp-dash .mp-kpis { grid-template-columns: repeat(8, minmax(0, 1fr)); } }
.mp-dash .mp-kpis > div:not(.mp-stat) { display: flex; }
.mp-dash .mp-stat { flex: 1; min-width: 0; background: #fff; border: 1px solid #e5e7eb; border-radius: 1rem; padding: 1rem; animation: mp-dash-in .45s ease both; transition: border-color .15s, box-shadow .15s; }
.mp-dash .mp-kpi { cursor: pointer; border-radius: 1rem; }
.mp-dash .mp-kpi:hover .mp-stat { border-color: #d1d5db; box-shadow: 0 6px 16px rgba(15,23,42,.07); }
.mp-dash .mp-kpi.is-active .mp-stat { border-color: #a00000; box-shadow: 0 0 0 1px #a00000; }
.mp-dash .mp-kpi:focus-visible { outline: 2px solid #a00000; outline-offset: 2px; }
.mp-dash .mp-stat__icon { display: grid; place-items: center; width: 2.1rem; height: 2.1rem; border-radius: 50%; }
.mp-dash .mp-stat__value { margin-top: .65rem; font-size: 1.6rem; line-height: 1.1; font-weight: 700; color: #0f172a; font-variant-numeric: tabular-nums; }
.mp-dash .mp-stat__label { margin-top: .2rem; font-size: .82rem; font-weight: 600; color: #334155; }
.mp-dash .mp-stat__sub { font-size: .7rem; color: #94a3b8; }
.mp-dash .mp-table { border-width: 1px; overflow: hidden; }
.mp-dash .mp-tabs button.shadow-2xs { box-shadow: 0 1px 3px rgba(15,23,42,.18); }
.mp-dash .mp-table thead tr { background: #f8fafc; color: #64748b; letter-spacing: .06em; }
.mp-dash .mp-table thead th { white-space: nowrap; }
.mp-dash .mp-sort { display: inline-flex; align-items: center; gap: .3rem; font: inherit; letter-spacing: inherit; text-transform: inherit; color: inherit; cursor: pointer; }
.mp-dash .mp-sort:hover, .mp-dash th[aria-sort="ascending"] .mp-sort, .mp-dash th[aria-sort="descending"] .mp-sort { color: #0f172a; }
.mp-dash .mp-table tbody td { font-variant-numeric: tabular-nums; vertical-align: middle; }
.mp-dash .mp-status { display: inline-flex; align-items: center; gap: .4rem; white-space: nowrap; }
.mp-dash .mp-status .animate-pulse { animation: none; }
.mp-dash .mp-table tbody > tr { animation: mp-dash-in .35s ease both; }
@keyframes mp-dash-in { from { opacity: 0; } }
@media (max-width: 767px) {
  .mp-dash { padding: .75rem; }
  .mp-dash .mp-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (prefers-reduced-motion: reduce) { .mp-dash .mp-stat, .mp-dash .mp-table tbody > tr { animation: none; } }
'@

[IO.File]::WriteAllText((Join-Path $mp 'machinistDashboard.css'), (Lf $css) + "`n", $utf8)
[IO.File]::WriteAllText($tsxPath, $t, $utf8)
Write-Host "change9 applied: dashboard update ho gaya." -ForegroundColor Green