<#
  change11.ps1  -  Quotation Details: Phone Number mein sirf number (frontend only)

  File :
    frontend\src\pages\quotations\QuotationForm.tsx

  Usage (Code2 folder mein):
    .\change11.ps1 -DryRun
    .\change11.ps1
    .\change11.ps1 -Undo
#>
param([switch]$DryRun, [switch]$Undo)

$root    = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$tsx     = Join-Path $root 'frontend\src\pages\quotations\QuotationForm.tsx'
$logRoot = Join-Path (Split-Path $root -Parent) 'Code2-sync-logs'
if (-not (Test-Path -LiteralPath $tsx)) { Write-Host "File nahi mili: $tsx" -ForegroundColor Red; exit 1 }

if ($Undo) {
  $last = Get-ChildItem -LiteralPath $logRoot -Directory -Filter 'change11-*' -ErrorAction SilentlyContinue | Sort-Object Name | Select-Object -Last 1
  if (-not $last) { Write-Host "Koi backup nahi mila." -ForegroundColor Red; exit 1 }
  Copy-Item -LiteralPath (Join-Path $last.FullName 'QuotationForm.tsx') -Destination $tsx -Force
  Write-Host "Wapas kar diya: $($last.Name)" -ForegroundColor Green; exit 0
}

$b    = [System.IO.File]::ReadAllBytes($tsx)
$bom  = ($b.Length -ge 3 -and $b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF)
$text = [System.IO.File]::ReadAllText($tsx)

if ($text.Contains('change11: phone digits only')) { Write-Host "change11 pehle se laga hua hai." -ForegroundColor Yellow; exit 0 }

$old = 'setCustomerPhone(val);'
# sirf digits; shuru mein ek + (country code) allowed
$new = 'setCustomerPhone(val.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "")); /* change11: phone digits only */'
if ([regex]::Matches($text, [regex]::Escape($old)).Count -ne 1) {
  Write-Host "Phone wali line theek se nahi mili. Mujhe batao." -ForegroundColor Red; exit 1
}

if ($DryRun) { Write-Host "[DryRun] Phone Number mein sirf digits (aur shuru mein +) likhe ja sakenge" -ForegroundColor Cyan; exit 0 }

$bk = Join-Path $logRoot ('change11-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $bk -Force -ErrorAction Stop | Out-Null
Copy-Item -LiteralPath $tsx -Destination (Join-Path $bk 'QuotationForm.tsx') -ErrorAction Stop

[System.IO.File]::WriteAllText($tsx, $text.Replace($old, $new), (New-Object System.Text.UTF8Encoding($bom)))
Write-Host "change11 lag gaya. Backup: $bk" -ForegroundColor Green