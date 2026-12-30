# change18.ps1 - Team Chat: @all in the mention list of group chats.
# Frontend only. Run from the Code2 folder.
# Apply: .\change18.ps1     Undo: .\change18.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Lf([string]$s) { $s.Replace("`r`n", "`n") }
$steps = @(
@{ Name = "@all in the list"; File = "frontend\src\components\chat\MessageComposer.tsx"; Old = (Lf @'
  const isDirect = activeConversation?.type === "direct";

'@); New = (Lf @'
  const isDirect = activeConversation?.type === "direct";
  // In a group, typing @ also offers everyone.
  const options: MentionResult[] =
    !isDirect && _mentionTrigger === "@" && "all".startsWith((mentionQuery ?? "").toLowerCase())
      ? [{ type: "user", id: "all", label: "all", sublabel: "Everyone in this chat" }, ...results]
      : results;

'@) }
@{ Name = "@all notifies everyone"; File = "frontend\src\components\chat\MessageComposer.tsx"; Old = (Lf @'
    if (item.type === "user") {
      insert = `@${item.label} `;

'@); New = (Lf @'
    if (item.type === "user") {
      insert = `@${item.label} `;
      if (item.id === "all") setMentionUserIds(others.map((p) => p.userId));

'@) }
@{ Name = "@all with arrow keys and Enter"; File = "frontend\src\components\chat\MessageComposer.tsx"; Old = (Lf @'
    if (mentionQuery !== null && results.length) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightedIndex((i) => Math.min(i + 1, results.length - 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightedIndex((i) => Math.max(i - 1, 0));
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        insertMention(results[highlightedIndex]);
        return;
      }
    }

'@); New = (Lf @'
    if (mentionQuery !== null && options.length) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightedIndex((i) => Math.min(i + 1, options.length - 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightedIndex((i) => Math.max(i - 1, 0));
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        insertMention(options[highlightedIndex]);
        return;
      }
    }

'@) }
@{ Name = "@all in the dropdown"; File = "frontend\src\components\chat\MessageComposer.tsx"; Old = (Lf @'
                results={results}

'@); New = (Lf @'
                results={options}

'@) }
@{ Name = "Group icon: import"; File = "frontend\src\components\chat\MentionDropdown.tsx"; Old = (Lf @'
import { ChatAvatar } from "./ChatAvatar";

'@); New = (Lf @'
import { ChatAvatar } from "./ChatAvatar";
import { Users } from "lucide-react";

'@) }
@{ Name = "Group icon for @all"; File = "frontend\src\components\chat\MentionDropdown.tsx"; Old = (Lf @'
                {item.type === "user" ? (
                  <ChatAvatar

'@); New = (Lf @'
                {item.id === "all" ? (
                  <span className="w-[22px] h-[22px] shrink-0 rounded-full bg-[var(--tc-input)] flex items-center justify-center text-[var(--tc-primary)]">
                    <Users className="w-3 h-3" />
                  </span>
                ) : item.type === "user" ? (
                  <ChatAvatar

'@) }
)

# Everything is prepared in memory; files are written only if every step matches.
$content = @{}; $crlf = @{}; $changed = @{}
foreach ($file in @(@($steps | ForEach-Object { $_.File }) | Select-Object -Unique)) {
    $path = Join-Path $root $file
    if (-not (Test-Path $path)) { throw "Not found: $file. Run from the Code2 folder. Nothing was changed." }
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
foreach ($file in $changed.Keys) {
    $out = $content[$file]
    if ($crlf[$file]) { $out = $out.Replace("`n", "`r`n") }
    [System.IO.File]::WriteAllText((Join-Path $root $file), $out, $utf8)
    Write-Host "Saved: $file"
}
Write-Host "Done. Refresh the chat page." -ForegroundColor Cyan