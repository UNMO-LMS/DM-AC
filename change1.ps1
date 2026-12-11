# =====================================================================
# change5.ps1 - Sales Order page = Quotation wali TYPOGRAPHY / SIZES
#                (FRONTEND ONLY, sirf CSS - functionality ko haath NAHI)
#
# Kya hota hai:
#   * frontend\src\index.css ke end mein ek marked CSS block lagta hai
#   * Quotation page ke final sizes SO page par bhi: page title (+red bar),
#     Create button, card titles (Details/Summary/...), field label/value
#     size + height, Summary table / adjustments / VAT / attachments /
#     notes / associated records ke font sizes, aur wahi 0.82 zoom scale
#   * Sirf visual properties: font-size, line-height, font-weight, color,
#     height, width, padding, gap, zoom. Koi TSX/logic/backend file nahi badli.
#
# Dobara chalane par purana block replace hota hai (duplicate nahi banta).
# Hatana ho to index.css se START..END block delete kar dein.
# Run from:  ...\ampracore\Code2   ->   .\change5.ps1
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

if (-not $raw.Contains("#sales-order-form")) {
  throw "index.css mein #sales-order-form nahi mila - yeh sahi project nahi lagta."
}

$block = @'
/* ===== change5-so-typography START (Sales Order = Quotation typography, FRONTEND CSS ONLY) =====
   Tuning: neeche --c28-* / --c29-* variables badlo, ya zoom ki line.
   Hatana ho to START se END tak ka poora block delete kar do. */

/* Quotation page 0.82 zoom par hai; SO bhi wahi scale */
#sales-order-form {
  zoom: 0.82;
}

#sales-order-form#sales-order-form#sales-order-form {
  --c28-title: 24px;
  --c28-title-lh: 30px;
  --c28-btn-font: 14px;
  --c28-card-title: 13px;
  --c28-card-title-lg: 14px;
  --c28-label: 11px;
  --c28-value: 14px;
  --c28-field-h: 50px;
  --c28-icon: 14px;
  --c28-row-gap: 14px;
}

#sales-order-form#sales-order-form#sales-order-form .q-page-title {
  font-size: var(--c28-title);
  line-height: var(--c28-title-lh);
  padding-left: 12px;
  border-left-width: 4px;
}

#sales-order-form#sales-order-form#sales-order-form .q-create-btn {
  min-height: 40px;
  padding-inline: 26px;
  font-size: var(--c28-btn-font);
}

#sales-order-form#sales-order-form#sales-order-form .q-quotation-card__header {
  padding: 10px 14px;
}

#sales-order-form#sales-order-form#sales-order-form .q-card-title {
  font-size: var(--c28-card-title);
  line-height: 18px;
}

#sales-order-form#sales-order-form#sales-order-form .q-card-title-lg {
  font-size: var(--c28-card-title-lg);
  line-height: 18px;
}

#sales-order-form#sales-order-form#sales-order-form .q-quotation-card__collapse {
  width: var(--c28-icon);
  height: var(--c28-icon);
}

#sales-order-form#sales-order-form#sales-order-form .q-quotation-card__collapse svg {
  width: var(--c28-icon);
  height: var(--c28-icon);
}

#sales-order-form#sales-order-form#sales-order-form .q-field-box:not(.q-field-box--multiline):not(.q-field-box--row):not(.q-field-box--checkbox) {
  height: var(--c28-field-h);
  min-height: var(--c28-field-h);
}

#sales-order-form#sales-order-form#sales-order-form .q-field-box:not(.q-field-box--multiline):not(.q-field-box--row):not(.q-field-box--checkbox) .q-field-label {
  font-size: var(--c28-label) !important;
}

#sales-order-form#sales-order-form#sales-order-form .q-field-input,
#sales-order-form#sales-order-form#sales-order-form .q-app-select {
  font-size: var(--c28-value);
}

#sales-order-form#sales-order-form#sales-order-form .q-quotation-card__body .grid {
  row-gap: var(--c28-row-gap);
}

#sales-order-form#sales-order-form#sales-order-form .q-quotation-card__body .space-y-\[9px\] > * + * {
  margin-top: var(--c28-row-gap);
}

#sales-order-form#sales-order-form#sales-order-form {
  --c29-label: 11px;
  --c29-value: 14px;
}

#sales-order-form#sales-order-form#sales-order-form .q-summary-empty-bar {
  font-size: var(--c29-value);
  min-height: 30px;
}

#sales-order-form#sales-order-form#sales-order-form .q-fee-adjustments__heading {
  font-size: var(--c29-label);
  line-height: 14px;
}

