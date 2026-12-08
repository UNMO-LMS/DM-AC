# change9.ps1
# Create Quotation - smooth dropdowns (FRONTEND ONLY, backend untouched, no feature removed)
#
# Step 1/2  design/QuotationDesignProvider.tsx : every Ant dropdown inside Create Quotation gets class "q-select-popup"
# Step 2/2  design/fields.css                  : dropdown opens slower + option text fades in (light -> dark),
#                                                closes smoothly (panel + text fade out). Replaces the old fade block.
#
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change9.ps1
# Safe to run twice. No backup is created.
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

$prov = Join-Path $root "frontend/src/components/quotations/design/QuotationDesignProvider.tsx"
$css  = Join-Path $root "frontend/src/components/quotations/design/fields.css"
foreach ($p in @($prov, $css)) {
  if (-not (Test-Path $p)) { throw "Code2 folder se chalao (file nahi mili: $p)" }
}

function Read-Src($path) {
  $raw = [IO.File]::ReadAllText($path)
  return @{ Text = $raw.Replace("`r`n", "`n"); Crlf = $raw.Contains("`r`n") }
}
function Write-Src($path, $t, $crlf) {
  if ($crlf) { $t = $t.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText($path, $t, $utf8)
}

# ---------------------------------------------------------------- Step 1
Write-Host "Step 1/2: QuotationDesignProvider.tsx - popup class" -ForegroundColor Cyan
$s = Read-Src $prov
$t = $s.Text
if ($t.Contains("q-select-popup")) {
  Write-Host "   (already applied - skip)" -ForegroundColor DarkGray
} else {
  $old = '<ConfigProvider theme={antdTheme}>'
  $new = '<ConfigProvider theme={antdTheme} select={{ classNames: { popup: { root: "q-select-popup" } } }}>'
  if (-not $t.Contains($old)) {
    Write-Host "   expected code nahi mila - skip" -ForegroundColor Yellow
  } else {
    Write-Src $prov ($t.Replace($old, $new)) $s.Crlf
    Write-Host "   done" -ForegroundColor Green
  }
}

# ---------------------------------------------------------------- Step 2
Write-Host "Step 2/2: fields.css - dropdown motion" -ForegroundColor Cyan
$s = Read-Src $css
$t = $s.Text
if ($t.Contains("q-select-popup")) {
  Write-Host "   (already applied - skip)" -ForegroundColor DarkGray
} else {
  $newCss = @'
/* q-select-motion: Create Quotation dropdowns open slowly, option text fades in light -> dark,
   and close smoothly (panel + text fade out). Scoped to .q-select-popup (set in QuotationDesignProvider). */
@keyframes q-opt-fade-in {
  from { opacity: 0; color: #cbd5e1; }
  to   { opacity: 1; }
}

@keyframes q-opt-fade-out {
  from { opacity: 1; }
  to   { opacity: 0; color: #cbd5e1; }
}

/* panel: slower than Ant default (0.2s) */
.q-select-popup.ant-slide-up-enter,
.q-select-popup.ant-slide-up-appear {
  animation-duration: 0.4s !important;
  animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1) !important;
}

.q-select-popup.ant-slide-up-leave {
  animation-duration: 0.32s !important;
  animation-timing-function: cubic-bezier(0.4, 0, 0.2, 1) !important;
}

/* option text: light -> dark fade-in on open */
.q-select-popup:not(.ant-select-dropdown-hidden) .ant-select-item-option-content,
.q-anchored-menu__option-label {
  animation: q-opt-fade-in 0.55s ease-out both;
}

.q-select-popup:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(2) .ant-select-item-option-content { animation-delay: 0.04s; }
.q-select-popup:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(3) .ant-select-item-option-content { animation-delay: 0.08s; }
.q-select-popup:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(4) .ant-select-item-option-content { animation-delay: 0.12s; }
.q-select-popup:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(5) .ant-select-item-option-content { animation-delay: 0.16s; }
.q-select-popup:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(n+6) .ant-select-item-option-content { animation-delay: 0.2s; }

/* option text: dark -> light fade-out on close */
.q-select-popup.ant-slide-up-leave .ant-select-item-option-content {
  animation: q-opt-fade-out 0.28s ease-in both;
  animation-delay: 0s !important;
}

@media (prefers-reduced-motion: reduce) {
  .q-select-popup.ant-slide-up-enter,
  .q-select-popup.ant-slide-up-appear,
  .q-select-popup.ant-slide-up-leave {
    animation-duration: 0.01s !important;
  }
  .q-select-popup .ant-select-item-option-content,
  .q-anchored-menu__option-label {
    animation: none !important;
  }
}
'@
  $marker = "/* q-fade-through-in"
  $i = $t.IndexOf($marker)
  if ($i -ge 0) {
    $tail = $t.Substring($i)
    if ($tail.Length -gt 2500) {
      throw "fields.css ka purana fade block expected se bada hai - script roki. Mujhe file bhej dein."
    }
    $t = $t.Substring(0, $i) + $newCss
    Write-Host "   old fade block replaced" -ForegroundColor Green
  } else {
    $t = $t.TrimEnd() + "`n`n" + $newCss
    Write-Host "   old block nahi mila - new block end mein add kiya" -ForegroundColor Yellow
  }
  Write-Src $css $t $s.Crlf
}

Write-Host ""
Write-Host "Done. Browser hard refresh karein (Ctrl+F5) aur dropdown kholein." -ForegroundColor Cyan