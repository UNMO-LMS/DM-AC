# change47.ps1 - BOM & Routing: drawer resize ke baad dono taraf responsive layout (FRONTEND ONLY)
#  - Drawer ka content ab poori width fill karta hai (395px cap hata di)
#  - Bill of Materials area tang ho to table columns chhote -> phir card rows; rollup/assembly bhi wrap
# Zaroori: pehle change45.ps1 chali hui ho.
# Files: QuotationBomRoutingSideRail.tsx + index.css
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change47.ps1

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root "frontend\src"))) { $root = $PSScriptRoot }
$tsxPath = Join-Path $root "frontend\src\components\quotations\QuotationBomRoutingSideRail.tsx"
$cssPath = Join-Path $root "frontend\src\index.css"
if (-not (Test-Path $tsxPath)) { throw "QuotationBomRoutingSideRail.tsx nahi mili. Script Code2 folder se chalayen." }
if (-not (Test-Path $cssPath)) { throw "index.css nahi mili. Script Code2 folder se chalayen." }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$tsx = [System.IO.File]::ReadAllText($tsxPath)
$css = [System.IO.File]::ReadAllText($cssPath)

if (-not $tsx.Contains("bom-drawer-resize")) { throw "Pehle change45.ps1 chalayen (resize handle wali), phir yeh." }
if ($tsx.Contains("bom-main-compact") -and $css.Contains("bom-main-compact")) {
  Write-Host "[skip] already applied" -ForegroundColor Yellow
  exit 0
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

if (-not $tsx.Contains("bom-main-compact")) {

# 1) useEffect import
$tsx = Rep $tsx 'import React, { useCallback, useMemo, useRef, useState } from "react";' 'import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";' "react import"

# 2) Bill of Materials ke liye kam az kam 520px bachayen (pehle 360)
$tsx = Rep $tsx "Math.min(parentW - 360, BOM_DRAWER_W_MAX)" "Math.min(parentW - 520, BOM_DRAWER_W_MAX)" "clamp max"

# 3) main area ki width dekh kar data-bom-main (wide/compact/tight) set karein
$resetOld = @'
  const onDrawerResizeReset = () => {
    setDrawerWidth(null);
    persistDrawerWidth(null);
  };
'@
$resetNew = @'
  const onDrawerResizeReset = () => {
    setDrawerWidth(null);
    persistDrawerWidth(null);
  };

  // bom-main-compact: Bill of Materials area tang ho to CSS compact/tight layout use kare
  useEffect(() => {
    const aside = drawerAsideRef.current;
    const layout = aside?.parentElement;
    if (!aside || !layout) return;
    const update = () => {
      const mainW = layout.clientWidth - aside.offsetWidth;
      layout.dataset.bomMain = mainW < 560 ? "tight" : mainW < 780 ? "compact" : "wide";
      const maxW = Math.max(BOM_DRAWER_W_MIN, Math.min(layout.clientWidth - 520, BOM_DRAWER_W_MAX));
      if (drawerWidth != null && drawerWidth > maxW) setDrawerWidth(maxW);
    };
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(layout);
    ro.observe(aside);
    return () => ro.disconnect();
  }, [open, drawerWidth]);
'@
$tsx = Rep $tsx $resetOld $resetNew "reset handler"

}

if (-not $css.Contains("bom-main-compact")) {
$add = @'


/* ===== bom-main-compact: drawer resize ke baad dono taraf responsive ===== */

/* 1) Drawer ka content poori width fill kare (pehle 395px par cap tha) */
.q-bom-routing-overlay .q-bom-routing-overlay__routing-setting-ops-card,
.q-bom-routing-overlay .q-bom-routing-overlay__routing-setting-notes-block {
  max-width: none;
  width: 100%;
}

/* drawer kitna bhi bada ho, Bill of Materials ke liye jagah bachi rahe */
.q-bom-routing-overlay .q-bom-routing-overlay__drawer.is-open {
  min-width: min(300px, 100%);
  max-width: calc(100% - 520px);
}

/* 2) COMPACT (main 560-780px): BOM columns chhote, identity ko zyada jagah */
.q-bom-routing-overlay__layout[data-bom-main="compact"] .q-bom-routing-overlay__bom-table {
  --bom-col-qty: 56px;
  --bom-col-uom: 60px;
  --bom-col-unit: 72px;
  --bom-col-total: 72px;
  --bom-col-actions: 32px;
  --bom-lead-inset: 28px;
  padding-right: 8px;
}

.q-bom-routing-overlay__layout[data-bom-main="compact"] .q-bom-routing-overlay__bom-head,
.q-bom-routing-overlay__layout[data-bom-main="compact"] .q-bom-routing-overlay__bom-row-desktop {
  grid-template-columns:
    minmax(0, 1fr)
    var(--bom-col-qty)
    var(--bom-col-uom)
    var(--bom-col-unit)
    var(--bom-col-total)
    var(--bom-col-actions);
}

.q-bom-routing-overlay__layout[data-bom-main="compact"] .q-bom-routing-overlay__rollup {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

/* 3) TIGHT (main < 560px): table ki jagah card rows (jo phone par use hoti hain) */
.q-bom-routing-overlay__layout[data-bom-main="tight"] .q-bom-routing-overlay__bom-table {
  padding-right: 0;
}

.q-bom-routing-overlay .q-bom-routing-overlay__layout[data-bom-main="tight"] .q-bom-routing-overlay__bom-head,
.q-bom-routing-overlay .q-bom-routing-overlay__layout[data-bom-main="tight"] .q-bom-routing-overlay__bom-row-desktop {
  display: none !important;
}

.q-bom-routing-overlay .q-bom-routing-overlay__layout[data-bom-main="tight"] .q-bom-routing-overlay__bom-row-mobile {
  display: block !important;
}

.q-bom-routing-overlay__layout[data-bom-main="tight"] .q-bom-routing-overlay__bom-comp-title,
.q-bom-routing-overlay__layout[data-bom-main="tight"] .q-bom-routing-overlay__bom-comp-sub {
  white-space: normal;
  overflow: visible;
  text-overflow: unset;
}

.q-bom-routing-overlay__layout[data-bom-main="tight"] .q-bom-routing-overlay__rollup {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.q-bom-routing-overlay__layout[data-bom-main="tight"] .q-bom-routing-overlay__bom-footer-bar {
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}

.q-bom-routing-overlay__layout[data-bom-main="tight"] .q-bom-routing-overlay__assembly {
  flex-wrap: wrap;
  min-height: 0;
  gap: 12px;
}

.q-bom-routing-overlay__layout[data-bom-main="tight"] .q-bom-routing-overlay__assembly-stats {
  width: 100%;
  flex-wrap: wrap;
  flex-shrink: 1;
  gap: 8px;
}

.q-bom-routing-overlay__layout[data-bom-main="tight"] .q-bom-routing-overlay__stat {
  flex: 1 1 calc(33.333% - 6px);
  width: auto;
  min-width: 100px;
  max-width: none;
}
'@
$css = $css.TrimEnd() + $add + "`r`n"
}

[System.IO.File]::WriteAllText($tsxPath, $tsx, $utf8)
[System.IO.File]::WriteAllText($cssPath, $css, $utf8)
Write-Host "[ok] QuotationBomRoutingSideRail.tsx + index.css updated (responsive drawer + BOM)" -ForegroundColor Green
Write-Host "Ab drawer ko drag karke chhota/bada karein: BOM table khud compact -> card rows ban jayegi." -ForegroundColor Cyan