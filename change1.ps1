# change40.ps1  -  Add adjustment menu: "+ Add" ka animated plus, hover effect theek, "Added" ka naya color
#
#  1) "+ Add" button ka "+" ab animated Plus icon ha:
#       hover / focus par 90deg ghoomta + thora bara hota ha, click par thora dab jata ha.
#  2) Hover effect theek:
#       - pehle row hover ka gray aur "+ Add" ka gray ek jaisa tha, isliye hover par button gayab sa ho jata tha.
#         Ab row hover par button safed (white + border) ho jata ha, aur button par mouse jaye to brand red border/text.
#       - row ka background ab smoothly badalta ha.
#  3) "Added" pill ka green color hata kar light blue kar diya (sky) + chhota Check icon jo draw hota ha,
#       pill khulte hi halka sa pop hota ha.  Color badalna ho to design.css ma .q-adj-added ke 3 variables
#       (--added-bg / --added-fg / --added-bd) badlo.
#
#  Sirf frontend UI: QuotationSummaryCard.tsx + design.css (change40 block).
#  Pehle change35 aur change37 chalna zaroori ha.  Safe to run twice.  Backup nahi banta.
#  Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change40.ps1
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-F($p) { if (-not (Test-Path $p)) { throw "Code2 folder se chalao (file nahi mili: $p)" }; [IO.File]::ReadAllText($p) }
function Write-F($p, $t) { [IO.File]::WriteAllText($p, (($t.TrimEnd()) -replace "`r?`n", "`r`n") + "`r`n", $utf8) }
function LF($s) { return ($s -replace "`r`n", "`n") }
function Replace-Once([string]$text, [string]$old, [string]$new, [string]$what) {
  $old = LF $old; $new = LF $new
  $i = $text.IndexOf($old)
  if ($i -lt 0) { throw "Anchor nahi mila ($what). File badal chuki ha - mujhe QuotationSummaryCard.tsx bhej do." }
  if ($text.IndexOf($old, $i + $old.Length) -ge 0) { throw "Anchor ek se zyada baar mila ($what)." }
  return $text.Substring(0, $i) + $new + $text.Substring($i + $old.Length)
}
function Replace-Exactly([string]$text, [string]$old, [string]$new, [int]$count, [string]$what) {
  $old = LF $old; $new = LF $new
  $n = ([regex]::Matches($text, [regex]::Escape($old))).Count
  if ($n -ne $count) { throw "Anchor $n baar mila, $count chahiye ($what). File badal chuki ha - mujhe QuotationSummaryCard.tsx bhej do." }
  return $text.Replace($old, $new)
}

$cardF = Join-Path $root "frontend/src/components/quotations/QuotationSummaryCard.tsx"
$cssF  = Join-Path $root "frontend/src/components/quotations/design/design.css"

$card = LF (Read-F $cardF)
$css  = LF (Read-F $cssF)

if ($css -notmatch "change35") { throw "Pehle change35.ps1 chalao (design.css ma change35 block nahi mila)." }
if ($card -notmatch "MenuIcons") { throw "Pehle change37.ps1 chalao (QuotationSummaryCard ma MenuIcons nahi mila)." }
if (($card -match "q-adj-added") -and ($css -match "change40")) {
  Write-Host "change40 pehle se applied ha - skip" -ForegroundColor Yellow
  exit 0
}

# ---------------------------------------------------------------- 1) QuotationSummaryCard.tsx
if ($card -notmatch "q-adj-added") {
  # lucide: Check icon
  $card = Replace-Once $card 'AlertTriangle } from "lucide-react";' 'AlertTriangle, Check } from "lucide-react";' "lucide import"

  # "Added" pill (3 rows)
  $oldAdded = @'
                      <span className="text-[10px] font-semibold text-[#15803D] bg-[#DCFCE7] px-2 py-0.5 rounded-full">
                        Added
                      </span>
'@
  $newAdded = @'
                      <span className="q-adj-added">
                        <Check aria-hidden strokeWidth={3} />
                        Added
                      </span>
'@
  $card = Replace-Exactly $card $oldAdded $newAdded 3 "Added pill"

  # "+ Add" button (3 rows)
  $oldBtn = @'
                        className="text-[11px] font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                      >
                        + Add
                      </button>
'@
  $newBtn = @'
                        className="q-adj-add-btn"
                      >
                        <Plus className="q-adj-add-plus" aria-hidden strokeWidth={2.5} />
                        <span>Add</span>
                      </button>
'@
  $card = Replace-Exactly $card $oldBtn $newBtn 3 "+ Add button"

  Write-F $cardF $card
  Write-Host "QuotationSummaryCard.tsx update hua" -ForegroundColor Green
}

