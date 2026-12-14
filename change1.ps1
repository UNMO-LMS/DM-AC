# change1.ps1 - Create Sales Order: Top Header ko Create Quotation jaisa karta hai (sirf frontend).
# Run: Code2 folder se  ->  .\change1.ps1
# Kya hota hai:
#   1) SalesOrderForm.tsx mein WorkflowPageTagsBanner import hota hai
#   2) Header (QuotationHeaderTabs) ke upar "Sales Order workflow access" banner lagta hai
#      (bilkul QuotationForm ki tarah, entityType = sales_order)
# Backend ko haath nahi lagta. Backup: SalesOrderForm.tsx.bak-change1

$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$file = Join-Path $root 'frontend\src\pages\salesOrders\SalesOrderForm.tsx'

if (-not (Test-Path -LiteralPath $file)) {
  Write-Host "SalesOrderForm.tsx nahi mili: $file" -ForegroundColor Red
  Write-Host "Script ko Code2 folder (jahan frontend\ hai) se chalayen." -ForegroundColor Yellow
  exit 1
}

$t  = [IO.File]::ReadAllText($file)
$nl = if ($t.Contains("`r`n")) { "`r`n" } else { "`n" }
$changed = $false

# ---- 1) import ----
$importLine = 'import { WorkflowPageTagsBanner } from "../../components/shared/WorkflowPageTagsBanner";'
if ($t.Contains('WorkflowPageTagsBanner" ') -or $t.Contains($importLine)) {
  Write-Host "Import pehle se mojood hai." -ForegroundColor Yellow
} else {
  $anchor = 'import { QuotationHeaderTabs, type QuotationTab } from "../../components/quotations/QuotationHeaderTabs";'
  $i = $t.IndexOf($anchor)
  if ($i -lt 0) {
    Write-Host "Import anchor nahi mila (QuotationHeaderTabs import). Kuch change nahi hua." -ForegroundColor Red
    exit 1
  }
  $t = $t.Insert($i + $anchor.Length, $nl + $importLine)
  $changed = $true
  Write-Host "Import add ho gaya." -ForegroundColor Green
}

# ---- 2) banner header ke upar ----
if ($t.Contains('<WorkflowPageTagsBanner entityType="sales_order" />')) {
  Write-Host "Banner pehle se laga hua hai." -ForegroundColor Yellow
} else {
  $rx = [regex]'(?m)^([ \t]*)<QuotationHeaderTabs(\r?\n[ \t]*formId="sales-order-form")'
  $m = $rx.Match($t)
  if (-not $m.Success) {
    Write-Host "Header anchor nahi mila (<QuotationHeaderTabs formId=sales-order-form). Kuch change nahi hua." -ForegroundColor Red
    exit 1
  }
  $indent = $m.Groups[1].Value
  $banner = $indent + '<WorkflowPageTagsBanner entityType="sales_order" />' + $nl + $nl
  $t = $t.Substring(0, $m.Index) + $banner + $t.Substring($m.Index)
  $changed = $true
  Write-Host "Header ke upar banner lag gaya." -ForegroundColor Green
}

if ($changed) {
  Copy-Item -LiteralPath $file -Destination ($file + '.bak-change1') -Force
  [IO.File]::WriteAllText($file, $t, (New-Object Text.UTF8Encoding($false)))
  Write-Host "change1 apply ho gayi. Dev server refresh karke /sales-orders/add dekhein." -ForegroundColor Cyan
} else {
  Write-Host "Koi change zaroori nahi tha." -ForegroundColor Yellow
}