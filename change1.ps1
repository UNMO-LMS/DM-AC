# change30.ps1 - Summary card (Add Item / Add adjustment) typography + alignment fix
#   FRONTEND ONLY - run from the repo root (Code2):
#     .\change30.ps1            -> applies changes
#     .\change30.ps1 -WhatIf    -> only shows what would change
# What it does:
#   Step 1  QuotationSummaryCard.tsx : Shipping total no longer shown as (brackets) / purple; it is an ADD-ON like Certification.
#                                      Card gets class q-sum--acct when a discount exists; footer discount value gets q-fin-value--neg.
#   Step 2  design.css               : Summary typography = same scale as Details / Billing Info (label 11px, value 14px, title 14px)
#                                      for Quotation + Sales Order + Purchase Order forms (earlier change28/29 only covered #quotation-form).
#                                      Adjustment rows now align with the table columns (Unit Price / Qty / Markup / Total).
#                                      Bracket "(" ")" no longer pushes digits out of line.
param([switch]$WhatIf)

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root "backend")) -or -not (Test-Path (Join-Path $root "frontend"))) {
    throw "Run this from the repo root (Code2) - backend and frontend folders not found in $root"
}
$utf8 = New-Object System.Text.UTF8Encoding $false

function Edit-File([string]$rel, [string]$old, [string]$new) {
    $path = Join-Path $root $rel
    if (-not (Test-Path -LiteralPath $path)) { throw "File not found: $rel" }
    $text = [System.IO.File]::ReadAllText($path, $utf8)
    $eol = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
    $o = ($old -replace "`r`n", "`n").Replace("`n", $eol)
    $n = ($new -replace "`r`n", "`n").Replace("`n", $eol)
    if ($text.Contains($n)) { Write-Host "already applied  $rel" -ForegroundColor DarkGray; return }
    $idx = $text.IndexOf($o)
    if ($idx -lt 0) { throw "Anchor not found in $rel (file changed?). First 70 chars: $($o.Substring(0, [Math]::Min(70, $o.Length)))" }
    if ($text.IndexOf($o, $idx + 1) -ge 0) { throw "Anchor not unique in $rel" }
    if ($WhatIf) { Write-Host "[dry-run] would edit $rel" -ForegroundColor Yellow; return }
    [System.IO.File]::WriteAllText($path, $text.Remove($idx, $o.Length).Insert($idx, $n), $utf8)
    Write-Host "edited   $rel" -ForegroundColor Green
}

function Append-Css([string]$rel, [string]$marker, [string]$css) {
    $path = Join-Path $root $rel
    if (-not (Test-Path -LiteralPath $path)) { throw "File not found: $rel" }
    $text = [System.IO.File]::ReadAllText($path, $utf8)
    if ($text.Contains($marker)) { Write-Host "already applied  $rel" -ForegroundColor DarkGray; return }
    if ($WhatIf) { Write-Host "[dry-run] would append CSS to $rel" -ForegroundColor Yellow; return }
    $eol = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
    $block = ($css -replace "`r`n", "`n").Replace("`n", $eol)
    [System.IO.File]::WriteAllText($path, $text.TrimEnd() + $eol + $eol + $block + $eol, $utf8)
    Write-Host "appended $rel" -ForegroundColor Green
}

$tsx = 'frontend/src/components/quotations/QuotationSummaryCard.tsx'

Write-Host "== Step 1: QuotationSummaryCard.tsx ==" -ForegroundColor Cyan

# 1a) card root: class q-sum--acct when discount is on (used for bracket alignment)
Edit-File $tsx @'
    <div className="q-quotation-card q-quotation-card--flush space-y-4" data-q-keep-item-selection>
'@ @'
    <div
      className={`q-quotation-card q-quotation-card--flush space-y-4${discountEnabled ? " q-sum--acct" : ""}`}
      data-q-keep-item-selection
    >
'@

# 1b) shipping row total: plain amount (it is added to the total, so no brackets / no purple)
Edit-File $tsx @'
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--total q-adjustment-metrics__col--shipping-total">
                  ({formatMoney(totalShipping, currencyCode)})
                </div>
'@ @'
                <div className="q-adjustment-metrics__col q-adjustment-metrics__col--total q-adjustment-metrics__col--shipping-total">
                  {formatMoney(totalShipping, currencyCode)}
                </div>
'@

# 1c) footer discount value: mark as negative (keeps its brackets, others get an invisible ")" for alignment)
Edit-File $tsx @'
                <span className="q-fin-value">
                  ({formatMoney(effectiveDiscount, currencyCode)})
                </span>
'@ @'
                <span className="q-fin-value q-fin-value--neg">
                  ({formatMoney(effectiveDiscount, currencyCode)})
                </span>
