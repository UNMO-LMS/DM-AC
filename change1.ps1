# change6.ps1
# Quotation form ke card headers (Details, Billing Info, Deliverables Timeline, File Attachments ...)
# ko halka theme-color (#A00000 red tint) background dena
#
# Step 1/1  components/quotations/design/layout.css : card header tint + header ke corners card ke saath round
#
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change6.ps1
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
$css  = Join-Path $root "frontend/src/components/quotations/design/layout.css"

if (-not (Test-Path $css)) { throw "Code2 folder se chalao (design/layout.css nahi mili)." }

$bk = Join-Path $root ("_backup/change6-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
New-Item -ItemType Directory -Force -Path $bk | Out-Null
function Backup($path) {
  if (Test-Path $path) {
    $rel  = $path.Substring($root.Length).TrimStart('\','/')
    $dest = Join-Path $bk $rel
    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    Copy-Item $path $dest
  }
}
function ReadText($path) { return ([IO.File]::ReadAllText($path)).Replace("`r`n", "`n") }
function Save($path, $text) {
  Backup $path
  [IO.File]::WriteAllText($path, $text.Replace("`r`n", "`n"), $utf8)
}

Write-Host "Step 1/1: design/layout.css (card header theme tint)" -ForegroundColor Cyan
$t = ReadText $css
if ($t.Contains("card-header-tint")) {
  Write-Host "   (already applied - skip)" -ForegroundColor DarkGray
} else {
  $block = @'

/* card-header-tint: card headers ko halka theme (red) color */
#quotation-form#quotation-form .q-quotation-card__header {
  background: linear-gradient(90deg, rgba(160, 0, 0, 0.09) 0%, rgba(160, 0, 0, 0.03) 100%);
  border-bottom: 1px solid rgba(160, 0, 0, 0.12);
  border-radius: calc(var(--q-radius) - 1px) calc(var(--q-radius) - 1px) 0 0;
}

/* card collapse ho to header ke neeche ke corners bhi round */
#quotation-form#quotation-form .q-quotation-card__header:has(+ .q-quotation-card__body-wrap--collapsed) {
  border-bottom-color: transparent;
  border-radius: calc(var(--q-radius) - 1px);
}

#quotation-form#quotation-form .q-quotation-card__collapse {
  color: #A00000;
}
'@
  $t = $t.TrimEnd("`n") + "`n" + $block + "`n"
  Save $css $t
  Write-Host "   OK" -ForegroundColor Green
}

Write-Host ""
Write-Host "Done. Browser refresh karo: /app/quotations/add (Details, Billing Info wagera ke headers ab halke red tint me)." -ForegroundColor Green
Write-Host "Tint kam/zyada karne ke liye layout.css me rgba(160, 0, 0, 0.09) ki value badlo." -ForegroundColor Gray
Write-Host "Backup: $bk" -ForegroundColor Gray