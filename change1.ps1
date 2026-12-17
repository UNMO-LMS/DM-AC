# change1.ps1 (fixed) - Sales Order: "Make permanent" ke baad Temporary tag "Manual Item" na ban-ne (frontend only)
# Run repo root se:  .\change1.ps1      Undo:  .\change1.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$utf8 = New-Object System.Text.UTF8Encoding($false)

$plan = @(
  @{
    File   = "frontend\src\components\quotations\QuotationSummaryCard.tsx"
    Marker = "change85"
    Edits  = @(
      @{
        Old   = '    if (it.pricingMode === "manual" || (it as any).isManual) {'
        New   = '    /* change85: temporary line SO me permanent hui to "Manual Item" nahi, Catalog dikhao */
    const promotedFromTemp =
      Boolean(it.itemId) &&
      String((it as any).notes ?? (it as any).item_notes ?? "").includes("Promoted from temporary line");
    if (!promotedFromTemp && (it.pricingMode === "manual" || (it as any).isManual)) {'
        Count = 1
      }
    )
  },
  @{
    File   = "frontend\src\components\salesOrders\SalesOrderMaterializeLinePanel.tsx"
    Marker = "permanent catalog item</strong>"
    Edits  = @(
      @{ Old = 'toast.success("Line promoted to a manual item.");'
         New = 'toast.success("Line promoted to a permanent catalog item.");'
         Count = 1 },
      @{ Old = 'promotes this line to a <strong>manual item</strong> with a linked catalog'
         New = 'promotes this line to a <strong>permanent catalog item</strong> with a linked catalog'
         Count = 2 }
    )
  }
)

foreach ($p in $plan) {
  $file = Join-Path $PSScriptRoot $p.File
  $bak  = "$file.change85.bak"
  if (-not (Test-Path $file)) { throw "File nahi mili: $file (script repo root mein rakho)" }
  if ($Undo) {
    if (Test-Path $bak) { Move-Item $bak $file -Force; Write-Host "Undo: $($p.File)" -ForegroundColor Yellow }
    continue
  }
  $text = [IO.File]::ReadAllText($file, $utf8)
  if ($text.Contains($p.Marker)) { Write-Host "Pehle se applied: $($p.File)" -ForegroundColor Yellow; continue }
  $nl = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
  foreach ($e in $p.Edits) {
    $new   = ($e.New -replace "`r`n", "`n") -replace "`n", $nl
    $count = ([regex]::Matches($text, [regex]::Escape($e.Old))).Count
    if ($count -ne $e.Count) { throw "Expected $($e.Count) match, mila $count in $($p.File) : $($e.Old)  (is file mein change nahi hui)" }
    $text = $text.Replace($e.Old, $new)
  }
  Copy-Item $file $bak -Force
  [IO.File]::WriteAllText($file, $text, $utf8)
  Write-Host "Patched: $($p.File)" -ForegroundColor Green
}
if (-not $Undo) { Write-Host "Done. Browser hard refresh (Ctrl+F5) karo." -ForegroundColor Green }