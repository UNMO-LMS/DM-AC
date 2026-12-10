# change49.ps1 - BOM & Routing: left/right navigation arrows ab animated aayenge (FRONTEND ONLY)
#  - Arrows pehle achanak mount/unmount hote the (condition se) -> ab hamesha mounted, sirf fade + slide + pop
#  - Arrows strip ke upar overlay hain (position:absolute) -> chips/strip me koi layout shift ya jhatka nahi
#  - Hidden arrow par click/focus band (disabled + tabIndex -1 + aria-hidden)
#  - Arrow shadow bhi black (change48 jaisa)
# Files: QuotationBomRoutingOverlay.tsx + index.css  (backend untouched)
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change49.ps1

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root "frontend\src"))) { $root = $PSScriptRoot }
$tsxPath = Join-Path $root "frontend\src\components\quotations\QuotationBomRoutingOverlay.tsx"
$cssPath = Join-Path $root "frontend\src\index.css"
if (-not (Test-Path $tsxPath)) { throw "QuotationBomRoutingOverlay.tsx nahi mili. Script Code2 folder se chalayen." }
if (-not (Test-Path $cssPath)) { throw "index.css nahi mili. Script Code2 folder se chalayen." }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$tsx = [System.IO.File]::ReadAllText($tsxPath)
$css = [System.IO.File]::ReadAllText($cssPath)

if ($tsx.Contains("routing-scroll-wrap") -and $css.Contains("change49-nav-anim")) {
  Write-Host "[skip] change49 already applied" -ForegroundColor Yellow
  exit 0
}
if ($tsx.Contains("routing-scroll-wrap") -or $css.Contains("change49-nav-anim")) {
  throw "[fail] change49 aadha applied lagta hai (sirf tsx ya sirf css). Backups (.bak-change49) se restore karke dobara chalayen."
}

$nl = if ($tsx.Contains("`r`n")) { "`r`n" } else { "`n" }
function Rep([string]$text, [string]$old, [string]$new, [string]$label) {
  $o = $old -replace "`r?`n", $nl
  $n = $new -replace "`r?`n", $nl
  $i = $text.IndexOf($o)
  if ($i -lt 0) { throw "[fail] '$label' wala code nahi mila (file badli hui ho sakti hai). Kuch change nahi hua." }
  if ($text.IndexOf($o, $i + 1) -ge 0) { throw "[fail] '$label' kayi jagah mila. Kuch change nahi hua." }
  return $text.Replace($o, $n)
}

# ---------- TSX: 4 chhoti replacements (sab ASCII anchors) ----------

# 1) Left button: condition hata kar hamesha render + wrapper shuru
$old1 = @'
                  {canScrollTrackLeft ? (
                    <button
                      type="button"
                      className="q-bom-routing-overlay__routing-nav-btn q-bom-routing-overlay__routing-nav-btn--left"
'@
$new1 = @'
                  <div className="q-bom-routing-overlay__routing-scroll-wrap">
                    <button
                      type="button"
                      className={`q-bom-routing-overlay__routing-nav-btn q-bom-routing-overlay__routing-nav-btn--left${
                        canScrollTrackLeft ? " is-visible" : ""
                      }`}
                      disabled={!canScrollTrackLeft}
                      tabIndex={canScrollTrackLeft ? 0 : -1}
                      aria-hidden={!canScrollTrackLeft}
'@
$tsx = Rep $tsx $old1 $new1 "left nav button open"

# 2) Left button ke baad wala ") : null}" hatao
$old2 = @'
                    </button>
                  ) : null}
                  <div
                    ref={routingTrackRef}
'@
$new2 = @'
                    </button>
                  <div
                    ref={routingTrackRef}
'@
$tsx = Rep $tsx $old2 $new2 "left nav button close"

