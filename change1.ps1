# change11.ps1 - BOM & Routing summary cards: bring back the hover color-fill, remove icon ring + dot pattern (FRONTEND ONLY, CSS only)
#   Step 1) EDIT frontend/src/index.css : remove the change10 block and append a clean replacement
#     - no dot pattern (::before removed)
#     - no round ring / background behind icons
#     - no backdrop-filter on the fill layer (it was stopping the clip-path flood from painting)
#     - fill layer / content stacking forced (fill under text, above card)
# Needs change10 first. No backup files. Backend / mariadb NOT touched.
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change11.ps1

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root "frontend\src"))) {
  if ($PSScriptRoot -and (Test-Path (Join-Path $PSScriptRoot "frontend\src"))) { $root = $PSScriptRoot }
  else { throw "frontend\src not found. Run this script from the Code2 folder." }
}
$utf8 = New-Object System.Text.UTF8Encoding($false)
$css = Join-Path $root "frontend\src\index.css"
if (-not (Test-Path $css)) { throw "Not found: frontend\src\index.css" }

Write-Host "Step 1) index.css" -ForegroundColor Cyan
$txt = [System.IO.File]::ReadAllText($css)
$nl = if ($txt.Contains("`r`n")) { "`r`n" } else { "`n" }

if ($txt.Contains("change11-bom-stats-cards")) {
  Write-Host "  [skip] already applied" -ForegroundColor Yellow
  exit 0
}

# 1a) drop the whole change10 block (dots, ring, backdrop-filter live there)
$pattern = '\r?\n/\* change10-bom-stats-cards:[\s\S]*?/\* end change10-bom-stats-cards \*/'
if ([regex]::IsMatch($txt, $pattern)) {
  $txt = [regex]::Replace($txt, $pattern, '', 1)
  Write-Host "  [remove] change10 css block" -ForegroundColor Green
} else {
  Write-Host "  [info] change10 css block not found, continuing" -ForegroundColor DarkGray
}

# 1b) clean replacement
$block = @'

/* change11-bom-stats-cards: stats-card look, hover color-fill, no dots, no icon ring */
.q-bom-routing-overlay .q-bom-routing-overlay__rollup-tile--stats {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border-radius: 16px;
  padding: 14px 16px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 12px -6px rgba(15, 23, 42, 0.08);
}

.q-bom-routing-overlay .q-bom-routing-overlay__rollup-tile--stats::before,
.q-bom-routing-overlay .q-bom-routing-overlay__rollup-tile--stats::after {
  content: none;
  display: none;
}

/* fill layer sits above the card, under the text */
.q-bom-routing-overlay .q-bom-routing-overlay__rollup-tile--stats > div[aria-hidden="true"] {
  position: absolute;
  inset: 0;
  z-index: 1;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}

.q-bom-routing-overlay .q-bom-routing-overlay__rollup-tile--stats > .q-bom-routing-overlay__rollup-tile-content {
  position: relative;
  z-index: 2;
}

.q-bom-routing-overlay .q-bom-routing-overlay__rollup-tile--stats .q-bom-routing-overlay__rollup-tile-top {
  align-items: center;
}

/* icon: no ring, no background */
.q-bom-routing-overlay .q-bom-routing-overlay__rollup-icon-bubble {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: auto;
  height: auto;
  border: 0;
  border-radius: 0;
  background: transparent;
}

.q-bom-routing-overlay .q-bom-routing-overlay__rollup-tile--stats .q-bom-routing-overlay__rollup-icon {
  width: auto;
  height: auto;
  background: transparent;
  color: #800000;
  transition: color 0.5s ease;
}

.q-bom-routing-overlay .q-bom-routing-overlay__rollup-tile-bottom {
  display: flex;
  align-items: flex-end;
  gap: 12px;
  min-width: 0;
}

.q-bom-routing-overlay .q-bom-routing-overlay__rollup-tile--stats .q-bom-routing-overlay__rollup-value {
  font-size: 26px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.03em;
  white-space: nowrap;
}

.q-bom-routing-overlay .q-bom-routing-overlay__rollup-line {
  flex: 1 1 auto;
  height: 3px;
  margin-bottom: 5px;
  border-radius: 9999px;
  background: rgba(128, 0, 0, 0.1);
  transition: background-color 0.5s ease;
}

/* hover (filled) state */
.q-bom-routing-overlay .q-bom-routing-overlay__rollup-tile--stats[data-filled="true"] .q-bom-routing-overlay__rollup-icon,
.q-bom-routing-overlay .q-bom-routing-overlay__rollup-tile--stats[data-filled="true"] .q-bom-routing-overlay__rollup-value {
  color: #ffffff;
}

.q-bom-routing-overlay .q-bom-routing-overlay__rollup-tile--stats[data-filled="true"] .q-bom-routing-overlay__rollup-label {
  color: rgba(255, 255, 255, 0.9);
}

.q-bom-routing-overlay .q-bom-routing-overlay__rollup-tile--stats[data-filled="true"] .q-bom-routing-overlay__rollup-line {
  background: rgba(255, 255, 255, 0.3);
}
/* end change11-bom-stats-cards */
'@

$txt = $txt.TrimEnd() + ($block -replace "`r?`n", $nl) + $nl
[System.IO.File]::WriteAllText($css, $txt, $utf8)
Write-Host "  [append] change11 css block" -ForegroundColor Green
Write-Host ""
Write-Host "change11 applied. Refresh the frontend (Ctrl+F5 if the old CSS is cached)." -ForegroundColor Cyan