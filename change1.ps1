# change1.ps1 - Items page: theme (laal) hover, selected row, buttons, attachment icon aur card amounts. Sirf frontend.
# Chalayein (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change1.ps1
# Wapas lene ke liye:           powershell -ExecutionPolicy Bypass -File .\change1.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$pCss = Join-Path (Get-Location).Path 'frontend/src/index.css'
if (-not (Test-Path -LiteralPath $pCss)) { throw "File nahi mili: $pCss (Code2 folder se chalayein)" }
$css = [IO.File]::ReadAllText($pCss, $utf8)
if (-not $css.Contains('/* items-table:begin */')) { throw 'index.css mein Items page ki styles nahi milin. Pehle latest code pull karein.' }

# ---------- Summary cards (TSX): sirf amount add karna ----------
$pCards  = Join-Path (Get-Location).Path 'frontend/src/components/items/ItemsSummaryCards.tsx'
$pLayout = Join-Path (Get-Location).Path 'frontend/src/components/items/ItemsCatalogLayoutV2.tsx'
$out = @{}
foreach ($p in $pCards, $pLayout) {
    if (-not (Test-Path -LiteralPath $p)) { throw "File nahi mili: $p" }
    $out[$p] = [IO.File]::ReadAllText($p, $utf8)
}
function Edit([string]$path, [string]$old, [string]$new) {
    $text = $out[$path]
    $eol = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
    $old = $old.Replace("`r`n", "`n").Replace("`n", $eol)
    $new = $new.Replace("`r`n", "`n").Replace("`n", $eol)
    if ($Undo) { if ($text.Contains($new)) { $out[$path] = $text.Replace($new, $old) }; return }
    if ($text.Contains($new)) { return }
    if (-not $text.Contains($old)) { throw "Code match nahi hua, kuch change nahi hua: $old" }
    $out[$path] = $text.Replace($old, $new)
}

