# =====================================================================
# change13.ps1  -  Tab switch par page blink band (FRONTEND ONLY)
#
# Wajah: jab aap dusre tab se wapas aate hain to kuch components window
# "focus" / "visibilitychange" par data dobara load karte hain aur har
# baar loading=true kar dete hain => skeleton / "Loading..." / banner
# ek dam gayab-hota-aata hai (blink).
#
# Fix: tab wapas aane par refresh CHUP-CHAP (silent) hota hai, loading
# state nahi badalti. Data wahi update hota hai, screen blink nahi karti.
#   1. hooks\useWorkflowPageTags.ts              (tags banner blink)
#   2. components\quotations\QuotationContractReviewPanel.tsx
#   3. components\salesOrders\SalesOrderContractReviewPanel.tsx
#   4. components\quotations\QuotationAssociatedRecordsCard.tsx
# Backup NAHI banta. Dobara chalane par safe hai.
# Run from:  ...\ampracore\Code2   ->   .\change13.ps1
# =====================================================================
$ErrorActionPreference = "Stop"

$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root "frontend\src"))) {
  if ($PSScriptRoot -and (Test-Path (Join-Path $PSScriptRoot "frontend\src"))) { $root = $PSScriptRoot }
  else { throw "frontend\src nahi mila. Script ko Code2 folder se chalayen." }
}

$src  = Join-Path $root "frontend\src"
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Patch-File {
  param([string]$Rel, [object[]]$Pairs)
  $path = Join-Path $src $Rel
  if (-not (Test-Path $path)) { throw "File missing: $path" }
  $t = [IO.File]::ReadAllText($path)
  $done = 0
  foreach ($p in $Pairs) {
    $kind = $p[0]; $old = $p[1]; $new = $p[2]
    if ($kind -eq "str") {
      if ($t.Contains($old)) { $t = $t.Replace($old, $new); $done++ }
    } else {
      if ([regex]::IsMatch($t, $old)) { $t = [regex]::Replace($t, $old, $new, 1); $done++ }
    }
  }
  if ($done -gt 0) {
    [IO.File]::WriteAllText($path, $t, $utf8)
    Write-Host "  [ok] $Rel  ($done edit)" -ForegroundColor Green
  } else {
    Write-Host "  [skip] $Rel  pehle se applied" -ForegroundColor Yellow
  }
}

$sigOld = 'const load = useCallback(async () => {'
$sigNew = 'const load = useCallback(async (opts?: { silent?: boolean }) => {'
$loadRx = '(?m)^([ \t]*)setLoading\(true\);'
$loadNew = '$1if (!opts?.silent) setLoading(true);'

# 1) Workflow page tags banner
Patch-File "hooks\useWorkflowPageTags.ts" @(
  ,@("str", $sigOld, $sigNew)
  ,@("rx",  $loadRx, $loadNew)
  ,@("str", 'const onFocus = () => void load();', 'const onFocus = () => void load({ silent: true });')
)

# 2) Quotation contract review panel
Patch-File "components\quotations\QuotationContractReviewPanel.tsx" @(
  ,@("str", $sigOld, $sigNew)
  ,@("rx",  $loadRx, $loadNew)
  ,@("str", 'if (document.visibilityState === "visible") load();', 'if (document.visibilityState === "visible") load({ silent: true });')
)

# 3) Sales order contract review panel
Patch-File "components\salesOrders\SalesOrderContractReviewPanel.tsx" @(
  ,@("str", $sigOld, $sigNew)
  ,@("rx",  $loadRx, $loadNew)
  ,@("str", 'if (document.visibilityState === "visible") load();', 'if (document.visibilityState === "visible") load({ silent: true });')
)

# 4) Associated records: refresh (refreshKey > 0) chup-chap
Patch-File "components\quotations\QuotationAssociatedRecordsCard.tsx" @(
  ,@("rx", $loadRx, '$1if (refreshKey === 0) setLoading(true);')
)

Write-Host ""
Write-Host "[done] change13 applied (frontend only, no backup)." -ForegroundColor Green
Write-Host "       Browser hard refresh: Ctrl+Shift+R, phir tab switch karke check karein." -ForegroundColor Cyan