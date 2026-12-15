# change5.ps1 - Dashboard-only sidebar smoothness (frontend only, backend/DB ko haath nahi lagata)
#
# Masla: Dashboard par sidebar open/close karte waqt stuck lagta tha, kyun ke
#   (a) padding-left animation har frame poore dashboard ka layout dobara nikaalti hai (bohat saare cards/grids)
#   (b) animation shuru hote hi charts par containment lagti thi -> pehle frame mein spike
#   (c) animation khatam hote hi 9 charts (6 sparkline + line/bar + pie) resize ho kar dobara animate hote the -> stutter
#
# Fix (chhote chhote modules, sirf Dashboard page par):
#   MODULE 1  sidebarMotion.ts       -> setDashboardMode(): <html data-page="dashboard"> (React state nahi)
#   MODULE 2  DashboardOverview.tsx  -> mode on/off effect + root class "dash-page-root" + Pie re-animate band
#   MODULE 3  RangeChart.tsx         -> chart sirf pehli baar animate, resize par dobara nahi
#   MODULE 4  StatCards.tsx          -> sparkline resize par dobara animate nahi
#   MODULE 5  index.css              -> sirf [data-page="dashboard"] ke CSS fast-paths:
#                                       - charts par permanent layout containment (animation start par spike nahi)
#                                       - neeche ke sections content-visibility:auto (offscreen layout skip)
#                                       - animation ke dauran main pe pointer-events none, pulse pause
#
# Zaroori: change4 (push-resize sidebar) pehle apply ho chuki ho.
# Run from Code2 folder:   .\change5.ps1       (dobara run karna safe: "already applied")
# Rollback: har file ka backup  <file>.bak-change5  ban jata hai.

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path

if (-not (Test-Path (Join-Path $root 'frontend\src\components\layout\sidebarMotion.ts'))) {
  throw "Yeh script Code2 folder (jahan 'frontend' hai) se chalao. Abhi: $root"
}

$pending = @()   # @{ Path; Text; Eol }

function Plan-Edits {
  param([string]$Rel, [object[]]$Edits)
  $path = Join-Path $root $Rel
  if (-not (Test-Path $path)) { throw "File nahi mili: $Rel" }
  $raw  = [System.IO.File]::ReadAllText($path, $utf8)
  $crlf = $raw.Contains("`r`n")
  $txt  = $raw.Replace("`r`n", "`n")
  $changed = $false
  foreach ($e in $Edits) {
    $old = ([string]$e.Old).Replace("`r`n", "`n")
    $new = ([string]$e.New).Replace("`r`n", "`n")
    if ($e.Mode -eq 'append') {
      if ($txt.Contains($e.Marker)) { Write-Host "  [skip] $Rel ($($e.Name)) already applied"; continue }
      $txt = $txt.TrimEnd() + "`n`n" + $new + "`n"
      $changed = $true
      Write-Host "  [ok]   $Rel ($($e.Name))"
      continue
    }
    if ($txt.Contains($new)) { Write-Host "  [skip] $Rel ($($e.Name)) already applied"; continue }
    $idx = $txt.IndexOf($old, [System.StringComparison]::Ordinal)
    if ($idx -lt 0) { throw "Anchor nahi mila in $Rel ($($e.Name)). File change5 ke liye match nahi karti." }
    $txt = $txt.Substring(0, $idx) + $new + $txt.Substring($idx + $old.Length)
    $changed = $true
    Write-Host "  [ok]   $Rel ($($e.Name))"
  }
  if ($changed) {
    $script:pending += @{ Path = $path; Text = $txt; Crlf = $crlf }
  }
}

