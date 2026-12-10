# change41.ps1 - BOM & Routing: operations chips strip ma horizontal scrollbar (FRONTEND ONLY)
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change41.ps1

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root "frontend\src"))) { $root = $PSScriptRoot }
$cssPath = Join-Path $root "frontend\src\index.css"
if (-not (Test-Path $cssPath)) { throw "index.css nahi mili. Script Code2 folder se chalayen." }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$c = [System.IO.File]::ReadAllText($cssPath)
if ($c.Contains("bom-chips-hscroll")) { Write-Host "[skip] already applied" -ForegroundColor Yellow; exit 0 }

$add = @'


/* ===== bom-chips-hscroll: operations chips strip ma patla horizontal scrollbar ===== */
.q-bom-routing-overlay .q-bom-routing-overlay__routing-indicator-track {
  height: auto;
  min-height: 44px;
}

.q-bom-routing-overlay .q-bom-routing-overlay__routing-indicator-inline {
  overflow-x: auto !important;
  overflow-y: hidden !important;
  padding-bottom: 8px;
  scrollbar-width: thin !important;
  scrollbar-color: #c98a8a transparent;
  -ms-overflow-style: auto !important;
  mask-image: none !important;
}

.q-bom-routing-overlay .q-bom-routing-overlay__routing-indicator-inline::-webkit-scrollbar {
  display: block !important;
  height: 6px !important;
  width: auto !important;
}

.q-bom-routing-overlay .q-bom-routing-overlay__routing-indicator-inline::-webkit-scrollbar-track {
  background: transparent;
}

.q-bom-routing-overlay .q-bom-routing-overlay__routing-indicator-inline::-webkit-scrollbar-thumb {
  background: #c98a8a;
  border-radius: 999px;
}

.q-bom-routing-overlay .q-bom-routing-overlay__routing-indicator-inline::-webkit-scrollbar-thumb:hover {
  background: #a00000;
}
'@

[System.IO.File]::WriteAllText($cssPath, ($c.TrimEnd() + $add + "`n"), $utf8)
Write-Host "[ok] Operations strip ma horizontal scrollbar aa gaya. Browser refresh karein." -ForegroundColor Green