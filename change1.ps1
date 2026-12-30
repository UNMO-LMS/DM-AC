# change7.ps1 - Calendar and stock slider become customisable board cards (frontend only). Run from Code2, after change6.
# Undo: .\change7.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$dash = Join-Path $root "frontend\src\components\dashboard"
$utf8 = New-Object System.Text.UTF8Encoding($false)
$backup = Join-Path $root ".change-backups\change7"
$files = @{
    board    = Join-Path $dash "DashboardBoard.tsx"
    overview = Join-Path $root "frontend\src\pages\dashboard\DashboardOverview.tsx"
}
$old6 = (Join-Path $dash "ClockStockRow.tsx"), (Join-Path $dash "clockStockRow.css")
$mine = (Join-Path $dash "BoardCards.tsx"), (Join-Path $dash "boardCards.css")

if ($Undo) {
    if (-not (Test-Path (Join-Path $backup "DashboardBoard.tsx"))) { throw "No change7 backup found. Nothing was changed." }
    foreach ($f in @($files.Values) + $old6) { Copy-Item (Join-Path $backup (Split-Path $f -Leaf)) $f -Force }
    Remove-Item $mine -ErrorAction SilentlyContinue
    Write-Host "change7 undone." -ForegroundColor Cyan
    return
}

# ---------- Step 0: checks (nothing is written if one fails) ----------
$src = @{}
foreach ($k in $files.Keys) { $src[$k] = [System.IO.File]::ReadAllText($files[$k]).Replace("`r`n", "`n") }
$patched = $src.board.Contains('const EXTRA =')
if (-not $patched) {
    if (-not $src.board.Contains('dash-below')) { throw "Run change6.ps1 first, from the Code2 folder." }
    function Swap([string]$key, [string]$old, [string]$new) {
        $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
        $a = $script:src[$key].IndexOf($old)
        if ($a -lt 0) { throw "$key file is different. Not found: $old" }
        $script:src[$key] = $script:src[$key].Remove($a, $old.Length).Insert($a, $new)
    }

    # take out the fixed row added by change6
    Swap board 'children, free, below }: {' 'children, free }: {'
    Swap board '; below?: React.ReactNode }) {' ' }) {'
    Swap board "    <>`n    <motion.div" "    <motion.div"
    $a = $src.board.IndexOf('    {below && zone === "top"')
    $b = $src.board.IndexOf("    </>`n", $a)
    if ($a -lt 0 -or $b -lt 0) { throw "DashboardBoard.tsx is different. change6 block not found." }
    $src.board = $src.board.Remove($a, $b + 8 - $a)

    # register the two cards
    Swap board 'feedback: "Customer feedback",' 'feedback: "Customer feedback", calendar: "Calendar", slider: "Stock slider",'
    Swap board 'const ALL = Object.keys(NAMES);' @'
const ALL = Object.keys(NAMES);
const EXTRA = ["calendar", "slider"];
const EXTRA_KEY = "ampra.dashboard.extras";
// the two cards belong to the Command layout for now
const withExtras = (mine: string[], template: string, other: string[]) =>
  template === "command" ? [...mine, ...EXTRA.filter((id) => !mine.includes(id) && !other.includes(id))] : mine.filter((id) => !EXTRA.includes(id));
'@
    Swap board '[["hello", 12], ["attention", 8], ["shop", 4], ["kpis", 12]]' '[["hello", 12], ["calendar", 4], ["slider", 8], ["attention", 8], ["shop", 4], ["kpis", 12]]'
    Swap board 'ALL.filter((id) => !TOP.includes(id))) };' 'ALL.filter((id) => !TOP.includes(id) && !EXTRA.includes(id))) };'
    Swap board '!TOP.includes(id)) && !other.includes(id));' '!TOP.includes(id)) && !EXTRA.includes(id) && !other.includes(id));'
    Swap board '      return s;' @'
      if (s.top.template === "command" && !localStorage.getItem(EXTRA_KEY)) {
        const have = [...s.top.items, ...s.bottom.items].map(([id]: Item) => id);
        if (!EXTRA.some((id) => have.includes(id))) {
          s.top.items.splice(s.top.items.findIndex(([id]: Item) => id === "hello") + 1, 0, ["calendar", 4], ["slider", 8]);
        }
        localStorage.setItem(KEY, JSON.stringify(s));
        localStorage.setItem(EXTRA_KEY, "1");
      }
      return s;
'@
    Swap board 'localStorage.setItem(KEY, JSON.stringify(next));' 'localStorage.setItem(KEY, JSON.stringify(next)); localStorage.setItem(EXTRA_KEY, "1");'
    Swap board 'items: pack(mine, t),' 'items: pack(zone === "top" ? withExtras(mine, t.id, other) : mine, t),'

    Swap overview ("`n" + '  below={<ClockStockRow pills={pendingPills} onPill={openLowStock} kpis={kpiCards} />}') ''
    Swap overview 'import { ClockStockRow } from "../../components/dashboard/ClockStockRow";' 'import { CalendarCard, SliderCard } from "../../components/dashboard/BoardCards";'
    Swap overview '<DashWidget id="shop"' @'
<DashWidget id="calendar" span={4}>
  <CalendarCard />
</DashWidget>
<DashWidget id="slider" span={6}>
  <SliderCard pills={pendingPills} onPill={openLowStock} kpis={kpiCards} />
</DashWidget>
<DashWidget id="shop"
'@.TrimEnd()

    # ---------- Step 1: backup ----------
    New-Item -ItemType Directory -Force $backup | Out-Null
    Copy-Item (@($files.Values) + $old6) $backup -Force
}