'@

Write-Host "== Step 2: design.css (typography + alignment) ==" -ForegroundColor Cyan

$sc = ':is(#quotation-form, #sales-order-form, #purchase-order-form)'
$sc3 = "$sc$sc$sc"
$css = @'
/* ===== change30: Summary card - Details / Billing Info jaisi typography + proper alignment =====
   Quotation + Sales Order + Purchase Order teeno forms. Scale: label 11px, value 14px (same as change28/29).
   Tuning: neeche ke --c30-* variables badlo. */
__SC__ {
  --c30-label: 11px;
  --c30-value: 14px;
  --c30-pad: 8px;
}

/* ---- A) Typography ---- */
__SC__ .q-card-title-lg { font-size: 14px; line-height: 18px; }
__SC__ .q-summary-empty-bar { font-size: var(--c30-value); min-height: 30px; }
__SC__ .q-fee-adjustments__heading { font-size: var(--c30-label); line-height: 14px; }
__SC__ .q-adjustment-card__title { font-size: var(--c30-value); line-height: 20px; }
__SC__ .q-vat-card__title { font-size: var(--c30-value); line-height: 20px; }
__SC__ .q-adjustment-card__desc { font-size: var(--c30-label); line-height: 15px; }
__SC__ .q-vat-card__rate { font-size: var(--c30-label); line-height: 15px; }
__SC__ .q-adjustment-pill { font-size: var(--c30-label); line-height: 16px; padding: 1px 8px; }
__SC__ .q-shipping-mode-switch__btn { font-size: var(--c30-label); line-height: 16px; }
__SC__ .q-adjustment-metrics__col { font-size: var(--c30-value); line-height: 20px; }
__SC__ .q-fin-label { font-size: 13px; line-height: 18px; }
__SC__ .q-summary-footer .q-fin-label { font-size: 13px; line-height: 18px; }
__SC__ .q-fin-value { font-size: var(--c30-value); line-height: 20px; }
__SC__ .q-summary-footer .q-fin-value { font-size: var(--c30-value); line-height: 20px; }
__SC__ .q-fin-total-label { font-size: var(--c30-value); line-height: 20px; }
__SC__ .q-fin-total-value { font-size: var(--c30-value); line-height: 20px; }
__SC__ .q-summary-table thead th { font-size: var(--c30-label); line-height: 14px; }
__SC__ .q-summary-table .q-line-subtitle { font-size: var(--c30-label); line-height: 14px; }
__SC__ .q-summary-table .q-line-item-title { font-size: var(--c30-value); line-height: 20px; }
__SC__ .q-summary-table .q-table-cell { font-size: var(--c30-value); line-height: 20px; }
__SC__ .q-summary-table .q-table-cell--money { font-size: var(--c30-value); line-height: 20px; }
__SC__ .q-summary-table .q-summary-inline-input { font-size: var(--c30-value); line-height: 20px; }
__SC__ .q-summary-table .q-summary-cell-input__pct { font-size: var(--c30-value); line-height: 20px; }
__SC__ .q-summary-table .q-line-badge { font-size: 10px; line-height: 14px; }

/* ---- B) Adjustment rows line up with table columns: Unit Price / Quantity / Markup % / Total ---- */
__SC__ .q-adjustment-card--aligned .q-adjustment-metrics__col { padding: 0 var(--c30-pad); text-align: right; }
__SC__ .q-adjustment-card--aligned .q-adjustment-metrics__col--qty { text-align: center; }
__SC__ .q-adjustment-card--aligned .q-adjustment-metrics__col--total { padding: 0 var(--c30-pad); text-align: right; }
__SC__ .q-adjustment-card--aligned .q-adjustment-metrics__col--shipping-total { color: #0f172a; }
__SC__ .q-adjustment-card--aligned .q-adjustment-card__main { padding: 0 var(--c30-pad); }

/* ---- C) Brackets "( )" ke bawajood digits ek line mein: baqi values ke baad invisible ")" ---- */
__SC__ .q-sum--acct .q-summary-total-cell::after,
__SC__ .q-sum--acct .q-adjustment-metrics__col--total:not(.q-adjustment-metrics__col--discount-total)::after,
__SC__ .q-sum--acct .q-fin-value:not(.q-fin-value--neg)::after,
__SC__ .q-sum--acct .q-fin-total-value::after {
  content: ")";
  visibility: hidden;
}
'@
$css = $css.Replace('__SC__', $sc3)
Append-Css 'frontend/src/components/quotations/design/design.css' '/* ===== change30:' $css

Write-Host ""
Write-Host "Done. Vite dev server hot-reloads; if not, restart: npm run dev" -ForegroundColor Cyan