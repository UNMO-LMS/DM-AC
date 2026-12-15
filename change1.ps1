# change4.ps1 - Summary > Add Adjustment: Per Item / Overall / Per Shipment switch ka text thin + center
# Frontend only. Backend ko haath nahi lagaya. Backup file nahi banti.
#
# Masla: Switch ke labels bold (!font-semibold) the aur thora off-center lagte the.
# Fix:   Labels thin (font-normal) aur button + label dono flex center. Certification Fee aur
#        Shipping Cost dono switch isi SegmentedControl component se bante hain, to dono change honge.
#
# File changed: frontend\src\components\ui\segmented-control.tsx
# Run from Code2 folder (jahan 'frontend' hai):  .\change4.ps1   (dobara run karna safe)
# Is script ma sirf ASCII hai.
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$path = Join-Path $root 'frontend\src\components\ui\segmented-control.tsx'
if (-not (Test-Path $path)) { throw "Yeh script Code2 folder (jahan 'frontend' hai) se chalao. Abhi: $root" }

Write-Host "`nMODULE 1: segmented-control.tsx (thin + center text)"
$raw  = [System.IO.File]::ReadAllText($path, $utf8)
$crlf = $raw.Contains("`r`n")
$txt  = $raw.Replace("`r`n", "`n")

if ($txt.Contains('change4-thin-center')) {
  Write-Host "  [skip] already applied"
  exit 0
}

$btnOld  = '"relative h-8 shrink-0 select-none whitespace-nowrap rounded-full px-4 !text-xs !font-semibold leading-none transition-colors",'
$btnNew  = '"relative inline-flex h-8 shrink-0 select-none items-center justify-center whitespace-nowrap rounded-full px-4 text-center !text-xs !font-normal leading-none transition-colors", // change4-thin-center'
$spanOld = '<span className="relative flex items-center gap-1.5 whitespace-nowrap">'
$spanNew = '<span className="relative flex items-center justify-center gap-1.5 whitespace-nowrap">'

foreach ($s in @($btnOld, $spanOld)) {
  if (-not $txt.Contains($s)) { throw "Expected line nahi mili - file badal chuki hai ya galat project: $s" }
}
$txt = $txt.Replace($btnOld, $btnNew).Replace($spanOld, $spanNew)

if ($crlf) { $txt = $txt.Replace("`n", "`r`n") }
[System.IO.File]::WriteAllText($path, $txt, $utf8)
Write-Host "  [ok] Per Item / Overall / Per Shipment ab thin aur center"

Write-Host "`nDone. Browser refresh karo (Ctrl+F5)."