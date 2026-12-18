<#
 change108.ps1 - Ticket #108: PO Goods Receive - Accepted / Rejected auto-calculation
 Sirf FRONTEND (backend / mariadb / mariadb-data ko haath nahi lagta)

 Masla : Received 18 me Accepted 9 likho to Rejected 0 hi rehta hai (user ko khud 9 likhna parta hai).
         Rejected likho to Accepted auto nahi badalta. Number box me "0" ke baad 1 likho to "01" dikhta hai.
 Logic : Received = Accepted + Rejected (hamesha).
         - Accepted change  -> Rejected = Received - Accepted   (auto)
         - Rejected change  -> Accepted = Received - Rejected   (auto)
         - Pending / Expected By ka purana logic waisa hi (rejected qty replacement ke liye pending rehti hai)

 MODULE 1 (GRN items editor) : frontend\src\components\goodsReceived\GrnItemsEditor.tsx
    STEP 1  helper parseQtyInput() add (sirf digits, leading zero khatam)
    STEP 2  Accepted onChange (cards + table, 2 jagah)  -> Rejected auto
    STEP 3  Rejected onChange (cards + table, 2 jagah)  -> Accepted auto
    STEP 4  Accepted / Rejected inputs (4 jagah) type="text" inputMode="numeric" ("01" bug fix)

 Chalane ka tareeqa (Code2 folder me):  .\change108.ps1
 Idempotent hai. File ka backup: <file>.bak_change108
#>
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

$rel = 'frontend\src\components\goodsReceived\GrnItemsEditor.tsx'
$path = Join-Path $root $rel
if (-not (Test-Path -LiteralPath $path)) { throw "File nahi mili: $rel (script Code2 folder se chalayen)" }

$text = [System.IO.File]::ReadAllText($path)

if ($text.Contains('parseQtyInput')) {
    Write-Host "Already applied (parseQtyInput mojood hai) - kuch change nahi kiya." -ForegroundColor Yellow
    return
}

# ---------- patterns ----------
$pClamp = 'const clamp = \(value: number, min: number, max: number\) => Math\.min\(Math\.max\(value, min\), max\);'
$pAcc   = 'const accepted = clamp\(Number\(e\.target\.value\) \|\| 0, 0, item\.receivedQty\);\s*const rejected = Math\.min\(\s*Math\.max\(0, item\.rejectedQty \|\| 0\),\s*Math\.max\(0, item\.receivedQty - accepted\)\s*\);'
$pRej   = 'const rejected = clamp\(Number\(e\.target\.value\) \|\| 0, 0, item\.receivedQty\);\s*const accepted = Math\.min\(\s*Math\.max\(0, item\.acceptedQty \|\| 0\),\s*Math\.max\(0, item\.receivedQty - rejected\)\s*\);'
$pType  = 'type="number"(?<a>\s*)min=\{0\}(?<b>\s*)max=\{item\.receivedQty\}'

# ---------- pehle anchors check (kuch bhi likhne se pehle) ----------
function Assert-Count([string]$pattern, [int]$expected, [string]$name) {
    $c = [regex]::Matches($text, $pattern).Count
    if ($c -ne $expected) { throw "Anchor '$name' $c baar mila ($expected chahiye). Repo version alag hai - mujhe batayen." }
}
Assert-Count $pClamp 1 'clamp helper'
Assert-Count $pAcc   2 'Accepted onChange'
Assert-Count $pRej   2 'Rejected onChange'
Assert-Count $pType  4 'Accepted/Rejected input type'

# ---------- backup ----------
Copy-Item -LiteralPath $path -Destination ($path + '.bak_change108') -Force

# ---------- STEP 1: helper ----------
$helper = @'
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
  /** Sirf digits lo; "01" -> 1, khali -> 0 */
  const parseQtyInput = (raw: string): number => Number(String(raw ?? "").replace(/\D/g, "")) || 0;
'@
$text = [regex]::Replace($text, $pClamp, { param($m) $helper })

# ---------- STEP 2: Accepted -> Rejected auto ----------
$newAcc = @'
const accepted = clamp(parseQtyInput(e.target.value), 0, item.receivedQty);
                        const rejected = Math.max(0, item.receivedQty - accepted);
'@
$text = [regex]::Replace($text, $pAcc, { param($m) $newAcc.TrimEnd() })

# ---------- STEP 3: Rejected -> Accepted auto ----------
$newRej = @'
const rejected = clamp(parseQtyInput(e.target.value), 0, item.receivedQty);
                        const accepted = Math.max(0, item.receivedQty - rejected);
'@
$text = [regex]::Replace($text, $pRej, { param($m) $newRej.TrimEnd() })

# ---------- STEP 4: "01" bug - number input ki jagah numeric text input ----------
$text = [regex]::Replace($text, $pType, { param($m) 'type="text"' + $m.Groups['a'].Value + 'inputMode="numeric"' + $m.Groups['a'].Value + 'min={0}' + $m.Groups['b'].Value + 'max={item.receivedQty}' })

[System.IO.File]::WriteAllText($path, $text, $utf8)

Write-Host ""
Write-Host "change108 apply ho gaya:" -ForegroundColor Green
Write-Host "  $rel"
Write-Host "  Backup: $rel.bak_change108"
Write-Host ""
Write-Host "Test: PO#0094 -> Receive Goods -> Received 18, Accepted 9 likho -> Rejected auto 9 hona chahiye." -ForegroundColor Cyan
Write-Host "      Rejected 5 likho -> Accepted auto 13. Rejected me 0 ke baad 1 likho -> '1' dikhna chahiye ('01' nahi)."