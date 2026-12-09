# change38.ps1  -  Billing Info: Billing Address ka label alignment theek + icon class naam ka masla
#
#  1) Billing Address (multi-line field):
#       - label ab baqi fields (Payment Terms, RFQ) ki tarah left par barabar (14px) aati ha
#         (pehle 14px zyada andar thi) aur value ke upar overlap nahi karti.
#       - Wajah: design.css (change28) ka 3-id rule change14 ke area-label rule ko override kar raha tha,
#         isliye label ka padding upar se double lag raha tha.
#  2) Chhota fix: change36/37 ke menu icons ki class "q-anim-icon" CardIcon ki purani class se takra rahi thi
#       (32px size, primary color, draw animation). Ab "q-menu-anim-icon" ha.
#       Agar change36/37 pehle chala chuke ho to ye rename khud kar deta ha.
#
#  Sirf frontend CSS / TSX. Pehle change35 chalna zaroori ha.  Safe to run twice.  Backup nahi banta.
#  Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change38.ps1
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-F($p) { if (-not (Test-Path $p)) { throw "Code2 folder se chalao (file nahi mili: $p)" }; [IO.File]::ReadAllText($p) }
function Write-F($p, $t) { [IO.File]::WriteAllText($p, (($t.TrimEnd()) -replace "`r?`n", "`r`n") + "`r`n", $utf8) }
function LF($s) { return ($s -replace "`r`n", "`n") }

$cssF  = Join-Path $root "frontend/src/components/quotations/design/design.css"
$cardF = Join-Path $root "frontend/src/components/quotations/QuotationSummaryCard.tsx"

$css  = LF (Read-F $cssF)
$card = LF (Read-F $cardF)

if ($css -notmatch "change35") { throw "Pehle change35.ps1 chalao (design.css ma change35 block nahi mila)." }

$changedCard = $false
$changedCss  = $false

# ---------------------------------------------------------------- 1) icon class rename (change36/37 ke baad)
if ($card -match "q-anim-icon") {
  $card = $card -replace "q-anim-icon", "q-menu-anim-icon"
  $changedCard = $true
  Write-Host "QuotationSummaryCard.tsx: q-anim-icon -> q-menu-anim-icon" -ForegroundColor Green
}

$oldSel1 = ".q-anchored-menu.q-sum-menu .q-anim-icon,`n.q-anchored-menu.q-sum-menu :is(.q-anchored-menu__option):is(:hover, :focus-visible) .q-anim-icon {"
$newSel1 = ".q-anchored-menu.q-sum-menu .q-menu-anim-icon,`n.q-anchored-menu.q-sum-menu :is(.q-anchored-menu__option):is(:hover, :focus-visible) .q-menu-anim-icon {"
$oldSel2 = ".q-anchored-menu.q-sum-menu .q-anim-icon svg {"
$newSel2 = ".q-anchored-menu.q-sum-menu .q-menu-anim-icon svg {"
if ($css.Contains($oldSel1) -and $css.Contains($oldSel2)) {
  $css = $css.Replace($oldSel1, $newSel1).Replace($oldSel2, $newSel2)
  $changedCss = $true
  Write-Host "design.css: change36 block ki class rename hui" -ForegroundColor Green
}

# ---------------------------------------------------------------- 2) Billing Address label alignment
if ($css -notmatch "change38") {
  $block = @'

/* ===== change38: Billing Address (multi-line) ka label baqi fields jaisa: left 14px, upar 8px, value par overlap nahi =====
   change14 ka area-label rule design.css ke 3-id rule se override ho raha tha (top/left 14px + padding = double offset). */
#quotation-form#quotation-form#quotation-form .q-f.q-f--area .q-f__label.q-f__label {
  top: 1px;
  left: 1px;
  right: 14px;
  padding: 7px 13px 2px;
  line-height: 13px;
  font-size: var(--c28-label);
}
'@
  $css = $css.TrimEnd() + "`n" + (LF $block)
  $changedCss = $true
  Write-Host "design.css ma change38 block add hua" -ForegroundColor Green
}

if ($changedCard) { Write-F $cardF $card }
if ($changedCss)  { Write-F $cssF $css }

if (-not ($changedCard -or $changedCss)) {
  Write-Host "change38 pehle se applied ha - skip" -ForegroundColor Yellow
  exit 0
}

Write-Host "`nchange38 done. Browser refresh karo -> Billing Info kholo -> Billing Address ka label ab Payment Terms ke label ke barabar hoga." -ForegroundColor Cyan