# change6.ps1  -  Module 5: ANIMATED DROPDOWN (great-ui animated select jaisi animation) - Create Quotation form
# 1) Dropdown khulte waqt: panel upar se khulta hai, har option stagger (45ms) se scale 0.8 -> 1 + slide + fade, spring jaisa overshoot.
#    Band hote waqt reverse (options chhote hokar fade out).
# 2) Arrow (chevron) khulne par morph hokar CROSS (X) ban jata hai, band par wapas arrow (wahi paths / spring jo component mein hain).
# Sab quotation dropdowns par (Customer, Status, Priority, Currency, Tier ...). FRONTEND ONLY, "motion" package pehle se installed hai.
# change5 ke baad chalao.
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change6.ps1
# Safe to run twice. Backups: *.bak-change6
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-F($p) { if (-not (Test-Path $p)) { throw "Code2 folder se chalao (file nahi mili: $p)" }; [IO.File]::ReadAllText($p) }
function Write-F($p, $t) { [IO.File]::WriteAllText($p, $t, $utf8) }
function Patch-F($path, $needle, $replacement, $marker, $label) {
  $t = Read-F $path
  if ($t.Contains($marker)) { Write-Host "[$label] already done - skip" -ForegroundColor DarkGray; return }
  if ($t.IndexOf($needle) -lt 0) { throw "[$label] pattern nahi mila in $path - file change ho chuki hai, mujhe latest file bhejo" }
  if (-not (Test-Path "$path.bak-change6")) { Copy-Item $path "$path.bak-change6" -Force }
  Write-F $path ($t.Replace($needle, $replacement))
  Write-Host "[$label] patched" -ForegroundColor Green
}

$dir     = Join-Path $root "frontend/src/components/quotations/design"
$chev    = Join-Path $dir "AnimatedChevron.tsx"
$cssFile = Join-Path $dir "input-floating-label.css"
$antsel  = Join-Path $dir "QuotationAntSelect.tsx"
$custf   = Join-Path $dir "CustomerSearchField.tsx"

# ---------------------------------------------------------------- 1) AnimatedChevron.tsx (arrow <-> cross morph)
if (Test-Path $chev) {
  Write-Host "[1] AnimatedChevron.tsx already there - skip" -ForegroundColor DarkGray
} else {
  $code = @'
import { motion } from "motion/react";

/** Dropdown arrow jo khulne par cross (X) ban jata hai - great-ui animated select wali animation. */
export function AnimatedChevron({ isOpen }: { isOpen: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="q-anim-chevron"
      width={16}
      height={16}
      aria-hidden
    >
      <motion.path
        initial={false}
        animate={{ d: isOpen ? "M 6 6 L 18 18" : "M 6 10 L 12 16" }}
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
      />
      <motion.path
        initial={false}
        animate={{ d: isOpen ? "M 6 18 L 18 6" : "M 12 16 L 18 10" }}
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
      />
    </svg>
  );
}
'@
  Write-F $chev (($code.TrimEnd()) -replace "`r?`n", "`r`n")
  Write-Host "[1] AnimatedChevron.tsx created" -ForegroundColor Green
}

# ---------------------------------------------------------------- 2) QuotationAntSelect: open state + animated arrow
$imp = 'import { QFieldShell } from "./QField";'
Patch-F $antsel $imp ($imp + "`r`n" + 'import { AnimatedChevron } from "./AnimatedChevron";') 'AnimatedChevron' '2a import (select)'
Patch-F $antsel 'const items = options.filter((o) => o.value !== "" && !o.disabled);' ('const [open, setOpen] = React.useState(false);' + "`r`n" + '  const items = options.filter((o) => o.value !== "" && !o.disabled);') 'React.useState(false)' '2b open state (select)'
Patch-F $antsel 'size="large"' ('size="large"' + "`r`n" + '        suffixIcon={<AnimatedChevron isOpen={open} />}' + "`r`n" + '        onOpenChange={setOpen}') 'onOpenChange={setOpen}' '2c arrow + onOpenChange (select)'

# ---------------------------------------------------------------- 3) CustomerSearchField: animated arrow (open state pehle se hai)
Patch-F $custf $imp ($imp + "`r`n" + 'import { AnimatedChevron } from "./AnimatedChevron";') 'AnimatedChevron' '3a import (customer)'
Patch-F $custf 'import { ChevronDown, Search } from "lucide-react";' 'import { Search } from "lucide-react";' 'import { Search } from "lucide-react";' '3b lucide import (customer)'
Patch-F $custf 'suffixIcon={<ChevronDown size={16} strokeWidth={1.5} aria-hidden />}' 'suffixIcon={<AnimatedChevron isOpen={open} />}' 'suffixIcon={<AnimatedChevron' '3c arrow (customer)'

