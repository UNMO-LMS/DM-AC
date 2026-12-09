# change27.ps1  -  Associated Records + Summary: typography Details / Billing Info / Deliverables jaisi
#
# Design ka asal style (input-floating-label.css se):
#     Label (chhota text) : Inter, 12px, line-height 14px, weight 500
#     Value (bari text)   : Inter, 16px, weight 500, color #0f172a
#
#  Step 1  QuotationAssociatedRecordsCard.tsx   8 jaghon par text-xs hata kar q-assoc-* classes  (8 edits)
#  Step 2  index.css  (end ma append, "change27" block):
#            A) Associated Records  : search box, table header, table cells, status pill, empty/loading text
#            B) Summary             : table header, item title/subtitle, cells, inputs, badges, Fee & Cost
#                                     Adjustments, VAT card, Subtotal/Tax/Total breakdown
#
#  Mapping (label 12px / value 16px):
#   Label 12px : table headers, item subtitle, "Fee & Cost Adjustments" heading, adjustment desc, VAT rate,
#                Subtotal/Discount/Tax labels (14px), loading text
#   Value 16px : search box, record/type/last-modified, item title, unit price/qty/markup/total, adjustment
#                title + amounts, "Apply Fixed VAT", Subtotal/Tax values, empty bars
#   Total row  : 16px / 600 (pehle 14px / 700)
#   Chhote badges (Catalog / Manual 7px) -> 11px, status pill (Associated Records) 9px -> 12px
#
# Table ke chhote inputs (Unit Price / Qty / Markup) bare font ke liye thore chaure kiye (CSS only), taake text kate nahi.
# Ek jagah tuning: index.css ma `--q-typo-label` / `--q-typo-value` (change27 block ke upar) badal do.
# Jaan-boojh kar WAISE HI: card titles, Adjustments / Add Item buttons, mode-switch buttons, selected-row ka rang.
# NOTE: Summary / Associated Records Quotation, Sales Order (aur jahan reuse ho) sab ma badlen ge.
# FRONTEND ONLY. Safe to run twice. Backup file nahi banti (git history ma purana code ha).
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change27.ps1
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-F($p) { if (-not (Test-Path $p)) { throw "Code2 folder se chalao (file nahi mili: $p)" }; [IO.File]::ReadAllText($p) }
function Write-F($p, $t) { [IO.File]::WriteAllText($p, (($t.TrimEnd()) -replace "`r?`n", "`r`n") + "`r`n", $utf8) }
function LF($s) { return ($s -replace "`r`n", "`n") }

# pairs = @( @(old, new), ... ): har old text file ma theek 1 bar milna chahiye, warna kuch likhe bina ruk jata ha
function Apply-Edits($text, $pairs, $name) {
  foreach ($pair in $pairs) {
    if ($pair.Count -ne 2) { throw "${name}: edit pair galat banti ha (script bug) - mujhe batao." }
    $old = (LF $pair[0]).TrimEnd("`n")
    $new = (LF $pair[1]).TrimEnd("`n")
    if ($old.Length -eq 0) { throw "${name}: khali search text (script bug) - mujhe batao." }
    $count = ([regex]::Matches($text, [regex]::Escape($old))).Count
    if ($count -ne 1) { throw "${name}: expected 1 match, found $count for:`n$old`n(file local change se alag ho gayi - mujhe file bhejo)" }
    $text = $text.Replace($old, $new)
  }
  return $text
}

$src    = Join-Path $root "frontend/src"
$assocF = Join-Path $src "components/quotations/QuotationAssociatedRecordsCard.tsx"
$cssF   = Join-Path $src "index.css"
if (-not (Test-Path $src)) { throw "Code2 folder se chalao (folder nahi mila: $src)" }

