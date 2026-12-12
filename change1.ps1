# =====================================================================
# change10.ps1 - Summary adjustments: title + Per Item/Per Shipment toggle
#                (change9 ki jagah; FRONTEND ONLY, sirf CSS)
#
# change9 se masla theek nahi hua tha: Quotation page par "main" column
# sirf ~209px ki hai aur title (~100px) + toggle (~148px) ek line mein
# fit hi nahi hote -> title "C" reh jata tha.
#
# Ab (flex-wrap):
#   * Jagah ho (wide card)  -> ek line: title left, toggle right.
#   * Thodi kam jagah       -> title upar, toggle neeche, dono rows mein
#                              ek hi x par (alignment barabar), title poora.
#   * Bohat kam (card<=620) -> poora card 2 line: upar title+toggle,
#                              neeche amount | qty | total | x.
#   * Dono rows ek saath wrap hoti hain (title ka basis same hai).
#   * Toggle fixed equal width, Per Item = Per Shipment.
#
# Pehle change9 ka block (agar laga ho) hata deta hai, phir yeh lagata hai.
# File: frontend\src\components\quotations\design\design.css
# Dobara chalane par safe hai (purana change10 block replace hota hai).
# Run from:  ...\ampracore\Code2   ->   .\change10.ps1
# =====================================================================
$ErrorActionPreference = "Stop"

$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root "frontend\src"))) {
  if ($PSScriptRoot -and (Test-Path (Join-Path $PSScriptRoot "frontend\src"))) { $root = $PSScriptRoot }
  else { throw "frontend\src nahi mila. Script ko Code2 folder se chalayen." }
}

$path = Join-Path $root "frontend\src\components\quotations\design\design.css"
if (-not (Test-Path $path)) { throw "File missing: $path" }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$nl   = [Environment]::NewLine
$raw  = [IO.File]::ReadAllText($path)
$out  = $raw

if (-not $out.Contains("q-adjustment-card--aligned")) {
  throw "design.css mein adjustment card rules nahi mile - yeh sahi project nahi lagta."
}

# 1) change9 block hatao (agar hai)
$rx9 = '(?s)(\r?\n)*/\* ===== change9-summary-responsive START.*?change9-summary-responsive END ===== \*/[ \t]*(\r?\n)?'
$m9  = [regex]::Matches($out, $rx9)
if ($m9.Count -eq 1) {
  $out = $out.Remove($m9[0].Index, $m9[0].Length)
  Write-Host "  [ok] purana change9 block hata diya" -ForegroundColor Green
} elseif ($m9.Count -gt 1) {
  throw "change9 ke $($m9.Count) blocks mile (1 hona chahiye). design.css mein khud dekhein."
}

$block = @'
/* ===== change10-summary-wrap START =====
   Fee & Cost Adjustments: title + Per Item/Per Shipment toggle.
   * Jagah ho  -> ek line (title left, toggle right)
   * Thodi kam -> title upar, toggle neeche (dono rows ek hi x par)
   * Bohat kam (card <= 620px) -> poora card 2 line: upar title+toggle,
     neeche amount | qty | total | x   (pehle sirf viewport par hota tha)
   Sirf CSS. Hatana ho to START se END tak delete karein. */

html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list {
  container-name: qadj;
  container-type: inline-size;
}

html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list .q-adjustment-card.q-adjustment-card--aligned .q-adjustment-card__main:has([role="radiogroup"]) {
  --q-adj-toggle-w: 164px;
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: wrap !important;
  align-items: center !important;
  align-content: center !important;
  justify-content: flex-start !important;
  gap: 2px 10px !important;
  min-width: 0 !important;
}

/* title: basis same dono rows mein -> dono ek saath wrap hote hain */
html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list .q-adjustment-card.q-adjustment-card--aligned .q-adjustment-card__main:has([role="radiogroup"]) .q-adjustment-card__title-row {
  flex: 1 0 116px !important;
  display: flex !important;
  flex-wrap: nowrap !important;
  align-items: center !important;
  gap: 6px !important;
  min-width: 0 !important;
  overflow: hidden !important;
  margin: 0 !important;
}
html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list .q-adjustment-card.q-adjustment-card--aligned .q-adjustment-card__main:has([role="radiogroup"]) .q-adjustment-card__title {
  flex: 0 1 auto !important;
  min-width: 0 !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  white-space: nowrap !important;
  line-height: 16px !important;
}
/* pill sirf bohat wide card par (rate amount column mein pehle se hai) */
html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list .q-adjustment-card.q-adjustment-card--aligned .q-adjustment-card__main:has([role="radiogroup"]) .q-adjustment-pill {
  display: none !important;
}

