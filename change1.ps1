# change3.ps1 - Currency: symbol (GBP ka pound) aur text ke beech ka bara gap kam
# Sirf FRONTEND (1 CSS file). Run (Code2 root se):  .\change3.ps1
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)

$file = Join-Path $PSScriptRoot "frontend\src\components\quotations\design\fields.css"
if (-not (Test-Path $file)) { Write-Host "File nahi mili: $file (script Code2 root mein rakho)" -ForegroundColor Red; exit 1 }

$raw  = [System.IO.File]::ReadAllText($file)
$crlf = $raw.Contains("`r`n")
$text = $raw.Replace("`r`n", "`n")

if ($text.Contains("change3-currency-gap")) { Write-Host "skip: pehle se applied" -ForegroundColor DarkGray; exit 0 }

$oldOpt = ".q-opt {`n  display: inline-flex;`n  align-items: center;`n  gap: 8px;`n  min-width: 0;`n}"
$newOpt = ".q-opt {`n  display: inline-flex;`n  align-items: center;`n  gap: 6px; /* change3-currency-gap */`n  min-width: 0;`n}"
$oldSym = ".q-opt__sym {`n  display: inline-block;`n  min-width: 22px;`n  color: #475569;`n}"
$newSym = ".q-opt__sym {`n  display: inline-block;`n  min-width: 0; /* pehle 22px tha, isi se bara gap aata tha */`n  color: #475569;`n}"

if (-not ($text.Contains($oldOpt) -and $text.Contains($oldSym))) {
    Write-Host "FAIL: expected CSS nahi mili. File change nahi hui." -ForegroundColor Red; exit 1
}
$text = $text.Replace($oldOpt, $newOpt).Replace($oldSym, $newSym)
if ($crlf) { $text = $text.Replace("`n", "`r`n") }
[System.IO.File]::WriteAllText($file, $text, $utf8)
Write-Host "Done: Currency symbol aur text ka gap kam. Browser refresh karo (Ctrl+F5)." -ForegroundColor Green