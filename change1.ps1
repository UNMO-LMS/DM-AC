# change92.ps1 - Items table (thumbnail, supply indicator, tags, rows) + active filter chip. Frontend only.
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change92.ps1
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$base = Join-Path (Get-Location).Path 'frontend\src'
$paths = @{ cols = "$base\components\items\itemsV2CatalogColumns.tsx"; layout = "$base\components\items\ItemsCatalogLayoutV2.tsx"; css = "$base\index.css" }
$t = @{}; $crlf = @{}
foreach ($k in $paths.Keys) {
  if (-not (Test-Path -LiteralPath $paths[$k])) { throw "File nahi mili (Code2 folder se chalayein): $($paths[$k])" }
  $raw = [IO.File]::ReadAllText($paths[$k],$utf8); $crlf[$k] = $raw.Contains("`r`n"); $t[$k] = $raw.Replace("`r`n","`n")
}
if ($t.css.Contains('items-fp3:begin')) { Write-Host 'Pehle se patched hai.' -ForegroundColor Yellow; return }
function Edit([string]$k,[string]$pattern,[string]$new) {
  $n = ([regex]::Matches($t[$k],$pattern)).Count
  if ($n -ne 1) { throw "Match nahi hua ($n) in $k : $pattern -- koi file change nahi hui." }
  $t[$k] = [regex]::Replace($t[$k],$pattern,$new.Replace('$','$$').Replace("`r`n","`n"))
}

# Module 1: thumbnail after item name
Edit cols 'w-\[58px\] h-9 rounded bg-white' 'fp-thumb w-[58px] h-9 rounded bg-white'

# Module 2: expected supply indicator
Edit cols 'const icon = delta > 0 \? "[^"]*" : delta < 0 \? "[^"]*" : "= ";' 'const dir = delta > 0 ? "up" : delta < 0 ? "down" : "zero";'
Edit cols '\{icon\}\s*\{Math\.abs\(delta\)\}' '<i className={`fp-sup fp-sup-${dir}`} />{delta}'

# Module 3: remove Status column (status filter stays), coloured tags
Edit cols '\{\s*header: "Status",[\s\S]*?(?=\{\s*header: "Tags",)' ''
Edit cols 'className="inline-flex items-center gap-0\.5 px-2 py-0\.5 rounded-full bg-\[#EFEFEF\][^"]*"' 'className={`fp-tag fp-tag-${String(tag).toLowerCase().replace(/[^a-z]+/g, "-")}`}'
Edit cols '<Tag className="w-2\.5 h-2\.5 shrink-0" />\s*' ''
Edit cols 'import \{ AlertTriangle, Tag \}' 'import { AlertTriangle }'
Edit cols 'import \{ StatusBadge \} from "\.\./ui/StatusBadge";\n' ''

# Module 4: active filter chip above the table
$chip = @'
{mode === "items-v2" && activeFilter !== "all" && (
          <div className="fp-chip-row shrink-0">
            <button type="button" className="fp-chip" onClick={() => setActiveFilter("all")}>{activeFilter} &times;</button>
          </div>
        )}

        <div
          className={`flex flex-1 min-h-0 px-4
'@
Edit layout '<div\s+className=\{`flex flex-1 min-h-0 px-4' $chip.TrimEnd()

# Module 5: CSS
$t.css += @'

/* items-fp3:begin (change92) */
.items-fp .fp-chip-row { padding-top: 0; padding-bottom: 8px; }
.items-fp .fp-chip { background: #24262B; color: #fff; border-radius: 18px; padding: 4px 11px; font-size: 12px; font-weight: 600; text-transform: capitalize; }
.items-fp .fp-split table th, .items-fp table th { font-size: 12px; }
.items-fp table tbody td { height: 58px !important; font-size: 13px; border-bottom: 1px solid #E7E8EA; }
.items-fp table tbody td:first-child > div, .items-fp table tbody td:first-child a > div { justify-content: space-between; }
.items-fp .fp-thumb { order: 2; width: 72px; height: 42px; background: #F3F3F3; border-color: #E7E7E7; border-radius: 5px; }
.items-fp .fp-thumb img { object-fit: contain; object-position: center; }
.items-fp .fp-sup { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; margin-right: 6px; border-radius: 50%; font-style: normal; font-size: 12px; vertical-align: middle; }
.items-fp .fp-sup-down { background: #FDE9E2; } .items-fp .fp-sup-down::before { content: "\2193"; }
.items-fp .fp-sup-up { background: #E3F5EC; } .items-fp .fp-sup-up::before { content: "\2191"; }
.items-fp .fp-sup-zero { background: #EFEFEF; } .items-fp .fp-sup-zero::before { content: "="; }
.items-fp .fp-tag { display: inline-flex; align-items: center; height: 22px; padding: 0 8px; border-radius: 14px; font-size: 11px; font-weight: 600; background: #EFEFEF; color: #474747; }
.items-fp .fp-tag-finished-good, .items-fp .fp-tag-subcomponent { background: #A38BE9; color: #fff; }
.items-fp .fp-tag-build-to-stock { background: #A8A8A8; color: #fff; }
.items-fp .fp-tag-parts-sales { background: #F09673; color: #fff; }
/* selected row: badges keep their own colours, thumbnail stays light */
.items-fp table tbody tr[class*="bg-[#FFF8F8]"] td .fp-type-make { background: #e6f3f6; color: #146f87 !important; }
.items-fp table tbody tr[class*="bg-[#FFF8F8]"] td .fp-type-buy { background: #ebeaf6; color: #292675 !important; }
.items-fp table tbody tr[class*="bg-[#FFF8F8]"] td .fp-type-sell { background: #f5e9f8; color: #7e2f95 !important; }
.items-fp table tbody tr[class*="bg-[#FFF8F8]"] td .fp-sup { background: rgba(255,255,255,.16); }
.items-fp table tbody tr[class*="bg-[#FFF8F8]"] td .fp-thumb span { color: #555 !important; }
/* items-fp3:end */
'@

foreach ($k in $paths.Keys) {
  $out = $t[$k].Replace("`r`n","`n"); if ($crlf[$k]) { $out = $out.Replace("`n","`r`n") }
  [IO.File]::WriteAllText($paths[$k],$out,$utf8)
}
Write-Host 'change92 apply ho gaya.' -ForegroundColor Green