# =====================================================================
# change6.ps1 - Sales Order page ko Quotation DESIGN system par lagao
#               (FRONTEND ONLY - functionality wahi, sirf look/feel)
#
# Masla: Quotation ka poora design (dropdown animation, customer field ke
# icons, card header tint, sticky header, floating fields, Create button)
# CSS mein "#quotation-form" par scoped hai aur QuotationDesignProvider se
# on hota hai. SO ka form id "sales-order-form" hai, isliye wo sab SO par
# lagta hi nahi tha. change5 (sirf CSS copy) is liye kaafi nahi tha.
#
# Is script ke 4 steps:
#   1) SalesOrderForm.tsx : QuotationDesignProvider se wrap (Quotation jaisa)
#                           + page container par id="quotation-form"
#                           + overflow-x-hidden -> overflow-x-clip
#                             (hidden sticky header ko tora deta tha)
#   2) QuotationDetailsCard.tsx : design mode mein SO ka "Point Of Contact"
#                           field chhup jata tha -> SO ke liye wapas dikhao
#   3) index.css : change5 ka CSS block hata do (ab double ho jata, zoom bhi
#                           0.82 x 0.82 ban jata)
#   4) Kuch bhi backend / API / state logic ko haath NAHI lagaya.
#
# Dobara chalane par safe hai (har step pehle check karta hai).
# Run from:  ...\ampracore\Code2   ->   .\change6.ps1
# =====================================================================
$ErrorActionPreference = "Stop"

$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root "frontend\src"))) {
  if ($PSScriptRoot -and (Test-Path (Join-Path $PSScriptRoot "frontend\src"))) { $root = $PSScriptRoot }
  else { throw "frontend\src nahi mila. Script ko Code2 folder se chalayen." }
}

$utf8 = New-Object System.Text.UTF8Encoding($false)
$nl   = [Environment]::NewLine

function Get-Src([string]$rel) {
  $p = Join-Path $root $rel
  if (-not (Test-Path $p)) { throw "File missing: $p" }
  return $p
}

# ---------------------------------------------------------------------
# 1) SalesOrderForm.tsx
# ---------------------------------------------------------------------
$soPath = Get-Src "frontend\src\pages\salesOrders\SalesOrderForm.tsx"
$so     = [IO.File]::ReadAllText($soPath)
$soNew  = $so

# 1a) import
$impAnchor = 'import { SalesOrderSummaryCard } from "../../components/salesOrders/SalesOrderSummaryCard";'
$impNew    = 'import { QuotationDesignProvider } from "../../components/quotations/design/QuotationDesignProvider";'
if ($soNew.Contains($impNew)) {
  Write-Host "  [skip] SalesOrderForm.tsx  import pehle se hai" -ForegroundColor Yellow
} else {
  if (-not $soNew.Contains($impAnchor)) { throw "SalesOrderForm.tsx: SalesOrderSummaryCard import line nahi mili." }
  $soNew = $soNew.Replace($impAnchor, $impAnchor + $nl + $impNew)
  Write-Host "  [ok] SalesOrderForm.tsx  QuotationDesignProvider import" -ForegroundColor Green
}

# 1b) component ka naam badlo + end mein wrapper export
$expOld = 'export const SalesOrderForm: React.FC = () => {'
$expNew = 'const SalesOrderFormScreen: React.FC = () => {'
if ($soNew.Contains($expOld)) {
  $soNew = $soNew.Replace($expOld, $expNew)
  $soNew = $soNew.TrimEnd() + $nl + $nl +
    'export const SalesOrderForm: React.FC = () => (' + $nl +
    '  <QuotationDesignProvider>' + $nl +
    '    <SalesOrderFormScreen />' + $nl +
    '  </QuotationDesignProvider>' + $nl +
    ');' + $nl
  Write-Host "  [ok] SalesOrderForm.tsx  Provider wrapper (Quotation jaisa)" -ForegroundColor Green
} elseif ($soNew.Contains($expNew)) {
  Write-Host "  [skip] SalesOrderForm.tsx  wrapper pehle se hai" -ForegroundColor Yellow
} else {
  throw "SalesOrderForm.tsx: 'export const SalesOrderForm' line nahi mili."
}

