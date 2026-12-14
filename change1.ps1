<#
  change14.ps1  -  Shimmer sirf asli loading par + price (£) numbers par (frontend only)

  Kya badalta hai (change13 ke upar):
    1. Item Origin aur Lead Time se "open par fake shimmer" hata diya
       (unki list pehle se maujood hoti hai, loading hoti hi nahi).
    2. Item Name dropdown: shimmer sirf tab jab items sach mein load / search ho rahe hon.
    3. Dropdown ki har item row mein price (jaise £12.50) jab tak load ho rahi ho,
       numbers ki jagah shimmer bar dikhegi (pehle "..." text tha).

  Files (frontend\src\components\quotations\):
    CreateManualItemCard.tsx           (Item Origin + Lead Time se shimmer prop hata)
    design\CatalogItemSearchField.tsx  (Item Name: sirf loading shimmer)
    CatalogSearchResultRow.tsx         (price loading par shimmer)

  Zaroori: pehle change13 laga hona chahiye.
  Backend, mariadb, mariadb-data ko haath nahi lagaya.

  Usage (Code2 folder mein):
    .\change14.ps1 -DryRun
    .\change14.ps1
    .\change14.ps1 -Undo
#>
param([switch]$DryRun, [switch]$Undo)

$root    = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$base    = Join-Path $root 'frontend\src\components\quotations'
$logRoot = Join-Path (Split-Path $root -Parent) 'Code2-sync-logs'
$marker  = 'change14: price shimmer'

$files = [ordered]@{
  'CreateManualItemCard.tsx'   = Join-Path $base 'CreateManualItemCard.tsx'
  'CatalogItemSearchField.tsx' = Join-Path $base 'design\CatalogItemSearchField.tsx'
  'CatalogSearchResultRow.tsx' = Join-Path $base 'CatalogSearchResultRow.tsx'
}

foreach ($k in $files.Keys) {
  if (-not (Test-Path -LiteralPath $files[$k])) {
    Write-Host "File nahi mili: $($files[$k])" -ForegroundColor Red
    Write-Host "Script ko Code2 folder (jahan frontend folder hai) mein rakh kar chalayen." -ForegroundColor Red
    exit 1
  }
}

# ---------- Undo ----------
if ($Undo) {
  $last = Get-ChildItem -LiteralPath $logRoot -Directory -Filter 'change14-*' -ErrorAction SilentlyContinue |
          Sort-Object Name | Select-Object -Last 1
  if (-not $last) { Write-Host "Koi backup nahi mila." -ForegroundColor Red; exit 1 }
  foreach ($k in $files.Keys) {
    Copy-Item -LiteralPath (Join-Path $last.FullName $k) -Destination $files[$k] -Force
  }
  Write-Host "Wapas kar diya: $($last.Name)" -ForegroundColor Green
  exit 0
}

# ---------- Edits ----------
# Literal edit: Old/New plain text.  Regex edit: Old = regex pattern, New = replacement.
$edits = New-Object System.Collections.ArrayList
function Add-Edit([string]$file, [string]$old, [string]$new, [int]$count = 1, [bool]$isRegex = $false) {
  [void]$edits.Add([pscustomobject]@{ File = $file; Old = $old; New = $new; Count = $count; Regex = $isRegex })
}

# ===== Step 1: fake shimmer hatao (Item Origin + Lead Time) =====
Add-Edit 'CreateManualItemCard.tsx' 'onChange={setLeadTime} shimmerOnOpenMs={450}'   'onChange={setLeadTime}'   2
Add-Edit 'CreateManualItemCard.tsx' 'onChange={setItemOrigin} shimmerOnOpenMs={450}' 'onChange={setItemOrigin}' 1

# ===== Step 2: Item Name - sirf asli loading =====
Add-Edit 'CatalogItemSearchField.tsx' 'filterLocal={false} loading={loading} shimmerOnOpenMs={450}' 'filterLocal={false} loading={loading}' 1

