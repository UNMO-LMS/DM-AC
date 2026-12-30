# change21.ps1 - Team Chat: shining typing text and animated Online in the chat header.
# Frontend only. Run from the Code2 folder.
# Apply: .\change21.ps1     Undo: .\change21.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Lf([string]$s) { $s.Replace("`r`n", "`n") }


$newFiles = [ordered]@{}
$newFiles["frontend\src\components\chat\PresenceLine.tsx"] = (Lf @'
import React from "react";
import { useChat } from "../../contexts/ChatContext";
import { useTyper } from "../../lib/chatTyping";

/** Header subtitle: shining "typing..." while someone types, a repeating letter flip for "Online". */
export const PresenceLine: React.FC<{ conversationId: string; group: boolean; text: string }> = ({ conversationId, group, text }) => {
  const typer = useTyper(conversationId);
  const { messages } = useChat();

  if (typer && !messages.some((m) => m.id === typer.untilMessageId))
    return <span className="tc-shine">{group ? `${typer.name} is typing...` : "typing..."}</span>;

  if (text !== "Online") return <>{text}</>;

  return (
    <span aria-label={text}>
      {text.split("").map((char, i) => (
        <span key={i} aria-hidden="true" className="tc-flip" style={{ animationDelay: `${i * 80}ms` }}>
          {char}
        </span>
      ))}
    </span>
  );
};

'@)
$steps = @(
@{ Name = "Header: import"; File = "frontend\src\components\chat\ChatHeader.tsx"; Old = (Lf @'
import { ConversationAvatar } from "./ConversationAvatar";

'@); New = (Lf @'
import { ConversationAvatar } from "./ConversationAvatar";
import { PresenceLine } from "./PresenceLine";

'@) }
@{ Name = "Header: typing and online"; File = "frontend\src\components\chat\ChatHeader.tsx"; Old = (Lf @'
            {subtitle}

'@); New = (Lf @'
            <PresenceLine conversationId={activeConversation.id} group={isGroup} text={subtitle} />

'@) }
)
$css = "frontend\src\components\chat\teamChat.css"
$cssBlock = (Lf @'

/* Header presence: shining "typing..." and a letter flip for "Online" every 4.5s */
.tc-shine { background: linear-gradient(110deg, #15803d 35%, #bbf7d0 50%, #15803d 65%) 0 0 / 200% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; font-weight: 600; animation: tc-shine 1.6s linear infinite; }
.tc-flip { display: inline-block; animation: tc-flip 4.5s ease-out infinite backwards; }
@keyframes tc-shine { from { background-position: 200% 0; } to { background-position: 0 0; } }
@keyframes tc-flip { 0% { transform: rotateX(-90deg); opacity: 0; } 11%, 100% { transform: rotateX(0); opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .tc-flip { animation: none; } .tc-shine { animation: none; color: #15803d; } }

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
foreach ($file in $newFiles.Keys) {
    $path = Join-Path $root $file
    if ($Undo) { if (Test-Path $path) { Remove-Item $path; Write-Host "Removed: $file" } }
    else { [System.IO.File]::WriteAllText($path, $newFiles[$file], $utf8); Write-Host "Written: $file" }
}
Write-Host "Done. Refresh the chat page." -ForegroundColor Cyan