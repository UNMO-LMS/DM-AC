# change15.ps1 - Quick Navigation ka 9 box grid thora chhota. Sirf frontend (CSS).
# Chalayein (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change15.ps1
# Aur chhota:                   powershell -ExecutionPolicy Bypass -File .\change15.ps1 -Percent 75
# Wapas lene ke liye:           powershell -ExecutionPolicy Bypass -File .\change15.ps1 -Undo
param(
    [ValidateRange(50,100)][int]$Percent = 85,
    [switch]$Undo
)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$css = Join-Path (Get-Location).Path 'frontend/src/index.css'
if (-not (Test-Path -LiteralPath $css)) { throw "File nahi mili: $css (Code2 folder se chalayein)" }
$main = [IO.File]::ReadAllText($css, $utf8)
$main = [regex]::Replace($main, '(\r?\n)*/\* change15-orbsize:start \*/[\s\S]*?/\* change15-orbsize:end \*/', '').TrimEnd()
if (-not $Undo) {
    $scale = ($Percent / 100).ToString([Globalization.CultureInfo]::InvariantCulture)
    $main += "`n`n/* change15-orbsize:start */`n[data-halaska-orb] { transform: scale($scale); }`n/* change15-orbsize:end */"
}
[IO.File]::WriteAllText($css, $main + "`n", $utf8)
if ($Undo) { Write-Host 'Undo ho gaya.' -ForegroundColor Green } else { Write-Host "Done! Grid ab $Percent% size ka hai. Ctrl+F5 karein." -ForegroundColor Green }