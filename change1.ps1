# change17.ps1 - Team Chat: centre the number in the unread badge.
# Frontend only. Run from the Code2 folder.
# Apply: .\change17.ps1     Undo: .\change17.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Lf([string]$s) { $s.Replace("`r`n", "`n") }
$steps = @(
@{ Name = "Unread badge markup"; File = "frontend\src\components\chat\ConversationListItem.tsx"; Old = (Lf @'
            <span className="min-w-[14px] h-[14px] px-1 flex items-center justify-center rounded-full bg-[var(--tc-primary)] text-white text-[length:var(--tc-text-meta)] font-bold shrink-0">
              {conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}
            </span>

'@); New = (Lf @'
            <span className="tc-badge">
              <span>{conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}</span>
            </span>

'@) }
)
$css = "frontend\src\components\chat\teamChat.css"
$cssBlock = (Lf @'

/* Unread count: the digit sits in the middle of the circle */
.tc-badge { flex-shrink: 0; display: inline-grid; place-items: center; min-width: 17px; height: 17px; padding: 0 4px; border-radius: 999px; background: var(--tc-primary); color: #fff; font-size: var(--tc-text-meta); font-weight: 700; text-align: center; }
.tc-badge > span { display: block; line-height: 1; text-box: trim-both cap alphabetic; }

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