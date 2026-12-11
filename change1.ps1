# =====================================================================
# change4.ps1  -  Add Manual Item  (FRONTEND ONLY, backend untouched)
#   1. Item Name dropdown list ka text 2-3 size chota (name / sub / price / tag)
#      + thumb 40px -> 30px, row height 58 -> 46 (list compact)
#   2. Sab inputs ki padding/margin theek: label aur value ke darmiyan
#      upar-neeche proper gap (Qty <-> 1, Unit Price <-> 33 ...), Details jaisa
#      Item Name / Lead Time (dropdown fields) par bhi same spacing
# Run from:  ...\ampracore\Code2   ->   .\change4.ps1
# Dobara chalane par safe hai (marker se skip).
# =====================================================================
$ErrorActionPreference = "Stop"

$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root "frontend\src"))) {
  if ($PSScriptRoot -and (Test-Path (Join-Path $PSScriptRoot "frontend\src"))) { $root = $PSScriptRoot }
  else { throw "frontend\src nahi mila. Script ko Code2 folder se chalayen." }
}

$q   = Join-Path $root "frontend\src\components\quotations"
$css = Join-Path $q "design\catalog-item-field.css"
$tsx = Join-Path $q "design\CatalogItemSearchField.tsx"
foreach ($f in @($css, $tsx)) { if (-not (Test-Path $f)) { throw "File missing: $f" } }

# ---- backup ----
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$bk = Join-Path $root "_backup_change4\$stamp"
New-Item -ItemType Directory -Force -Path $bk | Out-Null
Copy-Item $css -Destination $bk -Force
Copy-Item $tsx -Destination $bk -Force
Write-Host "[backup] $bk" -ForegroundColor DarkGray

$utf8 = New-Object System.Text.UTF8Encoding($false)

# ---------------------------------------------------------------------
# STEP 1 - dropdown row height (TSX): 58 -> 46
# ---------------------------------------------------------------------
$t = [IO.File]::ReadAllText($tsx)
if ($t.Contains("itemHeight={46}")) {
  Write-Host "  [skip] itemHeight already 46" -ForegroundColor Yellow
} elseif ($t.Contains("itemHeight={58}")) {
  $t = $t.Replace("itemHeight={58}", "itemHeight={46}")
  [IO.File]::WriteAllText($tsx, $t, $utf8)
  Write-Host "  [ok] CatalogItemSearchField.tsx  itemHeight 58 -> 46" -ForegroundColor Green
} else {
  throw "itemHeight={58} nahi mila CatalogItemSearchField.tsx mein"
}

