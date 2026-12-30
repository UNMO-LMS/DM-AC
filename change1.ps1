# change11.ps1 - Team Chat: hold to select in 0.85 sec, and a Select option in the message menu. Needs change10.
# Frontend only. Run from the Code2 folder.
# Apply: .\change11.ps1     Undo: .\change11.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Lf([string]$s) { $s.Replace("`r`n", "`n") }
$steps = @(
@{ Name = "Hold time 0.85 sec"; File = "frontend\src\components\chat\messageSelection.ts"; Old = (Lf @'
const HOLD_MS = 1500;
'@); New = (Lf @'
const HOLD_MS = 850;
'@) }
@{ Name = "Hold time note"; File = "frontend\src\components\chat\messageSelection.ts"; Old = (Lf @'
/** Hold a message row for 1.5s to select it.
'@); New = (Lf @'
/** Hold a message row for 0.85s to select it.
'@) }
@{ Name = "Hold tint timing"; File = "frontend\src\components\chat\teamChat.css"; Old = (Lf @'
transition: background-color 1500ms linear;
'@); New = (Lf @'
transition: background-color 850ms linear;
'@) }
@{ Name = "Menu: select icon"; File = "frontend\src\components\chat\MessageActions.tsx"; Old = (Lf @'
import { ChevronDown, Copy, Forward, Plus, Reply, Trash2 } from "lucide-react";
'@); New = (Lf @'
import { ChevronDown, CircleCheck, Copy, Forward, Plus, Reply, Trash2 } from "lucide-react";
'@) }
@{ Name = "Menu: import"; File = "frontend\src\components\chat\MessageActions.tsx"; Old = (Lf @'
import { hideForMe } from "./hiddenMessages";
'@); New = (Lf @'
import { hideForMe } from "./hiddenMessages";
import { selectMessage } from "./messageSelection";
'@) }
@{ Name = "Menu: Select option"; File = "frontend\src\components\chat\MessageActions.tsx"; Old = (Lf @'
      {item("Reply", <Reply
'@); New = (Lf @'
      {item("Select", <CircleCheck className="w-3.5 h-3.5" />, run(() => selectMessage(message.id)))}
      {item("Reply", <Reply
'@) }
)

# Everything is prepared in memory; files are written only if every step matches.
$content = @{}; $crlf = @{}; $changed = @{}
foreach ($file in @(@($steps | ForEach-Object { $_.File }) | Select-Object -Unique)) {
    $path = Join-Path $root $file
    if (-not (Test-Path $path)) { throw "Not found: $file. Apply change10 first and run from the Code2 folder. Nothing was changed." }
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