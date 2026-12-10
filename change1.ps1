# change45.ps1 - BOM / Routing overlay: animated open + animated close
#   open  : backdrop fades in, sheet slides up + scales in (320ms, smooth ease)
#   close : sheet slides down + fades out, backdrop fades out (220ms) and THEN the overlay unmounts
#   Works for Quotation and Sales Order (both use QuotationBomRoutingOverlay). Respects "reduce motion".
#   1) QuotationBomRoutingOverlay.tsx : closing state, handleClose waits for the exit animation (cost refresh still runs)
#   2) index.css                      : keyframes + classes (global file, because the overlay is rendered in a portal)
#   FRONTEND ONLY - run from the repo root (Code2):  .\change45.ps1   (or -WhatIf)
# NOTE: pure ASCII file on purpose.
param([switch]$WhatIf)

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding $false

# ------------------------------------------------------------------ Step 1: overlay TSX
Write-Host "== Step 1: QuotationBomRoutingOverlay.tsx ==" -ForegroundColor Cyan
$rel  = 'frontend/src/components/quotations/QuotationBomRoutingOverlay.tsx'
$path = Join-Path $root $rel
if (-not (Test-Path -LiteralPath $path)) { throw "File not found: $rel" }
$text = [System.IO.File]::ReadAllText($path, $utf8)
$eol  = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
$work = $text.Replace("`r`n", "`n")

if ($work.Contains('setClosing')) {
    Write-Host "already applied  $rel" -ForegroundColor DarkGray
} else {
    function Swap([string]$old, [string]$new) {
        $i = $script:work.IndexOf($old)
        if ($i -lt 0) { throw "Anchor not found in $rel :`n$old" }
        if ($script:work.IndexOf($old, $i + 1) -ge 0) { throw "Anchor not unique in $rel :`n$old" }
        $script:work = $script:work.Remove($i, $old.Length).Insert($i, $new)
    }

    Swap '  const [loading, setLoading] = useState(true);' @'
  const [loading, setLoading] = useState(true);
  const [closing, setClosing] = useState(false);
'@

    Swap @'
  const handleClose = () => {
    void refreshCost(true).finally(onClose);
  };
'@ @'
  const handleClose = () => {
    if (closing) return;
    setClosing(true);
    // let the exit animation play, refresh the cost in parallel, then unmount
    const minWait = new Promise<void>((resolve) => window.setTimeout(resolve, 240));
    const costDone = refreshCost(true).catch(() => undefined);
    void Promise.all([costDone, minWait]).then(() => onClose());
  };
'@

    Swap '      className="q-bom-routing-overlay"' '      className={`q-bom-routing-overlay${closing ? " q-bom-routing-overlay--closing" : ""}`}'

    if ($WhatIf) { Write-Host "[dry-run] would edit $rel" -ForegroundColor Yellow }
    else {
        [System.IO.File]::WriteAllText($path, $work.Replace("`n", $eol), $utf8)
        Write-Host "edited   $rel" -ForegroundColor Green
    }
}

# ------------------------------------------------------------------ Step 2: CSS
Write-Host "== Step 2: index.css (keyframes) ==" -ForegroundColor Cyan
$crel  = 'frontend/src/index.css'
$cpath = Join-Path $root $crel
if (-not (Test-Path -LiteralPath $cpath)) { throw "File not found: $crel" }
$marker = '/* change45: bom routing overlay open/close animation */'
$css = @'
/* change45: bom routing overlay open/close animation */
@keyframes q-bomr-backdrop-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes q-bomr-backdrop-out { from { opacity: 1; } to { opacity: 0; } }
@keyframes q-bomr-sheet-in {
  from { opacity: 0; transform: translateY(28px) scale(0.97); }
  to   { opacity: 1; transform: none; }
}
@keyframes q-bomr-sheet-out {
  from { opacity: 1; transform: none; }
  to   { opacity: 0; transform: translateY(18px) scale(0.98); }
}

.q-bom-routing-overlay .q-bom-routing-overlay__backdrop {
  animation: q-bomr-backdrop-in 0.22s ease-out both;
}

.q-bom-routing-overlay .q-bom-routing-overlay__sheet {
  animation: q-bomr-sheet-in 0.32s cubic-bezier(0.16, 1, 0.3, 1) both;
}

.q-bom-routing-overlay.q-bom-routing-overlay--closing {
  pointer-events: none;
}

.q-bom-routing-overlay.q-bom-routing-overlay--closing .q-bom-routing-overlay__backdrop {
  animation: q-bomr-backdrop-out 0.22s ease-in forwards;
}

.q-bom-routing-overlay.q-bom-routing-overlay--closing .q-bom-routing-overlay__sheet {
  animation: q-bomr-sheet-out 0.22s ease-in forwards;
}

@media (prefers-reduced-motion: reduce) {
  .q-bom-routing-overlay .q-bom-routing-overlay__backdrop,
  .q-bom-routing-overlay .q-bom-routing-overlay__sheet,
  .q-bom-routing-overlay.q-bom-routing-overlay--closing .q-bom-routing-overlay__backdrop,
  .q-bom-routing-overlay.q-bom-routing-overlay--closing .q-bom-routing-overlay__sheet {
    animation: none;
  }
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