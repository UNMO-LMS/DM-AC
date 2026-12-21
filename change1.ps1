# change5.ps1 - Sirf change4 ko revert karta hai.
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change5.ps1
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$path = Join-Path (Get-Location).Path 'frontend/src/index.css'
if (-not (Test-Path -LiteralPath $path)) { throw 'index.css nahi mili. Code2 folder se chalayein.' }
$css = [IO.File]::ReadAllText($path, $utf8)
if (-not $css.Contains('items-cols4:begin')) { Write-Host 'change4 laga hua nahi hai. Kuch change nahi hua.' -ForegroundColor Yellow; exit 0 }
$css = [regex]::Replace($css, '(?s)\r?\n/\* items-cols4:begin \*/.*?/\* items-cols4:end \*/\r?\n?', '')
[IO.File]::WriteAllText($path, $css.TrimEnd() + "`n", $utf8)
Write-Host 'change4 revert ho gaya. Ctrl+Shift+R karein.' -ForegroundColor Green