Edit $pCards 'import type { ItemsSummary } from "../../types/item.types";' @'
import type { ItemsSummary } from "../../types/item.types";
import { formatMoney } from "../../lib/quotationMath";
'@
Edit $pCards @'
  useInventoryIcons?: boolean;
}
'@ @'
  useInventoryIcons?: boolean;
  showAmounts?: boolean;
}
'@
Edit $pCards @'
  useInventoryIcons = false,
}) => (
'@ @'
  useInventoryIcons = false,
  showAmounts = false,
}) => (
'@
Edit $pCards @'
{count}</div>
          </div>

'@ @'
{count}</div>
          </div>
          {showAmounts && "value" in data && (
            <div className="fp-card-amount">{formatMoney(Number(data.value) || 0)}</div>
          )}

'@
Edit $pLayout 'useInventoryIcons={isCatalogV2List}' @'
useInventoryIcons={isCatalogV2List}
            showAmounts={mode === "items-v2"}
'@

# Purana block (agar ho) hata do, taake dobara chalane par duplicate na bane
$pattern = '(?s)(\r?\n)*/\* items-theme15:begin \*/.*?/\* items-theme15:end \*/(\r?\n)?'
$had = [regex]::IsMatch($css, $pattern)
$css = [regex]::Replace($css, $pattern, "`n")

foreach ($p in $pCards, $pLayout) { [IO.File]::WriteAllText($p, $out[$p], $utf8) }

if ($Undo) {
    if (-not $had) { Write-Host 'Change apply hi nahi tha.' -ForegroundColor Yellow; exit 0 }
    [IO.File]::WriteAllText($pCss, $css, $utf8)
    Write-Host 'Change1 wapas le liya gaya.' -ForegroundColor Green
    exit 0
}

$add = @'

/* items-theme15:begin */

/* Module 1: Row hover (main table aur panel table) */
.items-fp .fp-list tbody tr:not([class*="bg-[#FFF8F8]"]):hover,
.items-fp [data-panel="fp-panel"] tbody tr:hover { background: #fff1f2 !important; }
.items-fp .fp-list tbody tr:not([class*="bg-[#FFF8F8]"]):hover > td:first-child,
.items-fp [data-panel="fp-panel"] tbody tr:hover > td:first-child { box-shadow: inset 3px 0 0 #a00000; }
.items-fp .fp-list tbody tr:not([class*="bg-[#FFF8F8]"]):hover > td:first-child .font-semibold { color: #a00000 !important; }
.items-fp .fp-list tbody tr:not([class*="bg-[#FFF8F8]"]):active { background: #ffe4e6 !important; }

/* Module 2: Selected row (kaale ki jagah laal) */
.items-fp .fp-list tbody tr[class*="bg-[#FFF8F8]"] { background: #a00000 !important; }
.items-fp .fp-list tbody tr[class*="bg-[#FFF8F8]"]:hover { background: #8f0000 !important; }
.items-fp .fp-list tbody tr[class*="bg-[#FFF8F8]"] > td { border-bottom-color: #a00000; }
.items-fp .fp-list tbody tr[class*="bg-[#FFF8F8]"] td:first-child [class*="text-[11px]"] { color: #ffd9dc !important; }
.items-fp .fp-list tbody tr[class*="bg-[#FFF8F8]"] td:last-child svg { color: #fff !important; }
.items-fp .fp-list tbody tr[class*="bg-[#FFF8F8]"] td span.fp-type { background: #fff; }

/* Module 3: Black buttons -> theme */
a[data-items="add"] { background: #a00000 !important; }
a[data-items="add"]:hover { background: #8a0000 !important; box-shadow: 0 4px 12px rgba(160,0,0,.28) !important; }
.items-fp [data-panel="fp-panel"] .fp-viewbtn a { background: #a00000; }
.items-fp [data-panel="fp-panel"] .fp-viewbtn a:hover { background: #8a0000; box-shadow: 0 4px 12px rgba(160,0,0,.28); }

/* Module 4: Toolbar, menu aur sorting hover */
.items-refresh:hover { background: #fff1f2; border-color: #a00000; color: #a00000; }
.items-fp .order-2 button:hover { background: #fff1f2 !important; border-color: #a00000 !important; color: #a00000 !important; }
.items-fp .fp-list td:last-child button:hover { background: #ffe4e6; }
.items-fp .fp-list tbody tr[class*="bg-[#FFF8F8]"] td:last-child button:hover { background: rgba(255,255,255,.18); }
.items-fp .fp-list table thead th .th-sort:hover,
.items-fp [data-panel="fp-panel"] thead th .th-sort:hover { color: #a00000; }

/* Module 5: Right panel */
.items-fp [data-panel="fp-panel"] .fp-invlist > div:hover { background: #fff1f2; box-shadow: inset 3px 0 0 #a00000; }
.items-fp [data-panel="fp-panel"] [role="tab"]:hover { color: #a00000 !important; }
.items-fp [data-panel="fp-panel"] [role="tab"][aria-selected="true"] { border-bottom-color: #a00000; }
.items-fp :is(input, button):focus-visible { outline-color: #a00000; }
/* Module 6: Images column ki heading mein attachment (paperclip) icon */
.items-fp .fp-list table thead th:first-child::after { content: ""; float: right; width: 64px; height: 16px; margin-top: 2px; background: #5F6670; -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m21.4 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48'/%3E%3C/svg%3E") center / 16px 16px no-repeat; }
/* Module 7: Make/Buy/Sell card mein amount (card design wahi) */
.items-fp .fp-card-amount { align-self: flex-end; flex-shrink: 0; font-size: 13px; font-weight: 400; line-height: 18px; color: #242424; white-space: nowrap; font-variant-numeric: tabular-nums; }
/* items-theme15:end */
'@

$nl = if ($css.Contains("`r`n")) { "`r`n" } else { "`n" }
$add = $add.Replace("`r`n", "`n").Replace("`n", $nl)
[IO.File]::WriteAllText($pCss, $css.TrimEnd() + $nl + $add + $nl, $utf8)
Write-Host 'Change1 apply ho gaya (frontend).' -ForegroundColor Green