#sales-order-form#sales-order-form#sales-order-form .q-adjustment-card__title,
#sales-order-form#sales-order-form#sales-order-form .q-vat-card__title {
  font-size: var(--c29-value);
  line-height: 20px;
}

#sales-order-form#sales-order-form#sales-order-form .q-adjustment-card__desc,
#sales-order-form#sales-order-form#sales-order-form .q-vat-card__rate {
  font-size: var(--c29-label);
  line-height: 15px;
}

#sales-order-form#sales-order-form#sales-order-form .q-summary-table thead th,
#sales-order-form#sales-order-form#sales-order-form .q-summary-table .q-line-subtitle {
  font-size: var(--c29-label);
  line-height: 14px;
}

#sales-order-form#sales-order-form#sales-order-form .q-summary-table .q-line-item-row1,
#sales-order-form#sales-order-form#sales-order-form .q-summary-table .q-line-item-title,
#sales-order-form#sales-order-form#sales-order-form .q-summary-table .q-table-cell,
#sales-order-form#sales-order-form#sales-order-form .q-summary-table .q-table-cell--money,
#sales-order-form#sales-order-form#sales-order-form .q-summary-table .q-table-cell--muted,
#sales-order-form#sales-order-form#sales-order-form .q-summary-table input,
#sales-order-form#sales-order-form#sales-order-form .q-summary-table .q-summary-inline-input,
#sales-order-form#sales-order-form#sales-order-form .q-summary-table .q-summary-cell-input__pct {
  font-size: var(--c29-value);
  line-height: 20px;
}

#sales-order-form#sales-order-form#sales-order-form .q-quotation-card .q-assoc-search,
#sales-order-form#sales-order-form#sales-order-form .q-quotation-card .q-assoc-table tbody td,
#sales-order-form#sales-order-form#sales-order-form .q-quotation-card .q-assoc-value,
#sales-order-form#sales-order-form#sales-order-form .q-quotation-card .q-assoc-value-muted {
  font-size: var(--c29-value);
}

#sales-order-form#sales-order-form#sales-order-form .q-quotation-card .q-assoc-label,
#sales-order-form#sales-order-form#sales-order-form .q-quotation-card .q-assoc-table thead th,
#sales-order-form#sales-order-form#sales-order-form .q-quotation-card .so-assoc-records-table .q-entity-status-pill {
  font-size: var(--c29-label);
}

#sales-order-form#sales-order-form#sales-order-form .q-item-attachments .q-item-attachments__dropzone {
  font-size: var(--c29-value);
  line-height: 1.3;
}

#sales-order-form#sales-order-form#sales-order-form .q-item-attachments__dropzone-icon {
  width: 18px;
  height: 18px;
}

#sales-order-form#sales-order-form#sales-order-form .q-item-attachments__label {
  font-size: var(--c29-label);
}

#sales-order-form#sales-order-form#sales-order-form .q-item-attachments .q-item-attachments__preview-title {
  font-size: var(--c29-value);
}

#sales-order-form#sales-order-form#sales-order-form .q-item-attachments .q-item-attachments__card-name {
  font-size: 12px;
  line-height: 16px;
}

#sales-order-form#sales-order-form#sales-order-form .q-item-attachments .q-item-attachments__preview-open {
  font-size: var(--c29-label);
}

#sales-order-form#sales-order-form#sales-order-form .q-quotation-card .q-note-label {
  font-size: var(--c29-label);
}

#sales-order-form#sales-order-form#sales-order-form .q-quotation-card .q-note-author {
  font-size: 12px;
  line-height: 16px;
}

#sales-order-form#sales-order-form#sales-order-form .q-quotation-card .q-note-value,
#sales-order-form#sales-order-form#sales-order-form .q-quotation-card .q-note-value-muted {
  font-size: var(--c29-value);
}

html #sales-order-form#sales-order-form#sales-order-form .q-summary-empty-bar {
  font-size: 12px !important;
  line-height: 18px;
  min-height: 0;
  padding: 10px 16px;
}

#sales-order-form#sales-order-form#sales-order-form {
  --c28-title: 20px;
  --c28-title-lh: 26px;
  --c28-btn-font: 13px;
  --c28-card-title: 12px;
  --c28-card-title-lg: 13px;
  --c28-label: 10px;
  --c28-value: 13px;
  --c28-field-h: 44px;
  --c28-icon: 12px;
  --c28-row-gap: 10px;
  --c29-label: 10px;
  --c29-value: 13px;
  --q-card-body-pad: 12px;
  --q-card-header-pad-y: 8px;
  --q-card-header-pad-x: 12px;
  --q-card-header-min-h: 24px;
}

