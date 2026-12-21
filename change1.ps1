# change11.ps1 - Quotation dropdowns: cross aur arrow icon box ke vertical center me (sirf frontend CSS)
$ErrorActionPreference = 'Stop'
$path = Join-Path (Get-Location).Path 'frontend\src\components\quotations\design\design.css'
if (-not (Test-Path -LiteralPath $path)) { throw "File nahi mili: $path (Code2 folder se chalayen)" }
$text = [System.IO.File]::ReadAllText($path)
if ($text.Contains('change11: dropdown icons center')) { Write-Host 'change11 pehle se laga hua hai.' -ForegroundColor Yellow; return }

$css = @'

/* ===== change11: dropdown icons center (cross + chevron) ===== */
#quotation-form#quotation-form#quotation-form .q-f .q-as-trigger {
  position: relative;
  padding-right: 40px !important;
}

#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form .q-f .q-as-trigger .q-as-suffix {
  position: absolute !important;
  top: 50% !important;
  right: 12px !important;
  margin: 0 !important;
  transform: translateY(-50%);
}

#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form .q-f .q-as-trigger .q-as-clear {
  margin: 0 !important;
}
'@
[System.IO.File]::WriteAllText($path, $text + $css.Replace("`r`n", "`n"), (New-Object System.Text.UTF8Encoding($false)))
Write-Host 'change11 lag gaya.' -ForegroundColor Green