# change2.ps1 - Calendar sidebar open/close animation smooth (frontend only)
# Run from project root:  powershell -ExecutionPolicy Bypass -File .\change2.ps1
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Decode([string]$s) { [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($s)) }
$pending = [ordered]@{}

function Read-Source([string]$rel) {
    $path = Join-Path $root $rel
    if (-not (Test-Path -LiteralPath $path)) { throw "File not found: $rel  (script project root se chalayein)" }
    [IO.File]::ReadAllText($path, $utf8)
}
function Edit-Source([string]$rel, [object[]]$pairs, [string]$append) {
    $raw = Read-Source $rel
    if ($raw.Contains('change2: smooth sidebar') -or $raw.Contains('const toggleSide')) { return }
    $crlf = $raw.Contains("`r`n")
    $text = $raw.Replace("`r`n", "`n")
    foreach ($p in $pairs) {
        $old = Decode $p[0]
        $at = $text.IndexOf($old, [StringComparison]::Ordinal)
        if ($at -lt 0) { throw "Code match nahi hua: $rel. Koi file change nahi hui." }
        $text = $text.Substring(0, $at) + (Decode $p[1]) + $text.Substring($at + $old.Length)
    }
    if ($append) { $text = $text.TrimEnd() + "`n`n" + (Decode $append) }
    if ($crlf) { $text = $text.Replace("`n", "`r`n") }
    $pending[$rel] = $text
}

Edit-Source 'frontend/src/pages/calendar/CalendarView.tsx' @(
    @('aW1wb3J0IFJlYWN0LCB7IHN0YXJ0VHJhbnNpdGlvbiwgdXNlQ2FsbGJhY2ssIHVzZUVmZmVjdCwgdXNlUmVmLCB1c2VTdGF0ZSB9IGZyb20gInJlYWN0Ijs=', 'aW1wb3J0IFJlYWN0LCB7IHN0YXJ0VHJhbnNpdGlvbiwgdXNlQ2FsbGJhY2ssIHVzZUVmZmVjdCwgdXNlTGF5b3V0RWZmZWN0LCB1c2VSZWYsIHVzZVN0YXRlIH0gZnJvbSAicmVhY3QiOw=='),
    @('ICBjb25zdCBbc2lkZU9wZW4sIHNldFNpZGVPcGVuXSA9IHVzZVN0YXRlKCgpID0+IHdpbmRvdy5pbm5lcldpZHRoID49IDEyMDApOwo=', 'ICBjb25zdCBbc2lkZU9wZW4sIHNldFNpZGVPcGVuXSA9IHVzZVN0YXRlKCgpID0+IHdpbmRvdy5pbm5lcldpZHRoID49IDEyMDApOwogIC8vIFNpZGViYXIgdG9nZ2xlOiBsYXlvdXQgZWsgZGFmYSBiYWRhbHRhIGhhaSwgcGhpciBib2FyZCBzaXJmIHRyYW5zZm9ybSBzZSBzbGlkZSBob3RhIGhhaQogIGNvbnN0IG1haW5SZWYgPSB1c2VSZWY8SFRNTERpdkVsZW1lbnQ+KG51bGwpOwogIGNvbnN0IG1haW5Gcm9tID0gdXNlUmVmPG51bWJlciB8IG51bGw+KG51bGwpOwogIGNvbnN0IHRvZ2dsZVNpZGUgPSAoKSA9PiB7CiAgICBtYWluRnJvbS5jdXJyZW50ID0gbWFpblJlZi5jdXJyZW50Py5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKS5sZWZ0ID8/IG51bGw7CiAgICBzZXRTaWRlT3BlbigobykgPT4gIW8pOwogIH07CiAgdXNlTGF5b3V0RWZmZWN0KCgpID0+IHsKICAgIGNvbnN0IGVsID0gbWFpblJlZi5jdXJyZW50OwogICAgY29uc3QgZnJvbSA9IG1haW5Gcm9tLmN1cnJlbnQ7CiAgICBtYWluRnJvbS5jdXJyZW50ID0gbnVsbDsKICAgIGlmICghZWwgfHwgZnJvbSA9PT0gbnVsbCB8fCB3aW5kb3cubWF0Y2hNZWRpYSgiKHByZWZlcnMtcmVkdWNlZC1tb3Rpb246IHJlZHVjZSkiKS5tYXRjaGVzKSByZXR1cm47CiAgICBjb25zdCBkeCA9IGZyb20gLSBlbC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKS5sZWZ0OwogICAgaWYgKCFkeCkgcmV0dXJuOwogICAgY29uc3Qgc2xpZGUgPSBlbC5hbmltYXRlKFt7IHRyYW5zZm9ybTogYHRyYW5zbGF0ZVgoJHtkeH1weClgIH0sIHsgdHJhbnNmb3JtOiAibm9uZSIgfV0sIHsgZHVyYXRpb246IDI4MCwgZWFzaW5nOiAiY3ViaWMtYmV6aWVyKC4yLCAwLCAwLCAxKSIgfSk7CiAgICByZXR1cm4gKCkgPT4gc2xpZGUuY2FuY2VsKCk7CiAgfSwgW3NpZGVPcGVuXSk7Cg=='),
    @('b25DbGljaz17KCkgPT4gc2V0U2lkZU9wZW4oKG8pID0+ICFvKX0+', 'b25DbGljaz17dG9nZ2xlU2lkZX0+'),
    @('PGRpdiBjbGFzc05hbWU9ImZsZXggZmxleC1jb2wgbGc6ZmxleC1yb3cgZ2FwLTYgZmxleC0xIG1pbi13LTAiPg==', 'PGRpdiBjbGFzc05hbWU9ImdjLWJvZHkgZmxleCBmbGV4LWNvbCBsZzpmbGV4LXJvdyBnYXAtNiBmbGV4LTEgbWluLXctMCI+'),
    @('PGRpdiBjbGFzc05hbWU9ImZsZXgtMSBmbGV4IGZsZXgtY29sIG1pbi13LTAgbWluLWgtMCI+', 'PGRpdiByZWY9e21haW5SZWZ9IGNsYXNzTmFtZT0iZmxleC0xIGZsZXggZmxleC1jb2wgbWluLXctMCBtaW4taC0wIj4=')
) ''

