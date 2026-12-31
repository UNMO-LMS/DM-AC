# change9.ps1 - Day / Week grid: hover highlight on empty time slots. Frontend only.
# Run from the Code2 folder:  .\change9.ps1
$ErrorActionPreference = "Stop"
$path = Join-Path (Get-Location).Path "frontend\src\components\calendar\WeekDayGrid.tsx"
if (-not (Test-Path -LiteralPath $path)) { Write-Host "STOP: file not found. Run this from the Code2 folder." -ForegroundColor Red; exit 1 }
$code = [System.IO.File]::ReadAllText($path)
if ($code.Contains("hover:bg-[#fef2f2]")) { Write-Host "Already applied, nothing to do." -ForegroundColor Yellow; exit 0 }
$old = 'className="border-b border-[#F3F4F6]"'
if (([regex]::Matches($code, [regex]::Escape($old))).Count -ne 1) { Write-Host "STOP: time slot not found (nothing was changed)." -ForegroundColor Red; exit 1 }
$new = 'className="border-b border-[#F3F4F6] cursor-pointer transition-colors duration-150 hover:bg-[#fef2f2]"'
[System.IO.File]::WriteAllText($path, $code.Replace($old, $new), (New-Object System.Text.UTF8Encoding($false)))
Write-Host "DONE." -ForegroundColor Green