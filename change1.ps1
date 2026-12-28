# change5.ps1 - Calendar: show all cards by default (frontend only)
# Run from the project root:  powershell -ExecutionPolicy Bypass -File .\change5.ps1
$ErrorActionPreference = 'Stop'

$path = Join-Path (Get-Location).Path 'frontend\src\pages\calendar\CalendarView.tsx'
if (-not (Test-Path -LiteralPath $path)) { throw "File not found: $path  (run this script from the project root)" }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$text = [IO.File]::ReadAllText($path, $utf8)

$old = 'const [showInsights, setShowInsights] = useState(false);'
$new = 'const [showInsights, setShowInsights] = useState(true);'
if ($text.Contains($new)) { Write-Host 'Already updated' -ForegroundColor Yellow; return }
if (-not $text.Contains($old)) { throw 'Insights setting not found. Nothing was changed.' }

[IO.File]::WriteAllText($path, $text.Replace($old, $new), $utf8)
Write-Host 'Done. All calendar cards now show by default. Refresh the browser (Ctrl+F5).' -ForegroundColor Green