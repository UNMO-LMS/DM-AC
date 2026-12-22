# change1.ps1 - Linked Customers ka icon remove (pichla change1.ps1 pehle chala hona chahiye)
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { $root = $PSScriptRoot }
$utf8 = New-Object System.Text.UTF8Encoding($false)

$card = Join-Path $root 'frontend\src\pages\inventory-v2\components\InventoryV2SectionCard.tsx'
if (-not [IO.File]::ReadAllText($card, $utf8).Contains('plainHeader')) {
  throw 'Pehle Documents & Files wala change1.ps1 chalayein (koi file change nahi hui)'
}

$f = 'frontend\src\components\items\ItemsCatalogDetailsLinkedCustomersSection.tsx'
$path = Join-Path $root $f
$text = [IO.File]::ReadAllText($path, $utf8)
if ($text.Contains('plainHeader')) { Write-Host "skip (already applied): $f"; return }
$re = [regex]'(?m)^([ \t]*)title="Linked Customers"'
if (-not $re.IsMatch($text)) { throw "Match nahi mila: $f (koi file change nahi hui)" }
$nl = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
$text = $re.Replace($text, ('$0' + $nl + '$1plainHeader'), 1)
[IO.File]::WriteAllText($path, $text, $utf8)
Write-Host "ok: $f" -ForegroundColor Green