# change2.ps1 - Calendar sidebar icon click par cross (X) na bane (frontend only)
# Run from the project root:  powershell -ExecutionPolicy Bypass -File .\change2.ps1
$ErrorActionPreference = 'Stop'

$cssPath = Join-Path (Get-Location).Path 'frontend\src\pages\calendar\calendarOutlook.css'
if (-not (Test-Path -LiteralPath $cssPath)) { throw "File not found: $cssPath  (run this script from the project root)" }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$css = [IO.File]::ReadAllText($cssPath, $utf8)

# Sirf woh lines hatao jo icon ko X banati hain
$pattern = '(?m)^.*\.gc-icon\[aria-expanded="true"\] svg > :nth-child\(\d\).*(\r?\n|$)'
if ([regex]::IsMatch($css, $pattern)) {
    [IO.File]::WriteAllText($cssPath, [regex]::Replace($css, $pattern, ''), $utf8)
    Write-Host 'Done: sidebar icon ab cross nahi banega.' -ForegroundColor Green
} else {
    Write-Host 'Already applied, koi change nahi.' -ForegroundColor Yellow
}