# change2.ps1 - Sidebar hover ka lag khatam karna (sirf frontend). change1 ke baad.
# Run (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change2.ps1
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { $root = $PSScriptRoot }
$cssPath = Join-Path $root 'frontend/src/index.css'
if (-not (Test-Path $cssPath)) { throw 'change2.ps1 ko Code2 folder (jis mein frontend hai) mein rakh kar chalayen.' }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$css = [IO.File]::ReadAllText($cssPath, $utf8)
if ($css.Contains('sidebar-snap:begin')) { Write-Host 'change2 pehle se laga hua hai. Kuch change nahi kiya.' -ForegroundColor Yellow; return }
if (-not $css.Contains('smooth4:begin')) { throw 'Sidebar wala CSS (smooth4) nahi mila. Kuch change nahi kiya.' }

$add = @'

/* sidebar-snap:begin (change2) - content har frame resize nahi hota, sirf ek dafa */
@media (min-width: 1024px) {
  /* band hote waqt: content foran apni jagah, sidebar uske upar se band hota hai */
  .dash-content:not(.dash-content--fs) {
    transition: padding-left 0s linear 0s;
    will-change: auto;
  }
  /* khulte waqt: pehle sidebar upar se khulta hai, phir content ek dafa shift hota hai */
  :root[data-sidebar="open"] .dash-content:not(.dash-content--fs) {
    transition-delay: var(--sb-duration);
  }
}
/* sidebar-snap:end */
'@
$nl = "`n"
if ($css.Contains("`r`n")) { $nl = "`r`n" }
$add = $add.Replace("`r`n", "`n").Replace("`n", $nl)
[IO.File]::WriteAllText($cssPath, $css.TrimEnd() + $nl + $add + $nl, $utf8)
Write-Host 'Ho gaya: sidebar ab smooth khule aur band hoga (index.css).' -ForegroundColor Green