/* toggle: fixed equal width, option apne text ke hisaab se */
html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list .q-adjustment-card.q-adjustment-card--aligned .q-adjustment-card__main:has([role="radiogroup"]) [role="radiogroup"] {
  display: flex !important;
  flex: 0 0 var(--q-adj-toggle-w) !important;
  width: var(--q-adj-toggle-w) !important;
  max-width: 100% !important;
  min-width: 0 !important;
  box-sizing: border-box !important;
  margin: 0 !important;
}
html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list .q-adjustment-card.q-adjustment-card--aligned .q-adjustment-card__main:has([role="radiogroup"]) [role="radiogroup"] button {
  flex: 1 1 auto !important;
  min-width: 0 !important;
  padding-left: 8px !important;
  padding-right: 8px !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
}

/* bohat wide card: pill wapas */
@container qadj (min-width: 1100px) {
  html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list .q-adjustment-card.q-adjustment-card--aligned .q-adjustment-card__main:has([role="radiogroup"]) .q-adjustment-pill {
    display: inline-flex !important;
    flex: 0 1 auto !important;
    min-width: 0 !important;
    overflow: hidden !important;
    text-overflow: ellipsis !important;
    white-space: nowrap !important;
  }
}

/* chhoti card: poora card 2 line (upar title+toggle, neeche numbers) */
@container qadj (max-width: 620px) {
  html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list .q-adjustment-card.q-adjustment-card--aligned {
    display: flex !important;
    flex-wrap: wrap !important;
    align-items: center !important;
    gap: 6px 12px !important;
    height: auto !important;
    min-height: 56px !important;
    max-height: none !important;
    padding: 8px 12px !important;
    width: 100% !important;
  }
  html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list .q-adjustment-card.q-adjustment-card--aligned .q-adjustment-card__gutter {
    display: none !important;
  }
  html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list .q-adjustment-card.q-adjustment-card--aligned .q-adjustment-card__main {
    flex: 1 1 100% !important;
    width: 100% !important;
    padding: 0 !important;
  }
  html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list .q-adjustment-card.q-adjustment-card--aligned .q-adjustment-metrics__col--muted {
    display: none !important;
  }
  html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list .q-adjustment-card.q-adjustment-card--aligned .q-adjustment-metrics__col--amount {
    flex: 0 0 auto !important;
    width: auto !important;
    text-align: left !important;
    padding: 0 !important;
  }
  html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list .q-adjustment-card.q-adjustment-card--aligned .q-adjustment-metrics__col--qty {
    flex: 0 0 auto !important;
    width: auto !important;
    padding: 0 !important;
  }
  html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list .q-adjustment-card.q-adjustment-card--aligned .q-adjustment-metrics__col--total {
    flex: 1 1 auto !important;
    width: auto !important;
    text-align: right !important;
    padding: 0 !important;
  }
  html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list .q-adjustment-card.q-adjustment-card--aligned .q-adjustment-remove {
    margin-left: auto !important;
    justify-self: auto !important;
  }
}

/* bohat chhoti card */
@container qadj (max-width: 400px) {
  html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list .q-adjustment-card.q-adjustment-card--aligned .q-adjustment-card__main:has([role="radiogroup"]) {
    --q-adj-toggle-w: 132px;
  }
  html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list .q-adjustment-card.q-adjustment-card--aligned .q-adjustment-card__main:has([role="radiogroup"]) [role="radiogroup"] button {
    padding-left: 5px !important;
    padding-right: 5px !important;
    font-size: 10px !important;
  }
  html body :is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-fee-adjustments__list .q-adjustment-card.q-adjustment-card--aligned .q-adjustment-card__desc {
    font-size: 9px !important;
  }
}
/* ===== change10-summary-wrap END ===== */
'@
$block = $block.Trim() -replace "`r?`n", $nl

# 2) change10 block add / update
$rx10 = '(?s)(\r?\n)*/\* ===== change10-summary-wrap START.*?change10-summary-wrap END ===== \*/[ \t]*(\r?\n)?'
$m10  = [regex]::Matches($out, $rx10)
if ($m10.Count -gt 1) { throw "change10 ke $($m10.Count) blocks mile (1 hona chahiye). design.css mein khud dekhein." }
if ($m10.Count -eq 1) {
  $out = $out.Remove($m10[0].Index, $m10[0].Length)
  Write-Host "  [ok] purana change10 block update kiya" -ForegroundColor Green
} else {
  Write-Host "  [ok] change10 block add kiya" -ForegroundColor Green
}
$out = $out.TrimEnd() + $nl + $nl + $block + $nl

[IO.File]::WriteAllText($path, $out, $utf8)
Write-Host "  [done] Summary adjustments wrap/align theek. Ctrl+F5 karein." -ForegroundColor Cyan