# po-change3.ps1 - Create Item card: Item Number dropdown mein loading par shimmer
#  - jab bhi items load/search ho raha ho (open par, ya type karne par) to options aur
#    "Searching items..." text ki jagah shimmer rows dikhengi
#  - loading nahi ho to normal list / empty text, shimmer nahi
# SIRF FRONTEND. Koi backup nahi banta.
# Run (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\po-change3.ps1

$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object Text.UTF8Encoding($false)
$file = Join-Path $root 'frontend\src\components\purchaseOrders\PoItemSearchField.tsx'
if (-not (Test-Path -LiteralPath $file)) { Write-Host "File nahi mili: $file" -ForegroundColor Red; exit 1 }

$src = [IO.File]::ReadAllText($file, $utf8)
if ($src.Contains('po-change3:')) { Write-Host "po-change3 pehle se apply hai." -ForegroundColor Yellow; exit 0 }
$hadCrlf = $src.Contains("`r`n")
$t = $src.Replace("`r`n", "`n")

function Replace-Once([string]$text, [string]$old, [string]$new, [string]$label) {
  $i = $text.IndexOf($old, [StringComparison]::Ordinal)
  if ($i -lt 0) { throw "Anchor nahi mila ($label). Koi file change nahi hui." }
  if ($text.IndexOf($old, $i + 1, [StringComparison]::Ordinal) -ge 0) { throw "Anchor ek se zyada baar mila ($label). Koi file change nahi hui." }
  return $text.Substring(0, $i) + $new + $text.Substring($i + $old.Length)
}

try {
  # layout effect: open hote hi loading=true set ho, taake pehle "No items found" ka flash na aaye
  $t = Replace-Once $t 'import React, { useEffect, useMemo, useRef, useState } from "react";' 'import React, { useLayoutEffect, useMemo, useRef, useState } from "react";' 'react import'
  $t = Replace-Once $t ('  useEffect(() => {' + "`n" + '    const run = ++seq.current;') ('  // po-change3: layout effect - open par pehle frame se shimmer' + "`n" + '  useLayoutEffect(() => {' + "`n" + '    const run = ++seq.current;') 'effect'
  $t = Replace-Once $t '        emptyText={emptyText}' ('        loading={loading} // po-change3: loading par shimmer rows' + "`n" + '        emptyText={emptyText}') 'loading prop'
}
catch {
  Write-Host $_.Exception.Message -ForegroundColor Red
  exit 1
}

if ($hadCrlf) { $t = $t.Replace("`n", "`r`n") }
[IO.File]::WriteAllText($file, $t, $utf8)
Write-Host "po-change3 apply ho gaya (backup nahi bana). Page refresh karein (Ctrl+F5)." -ForegroundColor Green