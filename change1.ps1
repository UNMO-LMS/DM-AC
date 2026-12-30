# change12.ps1 - Team Chat: reaction pill on the card edge, with a pop animation. Needs change10.
# Frontend only. Run from the Code2 folder.
# Apply: .\change12.ps1     Undo: .\change12.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Lf([string]$s) { $s.Replace("`r`n", "`n") }


$newFiles = [ordered]@{}
$newFiles["frontend\src\components\chat\Reactions.tsx"] = (Lf @'
import React, { useEffect, useRef, useState } from "react";
import { useChat } from "../../contexts/ChatContext";
import type { ChatMessage } from "../../types/chat.types";

type Reaction = ChatMessage["reactions"][number];

/** Pops when it is added or its count changes, not when the chat is first opened. */
const Chip: React.FC<{ reaction: Reaction; mine: boolean; live: boolean; onClick: () => void }> = ({ reaction, mine, live, onClick }) => {
  const count = reaction.count ?? 1;
  const [first] = useState({ count, live });
  const changed = useRef(false);
  if (count !== first.count) changed.current = true;
  return (
    <button type="button" aria-label={`${reaction.emoji} ${count}`} aria-pressed={mine} onClick={onClick} className="tc-react">
      <span key={count} data-emoji={reaction.emoji} className={`tc-react-emoji ${first.live || changed.current ? "tc-react-pop" : ""}`}>
        {reaction.emoji}
      </span>
      {count > 1 && <span>{count}</span>}
    </button>
  );
};

export const Reactions: React.FC<{ message: ChatMessage; isOwn: boolean }> = ({ message, isOwn }) => {
  const { reactToMessage } = useChat();
  const live = useRef(false);
  useEffect(() => {
    live.current = true;
  }, []);

  if (message.reactions.length === 0) return null;

  return (
    <div className={`tc-reacts ${isOwn ? "self-start ml-2" : "self-end mr-2"}`}>
      {message.reactions.map((r) => (
        <Chip
          key={r.emoji}
          reaction={r}
          mine={!!message.myReactions?.includes(r.emoji)}
          live={live.current}
          onClick={() => void reactToMessage(message.id, r.emoji)}
        />
      ))}
    </div>
  );
};

'@
)
$steps = @(
@{ Name = "Bubble: import"; File = "frontend\src\components\chat\MessageBubble.tsx"; Old = (Lf @'
import { DeletedMessage } from "./DeletedMessage";
'@); New = (Lf @'
import { DeletedMessage } from "./DeletedMessage";
import { Reactions } from "./Reactions";
'@) }
@{ Name = "Bubble: reaction handler moved"; File = "frontend\src\components\chat\MessageBubble.tsx"; Old = (Lf @'
const { reactToMessage, participants, messages } = useChat();
'@); New = (Lf @'
const { participants, messages } = useChat();
'@) }
@{ Name = "Bubble: card and pill stacked"; File = "frontend\src\components\chat\MessageBubble.tsx"; Old = (Lf @'
        <div tabIndex={0} className={`group relative flex outline-none ${isOwn ? "justify-end" : "justify-start"}`}>
'@); New = (Lf @'
        <div tabIndex={0} className={`group relative flex flex-col outline-none ${isOwn ? "items-end" : "items-start"}`}>
'@) }
@{ Name = "Bubble: new reaction pill"; File = "frontend\src\components\chat\MessageBubble.tsx"; Old = (Lf @'
        </div>

        {message.reactions.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1 ml-1">
            {message.reactions.map((r) => (
              <button
                key={r.emoji}
                type="button"
                onClick={() => reactToMessage(message.id, r.emoji)}
                className={`h-[18px] flex items-center gap-1 text-[length:var(--tc-text-meta)] px-1.5 rounded-[10px] border transition-colors duration-150 ${
                  message.myReactions?.includes(r.emoji)
                    ? "border-[color-mix(in_srgb,var(--tc-primary)_30%,transparent)] bg-[color-mix(in_srgb,var(--tc-primary)_10%,transparent)] text-[var(--tc-primary)]"
                    : "border-[var(--tc-border)] bg-[var(--tc-chip)] text-[var(--tc-text)]"
                }`}
              >
                {r.emoji} {r.count}
              </button>
            ))}
          </div>
        )}

'@); New = (Lf @'
          {!message.isDeleted && <Reactions message={message} isOwn={isOwn} />}
        </div>

'@) }
)
$css = "frontend\src\components\chat\teamChat.css"
$cssBlock = (Lf @'

/* Reactions: a small pill sitting on the edge of the card */
.tc-reacts { position: relative; z-index: 1; display: flex; gap: 2px; margin-top: -7px; padding: 2px 5px; background: var(--tc-surface, #fff); border: 1px solid var(--tc-border); border-radius: 999px; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.1); }
.tc-react { display: flex; align-items: center; gap: 3px; height: 20px; padding: 0 4px; border-radius: 999px; font-size: var(--tc-text-small); color: var(--tc-text); cursor: pointer; transition: transform 120ms, background-color 150ms; }
.tc-react:hover { transform: scale(1.15); }
.tc-react:active { transform: scale(0.85); }
.tc-react[aria-pressed="true"] { background: var(--tc-primary-soft); color: var(--tc-primary); }
.tc-react-emoji { position: relative; display: inline-block; font-size: 13px; line-height: 1; }
.tc-react-pop { animation: tc-react-pop 600ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.tc-react-pop::after { content: attr(data-emoji); position: absolute; left: 0; top: 0; pointer-events: none; opacity: 0; animation: tc-react-float 800ms ease-out; }
@keyframes tc-react-pop { 0% { transform: scale(0); } 55% { transform: scale(1.7) rotate(-14deg); } 100% { transform: scale(1) rotate(0); } }
@keyframes tc-react-float { 0% { opacity: 0.9; transform: translateY(0) scale(1); } 100% { opacity: 0; transform: translateY(-28px) scale(1.6); } }
@media (prefers-reduced-motion: reduce) { .tc-react, .tc-react-pop, .tc-react-pop::after { animation: none; transition: none; } }

'@
)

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