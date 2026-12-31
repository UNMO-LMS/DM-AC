# change3.ps1 - Group notice in the chat: created, members added, Tap to learn more. FRONTEND ONLY.
# Run from the Code2 folder:  powershell -ExecutionPolicy Bypass -File .\change3.ps1
$ErrorActionPreference = "Stop"
function Stop-Patch($msg) { Write-Host "STOP: $msg (nothing was changed)." -ForegroundColor Red; exit 1 }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$newRel = "frontend\src\components\chat\GroupIntro.tsx"
$files = @{}
$crlf = @{}
if (-not (Test-Path -LiteralPath (Join-Path $root "frontend\src\components\chat\MessageList.tsx"))) { Stop-Patch "MessageList.tsx not found. Run this from the Code2 folder" }
if (Test-Path -LiteralPath (Join-Path $root $newRel)) { Write-Host "Already applied, nothing to do." -ForegroundColor Yellow; exit 0 }

function Edit-Code($step, $rel, $old, $new) {
  if (-not $files.ContainsKey($rel)) {
    $raw = [System.IO.File]::ReadAllText((Join-Path $root $rel))
    $crlf[$rel] = $raw.Contains("`r`n")
    $files[$rel] = $raw.Replace("`r`n", "`n")
  }
  $old = $old.Replace("`r`n", "`n")
  $text = $files[$rel]
  $i = $text.IndexOf($old, [System.StringComparison]::Ordinal)
  if ($i -lt 0) { Stop-Patch "step '$step': expected code not found" }
  $files[$rel] = $text.Substring(0, $i) + $new.Replace("`r`n", "`n") + $text.Substring($i + $old.Length)
  Write-Host "  ok  $step"
}

$notice = @'
import React from "react";
import { Info, Users } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { uniquePeople } from "./uniquePeople";

const pill = "max-w-[85%] text-center leading-snug text-[length:var(--tc-text-body)] bg-[var(--tc-surface)] border border-[var(--tc-divider)] rounded-xl px-3 py-1.5 shadow-xs";

/** Notice at the top of a group thread: the group, its members, and where to read more. */
export const GroupIntro: React.FC<{ onShowInfo?: () => void }> = ({ onShowInfo }) => {
  const { activeConversation, participants, currentUserId } = useChat();
  if (activeConversation?.type !== "group") return null;

  const others = uniquePeople(participants).filter((p) => String(p.userId) !== String(currentUserId));
  const names = ["You", ...others.map((p) => p.fullName)];

  return (
    <div className="flex flex-col items-center gap-2 mb-4">
      <div className={`${pill} text-[var(--tc-heading)] font-semibold`}>
        <Users className="inline w-3.5 h-3.5 mr-1.5 align-[-3px] text-[var(--tc-primary)]" />
        Group &ldquo;{activeConversation.displayName}&rdquo; was created
      </div>
      {others.length > 0 && (
        <div className={`${pill} text-[var(--tc-muted)]`}>
          Members added ({names.length}): {names.join(", ")}
        </div>
      )}
      <div className={`${pill} text-[var(--tc-muted)]`}>
        <Info className="inline w-3.5 h-3.5 mr-1.5 align-[-3px]" />
        Only members of this group can chat here.
        {onShowInfo && (
          <button type="button" onClick={onShowInfo} className="ml-1 font-semibold text-[var(--tc-primary)] cursor-pointer hover:underline">
            Tap to learn more
          </button>
        )}
      </div>
    </div>
  );
};
'@

Edit-Code "Message list: import notice" "frontend\src\components\chat\MessageList.tsx" `
@'
import { useHidden } from "./hiddenMessages";
'@ `
@'
import { useHidden } from "./hiddenMessages";
import { GroupIntro } from "./GroupIntro";
'@
Edit-Code "Message list: accept Tap to learn more" "frontend\src\components\chat\MessageList.tsx" `
@'
export const MessageList: React.FC<{ query?: string }> = ({ query = "" }) => {
'@ `
@'
export const MessageList: React.FC<{ query?: string; onShowInfo?: () => void }> = ({ query = "", onShowInfo }) => {
'@
Edit-Code "Message list: show notice above messages" "frontend\src\components\chat\MessageList.tsx" `
@'
      {needle && visible.length === 0 ? (
'@ `
@'
      {!needle && <GroupIntro onShowInfo={onShowInfo} />}
      {needle && visible.length === 0 ? (
'@
Edit-Code "Message list: fit 'Say hello' under the notice" "frontend\src\components\chat\MessageList.tsx" `
@'
<div className="h-full flex items-center justify-center text-[length:var(--tc-text-body)] text-slate-500">
'@ `
@'
<div className="py-10 flex items-center justify-center text-[length:var(--tc-text-body)] text-slate-500">
'@
Edit-Code "Chat screen: open group info" "frontend\src\components\chat\ChatShell.tsx" `
@'
<MessageList query={query ?? ""} />
'@ `
@'
<MessageList query={query ?? ""} onShowInfo={panelOpen ? undefined : togglePanel} />
'@

$backup = Join-Path $root (".patch-backup\change3-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
New-Item -ItemType Directory -Force -Path $backup | Out-Null
foreach ($rel in @($files.Keys)) {
  $path = Join-Path $root $rel
  Copy-Item -LiteralPath $path -Destination $backup
  $text = $files[$rel]
  if ($crlf[$rel]) { $text = $text.Replace("`n", "`r`n") }
  [System.IO.File]::WriteAllText($path, $text, $utf8)
  Write-Host "Updated  $rel" -ForegroundColor Green
}
[System.IO.File]::WriteAllText((Join-Path $root $newRel), $notice.Replace("`r`n", "`n") + "`n", $utf8)
Write-Host "Created  $newRel" -ForegroundColor Green
Write-Host "Done. Backup: $backup" -ForegroundColor Cyan