# ---------------------------------------------------------------- 2) design.css (change40 block)
if ($css -notmatch "change40") {
  $block = @'

/* ===== change40: Add adjustment menu - animated "+ Add", hover theek, "Added" ka naya color ===== */

/* "+ Add" button: row hover ke gray se alag dikhe */
.q-anchored-menu.q-sum-menu .q-adj-add-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
  background: #f1f5f9;
  color: #334155;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 180ms ease, border-color 180ms ease, color 180ms ease,
    box-shadow 180ms ease, transform 180ms ease;
}

.q-anchored-menu.q-sum-menu .q-adj-add-plus {
  width: 12px;
  height: 12px;
  flex-shrink: 0;
  transition: transform 420ms cubic-bezier(0.34, 1.56, 0.64, 1);
}

/* row par mouse: button safed ho jata ha (gray row ma gayab nahi hota) */
.q-anchored-menu.q-sum-menu .divide-y > div:is(:hover, :focus-within) .q-adj-add-btn {
  background: #ffffff;
  border-color: #cbd5e1;
}

/* button par mouse / keyboard focus: brand red + plus ghoomta ha */
.q-anchored-menu.q-sum-menu .q-adj-add-btn:is(:hover, :focus-visible) {
  background: #ffffff;
  border-color: #a00000;
  color: #a00000;
  box-shadow: 0 1px 6px rgba(160, 0, 0, 0.16);
}

.q-anchored-menu.q-sum-menu .q-adj-add-btn:is(:hover, :focus-visible) .q-adj-add-plus {
  transform: rotate(90deg) scale(1.2);
}

.q-anchored-menu.q-sum-menu .q-adj-add-btn:active {
  transform: scale(0.95);
}

.q-anchored-menu.q-sum-menu .q-adj-add-btn:active .q-adj-add-plus {
  transform: rotate(180deg) scale(1.2);
}

.q-anchored-menu.q-sum-menu .q-adj-add-btn:focus-visible {
  outline: 2px solid rgba(160, 0, 0, 0.35);
  outline-offset: 2px;
}

/* row hover smooth */
.q-anchored-menu.q-sum-menu .divide-y > div {
  transition: background-color 160ms ease;
}

/* "Added" pill: green ki jagah light blue. Color badalna ho to sirf ye 3 variables */
.q-anchored-menu.q-sum-menu .q-adj-added {
  --added-bg: #e0f2fe;
  --added-fg: #0369a1;
  --added-bd: #bae6fd;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 11px 3px 8px;
  border-radius: 9999px;
  border: 1px solid var(--added-bd);
  background: var(--added-bg);
  color: var(--added-fg);
  font-weight: 600;
  animation: q-adj-added-pop 450ms cubic-bezier(0.34, 1.56, 0.64, 1) both;
}

.q-anchored-menu.q-sum-menu .q-adj-added svg {
  width: 12px;
  height: 12px;
  flex-shrink: 0;
  stroke-dasharray: 24;
  animation: q-adj-check-draw 400ms ease-out 200ms both;
}

@keyframes q-adj-added-pop {
  from { opacity: 0; transform: scale(0.7); }
  to   { opacity: 1; transform: scale(1); }
}

@keyframes q-adj-check-draw {
  from { stroke-dashoffset: 24; }
  to   { stroke-dashoffset: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .q-anchored-menu.q-sum-menu .q-adj-add-btn,
  .q-anchored-menu.q-sum-menu .q-adj-add-plus,
  .q-anchored-menu.q-sum-menu .divide-y > div {
    transition: none;
  }
  .q-anchored-menu.q-sum-menu .q-adj-added,
  .q-anchored-menu.q-sum-menu .q-adj-added svg {
    animation: none;
  }
}
'@
  $cssNew = $css.TrimEnd() + "`n" + (LF $block)
  Write-F $cssF $cssNew
  Write-Host "design.css ma change40 block add hua" -ForegroundColor Green
}

Write-Host "`nchange40 done. Browser refresh karo -> Add adjustment kholo -> row / '+ Add' par mouse le jao, phir kuch add karke menu dobara kholo ('Added' blue pill)." -ForegroundColor Cyan