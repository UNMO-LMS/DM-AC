# change1.ps1 - Purchase Planning UI (sirf frontend)
# 1) Selected row mein SO badge ka text  2) Right panel border + shadow
# 3) Panel cards prominent               4) Long dashes remove
# Run (Code2 folder se): powershell -ExecutionPolicy Bypass -File .\change1.ps1
$ErrorActionPreference = 'Stop'

$root = if (Test-Path (Join-Path $PSScriptRoot 'frontend/src')) { $PSScriptRoot } else { (Get-Location).Path }
$src = Join-Path $root 'frontend/src'
if (-not (Test-Path $src)) { throw "frontend/src nahi mila. Script ko Code2 folder mein rakh kar chalayein." }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$dash = [string][char]0x2014
$pending = [ordered]@{}

function Read-Src([string]$rel) {
  $path = Join-Path $src $rel
  if (-not (Test-Path $path)) { throw "File nahi mili: $rel" }
  if ($pending.Contains($path)) { return $pending[$path] }
  return [IO.File]::ReadAllText($path, $utf8)
}
function Set-Src([string]$rel, [string]$text) { $pending[(Join-Path $src $rel)] = $text }

# Replace sirf tab jab pehle apply na hua ho
function Edit-Src([string]$rel, [string]$old, [string]$new) {
  $text = Read-Src $rel
  if ($text.Contains($new)) { return }
  if (-not $text.Contains($old)) { throw "Code match nahi hua in $rel : $old" }
  Set-Src $rel $text.Replace($old, $new)
}

# ---- Module 1: Sales Order badge ----
$badge = 'components/purchase-planning/SalesOrderCountBadge.tsx'
Edit-Src $badge 'className="text-[11px] font-semibold text-[#A33A3A]' 'className="pp-so text-[11px] font-semibold text-[#A33A3A]'
Edit-Src $badge 'className="absolute z-20 left-0' 'className="pp-so-pop absolute z-20 left-0'

# ---- Module 2 + 3: panel border, shadow, cards (CSS) ----
$cssRel = 'components/purchase-planning/planningTable.css'
$css = Read-Src $cssRel
if (-not $css.Contains('pp-ui-v1')) {
  $css += @'

/* pp-ui-v1:begin */
/* Selected (red) row: SO badge safed background, red text */
.items-fp.pp-fp .fp-list tbody tr[class*="bg-[#FFF8F8]"] td button.pp-so { background: #fff !important; color: #a00000 !important; }
.items-fp.pp-fp .fp-list tbody tr td div.pp-so-pop,
.items-fp.pp-fp .fp-list tbody tr td div.pp-so-pop * { color: #252833 !important; }

/* Table aur panel alag boxes, panel par saaf border + halka shadow */
.items-fp.pp-fp .fp-split.pp-split { gap: 12px; border: 0; background: transparent; box-shadow: none; }
.items-fp.pp-fp .fp-split.pp-split > .fp-list { background: #fff; border: 1px solid #E1E4E9; }
.items-fp.pp-fp .fp-split > .pp-panel {
  border: 1px solid #C5CAD3;
  border-radius: 12px;
  box-shadow: 0 2px 6px rgba(16, 24, 40, .08), 0 10px 28px rgba(16, 24, 40, .14);
}
@media (max-width: 1279px) {
  .items-fp.pp-fp .fp-split > .pp-panel { border-radius: 12px 0 0 12px; box-shadow: -10px 0 30px rgba(16, 24, 40, .22); }
}

/* On hand / Incoming / Reserved / Type cards */
.items-fp.pp-fp .pp-panel .pp-tile {
  background: #fff;
  border: 1px solid #D5D9E0;
  border-left: 3px solid #A00000;
  border-radius: 12px;
  padding: 12px 14px;
  box-shadow: 0 1px 2px rgba(16, 24, 40, .08), 0 4px 12px rgba(16, 24, 40, .08);
}
.items-fp.pp-fp .pp-panel .pp-tile > p:first-child { color: #4B5563; }
.items-fp.pp-fp .pp-panel .pp-tile > p + p { font-size: 20px; line-height: 26px; font-weight: 700; color: #111827; }
/* pp-ui-v1:end */
'@.Replace("`r`n", "`n")
  Set-Src $cssRel $css
}

$panel = 'components/purchase-planning/PlanningDetailPanel.tsx'
$p = Read-Src $panel
Set-Src $panel $p.Replace('<div className="bg-gray-50 rounded-xl p-3">', '<div className="pp-tile">')

# ---- Module 4: long dashes ----
$p = Read-Src $panel
$p = $p.Replace("return `"$dash`";", 'return "-";')
$p = $p.Replace("Batch opportunity $dash same", 'Batch opportunity: same')
$p = $p.Replace("one or more jobs $dash verify", 'one or more jobs, verify')
# Backend se aane wale text ke dashes sirf display par badalte hain
$p = $p.Replace('>{line.agentInsight}<', '>{line.agentInsight.replace(/\s*\u2014\s*/g, "; ")}<')
Set-Src $panel $p

$page = 'pages/purchasePlanning/PurchasePlanning.tsx'
Edit-Src $page 'summary={agentSummary}' 'summary={agentSummary.replace(/\s*\u2014\s*/g, "; ")}'

$draft = 'lib/planningPurchaseOrderDraft.ts'
$d = Read-Src $draft
$d = $d.Replace("`${line.itemName} $dash batch covering", '${line.itemName}, batch covering')
$d = $d.Replace("Purchase planning $dash ", 'Purchase planning: ')
Set-Src $draft $d

$tour = 'lib/tutorials/purchasePlanning.tutorial.ts'
$t = Read-Src $tour
Set-Src $tour $t.Replace(" $dash ", '; ')

# Saare matches pass hone ke baad hi files likhi jati hain
foreach ($path in $pending.Keys) {
  [IO.File]::WriteAllText($path, $pending[$path], $utf8)
  Write-Host "Updated: $path" -ForegroundColor Green
}
Write-Host "Done. Browser mein Ctrl+F5 karein." -ForegroundColor Cyan