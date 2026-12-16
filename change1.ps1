# change67.ps1 - Job Details STEP 8: KPI cards + left info panel (Figma)
# Pehle change66 chalna zaroori. Sirf frontend UI, handlers/conditions wahi.
# Code2 folder se:  .\change67.ps1        Wapis:  .\change67.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$files = @{
  'JobKpiCards.tsx' = 'frontend\src\components\jobs\JobKpiCards.tsx'
  'JobInfoPanel.tsx' = 'frontend\src\components\jobs\JobInfoPanel.tsx'
  'JobBomTab.tsx'     = 'frontend\src\components\jobs\detail\JobBomTab.tsx'
  'JobRoutingTab.tsx' = 'frontend\src\components\jobs\detail\JobRoutingTab.tsx'
  'index.css'     = 'frontend\src\index.css'
}
$bak = Join-Path $root '.change-backups\change67'
if ($Undo) {
  if (-not (Test-Path $bak)) { throw "Backup nahi mila." }
  foreach ($k in $files.Keys) { Copy-Item (Join-Path $bak $k) (Join-Path $root $files[$k]) -Force }
  Remove-Item $bak -Recurse -Force; Write-Host "change67 undo ho gaya."; return
}
$raw = @{}; $txt = @{}
foreach ($k in $files.Keys) {
  $raw[$k] = [System.IO.File]::ReadAllText((Join-Path $root $files[$k]), $utf8)
  $txt[$k] = $raw[$k].Replace("`r`n", "`n")
}
if ($txt['JobKpiCards.tsx'].Contains('job-kpi-delta')) { Write-Host "[skip] already applied"; return }
if (-not $txt['index.css'].Contains('change66:')) { throw "Pehle change66.ps1 chalao." }

function N([string]$s) { $s.Replace("`r`n", "`n") }
function At([string]$t, [string]$m, [int]$from = 0) {
  $i = $t.IndexOf((N $m), $from, [System.StringComparison]::Ordinal)
  if ($i -lt 0) { throw "Code match nahi hua: $m . Kuch nahi likha." }
  $i
}
function Rep([string]$t, [string]$old, [string]$new) {
  $i = At $t $old; $t.Remove($i, (N $old).Length).Insert($i, (N $new))
}

# ---- JobKpiCards.tsx ----
$k = $txt['JobKpiCards.tsx']
$k = Rep $k '  animatedValue?: number;' "  animatedValue?: number;`n  delta?: unknown;"
$k = Rep $k 'editable, editValue, onEdit, animatedValue }) => (' 'editable, editValue, onEdit, animatedValue, delta }) => ('
$k = Rep $k '      <div className={`job-kpi-card-icon-wrap shrink-0 ${iconBg}`}>' @'
      {Number(delta) ? (
        <span className={`job-kpi-delta ${Number(delta) < 0 ? "is-down" : ""}`} title="Estimated">
          {Number(delta) < 0 ? "▼" : "▲"} {fmtJobCurrency(Math.abs(Number(delta)))}
        </span>
      ) : null}
      <div className={`job-kpi-card-icon-wrap shrink-0 ${iconBg}`}>
'@
foreach ($pair in @(@('Material Cost','materialCostEstimated'), @('Labor Cost','laborCostEstimated'), @('Total Cost','totalCostEstimated'))) {
  $k = Rep $k "          label=`"$($pair[0])`"`n" "          label=`"$($pair[0])`"`n          delta={job.$($pair[1])}`n"
}
$k = Rep $k "          label=`"Margin`"`n          value={fmtJobCurrency(summary.margin)}`n          estimate=`"Revenue − Total cost`"`n" "          label=`"Margin`"`n          delta={job.marginEstimated}`n          value={fmtJobCurrency(summary.margin)}`n          estimate=`"Revenue − Total cost`"`n"
$k = Rep $k 'label="Revenue (Item Price)"' 'label="Revenue"'

# ---- JobInfoPanel.tsx ----
$p = $txt['JobInfoPanel.tsx']
$p = Rep $p '<div className="bg-white rounded-[20px] border border-[#e8e8ea] shadow-sm p-5 space-y-4">' '<div className="job-info-card bg-white rounded-[20px] border border-[#e8e8ea] shadow-sm p-5 space-y-4">'

# ---- CSS ----
$css = $txt['index.css'].TrimEnd("`n") + "`n`n" + (N @'
/* change67: KPI cards + info panel */
.job-detail-page .job-kpi-card { border-radius: 8px; padding: 12px; }
.job-detail-page .job-kpi-card-icon-wrap { display: none; }
.job-detail-page .job-kpi-card-label { text-transform: none; letter-spacing: 0; }
.job-detail-page .job-kpi-delta { font-size: 12px; font-weight: 600; color: #15803d; white-space: nowrap; }
.job-detail-page .job-kpi-delta.is-down { color: #b91c1c; }
.job-detail-page .job-info-card { border-radius: 12px; border-color: #f0f0f0; padding: 16px; }
.job-detail-page .job-info-card input, .job-detail-page .job-info-card select, .job-detail-page .job-info-card textarea { border-radius: 8px; font-size: 14px; }
@media (min-width: 1280px) { .job-detail-page div:has(> .job-info-card) { max-width: 340px; } }
'@) + "`n"

# ---- change64/65 ke kharab symbols theek karo ----
$ansi = [System.Text.Encoding]::GetEncoding(1252)
$fixed = @{}
foreach ($name in 'JobBomTab.tsx','JobRoutingTab.tsx') {
  $v = $txt[$name]
  foreach ($code in 0x00A3, 0x203A, 0x2014, 0x00D7) {
    $good = [string][char]$code
    $v = $v.Replace($ansi.GetString($utf8.GetBytes($good)), $good)
  }
  $fixed[$name] = $v
}

$out = @{ 'JobBomTab.tsx' = $fixed['JobBomTab.tsx']; 'JobRoutingTab.tsx' = $fixed['JobRoutingTab.tsx']; 'JobKpiCards.tsx' = $k; 'JobInfoPanel.tsx' = $p; 'index.css' = $css }
New-Item -ItemType Directory -Path $bak -Force | Out-Null
foreach ($k in $files.Keys) {
  $path = Join-Path $root $files[$k]
  Copy-Item $path (Join-Path $bak $k)
  $v = $out[$k]; if ($raw[$k].Contains("`r`n")) { $v = $v.Replace("`n", "`r`n") }
  [System.IO.File]::WriteAllText($path, $v, $utf8)
}
Write-Host "change67 apply ho gaya. Browser refresh karo."