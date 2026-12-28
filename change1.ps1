# change1.ps1 - Calendar "New event" modal: centered layout (frontend only)
# Run from the Code2 folder:  powershell -ExecutionPolicy Bypass -File .\change1.ps1
$ErrorActionPreference = 'Stop'

$root = (Get-Location).Path
$tsxPath = Join-Path $root 'frontend\src\components\calendar\EventCreateModal.tsx'
$cssPath = Join-Path $root 'frontend\src\components\calendar\eventModal.css'
foreach ($p in @($tsxPath, $cssPath)) {
    if (-not (Test-Path -LiteralPath $p)) { throw "File not found: $p  (run this script from the Code2 folder)" }
}

$utf8 = New-Object System.Text.UTF8Encoding($false)
function Read-Lf($path) { return [IO.File]::ReadAllText($path).Replace("`r`n", "`n") }
function Save-Keep($path, $text) {
    if ([IO.File]::ReadAllText($path).Contains("`r`n")) { $text = $text.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText($path, $text, $utf8)
}
function Replace-Once($text, $old, $new, $what) {
    $old = $old.Replace("`r`n", "`n")
    $new = $new.Replace("`r`n", "`n")
    $count = ($text.Length - $text.Replace($old, '').Length) / $old.Length
    if ($count -ne 1) { throw "$what : expected 1 match, found $count. Nothing was changed." }
    return $text.Replace($old, $new)
}

$tsx = Read-Lf $tsxPath
$css = Read-Lf $cssPath

# ---------- Module 1: EventCreateModal.tsx (render modal on document.body) ----------
$tsxDone = $tsx.Contains('return createPortal(')
if (-not $tsxDone) {
    # Step 1: import
    $tsx = Replace-Once $tsx 'import React, { useEffect, useState } from "react";' @'
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
'@ 'Step 1 (import)'

    # Step 2: open portal
    $tsx = Replace-Once $tsx @'
  return (
    <div className="evm-backdrop">
'@ @'
  return createPortal(
    <div className="evm-backdrop">
'@ 'Step 2 (portal start)'

    # Step 3: close portal
    $tsx = Replace-Once $tsx @'
      </form>
    </div>
  );
'@ @'
      </form>
    </div>,
    document.body
  );
'@ 'Step 3 (portal end)'
}

# ---------- Module 2: eventModal.css (center + equal spacing) ----------
$marker = '/* change1: centered modal layout */'
$block = @'
/* change1: centered modal layout */
.evm-backdrop { z-index: 1000; padding: 24px; }
.evm { width: 100%; max-width: 1400px; height: 100%; max-height: 850px; }
.evm--full { max-width: none; max-height: none; }
.evm-bar { margin: 16px; }
.evm-body { gap: 16px; padding: 0 16px 16px; }
.evm-left { gap: 16px; scrollbar-width: thin; }
@media (max-height: 800px) {
  .evm-head { height: 50px; }
  .evm-bar { min-height: 48px; margin: 10px 12px; padding: 4px 10px; }
  .evm-body { gap: 12px; padding: 0 12px 12px; }
  .evm-left { gap: 12px; }
  .evm-left > .evm-card:not(.evm-editor) { padding-block: 4px; }
  .evm-row { min-height: 46px; }
  .evm-row--title input { height: 44px; }
  .evm-left > .evm-editor { flex-basis: 140px; }
  .evm-editor textarea { min-height: 90px; }
}
@media (max-width: 900px) {
  .evm-backdrop { padding: 12px; }
  .evm-bar { margin: 10px; }
  .evm-body { padding: 0 10px 10px; }
}
'@.Replace("`r`n", "`n")

$at = $css.IndexOf($marker)
if ($at -ge 0) { $css = $css.Substring(0, $at) }
$css = $css.TrimEnd() + "`n`n" + $block + "`n"

# ---------- Save (only after every step passed) ----------
if (-not $tsxDone) { Save-Keep $tsxPath $tsx; Write-Host 'Updated EventCreateModal.tsx' -ForegroundColor Green }
else { Write-Host 'EventCreateModal.tsx already updated' -ForegroundColor Yellow }
Save-Keep $cssPath $css
Write-Host 'Updated eventModal.css' -ForegroundColor Green
Write-Host 'Done. Refresh the browser (Ctrl+F5).'