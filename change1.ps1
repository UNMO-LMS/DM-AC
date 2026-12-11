# =====================================================================
# change19.ps1  -  Drawer ki Operations list (aalco, Aberlink ...) par hover
#                  ka smooth FADE effect (FRONTEND ONLY, sirf CSS)
#
# Pehle hover par card ka rang jhatke se (0.15s) badal jata tha.
# Ab hover par sab kuch dheere se fade hota hai (0.4s):
#   - card ka background halka pink + border red
#   - left ka dot red, arrow white
#   - "Sub Contractor" tag red
#   - naam ka text halka red + card ke neeche halki red glow
# Koi hilna / slide nahi - sirf simple fade, hover hatane par wapas fade out.
#
# File badli jati hai (sirf 1):  frontend\src\index.css   (end mein CSS add)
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

if ($raw.Contains("bom-op-card-hover-fade")) {
  Write-Host "  [skip] index.css  pehle se applied" -ForegroundColor Yellow
  return
}

$css = @'

/* ===== bom-op-card-hover-fade: drawer operations cards par smooth fade hover ===== */
.q-bom-routing-overlay .q-bom-routing-overlay__drawer-op-card {
  transition:
    background-color 0.4s ease,
    border-color 0.4s ease,
    box-shadow 0.4s ease;
}

.q-bom-routing-overlay .q-bom-routing-overlay__drawer-op-grip {
  transition: background-color 0.4s ease;
}

.q-bom-routing-overlay .q-bom-routing-overlay__drawer-op-chevron {
  transition: filter 0.4s ease;
}

.q-bom-routing-overlay .q-bom-routing-overlay__drawer-op-name {
  transition: color 0.4s ease;
}

.q-bom-routing-overlay .q-bom-routing-overlay__drawer-op-tag {
  transition:
    background-color 0.4s ease,
    border-color 0.4s ease,
    color 0.4s ease;
}

/* hover: halka red glow (fade-in), naam halka red */
.q-bom-routing-overlay .q-bom-routing-overlay__drawer-op-card:hover:not(:disabled) {
  box-shadow: 0 4px 12px -6px rgba(160, 0, 0, 0.35);
}

.q-bom-routing-overlay .q-bom-routing-overlay__drawer-op-card:hover:not(:disabled) .q-bom-routing-overlay__drawer-op-name {
  color: #a00000;
}

@media (prefers-reduced-motion: reduce) {
  .q-bom-routing-overlay .q-bom-routing-overlay__drawer-op-card,
  .q-bom-routing-overlay .q-bom-routing-overlay__drawer-op-grip,
  .q-bom-routing-overlay .q-bom-routing-overlay__drawer-op-chevron,
  .q-bom-routing-overlay .q-bom-routing-overlay__drawer-op-name,
  .q-bom-routing-overlay .q-bom-routing-overlay__drawer-op-tag {
    transition: none;
  }
}
'@

$eol = if ($raw.Contains("`r`n")) { "`r`n" } else { "`n" }
$css = $css.Replace("`r`n", "`n").Replace("`n", $eol)
if (-not $raw.EndsWith($eol)) { $raw += $eol }

[IO.File]::WriteAllText($path, ($raw + $css.TrimStart("`r", "`n") + $eol), $utf8)
Write-Host "  [ok] src\index.css  (operations cards hover fade)" -ForegroundColor Green
Write-Host ""
Write-Host "Done. Browser refresh karke drawer ki list par hover karein." -ForegroundColor Cyan