# 1c) page container: id + overflow-x-clip
$boxOld = '<div className="w-full px-3 sm:px-6 pt-3 pb-4 sm:pt-4 sm:pb-5 max-w-full overflow-x-hidden">'
$boxNew = '<div id="quotation-form" className="w-full px-3 sm:px-6 pt-3 pb-4 sm:pt-4 sm:pb-5 max-w-full overflow-x-clip">'
if ($soNew.Contains($boxOld)) {
  $cnt = ([regex]::Matches($soNew, [regex]::Escape($boxOld))).Count
  if ($cnt -ne 1) { throw "SalesOrderForm.tsx: page container $cnt jagah mila (1 hona chahiye)." }
  $soNew = $soNew.Replace($boxOld, $boxNew)
  Write-Host "  [ok] SalesOrderForm.tsx  container: id=quotation-form + overflow-x-clip (sticky header theek)" -ForegroundColor Green
} elseif ($soNew.Contains($boxNew)) {
  Write-Host "  [skip] SalesOrderForm.tsx  container pehle se theek hai" -ForegroundColor Yellow
} else {
  throw "SalesOrderForm.tsx: page container div nahi mila."
}

if ($soNew -ne $so) { [IO.File]::WriteAllText($soPath, $soNew, $utf8) }

# ---------------------------------------------------------------------
# 2) QuotationDetailsCard.tsx  (SO ka Point Of Contact design mode mein bhi dikhao)
# ---------------------------------------------------------------------
$dcPath = Get-Src "frontend\src\components\quotations\QuotationDetailsCard.tsx"
$dc     = [IO.File]::ReadAllText($dcPath)
$pocOld = '{hidePaymentTerms ? null : pocField}'
$pocNew = '{hidePaymentTerms && detailsVariant !== "sales_order" ? null : pocField}'
if ($dc.Contains($pocOld)) {
  $dc = $dc.Replace($pocOld, $pocNew)
  [IO.File]::WriteAllText($dcPath, $dc, $utf8)
  Write-Host "  [ok] QuotationDetailsCard.tsx  SO ka Point Of Contact wapas dikhta rahega" -ForegroundColor Green
} elseif ($dc.Contains($pocNew)) {
  Write-Host "  [skip] QuotationDetailsCard.tsx  pehle se theek hai" -ForegroundColor Yellow
} else {
  throw "QuotationDetailsCard.tsx: pocField line nahi mili."
}

# ---------------------------------------------------------------------
# 3) index.css  -  change5 block hata do
# ---------------------------------------------------------------------
$cssPath = Get-Src "frontend\src\index.css"
$css     = [IO.File]::ReadAllText($cssPath)
$rx = '(?s)(\r?\n)*/\* ===== change5-so-typography START.*?change5-so-typography END ===== \*/[ \t]*(\r?\n)?'
$m  = [regex]::Matches($css, $rx)
if ($m.Count -eq 1) {
  $css = $css.Remove($m[0].Index, $m[0].Length).TrimEnd() + $nl
  [IO.File]::WriteAllText($cssPath, $css, $utf8)
  Write-Host "  [ok] index.css  change5 block hata diya (ab design CSS khud lagta hai)" -ForegroundColor Green
} elseif ($m.Count -eq 0) {
  Write-Host "  [skip] index.css  change5 block hai hi nahi" -ForegroundColor Yellow
} else {
  throw "index.css mein change5 ke $($m.Count) blocks mile (1 hona chahiye). Khud dekh kar hata dein."
}

Write-Host ""
Write-Host "  [done] Sales Order ab Quotation design par hai. Dev server restart + Ctrl+F5 karein." -ForegroundColor Cyan