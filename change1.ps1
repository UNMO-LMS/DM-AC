# change8.ps1 - Bill of Materials and Routing: Operations pills ko simple (no gradient/gloss) karna,
#               bilkul "No Operations" chip jaisa look. (frontend only, sirf CSS)
#
# Masla: "Subcontract - aalco" jaisi operation pills dark pearl gradient + gloss + shadow ma thin.
# Fix:   Flat light-red pill, red text, hover par brand red, selected par white + red border.
#        Number / "!" badge bhi simple red dot.
#
# File changed: frontend/src/index.css  (CSS block append)
# Run from Code2 folder:  .\change8.ps1   (dobara run karna safe)   Rollback: index.css.bak-change8
# Is script ma sirf ASCII hai.
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$cssPath = Join-Path $root 'frontend\src\index.css'
if (-not (Test-Path $cssPath)) { throw "Yeh script Code2 folder (jahan 'frontend' hai) se chalao. Abhi: $root" }

Write-Host "`nMODULE 1: index.css (operation pills simple)"
$raw  = [System.IO.File]::ReadAllText($cssPath, $utf8)
$crlf = $raw.Contains("`r`n")
$txt  = $raw.Replace("`r`n", "`n")

if ($txt.Contains('op-chip-simple:begin')) {
  Write-Host "  [skip] already applied"
  exit 0
}
if (-not $txt.Contains('routing-op-chip')) { throw "routing-op-chip CSS nahi mili - galat project?" }

$css = @'
/* op-chip-simple:begin (change8) - operation pills = "No Operations" jaisa simple look (no gradient / gloss / shadow) */
/* normal */
.q-bom-routing-overlay .q-bom-routing-overlay__routing-op-chip:not(.q-bom-routing-overlay__routing-op-chip--empty) {
  height: 30px;
  min-height: 30px;
  padding: 2px 14px 2px 8px;
  overflow: visible;
  border: 1px solid rgba(160, 0, 0, 0.25);
  border-radius: 9999px;
  background: #fff1f1;
  background-color: #fff1f1;
  box-shadow: none;
  transform: none;
  transition: background-color 0.2s ease, border-color 0.2s ease;
}

/* gloss layers band */
.q-bom-routing-overlay .q-bom-routing-overlay__routing-op-chip:not(.q-bom-routing-overlay__routing-op-chip--empty)::before,
.q-bom-routing-overlay .q-bom-routing-overlay__routing-op-chip:not(.q-bom-routing-overlay__routing-op-chip--empty)::after {
  content: none;
  display: none;
}

/* text: simple red, koi fade/mask nahi */
.q-bom-routing-overlay .q-bom-routing-overlay__routing-op-chip:not(.q-bom-routing-overlay__routing-op-chip--empty) .q-bom-routing-overlay__routing-op-chip-label {
  color: #a00000;
  opacity: 1;
  transform: none;
  -webkit-mask-image: none;
  mask-image: none;
  transition: color 0.2s ease;
}

/* badge (number / "!"): simple red dot, no shadow */
.q-bom-routing-overlay .q-bom-routing-overlay__routing-op-chip:not(.q-bom-routing-overlay__routing-op-chip--empty) .q-bom-routing-overlay__routing-op-chip-badge {
  background: #a00000;
  color: #ffffff;
  box-shadow: none;
  transition: background-color 0.2s ease, color 0.2s ease;
}

/* hover: brand red */
.q-bom-routing-overlay .q-bom-routing-overlay__routing-op-chip:not(.q-bom-routing-overlay__routing-op-chip--empty):hover {
  transform: none;
  background: #a00000;
  background-color: #a00000;
  border-color: #a00000;
  box-shadow: none;
}
.q-bom-routing-overlay .q-bom-routing-overlay__routing-op-chip:not(.q-bom-routing-overlay__routing-op-chip--empty):hover .q-bom-routing-overlay__routing-op-chip-label {
  color: #ffffff;
  opacity: 1;
  transform: none;
}
.q-bom-routing-overlay .q-bom-routing-overlay__routing-op-chip:not(.q-bom-routing-overlay__routing-op-chip--empty):hover .q-bom-routing-overlay__routing-op-chip-badge {
  background: #ffffff;
  color: #a00000;
}

/* click: thora gehra red */
.q-bom-routing-overlay .q-bom-routing-overlay__routing-op-chip:not(.q-bom-routing-overlay__routing-op-chip--empty):active {
  transform: none;
  background: #8b0000;
  background-color: #8b0000;
  border-color: #8b0000;
  box-shadow: none;
}

/* selected: white bg, saaf red border, red text */
.q-bom-routing-overlay .q-bom-routing-overlay__routing-op-chip:not(.q-bom-routing-overlay__routing-op-chip--empty).is-selected {
  border: 1px solid #a00000;
  box-shadow: inset 0 0 0 1px #a00000;
  background: #ffffff;
  background-color: #ffffff;
  transform: none;
}
.q-bom-routing-overlay .q-bom-routing-overlay__routing-op-chip:not(.q-bom-routing-overlay__routing-op-chip--empty).is-selected .q-bom-routing-overlay__routing-op-chip-label {
  color: #a00000;
}
.q-bom-routing-overlay .q-bom-routing-overlay__routing-op-chip:not(.q-bom-routing-overlay__routing-op-chip--empty).is-selected .q-bom-routing-overlay__routing-op-chip-badge {
  background: #a00000;
  color: #ffffff;
}

/* selected + hover: red bg, white text */
.q-bom-routing-overlay .q-bom-routing-overlay__routing-op-chip:not(.q-bom-routing-overlay__routing-op-chip--empty).is-selected:hover {
  border: 1px solid #a00000;
  box-shadow: none;
  background: #a00000;
  background-color: #a00000;
}
.q-bom-routing-overlay .q-bom-routing-overlay__routing-op-chip:not(.q-bom-routing-overlay__routing-op-chip--empty).is-selected:hover .q-bom-routing-overlay__routing-op-chip-label {
  color: #ffffff;
}
.q-bom-routing-overlay .q-bom-routing-overlay__routing-op-chip:not(.q-bom-routing-overlay__routing-op-chip--empty).is-selected:hover .q-bom-routing-overlay__routing-op-chip-badge {
  background: #ffffff;
  color: #a00000;
}
/* op-chip-simple:end */
'@
$txt = $txt.TrimEnd() + "`n`n" + $css.Replace("`r`n", "`n") + "`n"
$bak = $cssPath + '.bak-change8'
if (-not (Test-Path $bak)) { Copy-Item $cssPath $bak }
$out = $txt
if ($crlf) { $out = $out.Replace("`n", "`r`n") }
[System.IO.File]::WriteAllText($cssPath, $out, $utf8)
Write-Host "  [ok]   index.css"
Write-Host "`nDONE. Dev server refresh karo (Ctrl+F5)."
Write-Host "Check: Quotation > item > Bill of Materials and Routing -> operation pills ab flat light-red, hover par red."