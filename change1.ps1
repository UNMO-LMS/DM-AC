# change11.ps1 - responsive layout for Create/Edit Quotation and Sales Order. Frontend CSS only, backend not touched.
# Run from the project folder (Code2):  .\change11.ps1   (safe to run again)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$design = Join-Path (Get-Location).Path 'frontend/src/components/quotations/design'
if (-not (Test-Path $design)) { throw 'frontend/src/components/quotations/design not found - run this from the Code2 folder' }

$provider = Join-Path $design 'QuotationDesignProvider.tsx'
$raw = [IO.File]::ReadAllText($provider, $utf8)
if ($raw.Contains('responsive.css')) { Write-Host 'Already applied, nothing to do.' -ForegroundColor Yellow; return }
$crlf = $raw.Contains("`r`n")
$code = $raw.Replace("`r`n", "`n")
$old = "import `"./catalog-card.css`";`n"
if (($code.Split([string[]]@($old), [StringSplitOptions]::None)).Count - 1 -ne 1) { throw 'QuotationDesignProvider.tsx import line not found - nothing changed' }

$css = @'
/* Responsive layout for Create/Edit Quotation + Sales Order (both use #quotation-form).
   Four #ids on purpose: wins over the older 1-3 id rules. Desktop (>=1024px) is untouched. */

/* ---------- below desktop (<1024px) ---------- */
@media (max-width: 1023px) {
  #quotation-form#quotation-form#quotation-form#quotation-form .q-left-col,
  #quotation-form#quotation-form#quotation-form#quotation-form .q-quotation-right-rail {
    position: static;
    min-width: 0;
  }
  #quotation-form#quotation-form#quotation-form#quotation-form .q-quotation-card,
  #quotation-form#quotation-form#quotation-form#quotation-form .q-item-inspector,
  #quotation-form#quotation-form#quotation-form#quotation-form .q-item-inspector-shell {
    min-width: 0;
    max-width: 100%;
  }
  #quotation-form#quotation-form#quotation-form#quotation-form .q-summary-table {
    min-width: 620px;
  }
}

/* ---------- tablet (<=768px) ---------- */
@media (max-width: 768px) {
  #quotation-form#quotation-form#quotation-form#quotation-form .q-page-title {
    font-size: 24px;
    line-height: 30px;
  }
  #quotation-form#quotation-form#quotation-form#quotation-form .q-summary-actions {
    width: 100%;
  }
  #quotation-form#quotation-form#quotation-form#quotation-form .q-summary-footer {
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
  }
}

/* ---------- phone (<=640px) ---------- */
@media (max-width: 640px) {
  #quotation-form#quotation-form#quotation-form#quotation-form .q-page-title {
    font-size: 20px;
    line-height: 26px;
    padding-left: 10px;
    border-left-width: 4px;
  }
  #quotation-form#quotation-form#quotation-form#quotation-form .q-page-subtitle {
    font-size: 12px;
  }
  #quotation-form#quotation-form#quotation-form#quotation-form .q-quotation-card__body {
    padding-left: 12px;
    padding-right: 12px;
  }
  #quotation-form#quotation-form#quotation-form#quotation-form .q-quotation-card__header {
    padding: 10px 12px;
  }
  /* 16px stops iOS from zooming into a focused field */
  #quotation-form#quotation-form#quotation-form#quotation-form .q-field-input,
  #quotation-form#quotation-form#quotation-form#quotation-form .q-app-select,
  #quotation-form#quotation-form#quotation-form#quotation-form .ant-input,
  #quotation-form#quotation-form#quotation-form#quotation-form .ant-select-selection-search-input {
    font-size: 16px;
  }
  #quotation-form#quotation-form#quotation-form#quotation-form .q-field-input,
  #quotation-form#quotation-form#quotation-form#quotation-form .q-field-label {
    text-overflow: ellipsis;
  }
  #quotation-form#quotation-form#quotation-form#quotation-form .q-summary-table {
    min-width: 560px;
  }
  #quotation-form#quotation-form#quotation-form#quotation-form .q-summary-actions > * {
    flex: 1 1 auto;
  }
  #quotation-form#quotation-form#quotation-form#quotation-form .lg\:col-span-2 {
    justify-content: stretch;
  }
  #quotation-form#quotation-form#quotation-form#quotation-form .lg\:col-span-2 > button {
    width: 100%;
  }
}

/* ---------- small phone (<=380px) ---------- */
@media (max-width: 380px) {
  #quotation-form#quotation-form#quotation-form#quotation-form .q-page-title {
    font-size: 18px;
    line-height: 24px;
  }
  #quotation-form#quotation-form#quotation-form#quotation-form .q-tab {
    font-size: 13px;
  }
}
'@

[IO.File]::WriteAllText((Join-Path $design 'responsive.css'), $css.Replace("`r`n", "`n") + "`n", $utf8)
$code = $code.Replace($old, $old + "import `"./responsive.css`";`n")
if ($crlf) { $code = $code.Replace("`n", "`r`n") }
[IO.File]::WriteAllText($provider, $code, $utf8)
Write-Host 'Added responsive.css and imported it in QuotationDesignProvider.tsx' -ForegroundColor Green
Write-Host 'Check in browser (F12 > device toolbar): 1023px, 768px, 640px, 375px on Create Quotation, Edit Quotation and Sales Order.'