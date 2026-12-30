# change6.ps1 - Command layout: calendar + slider card under the Admin card (frontend only). Run from Code2.
# Undo: .\change6.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$dash = Join-Path $root "frontend\src\components\dashboard"
$utf8 = New-Object System.Text.UTF8Encoding($false)
$backup = Join-Path $root ".change-backups\change6"
$files = @{
    drift    = Join-Path $dash "DriftTop.tsx"
    board    = Join-Path $dash "DashboardBoard.tsx"
    overview = Join-Path $root "frontend\src\pages\dashboard\DashboardOverview.tsx"
}

if ($Undo) {
    foreach ($f in $files.Values) {
        if (-not (Test-Path (Join-Path $backup (Split-Path $f -Leaf)))) { throw "No change6 backup found. Nothing was changed." }
    }
    foreach ($f in $files.Values) { Copy-Item (Join-Path $backup (Split-Path $f -Leaf)) $f -Force }
    Remove-Item (Join-Path $dash "ClockStockRow.tsx"), (Join-Path $dash "clockStockRow.css") -ErrorAction SilentlyContinue
    Write-Host "change6 undone." -ForegroundColor Cyan
    return
}

# ---------- Step 0: checks (nothing is written if one fails) ----------
if (-not (Test-Path (Join-Path $dash "LowStockCard.tsx"))) { throw "Run change2 to change4 first, from the Code2 folder." }
$src = @{}
foreach ($k in $files.Keys) { $src[$k] = [System.IO.File]::ReadAllText($files[$k]).Replace("`r`n", "`n") }
$patched = $src.board.Contains('dash-below')
if (-not $patched) {
    if ($src.overview.Contains('ClockStockRow')) { throw "change5 is still applied. Run undo5.ps1 first." }
    function Swap([string]$key, [string]$old, [string]$new) {
        $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
        $a = $script:src[$key].IndexOf($old)
        if ($a -lt 0) { throw "$key file is different. Not found: $old" }
        $script:src[$key] = $script:src[$key].Remove($a, $old.Length).Insert($a, $new)
    }
    Swap drift 'function Clock() {' 'export function Clock() {'
    Swap drift 'const SHORT: Record' 'export const SHORT: Record'

    Swap board 'export function DashWidget({ id, children, free }: {' 'export function DashWidget({ id, children, free, below }: {'
    Swap board 'free?: React.ReactNode }) {' 'free?: React.ReactNode; below?: React.ReactNode }) {'
    Swap board @'
  return (
    <motion.div
      layout="position"
'@ @'
  return (
    <>
    <motion.div
      layout="position"
'@
    # only the Command layout for now; add other layout ids to this list later
    Swap board @'
: children}</div>
      </div>
    </motion.div>
'@ @'
: children}</div>
      </div>
    </motion.div>
    {below && zone === "top" && ["command"].includes(config.template) && (
      <div className="dash-widget span-12 dash-below" style={look.style as React.CSSProperties}>{below}</div>
    )}
    </>
'@

    Swap overview '<DashWidget id="hello" span={12}' ('<DashWidget id="hello" span={12}' + "`n" + '  below={<ClockStockRow pills={pendingPills} onPill={openLowStock} kpis={kpiCards} />}')
    Swap overview 'import { DashboardHero } from "../../components/dashboard/DashboardHero";' ('import { DashboardHero } from "../../components/dashboard/DashboardHero";' + "`n" + 'import { ClockStockRow } from "../../components/dashboard/ClockStockRow";')

    # ---------- Step 1: backup ----------
    New-Item -ItemType Directory -Force $backup | Out-Null
    Copy-Item @($files.Values) $backup -Force
}

# ---------- Step 2: ClockStockRow.tsx ----------
$text = @'
// Calendar + slider card, shared by every dashboard layout
import type { MouseEvent } from "react";
import { AlertTriangle } from "lucide-react";
import { Clock, SHORT } from "./DriftTop";
import { LowStockCard } from "./LowStockCard";
import { jumpTo } from "./BentoCards";
import type { PebblesData } from "./PebblesTop";
import "./drift.css";
import "./clockStockRow.css";

export type StockRowData = Pick<PebblesData, "pills" | "onPill" | "kpis">;

export function ClockStockRow({ pills, onPill, kpis }: StockRowData) {
  const stock = pills.find((p) => p.label === "Low Stock Alert");
  const work = pills.filter((p) => SHORT[p.label]);
  const total = work.reduce((sum, p) => sum + (Number(p.value) || 0), 0) || 1;
  const value = Number(stock?.value) || 0;
  const open = (e: MouseEvent<HTMLAnchorElement>) => {
    if (stock && !jumpTo("gate", e)) onPill(stock, e);
  };
  return (
    <section className="dr dr-shared" aria-label="Calendar and stock">
      <Clock />
      {stock && (
        <div className="dr-map">
          <LowStockCard value={value} percent={Math.round((value / total) * 100)} note={stock.sub ?? ""} to={stock.to}
            className="dr-cell dr-tint0" style={{ inset: 0 }} onOpen={open} kpis={kpis}
            pills={work.map((p) => ({ label: SHORT[p.label], value: Number(p.value) || 0 }))}
            go={<><AlertTriangle size={12} aria-hidden="true" />Stock</>} />
        </div>
      )}
    </section>
  );
}
'@
[System.IO.File]::WriteAllText((Join-Path $dash "ClockStockRow.tsx"), $text + "`n", $utf8)
Write-Host "Step 2 done: ClockStockRow.tsx" -ForegroundColor Green

# ---------- Step 3: clockStockRow.css ----------
$text = @'
.dr.dr-shared { display: flex; flex-wrap: wrap; align-items: stretch; gap: .75rem; width: 100%; padding: 0; }
.dr-shared > .dr-clock { flex: 1 1 15rem; }
.dr-shared > .dr-map { flex: 3 1 20rem; height: auto; min-height: 21rem; }
/* above the cards below it, so the city list can open over them */
.dash-below { position: relative; z-index: 20; }
'@
[System.IO.File]::WriteAllText((Join-Path $dash "clockStockRow.css"), $text + "`n", $utf8)
Write-Host "Step 3 done: clockStockRow.css" -ForegroundColor Green

# ---------- Step 4: Command layout ----------
if ($patched) { Write-Host "Step 4 skipped: already updated" -ForegroundColor Yellow }
else {
    foreach ($k in $files.Keys) { [System.IO.File]::WriteAllText($files[$k], $src[$k], $utf8) }
    Write-Host "Step 4 done: Command layout" -ForegroundColor Green
}
Write-Host "Finished. Refresh the dashboard with Ctrl+F5." -ForegroundColor Cyan