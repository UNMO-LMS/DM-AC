# change7.ps1 - People: role label alignment (frontend only, change6 ke baad)
# Project root (Code2) se chalayein:  powershell -ExecutionPolicy Bypass -File .\change7.ps1
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$rel = 'frontend/src/components/calendar/peopleDirectory.css'
$path = Join-Path $root $rel
if (-not (Test-Path -LiteralPath $path)) { throw 'Pehle change6.ps1 chalayein. Koi file change nahi hui.' }

$old = 'width: 6rem; margin: 0; padding: .5rem; overflow-wrap: anywhere; text-align: center;'
$new = 'width: 9rem; margin: 0; padding: .5rem .75rem; line-height: 1.3; overflow-wrap: break-word; text-wrap: balance; text-align: center;'

$text = [IO.File]::ReadAllText($path, $utf8)
if ($text.Contains($new)) { Write-Host "  skip (pehle se applied): $rel"; return }
if (-not $text.Contains($old)) { throw "Code match nahi hua: $rel. Koi file change nahi hui." }
[IO.File]::WriteAllText($path, $text.Replace($old, $new), $utf8)
Write-Host "  updated: $rel" -ForegroundColor Green