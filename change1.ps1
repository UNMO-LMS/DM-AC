# change2.ps1  -  Add Catalogue Item card ko "Details" card jaisa banana (SIRF FRONTEND, backend nahi chhoota)
#
#  Module wise steps:
#   STEP 1  CreateManualItemCard.tsx  -> sirf naye class names + 1 icon import (purani classes wese hi rehti hain)
#             - header  : q-cat-header (+ icon q-cat-icon)   - close button : q-cat-close
#             - body    : q-cat-body                          - sab 2-column grids : q-cat-grid
#             - button  : q-cat-submit
#   STEP 2  design/catalog-card.css   -> change2 CSS (end ma add hota ha), sab #quotation-form ke andar scoped:
#             - Header     : Details jaisa halka red gradient + red icon + dark title (dark-red solid bar khatam)
#             - Card bg    : white
#             - Fields     : label box ke andar upar-left (11px), value neeche (14px / 500), height Details ke barabar,
#                            border 1px #cbd5e1, radius 6px, focus par red border + soft ring, read-only = soft grey
#             - Checkbox   : Free Issue Material field jitna hi height
#             - Button     : height 44px, 14px font
#
#  Sizes Details wale variables se aate hain (--c28-field-h / --c28-label / --c28-value / --c28-row-gap),
#  yani Details ka size badlo to ye card bhi saath badlega.
#  Sales Order form par koi asar nahi (CSS sirf #quotation-form ma hai, JSX ma sirf extra classes judti hain).
#  Safe to run twice.
#
#  Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change2.ps1
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-F($p) { if (-not (Test-Path $p)) { throw "Code2 folder se chalao (file nahi mili: $p)" }; [IO.File]::ReadAllText($p) }
function Write-F($p, $t) { [IO.File]::WriteAllText($p, (($t.TrimEnd()) -replace "`r?`n", "`r`n") + "`r`n", $utf8) }
function LF($s) { return ($s -replace "`r`n", "`n") }
function Replace-Once([string]$text, [string]$old, [string]$new, [string]$what) {
  $old = LF $old; $new = LF $new
  $i = $text.IndexOf($old)
  if ($i -lt 0) { throw "Anchor nahi mila ($what). File badal chuki ha - mujhe wo file bhej do." }
  if ($text.IndexOf($old, $i + $old.Length) -ge 0) { throw "Anchor ek se zyada baar mila ($what)." }
  return $text.Substring(0, $i) + $new + $text.Substring($i + $old.Length)
}

$quotDir = Join-Path $root "frontend/src/components/quotations"
$cardF   = Join-Path $quotDir "CreateManualItemCard.tsx"
$cssF    = Join-Path $quotDir "design/catalog-card.css"
if (-not (Test-Path $cssF)) { throw "catalog-card.css nahi mili - pehle change1.ps1 chalao." }

# ================================================================ STEP 1: CreateManualItemCard.tsx
Write-Host "STEP 1  CreateManualItemCard.tsx" -ForegroundColor Cyan
$card = LF (Read-F $cardF)

