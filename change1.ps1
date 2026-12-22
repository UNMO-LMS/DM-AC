# change2.ps1 - Items Details: teen subtitle text remove (frontend only)
# Code2 folder se chalayein:  powershell -ExecutionPolicy Bypass -File .\change2.ps1
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { $root = $PSScriptRoot }
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Update-Source([string]$file, [string]$pattern, [string]$replacement) {
  $path = Join-Path $root $file
  $text = [IO.File]::ReadAllText($path, $utf8)
  if ($text -notmatch $pattern) { Write-Host "skip (already removed): $file"; return }
  [IO.File]::WriteAllText($path, [regex]::Replace($text, $pattern, $replacement), $utf8)
  Write-Host "ok: $file"
}

Update-Source 'frontend\src\components\items\ItemsCatalogDetailsSummarySection.tsx' '\r?\n[ \t]*<p [^\r?\n]*>Basic details and information</p>' ''
Update-Source 'frontend\src\components\items\ItemsCatalogDetailsLinkedCustomersSection.tsx' '\r?\n[ \t]*subtitle="Customers whose keyword matches this item name or code"' ''
Update-Source 'frontend\src\pages\inventory-v2\components\InventoryV2DetailsDocumentsSection.tsx' '"Drawings, certificates, and attachments"' 'undefined'
Write-Host 'Done.' -ForegroundColor Green