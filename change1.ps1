# change20.ps1 - Team Chat: No Internet Connection screen.
# Frontend only. Run from the Code2 folder.
# Apply: .\change20.ps1     Undo: .\change20.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Lf([string]$s) { $s.Replace("`r`n", "`n") }


$newFiles = [ordered]@{}
$newFiles["frontend\src\components\chat\OfflineGate.tsx"] = (Lf @'
import React, { useSyncExternalStore } from "react";
import { Button } from "antd";
import { WifiOff } from "lucide-react";
import toast from "react-hot-toast";

const subscribe = (change: () => void) => {
  window.addEventListener("online", change);
  window.addEventListener("offline", change);
  return () => {
    window.removeEventListener("online", change);
    window.removeEventListener("offline", change);
  };
};

/** Covers the messages while the browser is offline. The list stays mounted, so the scroll place is kept. */
export const OfflineGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine);

  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      {children}
      {!online && (
        <div role="status" className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 p-6 text-center bg-[var(--tc-canvas)]">
          <span className="w-10 h-10 mb-1 flex items-center justify-center rounded-lg bg-[var(--tc-surface)] border border-[var(--tc-border)] text-[var(--tc-heading)]">
            <WifiOff className="w-5 h-5" />
          </span>
          <p className="text-base font-semibold text-[var(--tc-heading)]">No Internet Connection</p>
          <p className="max-w-xs text-sm text-[var(--tc-muted)]">It seems you are offline. Check your internet connection and try again.</p>
          <Button
            type="primary"
            size="small"
            className="mt-2"
            onClick={() => {
              if (!navigator.onLine) toast.error("Still offline", { id: "tc-offline" });
              else window.dispatchEvent(new Event("online"));
            }}
          >
            Try Again
          </Button>
        </div>
      )}
    </div>
  );
};

'@)
$steps = @(
@{ Name = "Chat: import"; File = "frontend\src\components\chat\ChatShell.tsx"; Old = (Lf @'
import { MessageList } from "./MessageList";

'@); New = (Lf @'
import { MessageList } from "./MessageList";
import { OfflineGate } from "./OfflineGate";

'@) }
@{ Name = "Full page chat: offline screen"; File = "frontend\src\components\chat\ChatShell.tsx"; Old = (Lf @'
<MessageList query={query ?? ""} />
'@); New = (Lf @'
<OfflineGate><MessageList query={query ?? ""} /></OfflineGate>
'@) }
@{ Name = "Floating chat: offline screen"; File = "frontend\src\components\chat\ChatShell.tsx"; Old = (Lf @'
<MessageList />
'@); New = (Lf @'
<OfflineGate><MessageList /></OfflineGate>
'@) }
@{ Name = "Composer: keep the text while offline"; File = "frontend\src\components\chat\MessageComposer.tsx"; Old = (Lf @'
  const handleSend = useCallback(async () => {
    if (!activeConversationId) return;

'@); New = (Lf @'
  const handleSend = useCallback(async () => {
    if (!activeConversationId || !navigator.onLine) return;

'@) }
)

# Everything is prepared in memory; files are written only if every step matches.
$content = @{}; $crlf = @{}; $changed = @{}
foreach ($file in @(@($steps | ForEach-Object { $_.File }) | Select-Object -Unique)) {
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