# 3) Right button: condition hata kar hamesha render
$old3 = @'
                  {canScrollTrackRight ? (
                    <button
                      type="button"
                      className="q-bom-routing-overlay__routing-nav-btn q-bom-routing-overlay__routing-nav-btn--right"
'@
$new3 = @'
                    <button
                      type="button"
                      className={`q-bom-routing-overlay__routing-nav-btn q-bom-routing-overlay__routing-nav-btn--right${
                        canScrollTrackRight ? " is-visible" : ""
                      }`}
                      disabled={!canScrollTrackRight}
                      tabIndex={canScrollTrackRight ? 0 : -1}
                      aria-hidden={!canScrollTrackRight}
'@
$tsx = Rep $tsx $old3 $new3 "right nav button open"

# 4) Right button ke baad ") : null}" hatao aur wrapper band karo
$old4 = @'
                    </button>
                  ) : null}
                  {!readOnly ? (
                    <div className="q-bom-routing-overlay__op-tools">
'@
$new4 = @'
                    </button>
                  </div>
                  {!readOnly ? (
                    <div className="q-bom-routing-overlay__op-tools">
'@
$tsx = Rep $tsx $old4 $new4 "right nav button close"

# ---------- CSS ----------
$cssBlock = @'

/* ===== change49-nav-anim: routing strip ke left/right arrows animated (no layout shift) ===== */

/* wrapper: strip + dono arrows; arrows is wrapper ke upar overlay hote hain */
.q-bom-routing-overlay .q-bom-routing-overlay__routing-scroll-wrap {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1 1 auto;
  min-width: 0;
  max-width: 100%;
}

.q-bom-routing-overlay .q-bom-routing-overlay__routing-nav-btn {
  position: absolute;
  top: 7px;
  margin: 0;
  width: 26px;
  height: 26px;
  z-index: 3;
  background: #ffffff;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
  /* hidden state */
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  will-change: transform, opacity;
  transition:
    opacity 0.22s ease,
    transform 0.26s cubic-bezier(0.34, 1.56, 0.64, 1),
    visibility 0s linear 0.26s,
    background-color 0.15s ease,
    color 0.15s ease,
    border-color 0.15s ease;
}

.q-bom-routing-overlay .q-bom-routing-overlay__routing-nav-btn--left {
  left: 4px;
  transform: translateX(-10px) scale(0.6);
}

.q-bom-routing-overlay .q-bom-routing-overlay__routing-nav-btn--right {
  right: 4px;
  transform: translateX(10px) scale(0.6);
}

/* visible state */
.q-bom-routing-overlay .q-bom-routing-overlay__routing-nav-btn.is-visible {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transform: translateX(0) scale(1);
  transition-delay: 0s;
}

.q-bom-routing-overlay .q-bom-routing-overlay__routing-nav-btn.is-visible:hover {
  transform: scale(1.08);
}

.q-bom-routing-overlay .q-bom-routing-overlay__routing-nav-btn.is-visible:active {
  transform: scale(0.9);
}

@media (prefers-reduced-motion: reduce) {
  .q-bom-routing-overlay .q-bom-routing-overlay__routing-nav-btn {
    transition: none !important;
  }
}
'@

$tsxBak = "$tsxPath.bak-change49"
$cssBak = "$cssPath.bak-change49"
if (-not (Test-Path $tsxBak)) { Copy-Item $tsxPath $tsxBak }
if (-not (Test-Path $cssBak)) { Copy-Item $cssPath $cssBak }

$cssBlock = $cssBlock -replace "`r?`n", $nl
$css = $css.TrimEnd() + $nl + $cssBlock + $nl

# dono tayyar hain -> ab likho
[System.IO.File]::WriteAllText($tsxPath, $tsx, $utf8)
[System.IO.File]::WriteAllText($cssPath, $css, $utf8)

Write-Host "[ok] change49 applied: left/right arrows ab animated (fade + slide + pop), koi jhatka nahi." -ForegroundColor Green
Write-Host "Backups: $tsxBak , $cssBak" -ForegroundColor DarkGray
Write-Host "Ab browser me Ctrl+F5 karein." -ForegroundColor Cyan