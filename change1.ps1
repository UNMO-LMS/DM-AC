# change21.ps1  -  Toast messages ab TOP RIGHT ma aayen ge (pehle top-center)
#
# App ke saare branded toasts (success / error / info / loading, login toast, Sales Order ka "Invoice created" toast)
# ab screen ke upar-right corner ma aate hain, aur unka khulne wala animation bhi right edge se shuru hota ha
# (pehle beech se khulta tha). Toast ka look (red AMPRACORE card, close X, duration) waisa hi ha.
#
#  Step 1  lib/ampraHotToast.tsx            har custom toast ki position top-center -> top-right   (2 edits)
#  Step 2  App.tsx                          <Toaster> position + container offset (top 20 / right 20) (1 edit)
#  Step 3  pages/salesOrders/SalesOrderForm.tsx   "Invoice created" toast top-center -> top-right   (1 edit)
#  Step 4  styles/ampra-toast.css           animation right edge se (transform-origin: right center) (1 edit)
#
# Jaan-boojh kar WAISE HI chhore (designed bottom-right): Quotation ka chhota "Auto-saved" pill toast.
# Usse bhi upar-right chahiye to bata dena.
# Note: Create Quotation page par upar-right ma "Create Quotation" button hota ha - toast 3 second ke liye uske
# upar aata ha. Neeche karna ho to App.tsx ma `top: 20` ko bara kar do (maslan 84).
# Base UI toast (example) ke bajaye existing react-hot-toast hi use kiya: 180+ files isi se toast karti hain, isliye
# sirf position / animation badli, kuch remove nahi hua. FRONTEND ONLY - backend ma kuch change nahi.
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change21.ps1
# Safe to run twice. Backups: *.bak-change21
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-F($p) { if (-not (Test-Path $p)) { throw "Code2 folder se chalao (file nahi mili: $p)" }; [IO.File]::ReadAllText($p) }
function Write-F($p, $t) { [IO.File]::WriteAllText($p, (($t.TrimEnd()) -replace "`r?`n", "`r`n") + "`r`n", $utf8) }
function LF($s) { return ($s -replace "`r`n", "`n") }
function Backup($p) { $b = "$p.bak-change21"; if ((Test-Path $p) -and -not (Test-Path $b)) { Copy-Item $p $b -Force } }

# pairs = @( @(old, new), ... ) (ek hi pair ho to ,@(old, new) likhna zaroori ha): har old text file ma theek 1 bar milna chahiye, warna kuch likhe bina ruk jata ha
function Apply-Edits($text, $pairs, $name) {
  foreach ($pair in $pairs) {
    if ($pair.Count -ne 2) { throw "${name}: edit pair galat banti ha (script bug) - mujhe batao." }
    $old = (LF $pair[0]).TrimEnd("`n")
    $new = (LF $pair[1]).TrimEnd("`n")
    if ($old.Length -eq 0) { throw "${name}: khali search text (script bug) - mujhe batao." }
    $count = ([regex]::Matches($text, [regex]::Escape($old))).Count
    if ($count -ne 1) { throw "${name}: expected 1 match, found $count for:`n$old`n(file local change se alag ho gayi - mujhe file bhejo)" }
    $text = $text.Replace($old, $new)
  }
  return $text
}

$src    = Join-Path $root "frontend/src"
$hotF   = Join-Path $src "lib/ampraHotToast.tsx"
$appF   = Join-Path $src "App.tsx"
$soF    = Join-Path $src "pages/salesOrders/SalesOrderForm.tsx"
$cssF   = Join-Path $src "styles/ampra-toast.css"

if (-not (Test-Path $src)) { throw "Code2 folder se chalao (folder nahi mila: $src)" }

# ================================================================ Step 1) ampraHotToast.tsx
$t = LF (Read-F $hotF)
if ($t -notmatch "topRight") {
  $pairs = @(
    @(@'
const center = { position: "top-center" as const };
'@, @'
const topRight = { position: "top-right" as const };
'@),
    @(@'
    { ...center, duration, id: opts?.id }
'@, @'
    { ...topRight, duration, id: opts?.id }
'@)
  )
  $t = Apply-Edits $t $pairs "ampraHotToast.tsx"
  Backup $hotF
  Write-F $hotF $t
  Write-Host "[1] ampraHotToast.tsx: toasts ab top-right (2 edits)" -ForegroundColor Green
} else {
  Write-Host "[1] ampraHotToast.tsx already updated - skip" -ForegroundColor DarkGray
}

# ================================================================ Step 2) App.tsx
$t = LF (Read-F $appF)
if ($t -notmatch 'position="top-right"') {
  $pairs = @(
    ,@(@'
        position="top-center"
        containerStyle={{ top: 20, zIndex: 10050 }}
'@, @'
        position="top-right"
        containerStyle={{ top: 20, right: 20, zIndex: 10050 }}
'@)
  )
  $t = Apply-Edits $t $pairs "App.tsx"
  Backup $appF
  Write-F $appF $t
  Write-Host "[2] App.tsx: Toaster top-right (top 20 / right 20)" -ForegroundColor Green
} else {
  Write-Host "[2] App.tsx already updated - skip" -ForegroundColor DarkGray
}

# ================================================================ Step 3) SalesOrderForm.tsx
$t = LF (Read-F $soF)
if ($t -match 'duration: 12000, position: "top-center"') {
  $pairs = @(
    ,@(@'
      { duration: 12000, position: "top-center" }
'@, @'
      { duration: 12000, position: "top-right" }
'@)
  )
  $t = Apply-Edits $t $pairs "SalesOrderForm.tsx"
  Backup $soF
  Write-F $soF $t
  Write-Host "[3] SalesOrderForm.tsx: invoice-created toast top-right" -ForegroundColor Green
} else {
  Write-Host "[3] SalesOrderForm.tsx already updated - skip" -ForegroundColor DarkGray
}

# ================================================================ Step 4) ampra-toast.css
$t = LF (Read-F $cssF)
if ($t -notmatch "transform-origin: right center") {
  $pairs = @(
    ,@(@'
  transform-origin: center center;
'@, @'
  transform-origin: right center;
'@)
  )
  $t = Apply-Edits $t $pairs "ampra-toast.css"
  Backup $cssF
  Write-F $cssF $t
  Write-Host "[4] ampra-toast.css: animation right edge se" -ForegroundColor Green
} else {
  Write-Host "[4] ampra-toast.css already updated - skip" -ForegroundColor DarkGray
}

Write-Host ""
Write-Host "change21 done. Vite dev server chal raha ho to browser khud refresh ho jata ha (warna .\run-dev.ps1)." -ForegroundColor Cyan
Write-Host "Check: koi bhi action karo jis par toast aata ho (save, login, error): ab upar-right ma aaye ga." -ForegroundColor Cyan