# change11.ps1 - Animated trash icon: no clipping + responsive delete button in the Price Breaks panel
#   1) AnimatedTrash.tsx : wrapper gets class "q-animated-trash"; CSS makes its svg overflow visible,
#      so the lid that swings open is no longer cut off at the icon edge (that is why it looked broken)
#   2) Price Breaks delete button: fixed square, centered in the row (was stretched to the whole row height
#      = the big pink square), size scales with the screen width (clamp) - icon scales with it
#   Run AFTER change10.ps1.
#   FRONTEND ONLY - run from the repo root (Code2):  .\change11.ps1   (or -WhatIf)
# NOTE: pure ASCII file on purpose.
param([switch]$WhatIf)

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding $false

# ------------------------------------------------------------------ Step 1: AnimatedTrash.tsx
Write-Host "== Step 1: AnimatedTrash.tsx ==" -ForegroundColor Cyan
$rel  = 'frontend/src/components/ui/animated-icons/AnimatedTrash.tsx'
$path = Join-Path $root $rel
if (-not (Test-Path -LiteralPath $path)) { throw "File not found: $rel (run change8.ps1 first)" }
$text = [System.IO.File]::ReadAllText($path, $utf8)
$eol  = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
$work = $text.Replace("`r`n", "`n")

if ($work.Contains('q-animated-trash')) {
    Write-Host "already applied  $rel" -ForegroundColor DarkGray
} else {
    $old = 'className={`inline-flex items-center justify-center${className ? " " + className : ""}`}'
    $new = 'className={`q-animated-trash inline-flex items-center justify-center${className ? " " + className : ""}`}'
    $i = $work.IndexOf($old)
    if ($i -lt 0) { throw "Anchor not found in $rel :`n$old" }
    if ($work.IndexOf($old, $i + 1) -ge 0) { throw "Anchor not unique in $rel :`n$old" }
    $work = $work.Remove($i, $old.Length).Insert($i, $new)
    if ($WhatIf) { Write-Host "[dry-run] would edit $rel" -ForegroundColor Yellow }
    else {
        [System.IO.File]::WriteAllText($path, $work.Replace("`n", $eol), $utf8)
        Write-Host "edited   $rel" -ForegroundColor Green
    }
}

# ------------------------------------------------------------------ Step 2: CSS
Write-Host "== Step 2: index.css ==" -ForegroundColor Cyan
$crel  = 'frontend/src/index.css'
$cpath = Join-Path $root $crel
if (-not (Test-Path -LiteralPath $cpath)) { throw "File not found: $crel" }
$marker = '/* change11: animated trash no clip, responsive price break delete */'
$css = @'
/* change11: animated trash no clip, responsive price break delete */
.q-animated-trash svg {
  overflow: visible;
}

/* Price Breaks delete button: fixed square, centered, scales with screen width */
:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-insp-price-break__remove {
  align-self: center;
  justify-self: center;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: clamp(28px, 2.6vw, 36px);
  height: clamp(28px, 2.6vw, 36px);
  padding: 0;
  border-radius: 10px;
}

:is(#quotation-form, #sales-order-form, #stock-job-form, #purchase-order-form) .q-insp-price-break__remove svg {
  width: clamp(16px, 1.5vw, 20px);
  height: clamp(16px, 1.5vw, 20px);
}
'@
$ctext = [System.IO.File]::ReadAllText($cpath, $utf8)
if ($ctext.Contains($marker)) {
    Write-Host "already applied  $crel" -ForegroundColor DarkGray
} elseif ($WhatIf) {
    Write-Host "[dry-run] would append CSS to $crel" -ForegroundColor Yellow
} else {
    $ceol = if ($ctext.Contains("`r`n")) { "`r`n" } else { "`n" }
    $block = ($css -replace "`r`n", "`n").Replace("`n", $ceol)
    [System.IO.File]::WriteAllText($cpath, $ctext.TrimEnd() + $ceol + $ceol + $block + $ceol, $utf8)
    Write-Host "appended $crel" -ForegroundColor Green
}

Write-Host "Done. Vite hot-reloads; if not: npm run dev" -ForegroundColor Cyan