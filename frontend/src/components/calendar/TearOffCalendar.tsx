# change18 - Calendar: Tear-off calendar (frontend only)
# 1) Apna component code "tear-off-calendar.tsx" naam se is script ke saath save karein
#    (ya poora code copy kar lein, script clipboard se le legi).
# 2) powershell -ExecutionPolicy Bypass -File .\change2.ps1
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { $root = $PSScriptRoot }
$dir = Join-Path $root 'frontend/src/components/calendar'
$pagePath = Join-Path $root 'frontend/src/pages/calendar/CalendarView.tsx'
$utf8 = New-Object System.Text.UTF8Encoding($false)

$srcFile = Join-Path $PSScriptRoot 'tear-off-calendar.tsx'
if (Test-Path $srcFile) { $src = [IO.File]::ReadAllText($srcFile, $utf8) } else { $src = Get-Clipboard -Raw }
$end = 'export default TearOffCalendar;
