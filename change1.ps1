# change10.ps1 - Categories, Team Availability, People below the calendar (no cards). Needs change9.
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { $root = $PSScriptRoot }
$src = Join-Path $root 'frontend/src'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$files = @{
  page = Join-Path $src 'pages/calendar/CalendarView.tsx'
  side = Join-Path $src 'components/calendar/CalendarSidebar.tsx'
}
$text = @{}; $crlf = @{}
foreach ($k in $files.Keys) {
  $raw = [IO.File]::ReadAllText($files[$k], $utf8)
  $crlf[$k] = $raw.Contains("`r`n")
  $text[$k] = $raw.Replace("`r`n", "`n")
}
if (-not $text.page.Contains('section="feed"')) { throw 'Pehle change9.ps1 chalayen.' }
if ($text.side.Contains('section === "team"')) { Write-Host 'change10 pehle se laga hua hai.'; return }

function Edit($k, [string]$old, [string]$new) {
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  if (-not $text[$k].Contains($old)) { throw "Anchor match nahi hua ($k): $old. Kuch change nahi kiya." }
  $text[$k] = $text[$k].Replace($old, $new)
}

# Module 1: one sidebar component, two places (same data logic)
Edit side '  machinistMode?: boolean;' "  machinistMode?: boolean;`n  section: `"picker`" | `"team`";"
Edit side '  machinistMode = false,' "  machinistMode = false,`n  section,"
Edit side 'if (machinistMode) return;' 'if (machinistMode || section !== "team") return;'
Edit side '}, [machinistMode]);' '}, [machinistMode, section]);'
Edit side 'if (machinistMode) {' "if (machinistMode) {`n    if (section === `"team`") return null;"

Edit side '  return (
    <aside className="w-full max-w-full overflow-hidden space-y-5">
      {/* Glass' '  if (section === "picker") {
    return (
      <GlassCalendar
        onCreate={onCreate}
        anchor={anchor}
        selected={selected}
        events={allEvents}
        onSelectDay={onSelectDay}
        onMonthChange={onMonthChange}
      />
    );
  }

  return (
    <aside className="w-full max-w-full overflow-hidden space-y-5">
      {/* Glass'

# Module 2: one flat three-column section instead of cards
$a = $text.side.IndexOf('{/* Glass Calendar Picker */}')
$b = $text.side.IndexOf('{/* Categories Layer Toggle Card */}')
if ($a -lt 0 -or $b -lt $a) { throw 'Sidebar block nahi mila. Kuch change nahi kiya.' }
$grid = "<div className=`"grid md:grid-cols-3 border-y border-gray-200 divide-y md:divide-y-0 md:divide-x divide-gray-200`">`n      "
$text.side = $text.side.Substring(0, $a) + $grid + $text.side.Substring($b)
Edit side '{/* Team Status Detail Modal popup */}' "</div>`n`n      {/* Team Status Detail Modal popup */}"
Edit side 'bg-white rounded-[24px] border border-[#EEEEEF] p-4 shadow-sm' 'min-w-0 py-4 md:px-4'
foreach ($m in 'mb-3', 'mb-2') {
  $text.side = $text.side.Replace("text-xs font-bold text-gray-400 uppercase tracking-wider $m", "text-base font-semibold text-gray-900 $m")
}

# Module 3: page placement (calendar, then these filters, then activity and deadlines)
Edit page '<CalendarSidebar' '<CalendarSidebar section="picker"'
$i = $text.page.IndexOf('<CalendarSidebar')
$j = $text.page.IndexOf('/>', $i)
$team = $text.page.Substring($i, $j + 2 - $i).Replace('section="picker"', 'section="team"')
Edit page '<div className="mt-4">
              <CalendarRightPanel' ("<div className=`"mt-4`">`n              " + $team + "`n            </div>`n`n            " + '<div className="mt-4">
              <CalendarRightPanel')

$backup = Join-Path (Split-Path $root -Parent) ('_backup_change10_' + (Get-Date -Format 'yyyyMMdd_HHmmss'))
New-Item -ItemType Directory -Path $backup | Out-Null
foreach ($k in $files.Keys) {
  Copy-Item $files[$k] $backup
  $out = $text[$k]
  if ($crlf[$k]) { $out = $out.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText($files[$k], $out, $utf8)
  Write-Host "Updated: $($files[$k])"
}
Write-Host "Done. Backup: $backup"