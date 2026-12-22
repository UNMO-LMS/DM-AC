# change15.ps1 - QR par zoom-in ki jagah pointer (finger) cursor (sirf frontend, koi backup nahi)
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { $root = $PSScriptRoot }
$path = Join-Path $root 'frontend\src\components\ui\item-qr-card.tsx'
if (-not (Test-Path $path)) { throw 'item-qr-card.tsx nahi mili. Script Code2 folder se chalayein.' }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$text = [IO.File]::ReadAllText($path, $utf8)
if (-not $text.Contains('cursor-zoom-in')) { Write-Host 'skip: cursor-zoom-in nahi mila, shayad pehle se applied hai'; return }
[IO.File]::WriteAllText($path, $text.Replace('cursor-zoom-in', 'cursor-pointer'), $utf8)
Write-Host 'ok: item-qr-card.tsx'