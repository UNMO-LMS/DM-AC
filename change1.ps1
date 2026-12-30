# change19.ps1 - Team Chat: new double tick icon for delivered and read messages.
# Frontend only. Run from the Code2 folder.
# Apply: .\change19.ps1     Undo: .\change19.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Lf([string]$s) { $s.Replace("`r`n", "`n") }


$newFiles = [ordered]@{}
$newFiles["frontend\src\components\chat\CheckAllIcon.tsx"] = (Lf @'
import React, { useId } from "react";

/** Double tick (Material Line "check all"). Each copy needs its own mask id. */
export const CheckAllIcon: React.FC<{ className?: string }> = ({ className }) => {
  const mask = `tc-ticks-${useId().replace(/:/g, "")}`;
  return (
    <svg className={className} style={{ width: 15, height: 15, flexShrink: 0 }} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <mask id={mask}>
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path stroke="#fff" strokeWidth="2" d="M2 13.5l4 4l10.75 -10.75" />
            <path stroke="#000" strokeWidth="6" d="M7.5 13.5l4 4l10.75 -10.75" />
          </g>
        </mask>
      </defs>
      <path fill="currentColor" d="M0 0h24v24H0z" mask={`url(#${mask})`} />
      <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M7.5 13.5l4 4l10.75 -10.75" />
    </svg>
  );
};

'@)
$steps = @(
@{ Name = "Message ticks"; File = "frontend\src\components\chat\MessageBubble.tsx"; Old = (Lf @'
import { Check, CheckCheck, Download, FileText } from "lucide-react";
'@); New = (Lf @'
import { Check, Download, FileText } from "lucide-react";
import { CheckAllIcon as CheckCheck } from "./CheckAllIcon";
'@) }
@{ Name = "Chat list ticks"; File = "frontend\src\components\chat\ConversationListItem.tsx"; Old = (Lf @'
import { Check, CheckCheck } from "lucide-react";
'@); New = (Lf @'
import { Check } from "lucide-react";
import { CheckAllIcon as CheckCheck } from "./CheckAllIcon";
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