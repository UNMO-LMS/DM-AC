# change14.ps1 - Items panel ka Inventory tab: saaf list (bina icons/rang), aligned View Details button.
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change14.ps1
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$src = Join-Path (Get-Location).Path 'frontend/src'
$pPanel = Join-Path $src 'components/items/ItemDetailPanelV2.tsx'
$pCss   = Join-Path $src 'index.css'
foreach ($p in $pPanel, $pCss) { if (-not (Test-Path -LiteralPath $p)) { throw "File nahi mili: $p (Code2 folder se chalayein)" } }
$t = [IO.File]::ReadAllText($pPanel, $utf8).Replace("`r`n", "`n")
$css = [IO.File]::ReadAllText($pCss, $utf8)
if ($t.Contains('fp-invlist')) { Write-Host 'Pehle se apply hai.' -ForegroundColor Yellow; exit 0 }
function Swap([string]$text, [string]$old, [string]$new) {
    $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
    $i = $text.IndexOf($old, [StringComparison]::Ordinal)
    if ($i -lt 0) { throw "Code match nahi hua, kuch change nahi hua: $old" }
    return $text.Substring(0, $i) + $new + $text.Substring($i + $old.Length)
}

# ---------- Module 1: Inventory tab (sirf Items page) ----------
$t = Swap $t @'
              const inv = inventory ?? getFallbackInventory(item);
              return (
                <>
                  <InventoryCard 
'@ @'
              const inv = inventory ?? getFallbackInventory(item);
              if (mode === "items-v2") {
                const rows: [string, React.ReactNode][] = [
                  ["On Hand", inv.quantityOnHand ?? 0],
                  ["Available", inv.quantityAvailable ?? 0],
                  ["Reserved", inv.quantityReserved ?? 0],
                  ["On Order", inv.quantityIncoming ?? 0],
                  ["Reorder Level", inv.reorderLevel ?? 0],
                  ["Restock", inv.restockLevel ?? 0],
                ];
                return (
                  <dl className="fp-invlist">
                    {rows.map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                );
              }
              return (
                <>
                  <InventoryCard 
'@

# ---------- Module 2: View Details button ko class ----------
$t = Swap $t '<div className={`pt-4 mt-2 ${inv2DetailPoppins}`}>' '<div className={`fp-viewbtn pt-4 mt-2 ${inv2DetailPoppins}`}>'

# ---------- Module 3: CSS ----------
$add = @'

/* items-invtab14:begin */
.items-fp [data-panel="fp-panel"] .fp-invlist { margin: 0; border: 1px solid #E5E7EB; border-radius: 10px; background: #fff; overflow: hidden; }
.items-fp [data-panel="fp-panel"] .fp-invlist > div { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 46px; padding: 0 16px; }
.items-fp [data-panel="fp-panel"] .fp-invlist > div + div { border-top: 1px solid #EEF0F2; }
.items-fp [data-panel="fp-panel"] .fp-invlist > div:hover { background: #F7F9FC; }
.items-fp [data-panel="fp-panel"] .fp-invlist dt { font-size: 13px; font-weight: 500; color: #5F6670; }
.items-fp [data-panel="fp-panel"] .fp-invlist dd { margin: 0; font-size: 15px; font-weight: 600; color: #17191D; font-variant-numeric: tabular-nums; }
.items-fp [data-panel="fp-panel"] .fp-viewbtn a { box-sizing: border-box; height: 40px; border-radius: 8px; background: #292B31; box-shadow: none; font-size: 13px; }
.items-fp [data-panel="fp-panel"] .fp-viewbtn a:hover { background: #17191D; }
/* items-invtab14:end */
'@
[IO.File]::WriteAllText($pPanel, $t, $utf8)
[IO.File]::WriteAllText($pCss, $css.TrimEnd() + "`n" + $add.Replace("`r`n", "`n") + "`n", $utf8)
Write-Host 'change14 apply ho gaya. Ctrl+Shift+R karein.' -ForegroundColor Green