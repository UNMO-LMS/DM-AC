# change2.ps1 - Team Chat: message box and @mention bar go to the right end of the page.
# The round AI button moves above the message box on the chat page only. Frontend only.
# Run from the Code2 folder:  .\change2.ps1     (no backups; nothing is written if a check fails)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Lf([string]$s) { $s.Replace("`r`n", "`n") }
$dir = "frontend\src\components"

$steps = @(
@{ File = 'chat\MessageComposer.tsx'; Name = 'full width: props'; Old = (Lf @'
React.FC<{ fullPage?: boolean }> = ({ fullPage }) => {
'@); New = (Lf @'
React.FC<{ fullPage?: boolean }> = () => {
'@) },
@{ File = 'chat\MessageComposer.tsx'; Name = 'full width: padding'; Old = (Lf @'
<div className={`shrink-0 bg-white border-t border-[var(--tc-border)] relative ${fullPage ? "md:pr-[92px]" : ""}`}>
'@); New = (Lf @'
<div className="shrink-0 bg-white border-t border-[var(--tc-border)] relative">
'@) },
@{ File = 'ai\AiAssistantWidget.tsx'; Name = 'AI button above composer'; Old = (Lf @'
          style={{ top }}
        >
          {/* Subtle background glow */}
'@); New = (Lf @'
          style={{ top: location.pathname.startsWith("/app/chat") ? Math.min(top, window.innerHeight - 210) : top }}
        >
          {/* Subtle background glow */}
'@) }
)

$text = @{}; $crlf = @{}; $bad = @(); $changed = @{}
foreach ($s in $steps) {
    $path = Join-Path $root "$dir\$($s.File)"
    if (-not (Test-Path -LiteralPath $path)) { Write-Host "Missing $path. Run this from the Code2 folder." -ForegroundColor Red; exit 1 }
    if (-not $text.ContainsKey($s.File)) {
        $raw = [System.IO.File]::ReadAllText($path, $utf8)
        $crlf[$s.File] = $raw.Contains("`r`n")
        $text[$s.File] = Lf $raw
    }
    if ($text[$s.File].Contains($s.New)) { Write-Host "  already applied: $($s.Name)" -ForegroundColor Yellow; continue }
    $count = $text[$s.File].Split([string[]]@($s.Old), [System.StringSplitOptions]::None).Length - 1
    if ($count -ne 1) { $bad += "$($s.File): $($s.Name) (found $count)"; continue }
    $text[$s.File] = $text[$s.File].Replace($s.Old, $s.New)
    $changed[$s.File] = $true
}
if ($bad.Count) {
    Write-Host "Code does not match, no file was changed:" -ForegroundColor Red
    $bad | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }
    exit 1
}
foreach ($f in $changed.Keys) {
    $body = $text[$f]
    if ($crlf[$f]) { $body = $body.Replace("`n", "`r`n") }
    [System.IO.File]::WriteAllText((Join-Path $root "$dir\$f"), $body, $utf8)
    Write-Host "  updated $f" -ForegroundColor Green
}
Write-Host "Done. Refresh localhost:4000/app/chat" -ForegroundColor Cyan