#sales-order-form#sales-order-form#sales-order-form .q-page-title {
  padding-left: 10px;
  border-left-width: 3px;
}

#sales-order-form#sales-order-form#sales-order-form .q-create-btn {
  min-height: 34px;
  padding-inline: 20px;
}

#sales-order-form#sales-order-form#sales-order-form .q-quotation-card__header {
  padding: 8px 12px;
}

#sales-order-form#sales-order-form#sales-order-form .q-card-title,
#sales-order-form#sales-order-form#sales-order-form .q-card-title-lg {
  line-height: 16px;
}

#sales-order-form#sales-order-form#sales-order-form .q-summary-actions > div > button {
  min-height: 30px !important;
  min-width: 112px !important;
  padding: 0 12px !important;
  gap: 6px !important;
  font-size: 12px !important;
}

#sales-order-form#sales-order-form#sales-order-form .q-summary-actions > div > button svg {
  width: 12px !important;
  height: 12px !important;
}

#sales-order-form#sales-order-form#sales-order-form .q-summary-actions > div > button span {
  font-size: 12px !important;
}

#sales-order-form#sales-order-form#sales-order-form .q-summary-table .q-line-item-row1,
#sales-order-form#sales-order-form#sales-order-form .q-summary-table .q-line-item-title,
#sales-order-form#sales-order-form#sales-order-form .q-summary-table .q-table-cell,
#sales-order-form#sales-order-form#sales-order-form .q-summary-table .q-table-cell--money,
#sales-order-form#sales-order-form#sales-order-form .q-summary-table .q-table-cell--muted,
#sales-order-form#sales-order-form#sales-order-form .q-summary-table input,
#sales-order-form#sales-order-form#sales-order-form .q-summary-table .q-summary-inline-input,
#sales-order-form#sales-order-form#sales-order-form .q-summary-table .q-summary-cell-input__pct,
#sales-order-form#sales-order-form#sales-order-form .q-fin-value,
#sales-order-form#sales-order-form#sales-order-form .q-fin-total-label,
#sales-order-form#sales-order-form#sales-order-form .q-fin-total-value {
  line-height: 18px;
}

#sales-order-form#sales-order-form#sales-order-form .q-item-attachments__dropzone-icon {
  width: 16px;
  height: 16px;
}

/* page title: Quotation jaisa red bar + weight */
#sales-order-form#sales-order-form#sales-order-form .q-page-title {
  font-weight: 800;
  letter-spacing: -0.02em;
  border-left: 3px solid var(--q-primary, #A00000);
}

/* fields: value / label color + weight (Quotation jaisa) */
#sales-order-form#sales-order-form#sales-order-form .q-field-input,
#sales-order-form#sales-order-form#sales-order-form .q-app-select {
  font-weight: 500;
  color: #0f172a;
}
#sales-order-form#sales-order-form#sales-order-form .q-field-box:not(.q-field-box--multiline):not(.q-field-box--row):not(.q-field-box--checkbox) .q-field-label {
  font-weight: 600;
  color: #475569;
}

/* card collapse arrow color */
#sales-order-form#sales-order-form#sales-order-form .q-quotation-card__collapse {
  color: #A00000;
}

/* ===== change5-so-typography END ===== */
'@

$nl = [Environment]::NewLine
$block = $block.Trim() -replace "`r?`n", $nl

$rx = '(?s)(\r?\n)*/\* ===== change5-so-typography START.*?change5-so-typography END ===== \*/[ \t]*(\r?\n)?'
$m  = [regex]::Matches($raw, $rx)

if ($m.Count -gt 1) {
  throw "change5 ke $($m.Count) blocks mile (1 hona chahiye). index.css mein khud dekh kar extra hata dein."
}

if ($m.Count -eq 1) {
  $out = $raw.Remove($m[0].Index, $m[0].Length).TrimEnd() + $nl + $nl + $block + $nl
  Write-Host "  [ok] index.css  purana change5 block update kiya" -ForegroundColor Green
} else {
  $out = $raw.TrimEnd() + $nl + $nl + $block + $nl
  Write-Host "  [ok] index.css  change5 block add kiya" -ForegroundColor Green
}

[IO.File]::WriteAllText($path, $out, $utf8)
Write-Host "  [done] Sales Order typography = Quotation. Browser mein Ctrl+F5 karein." -ForegroundColor Cyan