Edit-Source 'frontend/src/pages/calendar/calendarOutlook.css' @(
    ,@('QG1lZGlhIChtaW4td2lkdGg6IDEwMjRweCkgewogIC5jYWx4LmNhbHgtc2ltcGxlLmNhbHgtb3V0bG9vay5jYWx4LWdjLmNhbHgtZ2MuY2FseC1nYy5jYWx4LWdjLmNhbHgtZ2MgLmdjLXNpZGUgeyBvdmVyZmxvdzogY2xpcDsgYW5pbWF0aW9uOiBub25lOyB0cmFuc2l0aW9uOiB3aWR0aCAuM3MgZWFzZSwgcGFkZGluZyAuM3MgZWFzZSwgbWFyZ2luIC4zcyBlYXNlLCBvcGFjaXR5IC4yNXMgZWFzZSwgdmlzaWJpbGl0eSAuM3M7IH0KICAuY2FseC5jYWx4LXNpbXBsZS5jYWx4LW91dGxvb2suY2FseC1nYy5jYWx4LWdjLmNhbHgtZ2MuY2FseC1nYy5jYWx4LWdjLmNhbHgtZ2MgLmdjLXNpZGUuaXMtY2xvc2VkIHsgZGlzcGxheTogZmxleDsgd2lkdGg6IDA7IG1pbi13aWR0aDogMDsgcGFkZGluZy1pbmxpbmU6IDA7IG1hcmdpbi1yaWdodDogLTI0cHg7IGJvcmRlcjogMDsgb3BhY2l0eTogMDsgdmlzaWJpbGl0eTogaGlkZGVuOyB9Cn0KCg==', 'Lyogc2lkZWJhciBzbGlkZSBydWxlcyBmaWxlIGtlIGFha2hpciBtZWluIGhhaW4gKGNoYW5nZTIpICovCgo=')
) 'LyogY2hhbmdlMjogc21vb3RoIHNpZGViYXIgdG9nZ2xlIChzaXJmIHRyYW5zZm9ybSBhbmltYXRlIGhvdGEgaGFpKSAqLwouY2FseC5jYWx4LW91dGxvb2sgLmdjLWJvZHkgeyBwb3NpdGlvbjogcmVsYXRpdmU7IG92ZXJmbG93LXg6IGNsaXA7IH0KLmNhbHguY2FseC5jYWx4LmNhbHguY2FseC5jYWx4LmNhbHguY2FseC5jYWx4LmNhbHguY2FseC5jYWx4IC5nYy1zaWRlIHsgYW5pbWF0aW9uOiBub25lOyB0cmFuc2l0aW9uOiB0cmFuc2Zvcm0gLjI4cyBjdWJpYy1iZXppZXIoLjIsIDAsIDAsIDEpLCB2aXNpYmlsaXR5IC4yOHM7IH0KQG1lZGlhIChtaW4td2lkdGg6IDEwMjRweCkgewogIC5jYWx4LmNhbHguY2FseC5jYWx4LmNhbHguY2FseC5jYWx4LmNhbHguY2FseC5jYWx4LmNhbHguY2FseCAuZ2Mtc2lkZSB7IHBvc2l0aW9uOiByZWxhdGl2ZTsgei1pbmRleDogMjsgd2lkdGg6IDI3MHB4OyBwYWRkaW5nOiAxMHB4IDEycHg7IH0KICAuY2FseC5jYWx4LmNhbHguY2FseC5jYWx4LmNhbHguY2FseC5jYWx4LmNhbHguY2FseC5jYWx4LmNhbHggLmdjLXNpZGUuaXMtY2xvc2VkIHsgZGlzcGxheTogZmxleDsgbWFyZ2luLXJpZ2h0OiAtMjk0cHg7IHRyYW5zZm9ybTogdHJhbnNsYXRlWCgtMjk0cHgpOyB2aXNpYmlsaXR5OiBoaWRkZW47IHBvaW50ZXItZXZlbnRzOiBub25lOyB9Cn0KQG1lZGlhIChtYXgtd2lkdGg6IDEwMjNweCkgewogIC5jYWx4LmNhbHguY2FseC5jYWx4LmNhbHguY2FseC5jYWx4LmNhbHguY2FseC5jYWx4LmNhbHguY2FseCAuZ2Mtc2lkZS5pcy1jbG9zZWQgeyBkaXNwbGF5OiBmbGV4OyBwb3NpdGlvbjogZml4ZWQ7IHotaW5kZXg6IDExMDsgdG9wOiA5OHB4OyBib3R0b206IDA7IGxlZnQ6IDA7IHdpZHRoOiBtaW4oMjgwcHgsIDg1dncpOyBvdmVyZmxvdy15OiBhdXRvOyBwYWRkaW5nOiAxNnB4OyB0cmFuc2Zvcm06IHRyYW5zbGF0ZVgoLTEwMCUpOyB2aXNpYmlsaXR5OiBoaWRkZW47IHBvaW50ZXItZXZlbnRzOiBub25lOyB9Cn0KQG1lZGlhIChtYXgtd2lkdGg6IDYzOXB4KSB7CiAgLmNhbHguY2FseC5jYWx4LmNhbHguY2FseC5jYWx4LmNhbHguY2FseC5jYWx4LmNhbHguY2FseC5jYWx4IC5nYy1zaWRlLmlzLWNsb3NlZCB7IHRvcDogMTM4cHg7IH0KfQpAbWVkaWEgKHByZWZlcnMtcmVkdWNlZC1tb3Rpb246IHJlZHVjZSkgewogIC5jYWx4LmNhbHguY2FseC5jYWx4LmNhbHguY2FseC5jYWx4LmNhbHguY2FseC5jYWx4LmNhbHguY2FseCAuZ2Mtc2lkZSB7IHRyYW5zaXRpb246IG5vbmU7IH0KfQo='

$backup = Join-Path (Split-Path $root -Parent) ('_backup_change2_' + (Get-Date -Format 'yyyyMMdd_HHmmss'))
foreach ($rel in $pending.Keys) {
    $path = Join-Path $root $rel
    $copy = Join-Path $backup $rel
    New-Item -ItemType Directory -Force -Path (Split-Path $copy) | Out-Null
    Copy-Item -LiteralPath $path -Destination $copy
    [IO.File]::WriteAllText($path, $pending[$rel], $utf8)
    Write-Host "  updated: $rel"
}
if ($pending.Count) { Write-Host "Done. Backup: $backup" -ForegroundColor Green }
else { Write-Host 'Already applied, koi change nahi.' -ForegroundColor Yellow }