# change2.ps1 - (1) X button ka rounded/pink background hatao  (2) saare hint/placeholder chhupao  (3) Billing Address ka border radius baqi fields jaisa
# Sirf FRONTEND (CSS) badalta hai. Backend ko touch nahi karta. change1.ps1 ke baad chalao.
# Run: Code2 root folder mein ->  .\change2.ps1
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir  = Join-Path $PSScriptRoot "frontend\src\components\quotations\design"
$selCss    = Join-Path $dir "animated-select.css"
$designCss = Join-Path $dir "design.css"
foreach ($f in @($selCss, $designCss)) {
    if (-not (Test-Path $f)) { Write-Host "File nahi mili: $f (script Code2 root mein chalao)" -ForegroundColor Red; exit 1 }
}

function Read-Norm([string]$p) {
    $raw = [System.IO.File]::ReadAllText($p)
    return @{ Crlf = $raw.Contains("`r`n"); Text = $raw.Replace("`r`n", "`n") }
}
function Write-Norm([string]$p, $s) {
    $out = $s.Text
    if ($s.Crlf) { $out = $out.Replace("`n", "`r`n") }
    [System.IO.File]::WriteAllText($p, $out, $utf8)
    Write-Host "Updated: $p" -ForegroundColor Yellow
}

$sel = Read-Norm $selCss
$des = Read-Norm $designCss

# ---- STEP 1: X button par rounded / pink background nahi ----
Write-Host "STEP 1: X button - background hatao" -ForegroundColor Cyan
$oldBtn = (@'
.q-as-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: #64748b;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.q-as-clear:hover {
  background: rgba(160, 0, 0, 0.1);
  color: #a00000;
}
'@).Replace("`r`n", "`n")
$newBtn = (@'
.q-as-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  color: #64748b;
  cursor: pointer;
  transition: color 0.15s ease;
}
.q-as-clear:hover,
.q-as-clear:active,
.q-as-clear:focus {
  background: transparent;
  box-shadow: none;
  color: #a00000;
}
'@).Replace("`r`n", "`n")
if ($sel.Text.Contains($oldBtn)) {
    $sel.Text = $sel.Text.Replace($oldBtn, $newBtn)
    $sel.Changed = $true
    Write-Host "  ok: X button plain (sirf cross, koi circle nahi)" -ForegroundColor Green
} elseif ($sel.Text.Contains($newBtn)) {
    Write-Host "  skip (pehle se applied)" -ForegroundColor DarkGray
} else {
    Write-Host "FAIL: .q-as-clear block nahi mila (pehle change1.ps1 chalao). Koi file change nahi hui." -ForegroundColor Red; exit 1
}

# ---- STEP 2 + 3: placeholders chhupao, Billing Address radius ----
Write-Host "STEP 2/3: placeholders + Billing Address radius" -ForegroundColor Cyan
$marker = "change2-no-placeholder-billing-radius"
if (-not $des.Text.Contains($marker)) {
    $block = (@'


/* ===== change2-no-placeholder-billing-radius =====
   1) Quotation form mein koi hint/placeholder nahi dikhta (label hi kaafi hai).
      color transparent rakha hai taake :placeholder-shown wali label logic na toote.
   2) Billing Address (multi-line): label overlay ka radius field radius se chhota tha, is liye corner "kata hua" dikhta tha. */
#quotation-form#quotation-form#quotation-form .q-f .ant-input::placeholder,
#quotation-form#quotation-form#quotation-form .q-f textarea::placeholder,
#quotation-form#quotation-form#quotation-form .q-f input::placeholder,
#quotation-form#quotation-form#quotation-form .q-f .q-as-search::placeholder,
#quotation-form#quotation-form#quotation-form .q-f .ant-select-selection-placeholder {
  color: transparent !important;
  opacity: 0 !important;
}

#quotation-form#quotation-form#quotation-form .q-f .q-as-placeholder {
  visibility: hidden;
}

#quotation-form#quotation-form#quotation-form .q-f.q-f--area .ant-input {
  border-radius: var(--q-field-r, 8px);
}

#quotation-form#quotation-form#quotation-form .q-f.q-f--area .q-f__label.q-f__label {
  border-radius: calc(var(--q-field-r, 8px) - 1px) calc(var(--q-field-r, 8px) - 1px) 0 0;
}
'@).Replace("`r`n", "`n")
    $des.Text = $des.Text.TrimEnd("`n") + $block + "`n"
    $des.Changed = $true
    Write-Host "  ok: css block" -ForegroundColor Green
} else { Write-Host "  skip (pehle se applied)" -ForegroundColor DarkGray }

if ($sel.Changed) { Write-Norm $selCss $sel }
if ($des.Changed) { Write-Norm $designCss $des }
Write-Host ""
Write-Host "Done. Page reload karo (Ctrl+F5): X plain hoga, placeholders gayab, Billing Address ka corner baqi fields jaisa." -ForegroundColor Green