# ---------- Step 2: BoardCards.tsx ----------
$text = @'
// Calendar and stock slider as two dashboard cards, so both can be customised
import type { MouseEvent } from "react";
import { AlertTriangle } from "lucide-react";
import { Clock, SHORT } from "./DriftTop";
import { LowStockCard } from "./LowStockCard";
import { jumpTo } from "./BentoCards";
import type { PebblesData } from "./PebblesTop";
import "./drift.css";
import "./boardCards.css";

export function CalendarCard() {
  return (
    <div className="dr dr-solo">
      <Clock />
    </div>
  );
}

export function SliderCard({ pills, onPill, kpis }: Pick<PebblesData, "pills" | "onPill" | "kpis">) {
  const stock = pills.find((p) => p.label === "Low Stock Alert");
  if (!stock) return null;
  const work = pills.filter((p) => SHORT[p.label]);
  const total = work.reduce((sum, p) => sum + (Number(p.value) || 0), 0) || 1;
  const value = Number(stock.value) || 0;
  const open = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!jumpTo("gate", e)) onPill(stock, e);
  };
  return (
    <div className="dr dr-solo">
      <div className="dr-map">
        <LowStockCard value={value} percent={Math.round((value / total) * 100)} note={stock.sub ?? ""} to={stock.to}
          className="dr-cell dr-tint0" style={{ inset: 0 }} onOpen={open} kpis={kpis}
          pills={work.map((p) => ({ label: SHORT[p.label], value: Number(p.value) || 0 }))}
          go={<><AlertTriangle size={12} aria-hidden="true" />Stock</>} />
      </div>
    </div>
  );
}
'@
[System.IO.File]::WriteAllText((Join-Path $dash "BoardCards.tsx"), $text + "`n", $utf8)
Write-Host "Step 2 done: BoardCards.tsx" -ForegroundColor Green

# ---------- Step 3: boardCards.css ----------
$text = @'
/* both cards fill their board cell, so cards in one row are equally tall */
.dash-widget:is([data-wid="calendar"], [data-wid="slider"]),
.dash-widget:is([data-wid="calendar"], [data-wid="slider"]) :is(.dash-widget-drag, .dash-widget-body) { display: flex; flex: 1; flex-direction: column; }
.dash-widget[data-wid="calendar"] { position: relative; z-index: 20; }
.dr.dr-solo { display: flex; flex: 1; flex-direction: column; padding: 0; }
.dr-solo > * { flex: 1; }
.dr-solo > .dr-map { height: auto; min-height: 21rem; }
/* follow the card colour chosen while customising */
.dash-widget[data-wid="calendar"] .dr .dr-clock { background: var(--card); border-radius: var(--radius, 1.75rem); }
.dash-widget[data-wid="slider"] .dr .dr-cell { background-color: var(--card); border-radius: var(--radius, 1.25rem); }
.dash-widget[data-wid="calendar"][data-tone="solid"] .dr .dr-clock { background: var(--solid); color: #fff; }
.dash-widget[data-wid="calendar"][data-tone="solid"] .dr .dr-cal-grid abbr { color: #e2e8f0; }
.dash-widget[data-wid="calendar"][data-tone="solid"] .dr .dr-cal-grid button[aria-current="date"] { background: #fff; color: #17203a; }
.dash-widget[data-wid="calendar"][data-tone="solid"] .dr .dr-cal button:hover { color: #17203a; }
.dash-widget[data-wid="slider"][data-tone="solid"] .dr .dr-cell { background-color: var(--solid); }
.dash-widget[data-wid="slider"][data-tone="solid"] .dr :is(.dr-cell small, .dr-go, .ls-arrow) { color: #e2e8f0; }
.dash-widget[data-wid="slider"][data-tone="solid"] .dr .ls-dot[aria-current="true"] { background: #fff; }
.dash-widget[data-wid="slider"][data-tone="solid"] .recharts-surface { border-radius: .75rem; background: rgba(255, 255, 255, .92); }
'@
[System.IO.File]::WriteAllText((Join-Path $dash "boardCards.css"), $text + "`n", $utf8)
Write-Host "Step 3 done: boardCards.css" -ForegroundColor Green

# ---------- Step 4: add the cards to the board ----------
if ($patched) { Write-Host "Step 4 skipped: already updated" -ForegroundColor Yellow }
else {
    foreach ($k in $files.Keys) { [System.IO.File]::WriteAllText($files[$k], $src[$k], $utf8) }
    Remove-Item $old6 -ErrorAction SilentlyContinue
    Write-Host "Step 4 done: board and dashboard page" -ForegroundColor Green
}
Write-Host "Finished. Refresh the dashboard with Ctrl+F5." -ForegroundColor Cyan