# ================================================================ Step 1) QuotationAssociatedRecordsCard.tsx
$t = LF (Read-F $assocF)
if ($t -notmatch "q-assoc-search") {
  $pairs = @(
    # search box
    @(@'
className="w-full text-xs text-gray-700 placeholder:text-gray-400 outline-none bg-transparent leading-none py-0 m-0"
'@, @'
className="q-assoc-search w-full placeholder:text-gray-400 outline-none bg-transparent leading-none py-0 m-0"
'@),
    # loading text
    @(@'
<div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-gray-500">
'@, @'
<div className="py-8 flex flex-col items-center justify-center gap-2 q-assoc-label text-gray-500">
'@),
    # table
    @(@'
<table className="w-full min-w-[480px] text-left border-collapse text-xs">
'@, @'
<table className="q-assoc-table w-full min-w-[480px] text-left border-collapse">
'@),
    # header row (text style ab CSS se)
    @(@'
<tr className="bg-[#FFF1F2] text-gray-600 font-semibold border-b border-gray-100">
'@, @'
<tr className="bg-[#FFF1F2] border-b border-gray-100">
'@),
    # record cell (red link, semibold)
    @(@'
<td className="py-2.5 px-3.5 font-bold text-[#8B0000] group-hover:underline">
'@, @'
<td className="py-2.5 px-3.5 font-semibold text-[#8B0000] group-hover:underline">
'@),
    # type cell
    @(@'
<td className="py-2.5 px-3 text-gray-600">{item.type}</td>
'@, @'
<td className="py-2.5 px-3 q-assoc-value">{item.type}</td>
'@),
    # last modified cell
    @(@'
<td className="py-2.5 px-3 text-gray-500">{item.lastModified}</td>
'@, @'
<td className="py-2.5 px-3 q-assoc-value">{item.lastModified}</td>
'@),
    # empty state
    @(@'
<td colSpan={4} className="py-6 text-center text-xs text-gray-400">
'@, @'
<td colSpan={4} className="py-6 text-center q-assoc-value-muted text-gray-400">
'@)
  )
  $t = Apply-Edits $t $pairs "QuotationAssociatedRecordsCard.tsx"
  Write-F $assocF $t
  Write-Host "Step 1) QuotationAssociatedRecordsCard.tsx  -> q-assoc-* classes  (8 edits, done)" -ForegroundColor Green
} else {
  Write-Host "Step 1) QuotationAssociatedRecordsCard.tsx  -> pehle hi apply ha, skip" -ForegroundColor Yellow
}

# ================================================================ Step 2) index.css (Associated Records + Summary)
$c = LF (Read-F $cssF)
$marker = "/* ===== change27:"
if (-not $c.Contains($marker)) {
  if (-not $c.Contains(".q-summary-table")) { throw "index.css ma .q-summary-table nahi mila (file alag ha) - mujhe file bhejo" }
  $block = @'

/* ===== change27: Associated Records + Summary - Details / Billing / Deliverables jaisi typography ===== */
:root {
  --q-typo-label: 12px;
  --q-typo-value: 16px;
  --q-typo-font: Inter, ui-sans-serif, system-ui, sans-serif;
}

/* ---------- A) Associated Records ---------- */
.q-quotation-card .q-assoc-search {
  font-family: var(--q-typo-font);
  font-size: var(--q-typo-value);
  font-weight: 500;
  color: #0f172a;
}

.q-quotation-card .q-assoc-search::placeholder {
  font-weight: 400;
}

.q-quotation-card .q-assoc-label {
  font-family: var(--q-typo-font);
  font-size: var(--q-typo-label);
  line-height: 14px;
  font-weight: 500;
}

.q-quotation-card .q-assoc-table thead th {
  font-family: var(--q-typo-font);
  font-size: var(--q-typo-label);
  line-height: 14px;
  font-weight: 500;
  color: #64748b;
}

.q-quotation-card .q-assoc-table tbody td {
  font-family: var(--q-typo-font);
  font-size: var(--q-typo-value);
  line-height: 1.3;
}

.q-quotation-card .q-assoc-value {
  font-weight: 500;
  color: #0f172a;
}

.q-quotation-card .q-assoc-value-muted {
  font-weight: 500;
}

.q-quotation-card .so-assoc-records-table .q-entity-status-pill {
  font-size: var(--q-typo-label);
  line-height: 16px;
  font-weight: 600;
  letter-spacing: 0;
}

/* ---------- B) Summary ---------- */
/* table header + line items */
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-table thead th {
  font-family: var(--q-typo-font);
  font-size: var(--q-typo-label);
  line-height: 14px;
  font-weight: 500;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-table .q-line-item-row1 {
  font-size: var(--q-typo-value);
  line-height: 1.3;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-table .q-line-item-title {
  font-family: var(--q-typo-font);
  font-size: var(--q-typo-value);
  line-height: 22px;
  font-weight: 500;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-table .q-line-subtitle {
  font-family: var(--q-typo-font);
  font-size: var(--q-typo-label);
  line-height: 14px;
  font-weight: 500;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-table .q-table-cell,
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-table .q-table-cell--money,
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-table .q-table-cell--muted {
  font-family: var(--q-typo-font);
  font-size: var(--q-typo-value);
  line-height: 22px;
  font-weight: 500;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-table input,
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-table .q-summary-inline-input,
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-table .q-summary-cell-input__pct {
  font-family: var(--q-typo-font);
  font-size: var(--q-typo-value);
  line-height: 22px;
  font-weight: 500;
}

/* bare font ke liye chhote inputs thore chaure (text kate nahi) */
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-table .q-table-cell--money input {
  width: 100%;
  min-width: 0;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-table .q-summary-inline-input {
  max-width: 4rem;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-table .q-summary-cell-input--markup .q-summary-inline-input {
  width: 3.5ch;
  min-width: 2.5ch;
  max-width: 4rem;
}

/* chhote badges (Catalog / Manual / Pending ...): 7px -> 11px */
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-table .q-line-badge,
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-table .q-line-badge--catalog,
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-table .q-line-badge--manual {
  font-size: 11px;
  line-height: 16px;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-empty-bar {
  font-family: var(--q-typo-font);
  font-size: var(--q-typo-value);
  font-weight: 500;
}

/* Fee & Cost Adjustments */
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__heading {
  font-family: var(--q-typo-font);
  font-size: var(--q-typo-label);
  line-height: 14px;
  font-weight: 500;
  letter-spacing: 0;
  text-transform: none;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-adjustment-card__title {
  font-family: var(--q-typo-font);
  font-size: var(--q-typo-value);
  line-height: 22px;
  font-weight: 500;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-adjustment-card__desc {
  font-family: var(--q-typo-font);
  font-size: var(--q-typo-label);
  line-height: 16px;
  font-weight: 500;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-adjustment-metrics,
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-adjustment-metrics__col,
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-adjustment-metrics__col--qty {
  font-family: var(--q-typo-font);
  font-size: var(--q-typo-value);
  line-height: 22px;
  font-weight: 500;
}

/* total / qty column: sirf size (total ka 600 weight waisa hi) */
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-adjustment-metrics__col--total,
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-adjustment-card--aligned .q-adjustment-metrics__col--qty,
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-adjustment-card--aligned .q-adjustment-metrics__col--total {
  font-size: var(--q-typo-value);
  line-height: 22px;
}

/* VAT card */
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-vat-card__title {
  font-family: var(--q-typo-font);
  font-size: var(--q-typo-value);
  line-height: 22px;
  font-weight: 500;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-vat-card__rate {
  font-family: var(--q-typo-font);
  font-size: var(--q-typo-label);
  line-height: 16px;
  font-weight: 500;
}

/* Subtotal / Discount / Tax ... + Total */
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fin-label,
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fin-label--emphasis,
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-footer .q-fin-label,
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-footer .q-fin-label--emphasis {
  font-family: var(--q-typo-font);
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fin-value,
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-footer .q-fin-value {
  font-family: var(--q-typo-font);
  font-size: var(--q-typo-value);
  line-height: 22px;
  font-weight: 500;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fin-total-label,
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fin-total-value,
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-footer .q-fin-total-label,
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-summary-footer .q-fin-total-value {
  font-family: var(--q-typo-font);
  font-size: var(--q-typo-value);
  line-height: 22px;
  font-weight: 600;
}
'@
  $c = $c.TrimEnd() + "`n" + (LF $block)
  Write-F $cssF $c
  Write-Host "Step 2) index.css  -> Associated Records + Summary CSS append hua  (done)" -ForegroundColor Green
} else {
  Write-Host "Step 2) index.css  -> pehle hi apply ha, skip" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Done. Browser refresh karo (Ctrl+F5)." -ForegroundColor Cyan
Write-Host "Check: Associated Records + Summary (table, Fee & Cost Adjustments, VAT, Total). Kuch tang/kata lage to screenshot bhejo." -ForegroundColor DarkGray