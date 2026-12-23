# change8 - Machinist Portal: responsive + text fade in/out (frontend only)
# change3.ps1 ke baad. Code2 folder se:  powershell -ExecutionPolicy Bypass -File .\change8.ps1
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { $root = $PSScriptRoot }
$mp = Join-Path $root 'frontend/src/pages/machinistPortal'
$dir = Join-Path $mp 'shopFloor'
$loginPath = Join-Path $mp 'MachinistLogin.tsx'
$panelPath = Join-Path $dir 'LoginPanel.tsx'
$cssPath = Join-Path $dir 'machinistShopFloor.css'

$utf8 = New-Object System.Text.UTF8Encoding($false)
function Read-Lf($path) { [IO.File]::ReadAllText($path).Replace("`r`n", "`n") }
function Save-Text($path, $text) { [IO.File]::WriteAllText($path, $text.Replace("`r`n", "`n"), $utf8) }
function Swap($text, $old, $new) {
    $old = $old.Replace("`r`n", "`n")
    if (-not $text.Contains($old)) { throw "Anchor nahi mila, koi file change nahi hui: $old" }
    return $text.Replace($old, $new.Replace("`r`n", "`n"))
}

$css = Read-Lf $cssPath
if (-not $css.Contains('.mpseg__pill')) { throw "Pehle change3.ps1 chalayen (Code2 folder se)." }

# ---------- Module 1: FadeText.tsx (new) ----------
$fade = @'
import { AnimatePresence, motion } from "framer-motion";

// Text badle to purana fade out, naya fade in
export function FadeText({ text }: { text: string }) {
  return (
    <AnimatePresence mode="wait">
      <motion.span
        key={text}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25, ease: "easeInOut" }}
      >
        {text}
      </motion.span>
    </AnimatePresence>
  );
}
'@

# ---------- Module 2: MachinistLogin.tsx - guide steps ----------
$login = Read-Lf $loginPath
if (-not $login.Contains('<FadeText')) {
    $login = Swap $login 'import { ItemCard } from "./shopFloor/ItemCard";' 'import { ItemCard } from "./shopFloor/ItemCard";
import { FadeText } from "./shopFloor/FadeText";'
    $login = Swap $login '{selected ? `${selected.name} selected` : `Click your ${text.noun} card below`}' '<FadeText text={selected ? `${selected.name} selected` : `Click your ${text.noun} card below`} />'
}

# ---------- Module 3: LoginPanel.tsx - chhoti screen par "left" wala text ghalat tha ----------
$panel = Read-Lf $panelPath
$panel = $panel.Replace('`Select your ${noun} on the left to continue`', '`Select your ${noun} to continue`')

# ---------- Module 4: CSS ----------
$block = @'
/* >>> machinist-responsive */
.machinist-shop-floor .mpnav { flex-wrap: wrap; row-gap: .6rem; }
.machinist-shop-floor .mpnav .search { flex: 1 1 13rem; width: auto; max-width: 24rem; min-width: 0; }
@media (min-width: 1024px) {
  .machinist-shop-floor .app { grid-template-columns: minmax(0, 1fr) clamp(20rem, 32vw, 36rem); }
}
@media (max-width: 760px) {
  .machinist-shop-floor .mpnav__burger { display: none; }
  .machinist-shop-floor .mpnav__links.mpseg { display: grid; order: 2; width: 100%; }
  .machinist-shop-floor .mpnav .search { flex: 1 1 100%; max-width: none; }
}
@media (max-width: 560px) {
  .machinist-shop-floor .mpnav { position: static; }
  .machinist-shop-floor .grid:not(.grid--stack) { grid-template-columns: minmax(0, 1fr); }
  .machinist-shop-floor .guide li { flex-basis: 100%; }
  .machinist-shop-floor .floor, .machinist-shop-floor .side { padding: .85rem; }
}
/* <<< machinist-responsive */

/* >>> machinist-text-fade */
.machinist-shop-floor .mpnav__sub, .machinist-shop-floor .login__title, .machinist-shop-floor .login__sub, .machinist-shop-floor .placeholder, .machinist-shop-floor .selected, .machinist-shop-floor .card__name, .machinist-shop-floor .card__sub, .machinist-shop-floor .card__job, .machinist-shop-floor .card__note { animation: mp-text-in .6s ease both; }
.machinist-shop-floor .login__sub, .machinist-shop-floor .card__sub { animation-delay: .1s; }
.machinist-shop-floor .placeholder, .machinist-shop-floor .card__job, .machinist-shop-floor .card__note { animation-delay: .2s; }
@keyframes mp-text-in { from { opacity: 0; } }
/* <<< machinist-text-fade */
'@

Save-Text (Join-Path $dir 'FadeText.tsx') ($fade + "`n")
Save-Text $loginPath $login
Save-Text $panelPath $panel
if (-not $css.Contains('>>> machinist-responsive')) { Save-Text $cssPath ($css.TrimEnd() + "`n`n" + $block + "`n") }

Write-Host "change8 applied: responsive + text fade." -ForegroundColor Green