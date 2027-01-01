# change6.ps1 - Calendar: completed events par "Open order details" button hide (sirf frontend)
# Code2 folder se: powershell -ExecutionPolicy Bypass -File .\change6.ps1
$ErrorActionPreference = 'Stop'

$root = if (Test-Path (Join-Path $PSScriptRoot 'frontend/src')) { $PSScriptRoot } else { (Get-Location).Path }
$path = Join-Path $root 'frontend/src/components/calendar/EventSidebar.tsx'
if (-not (Test-Path $path)) { throw "EventSidebar.tsx nahi mila. Script ko Code2 folder mein rakh kar chalayein." }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$code = [IO.File]::ReadAllText($path, $utf8)

if ($code.Contains('isDoneEvent')) { Write-Host "Pehle hi apply ho chuka hai."; return }

$old = 'if (ev.linkedEntityType || ev.linkedPO) return [{ label: "Open order details", icon: ExternalLink, variant: "primary", run: () => p.onEdit(ev) }];'
if (-not $code.Contains($old)) { throw "Code match nahi hua, EventSidebar.tsx badal chuki hai." }

$nl = if ($code.Contains("`r`n")) { "`r`n" } else { "`n" }
$new = @(
  'if (ev.linkedEntityType || ev.linkedPO) {'
  '    const isDoneEvent = ev.isCompleted || (ev.statusOverride || ev.status)?.toLowerCase() === "completed";'
  '    return isDoneEvent ? [] : [{ label: "Open order details", icon: ExternalLink, variant: "primary", run: () => p.onEdit(ev) }];'
  '  }'
) -join $nl

[IO.File]::WriteAllText($path, $code.Replace($old, $new), $utf8)
Write-Host "Done. Browser mein Ctrl+F5 karein." -ForegroundColor Cyan