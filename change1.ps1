# change4.ps1 - Date fields: day / month / year ke darmiyan gap kam (12 / 11 / 2026 -> 12/11/2026 jaisa tight)
# Sirf FRONTEND (1 CSS file). Run (Code2 root se):  .\change4.ps1
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)

$file = Join-Path $PSScriptRoot "frontend\src\components\quotations\design\date-picker.css"
if (-not (Test-Path $file)) { Write-Host "File nahi mili: $file (script Code2 root mein rakho)" -ForegroundColor Red; exit 1 }

$raw  = [System.IO.File]::ReadAllText($file)
$crlf = $raw.Contains("`r`n")
$text = $raw.Replace("`r`n", "`n")

if ($text.Contains("change4-date-gap")) { Write-Host "skip: pehle se applied" -ForegroundColor DarkGray; exit 0 }

$oldSegs = ".q-dp-segments {`n  display: flex;`n  align-items: center;`n  gap: 2px;`n}"
$newSegs = ".q-dp-segments {`n  display: flex;`n  align-items: center;`n  gap: 0; /* change4-date-gap: pehle 2px */`n}"
$oldSeg  = ".q-dp-seg {`n  display: inline-block;`n  padding: 0 2px;`n  border-radius: 4px;`n}"
$newSeg  = ".q-dp-seg {`n  display: inline-block;`n  padding: 0 1px; /* pehle 2px */`n  border-radius: 4px;`n}"

if (-not ($text.Contains($oldSegs) -and $text.Contains($oldSeg))) {
    Write-Host "FAIL: expected CSS nahi mili. File change nahi hui." -ForegroundColor Red; exit 1
}
$text = $text.Replace($oldSegs, $newSegs).Replace($oldSeg, $newSeg)
if ($crlf) { $text = $text.Replace("`n", "`r`n") }
[System.IO.File]::WriteAllText($file, $text, $utf8)
Write-Host "Done: date ke segments ka gap kam. Browser refresh karo (Ctrl+F5)." -ForegroundColor Green