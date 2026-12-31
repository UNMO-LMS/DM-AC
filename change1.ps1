# change2.ps1 - New Group: clicking the greyed "Create group" button shows a message. FRONTEND ONLY.
# Needs change1.ps1 first. Run from the Code2 folder:  powershell -ExecutionPolicy Bypass -File .\change2.ps1
$ErrorActionPreference = "Stop"
function Stop-Patch($msg) { Write-Host "STOP: $msg (nothing was changed)." -ForegroundColor Red; exit 1 }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$rel = "frontend\src\components\chat\ComposePanel.tsx"
$path = Join-Path (Get-Location).Path $rel
if (-not (Test-Path -LiteralPath $path)) { Stop-Patch "ComposePanel.tsx not found. Run change1.ps1 first, from the Code2 folder" }
$raw = [System.IO.File]::ReadAllText($path)
$crlf = $raw.Contains("`r`n")
$text = $raw.Replace("`r`n", "`n")
if ($text.Contains("new-group-check")) { Write-Host "Already applied, nothing to do." -ForegroundColor Yellow; exit 0 }

function Edit-Code($step, $old, $new) {
  $old = $old.Replace("`r`n", "`n")
  $i = $script:text.IndexOf($old, [System.StringComparison]::Ordinal)
  if ($i -lt 0) { Stop-Patch "step '$step': expected code not found" }
  $script:text = $script:text.Substring(0, $i) + $new.Replace("`r`n", "`n") + $script:text.Substring($i + $old.Length)
  Write-Host "  ok  $step"
}

Edit-Code "Toast import" `
@'
import { Check, Search, X } from "lucide-react";
'@ `
@'
import { Check, Search, X } from "lucide-react";
import toast from "react-hot-toast";
'@
Edit-Code "Show a message when the group is not ready" `
@'
    if (!canCreate) return;
    setBusy(true);
'@ `
@'
    if (!name.trim() || selected.length < 2) {
      toast.error(!name.trim() ? "Please enter a name for the new group." : "Please select at least 2 members.", {
        id: "new-group-check",
      });
      return;
    }
    setBusy(true);
'@
Edit-Code "Button looks disabled but can be clicked" `
@'
<Button type="primary" className="!font-semibold" loading={busy} disabled={!canCreate} onClick={() => void create()}>
'@ `
@'
<Button
            type="primary"
            className={`!font-semibold ${canCreate ? "" : "!bg-black/[0.04] !border-[#d9d9d9] !text-black/25 !shadow-none"}`}
            loading={busy}
            aria-disabled={!canCreate}
            onClick={() => void create()}
          >
'@

$backup = Join-Path (Get-Location).Path (".patch-backup\change2-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
New-Item -ItemType Directory -Force -Path $backup | Out-Null
Copy-Item -LiteralPath $path -Destination $backup
if ($crlf) { $text = $text.Replace("`n", "`r`n") }
[System.IO.File]::WriteAllText($path, $text, $utf8)
Write-Host "Updated  $rel" -ForegroundColor Green
Write-Host "Done. Backup: $backup" -ForegroundColor Cyan