# change9.ps1 - Calendar: smaller size, right panel no longer closes on back/list (frontend only)
# Run from the project root:  powershell -ExecutionPolicy Bypass -File .\change9.ps1
$ErrorActionPreference = 'Stop'

$src = Join-Path (Get-Location).Path 'frontend\src'
$viewPath = Join-Path $src 'pages\calendar\CalendarView.tsx'
$cssPath = Join-Path $src 'pages\calendar\calendarOutlook.css'
foreach ($p in @($viewPath, $cssPath)) {
    if (-not (Test-Path -LiteralPath $p)) { throw "File not found: $p  (run this script from the project root)" }
}
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Read-Lf($path) { return [IO.File]::ReadAllText($path, $utf8).Replace("`r`n", "`n") }

$view = Read-Lf $viewPath
$css = Read-Lf $cssPath

# ---------- Module 1: CalendarView.tsx (keep right panel open on back) ----------
if (-not $view.Contains('keepPanelOpen')) {
    $old = '                onSelect={selectEvent}'
    $new = @'
                onSelect={(ev) => {
                  selectEvent(ev);
                  // keepPanelOpen: going back to the day list must not close the panel
                  if (!ev) { clearTimeout(panelTimer.current); setPanelOpen(true); }
                }}
'@.Replace("`r`n", "`n")
    if (-not $view.Contains($old)) { throw 'Right panel code not found. Nothing was changed.' }
    $view = $view.Replace($old, $new)
}

# ---------- Module 2: calendarOutlook.css (two sizes smaller) ----------
$marker = '/* change9: compact calendar */'
$at = $css.IndexOf($marker)
if ($at -ge 0) { $css = $css.Substring(0, $at) }
$block = @'
/* change9: compact calendar */
/* month grid */
.calx.calx.calx.calx.calx.calx.calx.calx.calx .cal-day { min-height: 92px; padding: 3px; }
.calx.calx.calx.calx.calx.calx.calx.calx.calx .cal-month__week div { padding: 5px; font-size: 11px; }
.calx.calx.calx.calx.calx.calx.calx.calx.calx .cal-day__num { font-size: 12px; }
.calx.calx.calx.calx.calx.calx.calx.calx.calx .cal-chip { min-height: 18px; font-size: 11px; line-height: 16px; }
.calx.calx.calx.calx.calx.calx.calx.calx.calx .cal-more { font-size: 10px; }
/* left mini calendar */
@media (min-width: 1024px) {
  .calx.calx.calx.calx.calx.calx.calx.calx.calx .gc-side:not(.is-closed) { width: 270px; padding: 10px 12px; }
}
.calx.calx .mcal__head { min-height: 32px; }
.calx.calx .mcal__title strong { font-size: 16px; }
.calx.calx .mcal__title span { font-size: 13px; }
.calx.calx .mcal__weekday { height: 26px; font-size: 12px; }
.calx.calx .mcal__day { height: 31px; font-size: 13px; }
.calx.calx .mcal__day > span { width: 26px; height: 26px; }
.calx.calx .mcal__next-title { margin: 8px 0 4px; font-size: 15px; }
.calx.calx .mcal__divider { padding: 6px 0; }
.calx.calx .mcal__action { padding: 7px 10px; font-size: 13px; }
.calx.calx .mcal__action svg { width: 17px; height: 17px; }
.calx.calx.calx.calx.calx.calx.calx.calx.calx .gc-cals summary { font-size: 14px; }
.calx.calx.calx.calx.calx.calx.calx.calx.calx .gc-cals label { font-size: 13px; padding-block: 3px; }
.calx.calx.calx.calx.calx.calx.calx.calx.calx .gc-cals input { width: 16px; height: 16px; }
'@.Replace("`r`n", "`n")

[IO.File]::WriteAllText($viewPath, $view, $utf8)
Write-Host '1. Updated CalendarView.tsx' -ForegroundColor Green
[IO.File]::WriteAllText($cssPath, $css.TrimEnd() + "`n`n" + $block + "`n", $utf8)
Write-Host '2. Updated calendarOutlook.css' -ForegroundColor Green
Write-Host 'Done. Refresh the browser (Ctrl+F5).'