if ($card -notmatch "q-cat-header") {

  # 1a) icon import
  $card = Replace-Once $card 'import { X, Loader2, Search, Calendar, AlertTriangle, CheckCircle2 } from "lucide-react";' @'
import { X, Loader2, Search, Calendar, AlertTriangle, CheckCircle2, Package } from "lucide-react";
'@ "lucide import"

  # 1b) header bar
  $card = Replace-Once $card '<div className="bg-[#8B0000] px-4 sm:px-5 py-3 sm:py-3.5' '<div className="q-cat-header bg-[#8B0000] px-4 sm:px-5 py-3 sm:py-3.5' "header class"

  $card = Replace-Once $card '<h2 className="text-sm font-bold tracking-tight truncate">{headerTitle}</h2>' @'
<span className="q-cat-icon q-anim-icon" aria-hidden>
            <Package size={16} strokeWidth={2} />
          </span>
          <h2 className="q-card-title text-sm font-bold tracking-tight truncate">{headerTitle}</h2>
'@ "header title + icon"

  # 1c) close button
  $card = Replace-Once $card 'className="p-1 rounded hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"' 'className="q-cat-close p-1 rounded hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"' "close button"

  # 1d) body
  $card = Replace-Once $card '<div className="p-3.5 sm:p-5 flex flex-col gap-[9px]">' '<div className="q-cat-body p-3.5 sm:p-5 flex flex-col gap-[9px]">' "card body"

  # 1e) sab 2-column grids (Unit Price/Markup, Qty/Lead Time, Origin/UOM, Free issue/ETA ...)
  $gridOld = 'grid grid-cols-1 sm:grid-cols-2 gap-[9px]'
  $gridNew = 'q-cat-grid grid grid-cols-1 sm:grid-cols-2 gap-[9px]'
  $cnt = ([regex]::Matches($card, [regex]::Escape($gridOld))).Count
  if ($cnt -lt 1) { throw "Grid anchor nahi mila (CreateManualItemCard.tsx)." }
  $card = $card.Replace($gridOld, $gridNew)
  Write-Host "  grids updated: $cnt" -ForegroundColor DarkGray

  # 1f) submit button
  $card = Replace-Once $card 'w-full py-2.5 text-xs font-semibold text-white rounded-lg' 'q-cat-submit w-full py-2.5 text-xs font-semibold text-white rounded-lg' "submit button"

  Write-F $cardF $card
  Write-Host "  CreateManualItemCard.tsx updated" -ForegroundColor Green
} else { Write-Host "  CreateManualItemCard.tsx pehle se updated - skip" -ForegroundColor Yellow }

# ================================================================ STEP 2: catalog-card.css
Write-Host "STEP 2  design/catalog-card.css" -ForegroundColor Cyan
$css = LF (Read-F $cssF)

