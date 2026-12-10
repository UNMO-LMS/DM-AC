# change3.ps1 - Status icon text ke foran baad (FRONTEND ONLY)
# Pehle change1.ps1 aur change2.ps1 chale hon.
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change3.ps1

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root "frontend\src"))) { $root = $PSScriptRoot }
$path = Join-Path $root "frontend\src\components\quotations\design\animated-select.css"
if (-not (Test-Path $path)) { throw "animated-select.css nahi mili. Script Code2 folder se chalayen." }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$css = [System.IO.File]::ReadAllText($path)

if ($css.Contains("change3: status icon")) { Write-Host "[skip] change3 pehle se applied hai" -ForegroundColor Yellow; exit 0 }
if (-not $css.Contains("q-st--status")) { throw "[fail] Pehle change2.ps1 chalayen. Kuch change nahi hua." }

$block = @'

/* ===== change3: status icon text ke foran right par ===== */
.q-st.q-st--status {
  justify-content: flex-end; /* row-reverse me flex-end = left side se pack */
}
'@
$nl = if ($css.Contains("`r`n")) { "`r`n" } else { "`n" }
if (-not (Test-Path "$path.bak-change3")) { Copy-Item $path "$path.bak-change3" }
[System.IO.File]::WriteAllText($path, $css.TrimEnd() + $nl + ($block -replace "`r?`n", $nl) + $nl, $utf8)

Write-Host "[ok] Icon ab text ke foran baad hai." -ForegroundColor Green
Write-Host "Ab:  cd frontend; npx vite build; cd ..   phir Ctrl+F5" -ForegroundColor Cyan