# =====================================================================
# change19.ps1  -  Drawer Operations cards ka hover FADE wapas hatao (REVERT)
#                  (FRONTEND ONLY, sirf CSS)
#
# Pehle wala change19 (hover par slow fade + glow + red naam) hata diya jata hai.
# Hover wapas pehle jaisa tez (0.15s) aur simple ho jata hai.
#
# Agar wo block laga hi nahi tha to kuch nahi badalta.
#
# File: frontend\src\index.css   (sirf wo purana block nikalta hai)
# Backend ko haath NAHI lagaya. Backup folder NAHI banta.
# Dobara chalane par safe hai.
# Run from:  ...\ampracore\Code2   ->   .\change19.ps1
# =====================================================================
$ErrorActionPreference = "Stop"

$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root "frontend\src"))) {
  if ($PSScriptRoot -and (Test-Path (Join-Path $PSScriptRoot "frontend\src"))) { $root = $PSScriptRoot }
  else { throw "frontend\src nahi mila. Script ko Code2 folder se chalayen." }
}

$path = Join-Path $root "frontend\src\index.css"
if (-not (Test-Path $path)) { throw "File missing: $path" }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$raw  = [IO.File]::ReadAllText($path)

if (-not $raw.Contains("bom-op-card-hover-fade")) {
  Write-Host "  [skip] index.css  hover fade block hai hi nahi - kuch badalna nahi" -ForegroundColor Yellow
  return
}

$rx = '(?s)(\r?\n)*/\* ===== bom-op-card-hover-fade.*?@media \(prefers-reduced-motion: reduce\) \{.*?\.q-bom-routing-overlay__drawer-op-tag \{\s*transition: none;\s*\}\s*\}\s*'
$m = [regex]::Matches($raw, $rx)
if ($m.Count -ne 1) { throw "Hover fade block pehchana nahi gaya ($($m.Count) match). index.css mein 'bom-op-card-hover-fade' khud dekh kar hata dein." }

$out = $raw.Replace($m[0].Value, [Environment]::NewLine)
[IO.File]::WriteAllText($path, $out, $utf8)
Write-Host "  [ok] src\index.css  (hover fade hata diya, hover wapas tez)" -ForegroundColor Green
Write-Host ""
Write-Host "Done. Browser refresh karein." -ForegroundColor Cyan