# ===== Step 3: price numbers par shimmer =====
Add-Edit 'CatalogSearchResultRow.tsx' 'import { useEffect, useState } from "react";' @'
import { useEffect, useState } from "react";
import "../ui/v-skeleton-12-utils/skeleton.css"; /* change14: price shimmer */
'@

# purana placeholder ("..." jo is file mein kharab bytes ke saath hai) -> shimmer bar
Add-Edit 'CatalogSearchResultRow.tsx' '(loadingCost && price == null \? \(\s*)"[^"\r\n]*"(\s*\) : \()' '${1}<span className="q-shimmer" aria-hidden="true" style={{ display: "inline-block", width: 46, height: 13, borderRadius: 4, verticalAlign: "middle" }} />${2}' 1 $true

# ---------- Read (BOM + EOL preserve) ----------
$state = @{}
foreach ($k in $files.Keys) {
  $p    = $files[$k]
  $b    = [System.IO.File]::ReadAllBytes($p)
  $bom  = ($b.Length -ge 3 -and $b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF)
  $text = [System.IO.File]::ReadAllText($p)
  $state[$k] = @{ Text = $text; Bom = $bom; Eol = $(if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }) }
}

if ($state['CatalogSearchResultRow.tsx'].Text.Contains($marker)) {
  Write-Host "change14 pehle se laga hua hai." -ForegroundColor Yellow
  exit 0
}

# ---------- Validate sab edits pehle ----------
$n = 0
foreach ($e in $edits) {
  $n++
  $pat = if ($e.Regex) { $e.Old } else { [regex]::Escape($e.Old) }
  $cnt = [regex]::Matches($state[$e.File].Text, $pat).Count
  if ($cnt -ne $e.Count) {
    Write-Host "Edit $n ($($e.File)) theek se nahi mila (mila=$cnt, chahiye=$($e.Count)):" -ForegroundColor Red
    Write-Host "  $($e.Old.Trim())" -ForegroundColor Red
    if ($e.File -ne 'CatalogSearchResultRow.tsx') {
      Write-Host "  Shayad change13 laga hi nahi, ya change14 aadha lag chuka hai." -ForegroundColor Red
    }
    Write-Host "Kuch bhi change nahi hua. Mujhe batao." -ForegroundColor Red
    exit 1
  }
}

if ($DryRun) {
  Write-Host "[DryRun] $($edits.Count) edits, 3 files, sab anchors theek mile:" -ForegroundColor Cyan
  foreach ($k in $files.Keys) { Write-Host "  - $k" -ForegroundColor Cyan }
  Write-Host "[DryRun] Koi file change nahi hui." -ForegroundColor Cyan
  exit 0
}

# ---------- Backup ----------
$bk = Join-Path $logRoot ('change14-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $bk -Force -ErrorAction Stop | Out-Null
foreach ($k in $files.Keys) {
  Copy-Item -LiteralPath $files[$k] -Destination (Join-Path $bk $k) -ErrorAction Stop
}

# ---------- Apply ----------
foreach ($e in $edits) {
  $eol = $state[$e.File].Eol
  $new = ($e.New.TrimEnd("`r", "`n")) -replace "`r?`n", $eol
  if ($e.Regex) {
    $state[$e.File].Text = [regex]::Replace($state[$e.File].Text, $e.Old, $new)
  } else {
    $state[$e.File].Text = $state[$e.File].Text.Replace($e.Old, $new)
  }
}

foreach ($k in $files.Keys) {
  [System.IO.File]::WriteAllText($files[$k], $state[$k].Text, (New-Object System.Text.UTF8Encoding($state[$k].Bom)))
}

Write-Host "change14 lag gaya." -ForegroundColor Green
Write-Host "  Step 1: Item Origin + Lead Time se fake shimmer hata" -ForegroundColor Green
Write-Host "  Step 2: Item Name - shimmer sirf asli loading par" -ForegroundColor Green
Write-Host "  Step 3: Price (£) loading par shimmer bar" -ForegroundColor Green
Write-Host "Backup: $bk" -ForegroundColor DarkGray
Write-Host "Ab browser reload karein (Vite dev server hot-reload kar dega)." -ForegroundColor DarkGray