# change9.ps1 - Quotation: top-right "Create Quotation" button ke border ka animation remove (static solid border)
# Sirf FRONTEND (1 CSS, sirf #quotation-form ke andar - Customer/Vendor form ke buttons pe asar nahi).
# Run (Code2 root se):  .\change9.ps1
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)

$file = Join-Path $PSScriptRoot "frontend\src\index.css"
if (-not (Test-Path $file)) { Write-Host "File nahi mili: $file (script Code2 root mein rakho)" -ForegroundColor Red; exit 1 }

$raw  = [System.IO.File]::ReadAllText($file)
$crlf = $raw.Contains("`r`n")
$text = $raw.Replace("`r`n", "`n")

if ($text.Contains("change9-static-cta")) { Write-Host "skip: pehle se applied" -ForegroundColor DarkGray; exit 0 }

$css = @'

/* change9-static-cta: Create Quotation button - rotating border / dots / shimmer / glow band, static solid look */
#quotation-form#quotation-form#quotation-form .shiny-cta {
  animation: none !important;
  background: var(--shiny-cta-bg) !important;
  border: 2px solid var(--shiny-cta-bg) !important;
  box-shadow: none !important;
  transition: background-color 0.15s ease !important;
}
#quotation-form#quotation-form#quotation-form .shiny-cta::before,
#quotation-form#quotation-form#quotation-form .shiny-cta::after,
#quotation-form#quotation-form#quotation-form .shiny-cta .shiny-cta__content::before {
  display: none !important;
  animation: none !important;
}
#quotation-form#quotation-form#quotation-form .shiny-cta:enabled:is(:hover, :focus-visible) {
  background: #8b0000 !important;
  border-color: #8b0000 !important;
}
'@

$text = $text.TrimEnd("`n") + "`n" + $css.Replace("`r`n", "`n")
if ($crlf) { $text = $text.Replace("`n", "`r`n") }
[System.IO.File]::WriteAllText($file, $text, $utf8)
Write-Host "Done: Create Quotation button ka border animation remove. Browser refresh karo (Ctrl+F5)." -ForegroundColor Green