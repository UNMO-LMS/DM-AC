# change35.ps1  -  Summary menus ke icons: Create Quotation button ke Plus icon wali animation
#
#  Create button ka Plus icon hover par:  rotate(180deg) scale(1.15),  700ms ease-out.
#  Wohi animation ab dono menus ke icons par:
#     Add Item menu       : Package / FilePen / Handshake / Clock
#     Add adjustment menu : Percent / BadgeCheck / Truck
#  (option / row par mouse le jao ya keyboard focus karo -> icon ghoomta + thora bara hota ha)
#
#  change33 / change34 ki alag alag harkaton (uchhalna, hilna, jhatka, chakkar) aur draw-in ki jagah yehi ek animation.
#  CSS ONLY (design.css ma "change35" block, change33/34 ke baad append hota ha, isliye unhe override karta ha).
#  Pehle change33 + change34 chalna zaroori ha.  Safe to run twice.
#  Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change35.ps1
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-F($p) { if (-not (Test-Path $p)) { throw "Code2 folder se chalao (file nahi mili: $p)" }; [IO.File]::ReadAllText($p) }
function Write-F($p, $t) { [IO.File]::WriteAllText($p, (($t.TrimEnd()) -replace "`r?`n", "`r`n") + "`r`n", $utf8) }
function LF($s) { return ($s -replace "`r`n", "`n") }

$cssF = Join-Path $root "frontend/src/components/quotations/design/design.css"
$css = LF (Read-F $cssF)

if ($css -notmatch "change33") { throw "Pehle change33.ps1 chalao (design.css ma change33 block nahi mila)." }
if ($css -notmatch "change34") { throw "Pehle change34.ps1 chalao (design.css ma change34 block nahi mila)." }
if ($css -match "change35") {
  Write-Host "change35 pehle se applied ha - skip" -ForegroundColor Yellow
  exit 0
}

$block = @'

/* ===== change35: menu icons = Create Quotation button ke Plus icon jaisi animation (rotate 180deg + scale 1.15, 700ms ease-out) ===== */

/* purani draw-in + alag alag hover harkaten (change33 / change34) band */
.q-anchored-menu.q-sum-menu .q-anchored-menu__option-icon,
.q-anchored-menu.q-sum-menu .q-anchored-menu__option-icon * {
  animation: none !important;
}

.q-anchored-menu.q-sum-menu .q-anchored-menu__option-icon {
  transition: transform 700ms ease-out;
}

/* hover / keyboard focus: option (Add Item) ya row (Add adjustment) par */
.q-anchored-menu.q-sum-menu :is(.q-anchored-menu__option, .divide-y > div):is(:hover, :focus-visible) .q-anchored-menu__option-icon {
  transform: rotate(180deg) scale(1.15);
}

@media (prefers-reduced-motion: reduce) {
  .q-anchored-menu.q-sum-menu .q-anchored-menu__option-icon {
    transition: none;
  }
  .q-anchored-menu.q-sum-menu :is(.q-anchored-menu__option, .divide-y > div):is(:hover, :focus-visible) .q-anchored-menu__option-icon {
    transform: none;
  }
}
'@

$cssNew = $css.TrimEnd() + "`n" + (LF $block)
Write-F $cssF $cssNew
Write-Host "design.css ma change35 block add hua" -ForegroundColor Green
Write-Host "`nchange35 done. Browser refresh karo, dono menus kholkar options par mouse le jao." -ForegroundColor Cyan