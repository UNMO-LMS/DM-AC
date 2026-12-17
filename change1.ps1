# change2.ps1 - "No, keep temporary" ke baad popup dobara na khule (frontend only)
# Run repo root se:  .\change2.ps1     Undo:  .\change2.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"

$file = Join-Path $PSScriptRoot "frontend\src\components\salesOrders\SalesOrderJobsPanel.tsx"
$bak  = "$file.change2.bak"
if (-not (Test-Path $file)) { throw "File nahi mili: $file (script repo root mein rakho)" }

if ($Undo) {
  if (-not (Test-Path $bak)) { throw "Backup nahi mila." }
  Move-Item $bak $file -Force
  Write-Host "Undo ho gaya." -ForegroundColor Yellow
  return
}

$utf8 = New-Object System.Text.UTF8Encoding($false)
$text = [IO.File]::ReadAllText($file, $utf8)
if ($text.Contains("keptTemporary")) { Write-Host "Pehle se applied hai." -ForegroundColor Yellow; return }

$edits = @(
  @('opts?: { skipFinalConfirm?: boolean }) => {',
    'opts?: { skipFinalConfirm?: boolean; keptTemporary?: boolean }) => {'),
  @('      needsSalesOrderLineMaterializePrompt({',
    '      !opts?.keptTemporary &&
      needsSalesOrderLineMaterializePrompt({'),
  @('onContinue: () => continueJobAddFlow(item, { skipFinalConfirm: true }),',
    'onContinue: () => continueJobAddFlow(item, { skipFinalConfirm: true, keptTemporary: true }),'),
  @('onContinue: () => continueJobAddFlow(item),',
    'onContinue: () => continueJobAddFlow(item, { keptTemporary: true }),')
)

$nl = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
foreach ($e in $edits) {
  $old = $e[0]
  $new = ($e[1] -replace "`r`n", "`n") -replace "`n", $nl
  $count = ([regex]::Matches($text, [regex]::Escape($old))).Count
  $want = if ($old.Contains("skipFinalConfirm: true }),")) { 2 } else { 1 }
  if ($count -ne $want) { throw "Expected $want match, mila $count : $old  (file change nahi hui)" }
  $text = $text.Replace($old, $new)
}

Copy-Item $file $bak -Force
[IO.File]::WriteAllText($file, $text, $utf8)
Write-Host "change2 apply ho gaya." -ForegroundColor Green