# ---------------------------------------------------------------- MODULE 1
Write-Host "`nMODULE 1: sidebarMotion.ts"
Plan-Edits 'frontend\src\components\layout\sidebarMotion.ts' @(
  @{ Name = 'setDashboardMode'
     Old  = "export function resetSidebarMotion(): void {"
     New  = @"
// change5: sirf Dashboard page par extra CSS fast-paths on karta hai (React state nahi, sirf <html data-page>).
export function setDashboardMode(on: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (on) root.dataset.page = 'dashboard';
  else if (root.dataset.page === 'dashboard') delete root.dataset.page;
}

export function resetSidebarMotion(): void {
"@ }
)

# ---------------------------------------------------------------- MODULE 2
Write-Host "`nMODULE 2: DashboardOverview.tsx"
Plan-Edits 'frontend\src\pages\dashboard\DashboardOverview.tsx' @(
  @{ Name = 'import'
     Old  = 'import { getTopVisitedPages } from "../../lib/pageVisitTracker";'
     New  = "import { getTopVisitedPages } from `"../../lib/pageVisitTracker`";`nimport { setDashboardMode } from `"../../components/layout/sidebarMotion`";" },
  @{ Name = 'mode effect'
     Old  = 'const [feedbackPeriod, setFeedbackPeriod] = useState<string>("all");'
     New  = @"
const [feedbackPeriod, setFeedbackPeriod] = useState<string>("all");

  // change5: Dashboard par hi sidebar ke extra CSS fast-paths on hotay hain (index.css smooth5)
  useEffect(() => {
    setDashboardMode(true);
    return () => setDashboardMode(false);
  }, []);
"@ },
  @{ Name = 'root class'
     Old  = 'className="p-4 sm:p-6 max-w-[1600px] mx-auto space-y-6"'
     New  = 'className="dash-page-root p-4 sm:p-6 max-w-[1600px] mx-auto space-y-6"' },
  @{ Name = 'pie no re-animate'
     Old  = 'innerRadius={46}'
     New  = "isAnimationActive={false}`n                        innerRadius={46}" }
)

# ---------------------------------------------------------------- MODULE 3
Write-Host "`nMODULE 3: RangeChart.tsx"
Plan-Edits 'frontend\src\components\dashboard\RangeChart.tsx' @(
  @{ Name = 'import useEffect'
     Old  = 'import React, { useMemo, useState } from "react";'
     New  = 'import React, { useEffect, useMemo, useState } from "react";' },
  @{ Name = 'animate-once state'
     Old  = 'const [range, setRange] = useState<RangeId>("6m");'
     New  = @"
const [range, setRange] = useState<RangeId>("6m");

  // change5: chart sirf pehli baar animate hota hai; sidebar resize par dobara animate nahi (stutter khatam)
  const [animate, setAnimate] = useState(true);
  useEffect(() => {
    const t = window.setTimeout(() => setAnimate(false), 1500);
    return () => window.clearTimeout(t);
  }, []);
"@ },
  @{ Name = 'Line'
     Old  = '<Line key={s.key} type="monotone"'
     New  = '<Line key={s.key} isAnimationActive={animate} type="monotone"' },
  @{ Name = 'Bar'
     Old  = '<Bar key={s.key} dataKey={s.key}'
     New  = '<Bar key={s.key} isAnimationActive={animate} dataKey={s.key}' }
)

# ---------------------------------------------------------------- MODULE 4
Write-Host "`nMODULE 4: StatCards.tsx"
Plan-Edits 'frontend\src\components\dashboard\StatCards.tsx' @(
  @{ Name = 'sparkline no re-animate'
     Old  = 'isAnimationActive={true}'
     New  = 'isAnimationActive={false} /* change5: resize par sparkline dobara animate na ho */' }
)

# ---------------------------------------------------------------- MODULE 5
Write-Host "`nMODULE 5: index.css"
$css = @'
/* smooth5:begin (change5) - Dashboard-only: sidebar open/close halka karne ke fast-paths */
/* charts ka layout permanent isolate (animation start par containment toggle ka spike nahi). Animation ke dauran smooth4 wali paint containment lagti hai. */
:root[data-page="dashboard"]:not([data-sb-anim]) .recharts-responsive-container {
  contain: layout style;
}
/* neeche ke sections (4th grid onwards): offscreen hon to layout/paint skip, sidebar animation har frame unka layout nahi nikaalti */
:root[data-page="dashboard"] .dash-page-root > .grid ~ .grid ~ .grid ~ .grid {
  content-visibility: auto;
  contain-intrinsic-size: auto 420px;
  overflow-clip-margin: 16px;
}
/* animation ke dauran content pe hit-testing / hover recalculation band */
:root[data-page="dashboard"][data-sb-anim] .dash-content > main {
  pointer-events: none;
}
:root[data-page="dashboard"][data-sb-anim] .animate-pulse {
  animation-play-state: paused;
}
/* smooth5:end */
'@
Plan-Edits 'frontend\src\index.css' @(
  @{ Name = 'dashboard css'; Mode = 'append'; Marker = 'smooth5:begin'; Old = ''; New = $css }
)

# ---------------------------------------------------------------- WRITE
if ($pending.Count -eq 0) {
  Write-Host "`nSab kuch pehle se applied hai. Kuch change nahi hua."
  exit 0
}
foreach ($p in $pending) {
  $bak = $p.Path + '.bak-change5'
  if (-not (Test-Path $bak)) { Copy-Item $p.Path $bak }
  $out = $p.Text
  if ($p.Crlf) { $out = $out.Replace("`n", "`r`n") }
  [System.IO.File]::WriteAllText($p.Path, $out, $utf8)
}
Write-Host "`nDONE: $($pending.Count) file(s) update hui. Ab 'npm run dev' (ya apna dev server) restart/refresh karo."
Write-Host "Check: Dashboard par sidebar hover karo -> smooth; baqi pages pehle jaisay."