if ($css -notmatch "change2:") {
  # 4 x #id = purane rules (layout.css, design.css, index.css) ko order ke baghair override karta ha
  $S = '#quotation-form#quotation-form#quotation-form#quotation-form .q-catalog-item-card'
  $F = $S + ' .q-field-box:not(.q-field-box--multiline):not(.q-field-box--row):not(.q-field-box--checkbox)'

  $add = @'

/* ===== change2: Add Catalogue Item card = Details card jaisa (header, background, field typography / size) =====
   Sab sizes Details ke variables se: --c28-field-h, --c28-label, --c28-value, --c28-row-gap */

/* icon sirf Quotation form ma dikhta ha */
.q-cat-icon { display: none; }

/* ---- card + header ---- */
@@S@@ {
  background: #ffffff;
}

@@S@@ .q-cat-header {
  background: linear-gradient(90deg, rgba(160, 0, 0, 0.09) 0%, rgba(160, 0, 0, 0.03) 100%) !important;
  border-bottom: 1px solid rgba(160, 0, 0, 0.12);
  border-radius: calc(var(--q-radius, 10px) - 1px) calc(var(--q-radius, 10px) - 1px) 0 0;
  color: #0f172a !important;
  padding: 10px 14px !important;
}

@@S@@ .q-cat-header h2 {
  color: #0f172a;
  font-size: var(--c28-card-title, 13px);
  line-height: 18px;
  font-weight: 700;
  letter-spacing: 0;
}

@@S@@ .q-cat-header .q-cat-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  margin-right: 2px;
  color: var(--q-primary, #a00000);
}

@@S@@ .q-cat-header .q-cat-close {
  color: var(--q-primary, #a00000);
}

@@S@@ .q-cat-header .q-cat-close:hover {
  background: rgba(160, 0, 0, 0.08);
}

/* ---- body + grids (Details jaisa gap) ---- */
@@S@@ .q-cat-body {
  background: #ffffff;
  padding: 16px !important;
  gap: var(--c28-row-gap, 14px) !important;
}

@@S@@ .q-cat-grid {
  gap: var(--c28-row-gap, 14px) 12px !important;
}

/* ---- fields: label andar upar-left, value neeche ---- */
@@F@@ {
  height: var(--c28-field-h, 50px);
  min-height: var(--c28-field-h, 50px);
  justify-content: flex-end;
  padding: 0 14px 6px 14px;
  border: 1px solid var(--q-border, #cbd5e1);
  border-radius: 6px;
  background: #ffffff;
  box-shadow: none;
}

@@F@@ .q-field-label {
  position: absolute;
  z-index: 2;
  top: 8px !important;
  left: 14px;
  right: 36px;
  transform: none !important;
  margin: 0;
  padding: 0;
  border-radius: 0;
  background: transparent !important;
  font-size: var(--c28-label, 11px) !important;
  line-height: 13px !important;
  font-weight: 500 !important;
  color: #64748b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
}

@@F@@ .q-field-input {
  font-size: var(--c28-value, 14px);
  line-height: 22px;
  font-weight: 500;
  color: #0f172a;
}

@@F@@:hover:not(.q-field-box--readonly):not(:focus-within) {
  border-color: #94a3b8;
}

@@F@@:focus-within,
@@F@@.q-field-box--open {
  border-color: #a00000;
  box-shadow: 0 0 0 3px rgba(160, 0, 0, 0.12);
}

@@F@@:focus-within .q-field-label,
@@F@@.q-field-box--open .q-field-label {
  color: #a00000;
}

/* read-only (Unit Price calculated, Origin, UOM, Item Type, Material ETA) */
@@F@@.q-field-box--readonly {
  background: #f1f5f9;
  border-color: #cbd5e1;
}

@@F@@.q-field-box--readonly:focus-within {
  border-color: #cbd5e1;
  box-shadow: none;
}

@@F@@.q-field-box--readonly .q-field-input {
  color: #334155;
}

/* Item Name search icon: value ke saath vertically center */
@@S@@ .q-field-box .q-field-search {
  top: 50%;
  transform: translateY(-50%);
}

/* ---- Free Issue Material: baqi fields jitna height ---- */
@@S@@ .q-field-box--checkbox {
  height: var(--c28-field-h, 50px);
  min-height: var(--c28-field-h, 50px);
  justify-content: center;
  padding: 0 14px;
  border: 1px solid var(--q-border, #cbd5e1);
  border-radius: 6px;
  background: #ffffff;
}

@@S@@ .q-field-box--checkbox .q-field-label {
  position: static !important;
  transform: none !important;
  padding: 0;
  background: transparent !important;
  font-size: var(--c28-value, 14px) !important;
  line-height: 20px !important;
  font-weight: 500 !important;
  color: #334155;
}

@@S@@ .q-free-issue-checkbox {
  width: 16px;
  height: 16px;
  accent-color: #a00000;
}

/* multi-line (manual item description) */
@@S@@ .q-field-box--multiline {
  border: 1px solid var(--q-border, #cbd5e1);
  border-radius: 6px;
  background: #ffffff;
}

/* ---- Add / Update button ---- */
@@S@@ .q-cat-submit {
  height: var(--q-btn-h, 44px);
  padding-block: 0 !important;
  font-size: 14px !important;
  border-radius: 6px;
}
'@
  $add = $add.Replace('@@F@@', $F).Replace('@@S@@', $S)
  Write-F $cssF ($css + "`n" + (LF $add))
  Write-Host "  catalog-card.css updated" -ForegroundColor Green
} else { Write-Host "  catalog-card.css pehle se updated - skip" -ForegroundColor Yellow }

Write-Host ""
Write-Host "change2 done." -ForegroundColor Cyan
Write-Host "  'npm run dev' chalao (chal raha ho to bas browser Ctrl+F5) -> Add Item > Add catalogue Item kholo." -ForegroundColor Cyan
Write-Host "  Size tune karna ho to Details ke variables (design.css: --c28-field-h / --c28-label / --c28-value) badlo." -ForegroundColor DarkGray