# change7.ps1 - Calendar event cards: initials avatar (GL, IN...) as a true circle. Frontend only.
# Run from the Code2 folder:  .\change7.ps1
$ErrorActionPreference = "Stop"
$dir = Join-Path (Get-Location).Path "frontend\src\components\calendar"
$tsx = Join-Path $dir "CalendarEventBlock.tsx"
$cssPath = Join-Path $dir "calendarMenus.css"
function Stop-Patch($m) { Write-Host "STOP: $m (nothing was changed)" -ForegroundColor Red; exit 1 }
if (-not (Test-Path -LiteralPath $tsx)) { Stop-Patch "Run this from the Code2 folder" }
$code = [System.IO.File]::ReadAllText($tsx)
$style = [System.IO.File]::ReadAllText($cssPath)
if ($style.Contains("change7-avatar")) { Write-Host "Already applied, nothing to do." -ForegroundColor Yellow; exit 0 }
$small = '"w-4.5 h-4.5 rounded-full overflow-hidden shrink-0"'
$big = '"w-5.5 h-5.5 rounded-full overflow-hidden shrink-0"'
if (-not ($code.Contains($small) -and $code.Contains($big))) { Stop-Patch "Avatar wrapper not found" }
$code = $code.Replace($small, '"cal-who cal-who--sm"').Replace($big, '"cal-who"')

$css = @'

/* change7-avatar: equal width and height, never squeezed */
.cal-who.cal-who { flex: none; width: 24px; height: 24px; border-radius: 50%; overflow: hidden; }
.cal-who.cal-who--sm { width: 20px; height: 20px; }
.cal-who.cal-who > * { box-sizing: border-box; width: 100% !important; height: 100% !important; min-width: 0 !important; min-height: 0 !important; padding: 0 !important; border-radius: 50% !important; font-size: 9px !important; line-height: 1 !important; }
'@
$utf8 = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($tsx, $code, $utf8)
[System.IO.File]::WriteAllText($cssPath, $style.TrimEnd() + "`r`n" + $css + "`r`n", $utf8)
Write-Host "DONE." -ForegroundColor Green