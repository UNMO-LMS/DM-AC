# change24.ps1  -  File Attachments card: text 1 size bara + "Add file" hover par upar ka border ghaib hona THEEK
#
# Masla: Add file card hover par 2px upar uthta ha aur uska shadow bhi bahar phailta ha, lekin
#        .q-item-attachments__strip ka overflow-y: hidden ha -> upar ka dashed/red border aur shadow kat jata tha.
# Fix:   strip ke andar upar/side/neeche thori jagah (padding) di aur utna hi negative margin, taake layout
#        (neeche ka preview) apni jagah rahe, sirf hover ka border ab poora dikhe.
#
#  Step 1  index.css   .q-item-attachments__strip  -> padding + negative margin (hover border/shadow clip nahi hoga)
#  Step 2  index.css   text sizes +1px:
#                        "Item Attachments" label     11px -> 12px
#                        thumbnail ke neeche file name / "Add file"   9px -> 10px
#                        preview ka file name         10px -> 11px
#                        "Open in new tab"             9px -> 10px
#                        khali dropzone ka text       11px -> 12px
#
# Ye Quotation, Sales Order, Stock Job aur Purchase Order ke attachments sab par lagta ha (same component/CSS).
# Aur bara chahiye ho to bata dena (maslan +2). FRONTEND ONLY, sirf CSS - koi component change nahi.
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change24.ps1
# Safe to run twice. Backup file nahi banti (git history ma purana code ha).
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-F($p) { if (-not (Test-Path $p)) { throw "Code2 folder se chalao (file nahi mili: $p)" }; [IO.File]::ReadAllText($p) }
function Write-F($p, $t) { [IO.File]::WriteAllText($p, (($t.TrimEnd()) -replace "`r?`n", "`r`n") + "`r`n", $utf8) }
function LF($s) { return ($s -replace "`r`n", "`n") }

$src  = Join-Path $root "frontend/src"
$cssF = Join-Path $src "index.css"
if (-not (Test-Path $src)) { throw "Code2 folder se chalao (folder nahi mila: $src)" }

$marker = "/* ===== change24:"
$t = LF (Read-F $cssF)

if ($t.Contains($marker)) {
  Write-Host "change24 pehle hi apply ha, skip" -ForegroundColor Yellow
} else {
  # sanity: jin rules ko override kar rahe hain wo maujood hon
  if (-not $t.Contains(".q-item-attachments__strip")) { throw "index.css ma .q-item-attachments__strip nahi mila (file alag ha) - mujhe file bhejo" }
  if (-not $t.Contains(".q-item-attachments__card--add")) { throw "index.css ma .q-item-attachments__card--add nahi mila (file alag ha) - mujhe file bhejo" }

  $block = @'

/* ===== change24: File Attachments - Add file hover border clip fix + text +1px ===== */
/* Step 1: strip ka overflow-y hidden hover ka upar wala border/shadow kaat raha tha -> andar jagah do, bahar se wapas minus kar do */
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-item-attachments .q-item-attachments__strip {
  padding: 8px 8px 18px;
  margin: -8px -8px -14px;
  scroll-padding-left: 8px;
}

/* Step 2: text sizes +1px */
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-item-attachments .q-item-attachments__label {
  font-size: 12px;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-item-attachments .q-item-attachments__card-name {
  font-size: 10px;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-item-attachments .q-item-attachments__preview-title {
  font-size: 11px;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-item-attachments .q-item-attachments__preview-open {
  font-size: 10px;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-item-attachments .q-item-attachments__dropzone {
  font-size: 12px;
}
'@
  $t = $t.TrimEnd() + "`n" + (LF $block)
  Write-F $cssF $t
  Write-Host "Step 1) strip padding/margin  -> Add file hover border ab poora dikhe ga  (done)" -ForegroundColor Green
  Write-Host "Step 2) attachments text +1px                                          (done)" -ForegroundColor Green
}

Write-Host ""
Write-Host "Done. Browser refresh karo (Ctrl+F5)." -ForegroundColor Cyan
Write-Host "Check: Quotation > File Attachments > Add file par mouse le jao - upar ka border poora dikhna chahiye." -ForegroundColor DarkGray