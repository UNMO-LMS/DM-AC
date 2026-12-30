# change22.ps1 - Team Chat: contact panel opens with an animation and has a light tinted background.
# Frontend only. Run from the Code2 folder.
# Apply: .\change22.ps1     Undo: .\change22.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Lf([string]$s) { $s.Replace("`r`n", "`n") }

$steps = @(
@{ Name = "Contact panel: style hook"; File = "frontend\src\components\chat\ContactPanel.tsx"; Old = (Lf @'
className="absolute inset-y-0 right-0 z-30
'@); New = (Lf @'
className="tc-panel absolute inset-y-0 right-0 z-30
'@) }
)
$css = "frontend\src\components\chat\teamChat.css"
$cssBlock = (Lf @'

/* Contact panel: slides open, light tint with white cards */
.tc-root .tc-panel { background: #eef2f8; --tc-input: #fff; animation: tc-panel-slide 320ms cubic-bezier(0.22, 1, 0.36, 1); }
@keyframes tc-panel-slide { from { opacity: 0; transform: translateX(100%); } }
@media (min-width: 1024px) {
  .tc-root .tc-panel { animation-name: tc-panel-grow; }
  .tc-panel > * { min-width: 215px; }
  @keyframes tc-panel-grow { from { opacity: 0; width: 0; } }
}
@media (prefers-reduced-motion: reduce) { .tc-root .tc-panel { animation: none; } }

'@)

# Everything is prepared in memory; files are written only if every step matches.
$content = @{}; $crlf = @{}; $changed = @{}
foreach ($file in @(@($steps | ForEach-Object { $_.File }) + $css | Select-Object -Unique)) {
    $path = Join-Path $root $file
    if (-not (Test-Path $path)) { throw "Not found: $file. Run this from the Code2 folder. Nothing was changed." }
    $raw = [System.IO.File]::ReadAllText($path)
    $crlf[$file] = $raw.Contains("`r`n")
    $content[$file] = Lf $raw
}
$n = 0
foreach ($s in $steps) {
    $n++
    if ($Undo) { $from = $s.New; $to = $s.Old } else { $from = $s.Old; $to = $s.New }
    $text = $content[$s.File]
    if ($text.Contains($to) -and ((-not $Undo) -or (-not $text.Contains($from)))) {
        Write-Host "Step $n  $($s.Name) -> already done, skipped" -ForegroundColor Yellow; continue
    }
    $count = ($text.Length - $text.Replace($from, "").Length) / $from.Length
    if ($count -ne 1) { throw "Step $n $($s.Name): expected 1 match, found $count. Nothing was changed." }
    $content[$s.File] = $text.Replace($from, $to); $changed[$s.File] = $true
    Write-Host "Step $n  $($s.Name) -> OK" -ForegroundColor Green
}
if ($content[$css].Contains($cssBlock) -eq $Undo.IsPresent) {
    if ($Undo) { $content[$css] = $content[$css].Replace($cssBlock, "") } else { $content[$css] += $cssBlock }
    $changed[$css] = $true
}
foreach ($file in $changed.Keys) {
    $out = $content[$file]
    if ($crlf[$file]) { $out = $out.Replace("`n", "`r`n") }
    [System.IO.File]::WriteAllText((Join-Path $root $file), $out, $utf8)
    Write-Host "Saved: $file"
}
Write-Host "Done. Refresh the chat page." -ForegroundColor Cyan