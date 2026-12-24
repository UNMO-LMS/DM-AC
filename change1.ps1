# change9.ps1 - Team Activity and Upcoming Deadlines below the calendar. Needs change8.
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { $root = $PSScriptRoot }
$src = Join-Path $root 'frontend/src'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$files = @{
  page = Join-Path $src 'pages/calendar/CalendarView.tsx'
  panel = Join-Path $src 'components/calendar/CalendarRightPanel.tsx'
}
$text = @{}; $crlf = @{}
foreach ($k in $files.Keys) {
  $raw = [IO.File]::ReadAllText($files[$k], $utf8)
  $crlf[$k] = $raw.Contains("`r`n")
  $text[$k] = $raw.Replace("`r`n", "`n")
}
if (-not $text.page.Contains('<EventSidebar')) { throw 'Pehle change6 se change8 tak chalayen.' }
if ($text.panel.Contains('section === "feed"')) { Write-Host 'change9 pehle se laga hua hai.'; return }

function Edit($k, [string]$old, [string]$new) {
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  if (-not $text[$k].Contains($old)) { throw "Anchor match nahi hua ($k): $old. Kuch change nahi kiya." }
  $text[$k] = $text[$k].Replace($old, $new)
}

# Module 1: one panel component, two places (data logic unchanged, fetched only by the feed)
Edit panel '  machinistMode?: boolean;' "  machinistMode?: boolean;`n  section: `"timeline`" | `"feed`";"
Edit panel '  machinistMode = false,' "  machinistMode = false,`n  section,"
Edit panel 'if (machinistMode) return;' 'if (machinistMode || section !== "feed") return;'
Edit panel '[machinistMode, allEvents]);' '[machinistMode, section, allEvents]);'
Edit panel 'const [taskSearch, setTaskSearch] = useState("");' "const [taskSearch, setTaskSearch] = useState(`"`");`n  const [showDeadlines, setShowDeadlines] = useState(false);"
Edit panel 'import React, { useEffect, useState } from "react";' @'
import React, { useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { ChevronDown } from "lucide-react";
import { Badge } from "../ui/Badge";
'@

$a = $text.panel.IndexOf('<div className="w-full lg:w-[320px]')
$b = $text.panel.IndexOf('{showAllActivitiesModal && (')
if ($a -lt 0 -or $b -lt $a) { throw 'Panel block nahi mila. Kuch change nahi kiya.' }

# Module 2: activity timeline + collapsible deadlines
$feed = @'
<div className="w-full min-w-0 space-y-4">
      {section === "timeline" && (
        <ScheduleTimeline
          selectedDate={selectedDate}
          events={events}
          onSelectDay={onSelectDay}
          onEventClick={onEventClick}
          onViewAll={() => onViewChange("day")}
        />
      )}

      {section === "feed" && !machinistMode && (
        <MotionConfig reducedMotion="user" transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}>
          <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} aria-label="Team Activity" className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-gray-900">Team Activity</h3>
              <button type="button" onClick={() => setShowAllActivitiesModal(true)} className="text-sm font-medium text-primary hover:underline">View All</button>
            </div>
            {activities.length === 0 ? (
              <p className="py-3 text-sm text-gray-600">No recent activities</p>
            ) : (
              <ol className="ml-4 border-l border-gray-200">
                {activities.map((act) => (
                  <li key={act.id}>
                    <button type="button" onClick={() => handleActivityClick(act)} className="relative flex w-full items-start gap-3 rounded-lg py-2 pr-2 text-left transition-colors hover:bg-gray-50">
                      <EmployeeAvatar
                        name={act.userName || "User"}
                        avatarUrl={act.profileImage || act.avatarUrl || undefined}
                        avatarPresetId={act.avatarPresetId != null ? String(act.avatarPresetId) : null}
                        size="sm"
                        className="!w-8 !h-8 -ml-4 shrink-0 overflow-hidden rounded-full ring-4 ring-white"
                      />
                      <span className="min-w-0 flex-1 text-sm text-gray-800">
                        <span className="font-semibold text-gray-900">{act.userName} </span>
                        {act.action}
                      </span>
                      <span className="shrink-0 text-xs text-gray-600">{act.timeAgo}</span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </motion.section>

          <section aria-label="Upcoming Deadlines" className="border-y border-gray-200">
            <div className="flex items-center gap-3">
              <button type="button" aria-expanded={showDeadlines} onClick={() => setShowDeadlines((v) => !v)} className="flex flex-1 items-center gap-2 py-3 text-left text-base font-semibold text-gray-900">
                <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${showDeadlines ? "rotate-180" : ""}`} />
                Upcoming Deadlines
                <Badge>{upcomingDeadlines.length}</Badge>
              </button>
              <button type="button" onClick={() => setShowAllTasksModal(true)} className="text-sm font-medium text-primary hover:underline">All Tasks</button>
            </div>
            <AnimatePresence initial={false}>
              {showDeadlines && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  {upcomingDeadlines.length === 0 ? (
                    <p className="pb-3 text-sm text-gray-600">No upcoming deadlines</p>
                  ) : (
                    <ul className="divide-y divide-gray-100 pb-2">
                      {upcomingDeadlines.map((dl) => {
                        const due = new Date(dl.startAt);
                        const today = isSameDay(due, new Date());
                        const late = !today && due < new Date();
                        return (
                          <li key={dl.id}>
                            <button type="button" onClick={() => onEventClick(dl)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-gray-100">
                              <span className="w-24 shrink-0 text-gray-600">{due.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
                              <span className="min-w-0 flex-1 truncate font-medium text-gray-900">{dl.title}</span>
                              <Badge variant={late ? "error" : today ? "warning" : "info"}>{late ? "Overdue" : today ? "Due today" : "Upcoming"}</Badge>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </MotionConfig>
      )}


'@
$text.panel = $text.panel.Substring(0, $a) + $feed.Replace("`r`n", "`n") + '      ' + $text.panel.Substring($b)

# Module 3: place both below the calendar
Edit page '<CalendarRightPanel' '<CalendarRightPanel section="timeline"'
$i = $text.page.IndexOf('<EventSidebar')
$j = $text.page.IndexOf('</div>', $i)
if ($j -lt 0) { throw 'Page layout anchor nahi mila. Kuch change nahi kiya.' }
$below = @'

            <div className="mt-4">
              <CalendarRightPanel
                section="feed"
                onSelectDay={(d) => { setSelectedDate(d); setAnchorDate(d); }}
                selectedDate={selectedDate}
                events={filteredByPeople}
                allEvents={allEvents}
                onEventClick={selectEvent}
                onViewChange={setView}
                machinistMode={isMachinistPortalView}
              />
            </div>
'@
$text.page = $text.page.Insert($j + 6, $below.Replace("`r`n", "`n"))

$backup = Join-Path (Split-Path $root -Parent) ('_backup_change9_' + (Get-Date -Format 'yyyyMMdd_HHmmss'))
New-Item -ItemType Directory -Path $backup | Out-Null
foreach ($k in $files.Keys) {
  Copy-Item $files[$k] $backup
  $out = $text[$k]
  if ($crlf[$k]) { $out = $out.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText($files[$k], $out, $utf8)
  Write-Host "Updated: $($files[$k])"
}
Write-Host "Done. Backup: $backup"