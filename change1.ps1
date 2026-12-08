# change13.ps1
# Fix: page "blinks" when you return to the browser tab (workflow tags skeleton re-appears). FRONTEND ONLY.
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change13.ps1
# Safe to run twice. No backup is created.
$ErrorActionPreference = "Stop"
$file = Join-Path (Get-Location).Path "frontend/src/hooks/useWorkflowPageTags.ts"
if (-not (Test-Path $file)) { throw "Code2 folder se chalao (file nahi mili: $file)" }

$t = [IO.File]::ReadAllText($file)
$pattern = '[ \t]*setLoading\(true\);[ \t]*\r?\n'
if (-not [regex]::IsMatch($t, $pattern)) {
  Write-Host "(already applied - skip)" -ForegroundColor DarkGray
} else {
  # useState(true) already covers the first load; focus refresh now happens silently
  $t = [regex]::Replace($t, $pattern, '')
  [IO.File]::WriteAllText($file, $t, (New-Object System.Text.UTF8Encoding($false)))
  Write-Host "Blink fix ho gaya." -ForegroundColor Green
}