# ---------------------------------------------------------------------
# STEP 2 - CSS (dropdown text size + input spacing)
# ---------------------------------------------------------------------
$marker = "/* ==== change4: manual item dropdown compact + input spacing ==== */"
$c = [IO.File]::ReadAllText($css)
if ($c.Contains($marker)) {
  Write-Host "  [skip] CSS change4 already applied" -ForegroundColor Yellow
} else {
  $ids = "#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form"
  $box = ".q-catalog-item-card .q-field-box:not(.q-field-box--multiline):not(.q-field-box--row):not(.q-field-box--checkbox)"

  $block = @'

/* ==== change4: manual item dropdown compact + input spacing ==== */

/* ---- A) dropdown list: text 2-3 size chota (panel portal me render hota hai) ---- */
html body .q-as-panel .q-as-item .q-catalog-search-option__row { gap: 10px !important; }
html body .q-as-panel .q-as-item .q-catalog-search-option__name {
  font-size: 11.5px !important;
  line-height: 15px !important;
  font-weight: 600 !important;
}
html body .q-as-panel .q-as-item .q-catalog-search-option__sub {
  font-size: 9.5px !important;
  line-height: 13px !important;
  font-weight: 400 !important;
}
html body .q-as-panel .q-as-item .q-catalog-search-option__tag {
  font-size: 8px !important;
  min-width: 32px !important;
  height: 14px !important;
  padding: 1px 6px !important;
  line-height: 12px !important;
}
html body .q-as-panel .q-as-item .q-catalog-search-option__amount {
  font-size: 11.5px !important;
  line-height: 15px !important;
  font-weight: 700 !important;
}
html body .q-as-panel .q-as-item .q-catalog-search-option__per {
  font-size: 9px !important;
  line-height: 12px !important;
}
html body .q-as-panel .q-as-item .q-catalog-search-option__thumb {
  flex: 0 0 30px !important;
  width: 30px !important;
  height: 30px !important;
  border-radius: 7px !important;
}
html body .q-as-panel .q-as-item .q-catalog-search-option__thumb-fallback {
  width: 14px !important;
  height: 14px !important;
}

/* ---- B) boxed inputs (Unit Price, Markup, Qty, Origin, UOM, Item Type ...) ----
   label upar (top 7px), value neeche (padding-top 23px) => Qty aur 1 ke beech proper gap */
@@IDS@@ @@BOX@@ {
  position: relative !important;
  display: flex !important;
  flex-direction: column !important;
  justify-content: flex-start !important;
  height: var(--c28-field-h, 50px) !important;
  min-height: var(--c28-field-h, 50px) !important;
  padding: 23px 14px 0 14px !important;
  box-sizing: border-box !important;
}
@@IDS@@ @@BOX@@ .q-field-label {
  position: absolute !important;
  top: 7px !important;
  left: 14px !important;
  right: 14px !important;
  transform: none !important;
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
  font-size: var(--c28-label, 11px) !important;
  line-height: 13px !important;
  font-weight: 500 !important;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
@@IDS@@ @@BOX@@ .q-field-input,
@@IDS@@ @@BOX@@ .q-field-currency,
@@IDS@@ @@BOX@@ input {
  margin: 0 !important;
  padding: 0 !important;
  font-size: var(--c28-value, 14px) !important;
  line-height: 22px !important;
  font-weight: 500 !important;
}

/* ---- C) dropdown fields (Item Name, Lead Time ...) - same label/value gap ---- */
@@IDS@@ .q-catalog-item-card .q-f .q-f__label {
  top: 7px !important;
  left: 14px !important;
  margin: 0 !important;
  padding: 0 !important;
  line-height: 13px !important;
}
@@IDS@@ .q-catalog-item-card .q-f .q-as-trigger {
  height: var(--c28-field-h, 50px) !important;
  min-height: var(--c28-field-h, 50px) !important;
  padding: 23px 12px 0 14px !important;
  align-items: flex-start !important;
  box-sizing: border-box !important;
}
@@IDS@@ .q-catalog-item-card .q-f .q-as-value,
@@IDS@@ .q-catalog-item-card .q-f .q-as-search {
  margin: 0 !important;
  padding: 0 !important;
  line-height: 22px !important;
}
@@IDS@@ .q-catalog-item-card .q-f .q-as-suffix,
@@IDS@@ .q-catalog-item-card .q-f .q-as-clear {
  align-self: center;
  margin-top: 8px;
}
'@

  $block = $block.Replace("@@IDS@@", $ids).Replace("@@BOX@@", $box)
  $nl = "`n"
  if ($c.Contains("`r`n")) { $nl = "`r`n"; $block = $block -replace "`r?`n", "`r`n" }
  $c = $c.TrimEnd() + $nl + $block + $nl
  [IO.File]::WriteAllText($css, $c, $utf8)
  Write-Host "  [ok] catalog-item-field.css  dropdown compact + input spacing" -ForegroundColor Green
}

Write-Host ""
Write-Host "[done] change4 applied (frontend only)." -ForegroundColor Green
Write-Host "       Browser hard refresh: Ctrl+Shift+R" -ForegroundColor Cyan
Write-Host "       Undo: backup files wapas copy karein -> $bk" -ForegroundColor DarkGray