# ---------------------------------------------------------------- 4) CSS: panel + staggered option animation
$t = Read-F $cssFile
if ($t.Contains("change6: animated dropdown")) {
  Write-Host "[4] CSS block already there - skip" -ForegroundColor DarkGray
} else {
  Copy-Item $cssFile "$cssFile.bak-change6" -Force
  $add = @'


/* ===== change6: animated dropdown (great-ui animated select jaisi) =====
   Panel upar se khulta hai, options ek ek karke scale 0.8 -> 1 (spring overshoot), close par reverse. */

@keyframes q-pop-panel-in {
  from { opacity: 0; clip-path: inset(0 0 100% 0 round 12px); }
  to   { opacity: 1; clip-path: inset(-12px -12px -24px -12px round 12px); }
}

@keyframes q-pop-panel-out {
  from { opacity: 1; clip-path: inset(-12px -12px -24px -12px round 12px); }
  to   { opacity: 0; clip-path: inset(0 0 100% 0 round 12px); }
}

@keyframes q-pop-item-in {
  from { opacity: 0; transform: translateY(-14px) scale(0.8); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}

@keyframes q-pop-item-out {
  from { opacity: 1; transform: translateY(0) scale(1); }
  to   { opacity: 0; transform: translateY(-10px) scale(0.8); }
}

/* antd ka default slide-up hatao, apna panel animation lagao */
.ant-select-dropdown.q-select-popup.ant-slide-up-enter,
.ant-select-dropdown.q-select-popup.ant-slide-up-appear,
.ant-select-dropdown.q-select-popup.ant-slide-up-enter-active,
.ant-select-dropdown.q-select-popup.ant-slide-up-appear-active {
  transform-origin: top center;
  animation-name: q-pop-panel-in !important;
  animation-duration: 0.45s !important;
  animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1) !important;
  animation-fill-mode: both !important;
}

.ant-select-dropdown.q-select-popup.ant-slide-up-leave,
.ant-select-dropdown.q-select-popup.ant-slide-up-leave-active {
  transform-origin: top center;
  animation-name: q-pop-panel-out !important;
  animation-duration: 0.28s !important;
  animation-timing-function: cubic-bezier(0.4, 0, 0.2, 1) !important;
  animation-fill-mode: both !important;
}

/* purani option-text fade band (fields.css) - ab option khud animate hota hai */
.ant-select-dropdown.q-select-popup .ant-select-item-option-content {
  animation: none !important;
}

/* options: stagger pop-in (45ms each) */
.ant-select-dropdown.q-select-popup:not(.ant-select-dropdown-hidden) .ant-select-item-option {
  transform-origin: top center;
  animation: q-pop-item-in 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both;
}

.ant-select-dropdown.q-select-popup:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(1) { animation-delay: 0s; }
.ant-select-dropdown.q-select-popup:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(2) { animation-delay: 0.045s; }
.ant-select-dropdown.q-select-popup:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(3) { animation-delay: 0.09s; }
.ant-select-dropdown.q-select-popup:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(4) { animation-delay: 0.135s; }
.ant-select-dropdown.q-select-popup:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(5) { animation-delay: 0.18s; }
.ant-select-dropdown.q-select-popup:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(6) { animation-delay: 0.225s; }
.ant-select-dropdown.q-select-popup:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(7) { animation-delay: 0.27s; }
.ant-select-dropdown.q-select-popup:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(n+8) { animation-delay: 0.3s; }

/* close: options reverse (chhote hokar fade out) */
.ant-select-dropdown.q-select-popup.ant-slide-up-leave .ant-select-item-option {
  animation: q-pop-item-out 0.22s ease-in both !important;
  animation-delay: 0s !important;
}

/* arrow <-> cross */
#quotation-form#quotation-form .q-f .ant-select .ant-select-suffix .q-anim-chevron {
  display: block;
  color: #64748b;
}

#quotation-form#quotation-form .q-f .ant-select-open .ant-select-suffix .q-anim-chevron {
  color: #a00000;
}

@media (prefers-reduced-motion: reduce) {
  .ant-select-dropdown.q-select-popup.ant-slide-up-enter,
  .ant-select-dropdown.q-select-popup.ant-slide-up-appear,
  .ant-select-dropdown.q-select-popup.ant-slide-up-enter-active,
  .ant-select-dropdown.q-select-popup.ant-slide-up-appear-active,
  .ant-select-dropdown.q-select-popup.ant-slide-up-leave,
  .ant-select-dropdown.q-select-popup.ant-slide-up-leave-active,
  .ant-select-dropdown.q-select-popup .ant-select-item-option {
    animation: none !important;
  }
}
'@
  Write-F $cssFile ($t.TrimEnd() + ($add -replace "`r?`n", "`r`n"))
  Write-Host "[4] input-floating-label.css: animated dropdown block added" -ForegroundColor Green
}

Write-Host ""
Write-Host "change6 done. Browser hard refresh (Ctrl+Shift+R) karo: /app/quotations/add - koi bhi dropdown kholo (arrow cross ban jayega)." -ForegroundColor Cyan