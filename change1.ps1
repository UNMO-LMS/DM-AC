# change6.ps1 - Team Chat: animated typing dots while the other person is typing (shown with demo data).
# Frontend only. Run from the Code2 folder.
# Apply: .\change6.ps1     Undo: .\change6.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

$demo = "frontend\src\api\demo\chatDemo.ts"
$list = "frontend\src\components\chat\MessageList.tsx"
$css  = "frontend\src\components\chat\teamChat.css"

$old1 = @'
import { DEMO_PEOPLE, DEMO_REPLIES, DEMO_ROOMS, type DemoLine } from "./chatDemoData";

'@
$new1 = @'
import { DEMO_PEOPLE, DEMO_REPLIES, DEMO_ROOMS, type DemoLine } from "./chatDemoData";
import { setTyping } from "../../lib/chatTyping";

'@

$old2 = @'
  setTimeout(() => {
    add(room, from, text);
    room.seenAt[from] = Date.now();
'@
$new2 = @'
  const name = person(from)!.fullName;
  setTyping(String(room.id), { name });
  setTimeout(() => {
    const reply = add(room, from, text);
    setTyping(String(room.id), { name, untilMessageId: String(reply.id) });
    room.seenAt[from] = Date.now();
'@

$old3 = @'
import { MessagesSkeleton } from "./ChatSkeleton";

'@
$new3 = @'
import { MessagesSkeleton } from "./ChatSkeleton";
import { TypingIndicator } from "./TypingIndicator";
import { useTyper } from "../../lib/chatTyping";

'@

$old4 = @'
const { messages, messagesPending, currentUserId } = useChat();
'@
$new4 = @'
const { messages, messagesPending, currentUserId, activeConversationId } = useChat();
'@

$old5 = @'
  if (messagesPending) return <MessagesSkeleton />;

'@
$new5 = @'
  const typer = useTyper(activeConversationId);
  const showTyping = !!typer && !messages.some((m) => m.id === typer.untilMessageId);
  useEffect(() => {
    if (showTyping && nearBottomRef.current) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [showTyping]);

  if (messagesPending) return <MessagesSkeleton />;

'@

$old6 = @'
      <div ref={bottomRef} />

'@
$new6 = @'
      {showTyping && !needle && <TypingIndicator name={typer!.name} />}
      <div ref={bottomRef} />

'@

$steps = @(
  @{ Name = "Step 1/8  Demo: import typing store"; File = $demo; Old = $old1; New = $new1 }
  @{ Name = "Step 2/8  Demo: show typing before the reply"; File = $demo; Old = $old2; New = $new2 }
  @{ Name = "Step 3/8  Message list: imports"; File = $list; Old = $old3; New = $new3 }
  @{ Name = "Step 4/8  Message list: room id"; File = $list; Old = $old4; New = $new4 }
  @{ Name = "Step 5/8  Message list: typing state and scroll"; File = $list; Old = $old5; New = $new5 }
  @{ Name = "Step 6/8  Message list: draw the dots"; File = $list; Old = $old6; New = $new6 }
)
$cssBlock = @'

/* Typing indicator: three dots that lift one after another */
.tc-typing { animation: tc-typing-in 200ms ease-out; transform-origin: left bottom; }
.tc-typing-bubble { display: inline-flex; align-items: center; gap: 4px; padding: 12px 14px; background: var(--tc-surface); border: 1px solid var(--tc-border); border-radius: 14px 14px 14px 3px; }
.tc-typing-bubble span { width: 7px; height: 7px; border-radius: 50%; background: var(--tc-subtle); animation: tc-dot 800ms ease-in-out infinite; }
.tc-typing-bubble span:nth-child(2) { animation-delay: 150ms; }
.tc-typing-bubble span:nth-child(3) { animation-delay: 300ms; }
@keyframes tc-typing-in { from { opacity: 0; transform: scale(0.9); } to { opacity: 1; transform: none; } }
@keyframes tc-dot { 0%, 100% { opacity: 0.4; transform: translateY(0); } 50% { opacity: 1; transform: translateY(-4px); } }
@media (prefers-reduced-motion: reduce) { .tc-typing, .tc-typing-bubble span { animation: none; } }

'@

$newFiles = @(
  @{ File = "frontend\src\lib\chatTyping.ts"; Text = @'
import { useSyncExternalStore } from "react";

/** Who is typing in which room. Demo data feeds it today; a live "typing" event can call setTyping the same way. */
export interface Typer {
  name: string;
  /** Set once the reply exists, so the dots stay until that message is on screen. */
  untilMessageId?: string;
}

const EXPIRE_MS = 15_000;
const rooms = new Map<string, Typer>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const listeners = new Set<() => void>();

export function setTyping(roomId: string, typer: Typer | null) {
  clearTimeout(timers.get(roomId));
  if (typer) {
    rooms.set(roomId, typer);
    timers.set(roomId, setTimeout(() => setTyping(roomId, null), EXPIRE_MS));
  } else {
    rooms.delete(roomId);
  }
  listeners.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};

export function useTyper(roomId: string | null): Typer | null {
  return useSyncExternalStore(subscribe, () => (roomId ? (rooms.get(roomId) ?? null) : null));
}

'@ }
  @{ File = "frontend\src\components\chat\TypingIndicator.tsx"; Text = @'
import React from "react";
import { ChatAvatar } from "./ChatAvatar";

export const TypingIndicator: React.FC<{ name: string }> = ({ name }) => (
  <div className="tc-typing flex items-end gap-2 mt-3" role="status" aria-label={`${name} is typing`}>
    <ChatAvatar name={name} size="sm" className="h-fit [&>:first-child]:!w-[22px] [&>:first-child]:!h-[22px]" />
    <div className="tc-typing-bubble">
      <span />
      <span />
      <span />
    </div>
  </div>
);

'@ }
)

# Work in memory first; files are written only if every step matches.
$content = @{}
$crlf = @{}
foreach ($file in @($demo, $list, $css)) {
    $path = Join-Path $root $file
    if (-not (Test-Path $path)) { throw "Not found: $file. Run this from the Code2 folder. Nothing was changed." }
    $raw = [System.IO.File]::ReadAllText($path)
    $crlf[$file] = $raw.Contains("`r`n")
    $content[$file] = $raw.Replace("`r`n", "`n")
}

$changed = @{}
foreach ($s in $steps) {
    $s.Old = $s.Old.Replace("`r`n", "`n"); $s.New = $s.New.Replace("`r`n", "`n")
    if ($Undo) { $from = $s.New; $to = $s.Old } else { $from = $s.Old; $to = $s.New }
    $text = $content[$s.File]
    # New text can contain the old text (and the reverse), so check the target first.
    if ($text.Contains($to) -and ((-not $Undo) -or (-not $text.Contains($from)))) {
        Write-Host "$($s.Name)  -> already done, skipped" -ForegroundColor Yellow
        continue
    }
    $count = ($text.Length - $text.Replace($from, "").Length) / $from.Length
    if ($count -ne 1) { throw "$($s.Name): expected 1 match in $($s.File), found $count. Nothing was changed." }
    $content[$s.File] = $text.Replace($from, $to)
    $changed[$s.File] = $true
    Write-Host "$($s.Name)  -> OK" -ForegroundColor Green
}

$cssBlock = $cssBlock.Replace("`r`n", "`n")
$name = "Step 7/8  Typing dots styles"
if ($content[$css].Contains($cssBlock) -ne $Undo.IsPresent) { Write-Host "$name  -> already done, skipped" -ForegroundColor Yellow }
else {
    if ($Undo) { $content[$css] = $content[$css].Replace($cssBlock, "") } else { $content[$css] = $content[$css] + $cssBlock }
    $changed[$css] = $true
    Write-Host "$name  -> OK" -ForegroundColor Green
}

# New files. An existing file with different content is never overwritten or deleted.
foreach ($f in $newFiles) {
    $f.Text = $f.Text.Replace("`r`n", "`n")
    $path = Join-Path $root $f.File
    if ((Test-Path $path) -and ([System.IO.File]::ReadAllText($path).Replace("`r`n", "`n") -cne $f.Text)) {
        throw "$($f.File) exists with different content. Nothing was changed."
    }
}

foreach ($file in $changed.Keys) {
    $out = $content[$file]
    if ($crlf[$file]) { $out = $out.Replace("`n", "`r`n") }
    [System.IO.File]::WriteAllText((Join-Path $root $file), $out, $utf8)
    Write-Host "Saved: $file"
}

foreach ($f in $newFiles) {
    $path = Join-Path $root $f.File
    $exists = Test-Path $path
    if ($Undo -and $exists) { Remove-Item $path; $changed[$f.File] = $true; Write-Host "Step 8/8  Removed: $($f.File)" }
    elseif ((-not $Undo) -and (-not $exists)) { [System.IO.File]::WriteAllText($path, $f.Text, $utf8); $changed[$f.File] = $true; Write-Host "Step 8/8  New file: $($f.File)" }
}

if ($changed.Count -eq 0) { Write-Host "Nothing to change." -ForegroundColor Yellow }
else { Write-Host "Done. Refresh the chat page." -ForegroundColor Cyan }