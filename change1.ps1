# change4.ps1 - Multi-month date picker with range events (needs change3)
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change4.ps1
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { $root = $PSScriptRoot }
$src = Join-Path $root 'frontend/src'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$files = @{
  page = Join-Path $src 'pages/calendar/CalendarView.tsx'
  bar = Join-Path $src 'components/calendar/CalendarToolbar.tsx'
}
$text = @{}; $crlf = @{}
foreach ($k in $files.Keys) {
  $raw = [IO.File]::ReadAllText($files[$k], $utf8)
  $crlf[$k] = $raw.Contains("`r`n")
  $text[$k] = $raw.Replace("`r`n", "`n")
}
if (-not $text.page.Contains('calendarSimple.css')) { throw 'Pehle change3.ps1 chalayen.' }
if ($text.page.Contains('DateJumper')) { Write-Host 'change4 pehle se laga hua hai.'; return }

function Edit($k, [string]$old, [string]$new) {
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  $n = $text[$k].Split([string[]]@($old), [StringSplitOptions]::None).Length - 1
  if ($n -ne 1) { throw "Anchor match nahi hua ($k, $n): $old. Kuch change nahi kiya." }
  $text[$k] = $text[$k].Replace($old, $new)
}

Edit bar '  onToggleFilters: () => void;' "  onToggleFilters: () => void;`n  renderTitle: (title: string) => React.ReactNode;"
Edit bar '<h2 className="text-xl text-gray-800">{title}</h2>' '{p.renderTitle(title)}'

Edit page 'import "./calendarSimple.css";' "import `"./calendarSimple.css`";`nimport { DateJumper } from `"../../components/calendar/DateJumper`";"
Edit page 'onToggleFilters={() => setShowFilters(!showFilters)}' @'
onToggleFilters={() => setShowFilters(!showFilters)}
                  renderTitle={(title) => (
                    <DateJumper
                      title={title}
                      selected={selectedDate}
                      events={filteredByPeople}
                      onOpenDay={(d) => {
                        setSelectedDate(d);
                        setAnchorDate(d);
                        setView("day");
                      }}
                      onEventClick={isMachinistPortalView ? () => { } : openEdit}
                    />
                  )}
'@

$jumper = @'
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import {
  addDays, addMonths, canNavigateToMonth, eventOccursOnDay, formatDateKey, getCalendarNavBounds,
  isSameDay, isToday, isWithinCalendarNavBounds, startOfWeek,
} from "../../lib/calendarUtils";
import type { CalendarEvent } from "../../types/calendar.types";

interface Props {
  title: string;
  selected: Date;
  events: CalendarEvent[];
  onOpenDay: (d: Date) => void;
  onEventClick: (ev: CalendarEvent) => void;
}

const firstOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const short = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function DateJumper({ title, selected, events, onOpenDay, onEventClick }: Props) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => firstOfMonth(selected));
  const [from, setFrom] = useState(selected);
  const [to, setTo] = useState<Date | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const { minYear, maxYear } = getCalendarNavBounds();

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const toggle = () => {
    if (!open) {
      setMonth(firstOfMonth(selected));
      setFrom(selected);
      setTo(null);
    }
    setOpen(!open);
  };

  // First click starts a range, second click ends it.
  const pick = (day: Date) => {
    if (to || day < from) {
      setFrom(day);
      setTo(null);
    } else if (!isSameDay(day, from)) {
      setTo(day);
    }
  };

  const end = to ?? from;
  const rangeDays: Date[] = [];
  if (open) for (let d = from; d <= end; d = addDays(d, 1)) rangeDays.push(d);
  const found = events
    .filter((e) => rangeDays.some((d) => eventOccursOnDay(e, d)))
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  const move = (n: number) => {
    const next = addMonths(month, n);
    if (canNavigateToMonth(next)) setMonth(firstOfMonth(next));
  };

  return (
    <div ref={ref} className="relative">
      <button type="button" aria-expanded={open} onClick={toggle} className="flex items-center gap-1 rounded-lg px-2 py-1 text-xl text-gray-800 hover:bg-gray-100">
        {title} <ChevronDown className="w-4 h-4" />
      </button>

      {open && (
        <div role="dialog" aria-label="Choose dates" className="absolute left-0 top-full z-40 mt-2 w-[18rem] md:w-[34rem] max-w-[92vw] rounded-xl border border-gray-200 bg-white p-3 shadow-xl">
          <div className="flex items-center justify-between gap-2 mb-2">
            <button type="button" aria-label="Previous month" onClick={() => move(-1)} className="p-1 rounded-full hover:bg-gray-100"><ChevronLeft className="w-4 h-4" /></button>
            <div className="flex gap-2">
              <select aria-label="Month" value={month.getMonth()} onChange={(e) => setMonth(new Date(month.getFullYear(), Number(e.target.value), 1))} className="rounded-lg border border-gray-200 px-2 py-1 text-sm">
                {Array.from({ length: 12 }, (_, m) => (
                  <option key={m} value={m}>{new Date(2026, m, 1).toLocaleDateString("en-GB", { month: "long" })}</option>
                ))}
              </select>
              <select aria-label="Year" value={month.getFullYear()} onChange={(e) => setMonth(new Date(Number(e.target.value), month.getMonth(), 1))} className="rounded-lg border border-gray-200 px-2 py-1 text-sm">
                {Array.from({ length: maxYear - minYear + 1 }, (_, i) => (
                  <option key={i} value={minYear + i}>{minYear + i}</option>
                ))}
              </select>
            </div>
            <button type="button" aria-label="Next month" onClick={() => move(1)} className="p-1 rounded-full hover:bg-gray-100"><ChevronRight className="w-4 h-4" /></button>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {[0, 1].map((offset) => {
              const first = firstOfMonth(addMonths(month, offset));
              const start = startOfWeek(first);
              return (
                <div key={offset} className={offset ? "hidden md:block" : ""}>
                  <p className="text-center text-sm font-medium mb-1">{first.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</p>
                  <div className="grid grid-cols-7 text-center text-xs">
                    {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} className="py-1 text-gray-400">{d}</span>)}
                    {Array.from({ length: 42 }, (_, i) => {
                      const day = addDays(start, i);
                      if (day.getMonth() !== first.getMonth()) return <span key={i} />;
                      const edge = isSameDay(day, from) || isSameDay(day, end);
                      const inside = day > from && day < end;
                      const busy = events.some((e) => eventOccursOnDay(e, day));
                      return (
                        <button
                          key={i}
                          type="button"
                          aria-label={formatDateKey(day)}
                          aria-pressed={edge || inside}
                          disabled={!isWithinCalendarNavBounds(day)}
                          onClick={() => pick(day)}
                          className={`relative h-8 disabled:opacity-30 ${edge ? "rounded-lg bg-[#9E0000] text-white" : inside ? "bg-red-50" : "rounded-lg hover:bg-gray-100"} ${isToday(day) && !edge ? "font-bold text-[#9E0000]" : ""}`}
                        >
                          {day.getDate()}
                          {busy && <span className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full ${edge ? "bg-white" : "bg-[#9E0000]"}`} />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-3 border-t border-gray-100 pt-2">
            <div className="flex items-center justify-between gap-2 text-xs text-gray-500">
              <span>{short(from)}{to ? ` to ${short(to)}` : ""} ({found.length} items)</span>
              <button type="button" onClick={() => { onOpenDay(from); setOpen(false); }} className="rounded-full bg-[#9E0000] px-3 py-1.5 font-semibold text-white">Open day</button>
            </div>
            <ul className="mt-2 max-h-40 overflow-y-auto">
              {found.map((ev) => (
                <li key={ev.id}>
                  <button type="button" onClick={() => { setOpen(false); onEventClick(ev); }} className="flex w-full justify-between gap-3 rounded px-2 py-1 text-left text-sm hover:bg-gray-100">
                    <span className="truncate">{ev.linkedPO?.itemName || ev.title}</span>
                    <span className="shrink-0 text-xs text-gray-400">{short(new Date(ev.startAt))}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
'@

$backup = Join-Path (Split-Path $root -Parent) ('_backup_change4_' + (Get-Date -Format 'yyyyMMdd_HHmmss'))
New-Item -ItemType Directory -Path $backup | Out-Null
foreach ($k in $files.Keys) {
  Copy-Item $files[$k] $backup
  $out = $text[$k]
  if ($crlf[$k]) { $out = $out.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText($files[$k], $out, $utf8)
  Write-Host "Updated: $($files[$k])"
}
[IO.File]::WriteAllText((Join-Path $src 'components/calendar/DateJumper.tsx'), $jumper, $utf8)
Write-Host "Done. Backup: $backup"