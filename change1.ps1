# change15 - Calendar: "Today's Schedule" ki jagah week strip + timeline (frontend only)
# Us project folder se chalayen jis mein frontend/src hai:
#   powershell -ExecutionPolicy Bypass -File .\change15.ps1
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { $root = $PSScriptRoot }
$dir = Join-Path $root 'frontend/src/components/calendar'
$rpPath = Join-Path $dir 'CalendarRightPanel.tsx'
$pgPath = Join-Path $root 'frontend/src/pages/calendar/CalendarView.tsx'
foreach ($p in $rpPath, $pgPath) { if (-not (Test-Path $p)) { throw "File nahi mili: $p" } }
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Lf($s) { $s.Replace("`r`n", "`n") }
$r = Lf ([IO.File]::ReadAllText($rpPath, $utf8))
$t = Lf ([IO.File]::ReadAllText($pgPath, $utf8))
if ($r.Contains('ScheduleTimeline')) { Write-Host 'change15 pehle se laga hua hai.'; return }

function Sub($text, $pattern, $new) {
    $re = [regex]$pattern
    if ($re.Matches($text).Count -ne 1) { throw "Anchor nahi mila, koi file change nahi hui: $pattern" }
    $value = Lf $new
    return $re.Replace($text, [Text.RegularExpressions.MatchEvaluator]{ param($x) $value })
}
$tsx = @'
import React from "react";
import { motion } from "framer-motion";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import type { CalendarEvent } from "../../types/calendar.types";
import { addDays, eventOccursOnDay, formatDateKey, isSameDay, startOfWeek } from "../../lib/calendarUtils";
import { layerColor } from "../../lib/calendarTheme";
import "./scheduleTimeline.css";

const HOUR = 48;
const tone = (ev: CalendarEvent) => ({ "--tone": layerColor(ev.type, Boolean(ev.linkedPO)).main }) as React.CSSProperties;
const isDone = (ev: CalendarEvent) => ev.isCompleted || ev.status === "completed";
const minutes = (iso: string) => new Date(iso).getHours() * 60 + new Date(iso).getMinutes();
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

export const ScheduleTimeline: React.FC<{
  selectedDate: Date;
  events: CalendarEvent[];
  onSelectDay: (d: Date) => void;
  onEventClick: (ev: CalendarEvent) => void;
  onViewAll: () => void;
}> = ({ selectedDate, events, onSelectDay, onEventClick, onViewAll }) => {
  const weekStart = startOfWeek(selectedDate);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const list = events.filter((e) => eventOccursOnDay(e, selectedDate));
  const allDay = list.filter((e) => e.allDay);
  const timed = list.filter((e) => !e.allDay).sort((a, b) => minutes(a.startAt) - minutes(b.startAt));

  // Overlap wale events alag lanes mein
  const laneEnds: number[] = [];
  const placed = timed.map((ev) => {
    const start = minutes(ev.startAt);
    const length = (new Date(ev.endAt).getTime() - new Date(ev.startAt).getTime()) / 60000;
    const end = Math.min(1440, start + Math.max(length || 30, 30));
    let lane = laneEnds.findIndex((e) => e <= start);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = end;
    return { ev, start, end, lane };
  });
  const lanes = Math.max(1, laneEnds.length);
  const first = Math.min(8, ...placed.map((p) => Math.floor(p.start / 60)));
  const last = Math.max(18, ...placed.map((p) => Math.ceil(p.end / 60)));
  const y = (min: number) => ((min - first * 60) / 60) * HOUR + 8;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const showNow = isSameDay(selectedDate, now) && nowMin >= first * 60 && nowMin <= last * 60;

  return (
    <div className="tl">
      <div className="tl__head">
        <div>
          <h3>{isSameDay(selectedDate, now) ? "Today's Schedule" : "Schedule"}</h3>
          <p>
            {selectedDate.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })}, {list.length} items
          </p>
        </div>
        <div>
          <button type="button" aria-label="Previous week" onClick={() => onSelectDay(addDays(selectedDate, -7))}>
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button type="button" aria-label="Next week" onClick={() => onSelectDay(addDays(selectedDate, 7))}>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="tl__week">
        {days.map((d) => {
          const active = isSameDay(d, selectedDate);
          return (
            <button key={formatDateKey(d)} type="button" aria-pressed={active} className={isSameDay(d, now) ? "is-today" : ""} onClick={() => onSelectDay(d)}>
              {active && <motion.i layoutId="tl-day" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              <small>{d.toLocaleDateString("en-GB", { weekday: "short" })}</small>
              <b>{d.getDate()}</b>
              <em className={events.some((e) => eventOccursOnDay(e, d)) ? "has" : ""} />
            </button>
          );
        })}
      </div>

      <motion.div key={formatDateKey(selectedDate)} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22 }}>
        {list.length === 0 && <p className="tl__empty">Nothing planned for this day.</p>}
        {allDay.length > 0 && (
          <div className="tl__allday">
            <h4>Full day ({allDay.length})</h4>
            {allDay.map((ev) => (
              <button key={ev.id} type="button" style={tone(ev)} className={isDone(ev) ? "tl__row is-done" : "tl__row"} onClick={() => onEventClick(ev)}>
                <i>{isDone(ev) && <Check className="w-2.5 h-2.5" />}</i>
                <span title={ev.title}>{ev.title}</span>
                <small>{ev.type}</small>
              </button>
            ))}
          </div>
        )}
        {placed.length > 0 && (
          <div className="tl__scroll">
            <div style={{ position: "relative", height: (last - first) * HOUR + 16 }}>
              {Array.from({ length: last - first + 1 }, (_, i) => (
                <div key={i} className="tl__hour" style={{ top: y((first + i) * 60) }}>
                  <span>{String((first + i) % 24).padStart(2, "0")}:00</span>
                </div>
              ))}
              <div className="tl__events">
                {placed.map((p) => (
                  <button
                    key={p.ev.id}
                    type="button"
                    className={isDone(p.ev) ? "tl__block is-done" : "tl__block"}
                    style={{ ...tone(p.ev), top: y(p.start), height: y(p.end) - y(p.start) - 2, left: `${(p.lane / lanes) * 100}%`, width: `${100 / lanes}%` }}
                    title={p.ev.title}
                    onClick={() => onEventClick(p.ev)}
                  >
                    <span>{p.ev.title}</span>
                    <small>{clock(p.ev.startAt)}</small>
                  </button>
                ))}
              </div>
              {showNow && <div className="tl__now" style={{ top: y(nowMin) }} />}
            </div>
          </div>
        )}
      </motion.div>

      <button type="button" className="tl__all" onClick={onViewAll}>
        View full schedule
      </button>
    </div>
  );
};
'@
$css = @'
.tl { overflow: hidden; background: #fff; border: 1px solid #e5e7eb; border-radius: 1rem; font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
.tl__head { display: flex; align-items: center; justify-content: space-between; gap: .5rem; padding: .625rem .875rem; border-bottom: 1px solid rgba(160,0,0,.12); background: linear-gradient(90deg, rgba(160,0,0,.09), rgba(160,0,0,.03)); }
.tl__head h3 { font-size: 16px; font-weight: 600; color: #0f172a; }
.tl__head p { font-size: 12px; color: #64748b; }
.tl__head button { padding: .25rem; border-radius: .4rem; color: #475569; }
.tl__head button:hover { background: rgba(160,0,0,.1); }
.tl__week { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; padding: .6rem .6rem .4rem; }
.tl__week button { position: relative; display: flex; flex-direction: column; align-items: center; padding: .35rem 0; border-radius: .75rem; }
.tl__week button > i { position: absolute; inset: 0; border-radius: .75rem; background: #a00000; }
.tl__week small, .tl__week b, .tl__week em { position: relative; }
.tl__week small { font-size: 10px; font-weight: 600; text-transform: uppercase; color: #94a3b8; }
.tl__week b { font-size: 14px; font-weight: 600; color: #0f172a; }
.tl__week .is-today b { color: #a00000; }
.tl__week em { width: 4px; height: 4px; border-radius: 99px; }
.tl__week em.has { background: #cbd5e1; }
.tl__week [aria-pressed="true"] :is(small, b) { color: #fff; }
.tl__week [aria-pressed="true"] em.has { background: #fff; }
.tl__empty { padding: 2rem 1rem; text-align: center; font-size: 12px; color: #94a3b8; }
.tl__allday { display: flex; flex-direction: column; gap: 4px; max-height: 240px; overflow-y: auto; padding: .25rem .75rem .5rem; }
.tl__allday h4 { font-size: 11px; font-weight: 600; text-transform: uppercase; color: #64748b; }
.tl__row { display: flex; flex-shrink: 0; align-items: center; gap: .5rem; padding: .45rem .6rem; border: 1px solid #e5e7eb; border-radius: .6rem; text-align: left; transition: transform .15s, box-shadow .15s; }
.tl__row:hover, .tl__block:hover { transform: translateY(-1px); box-shadow: 0 4px 10px rgba(15,23,42,.1); }
.tl__row i { display: grid; place-items: center; width: 14px; height: 14px; flex-shrink: 0; border: 2px solid var(--tone); border-radius: 4px; }
.tl__row span { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 12.5px; font-weight: 500; color: #0f172a; }
.tl__row small { font-size: 10px; text-transform: capitalize; color: #94a3b8; }
.tl__row.is-done i { background: var(--tone); color: #fff; }
.tl__row.is-done span, .tl__block.is-done span { color: #94a3b8; text-decoration: line-through; }
.tl__scroll { max-height: 260px; overflow-y: auto; margin: 0 .75rem; border: 1px solid #e5e7eb; border-radius: .75rem; background: #fafbfc; }
.tl__hour { position: absolute; left: 0; right: 0; border-top: 1px solid #e5e7eb; }
.tl__hour span { position: absolute; left: .35rem; top: -7px; background: #fafbfc; font-size: 10px; color: #94a3b8; }
.tl__events { position: absolute; top: 0; bottom: 0; left: 3rem; right: .35rem; }
.tl__block { position: absolute; display: flex; flex-direction: column; overflow: hidden; padding: 2px 6px; border-left: 3px solid var(--tone); border-radius: .4rem; text-align: left; background: color-mix(in srgb, var(--tone) 14%, #fff); transition: transform .15s; }
.tl__block span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 12px; font-weight: 600; color: #0f172a; }
.tl__block small { font-size: 10px; color: #64748b; }
.tl__now { position: absolute; left: 3rem; right: 0; height: 1px; background: #e11d48; pointer-events: none; }
.tl__now::before { content: ""; position: absolute; left: -4px; top: -3px; width: 7px; height: 7px; border-radius: 99px; background: #e11d48; animation: tl-pulse 1.6s ease-out infinite; }
.tl__all { display: block; width: 100%; margin-top: .6rem; padding: .7rem; border-top: 1px solid #f1f5f9; font-size: 12px; font-weight: 600; color: #a00000; }
@keyframes tl-pulse { from { box-shadow: 0 0 0 0 rgba(225,29,72,.5); } to { box-shadow: 0 0 0 7px rgba(225,29,72,0); } }
@media (prefers-reduced-motion: reduce) { .tl__now::before { animation: none; } .tl__row, .tl__block { transition: none; } }
'@

# ---------- Module 1: right panel mein naya timeline card ----------
$r = Sub $r 'import \{ resolveNotificationHref \} from "\.\./\.\./lib/notificationHref";' ("import { resolveNotificationHref } from `"../../lib/notificationHref`";`nimport { ScheduleTimeline } from `"./ScheduleTimeline`";")
$r = Sub $r '  onViewChange: \(view: [^\n]*\n' ([regex]::Match($r, '  onViewChange: \(view: [^\n]*\n').Value + "  onSelectDay: (d: Date) => void;`n")
$r = Sub $r '  onViewChange,\n' "  onViewChange,`n  onSelectDay,`n"
$r = Sub $r '(?s) +<div className="bg-white rounded-\[24px\] border border-\[#EEEEEF\] p-4 shadow-sm">\n +<div className="flex items-center justify-between mb-4">\n +<h3 [^\n]*\{scheduleTitle\}.*?(?=\n +\{!machinistMode && \()' '      <ScheduleTimeline
        selectedDate={selectedDate}
        events={events}
        onSelectDay={onSelectDay}
        onEventClick={onEventClick}
        onViewAll={() => onViewChange("day")}
      />
'
# Purana code jo ab use nahi hota
$r = Sub $r '(?s)  const isSelectedToday = .*?(?=  const upcomingDeadlines)' ''
$r = Sub $r '(?s)  const getDurationString = .*?(?=  return \(\n    <div)' ''

# ---------- Module 2: day select karna page se jorna ----------
$t = Sub $t '<CalendarRightPanel\n' "<CalendarRightPanel`n                onSelectDay={(d) => { setSelectedDate(d); setAnchorDate(d); }}`n"

# ---------- Sab anchors OK: likho ----------
[IO.File]::WriteAllText((Join-Path $dir 'ScheduleTimeline.tsx'), (Lf $tsx), $utf8)
[IO.File]::WriteAllText((Join-Path $dir 'scheduleTimeline.css'), (Lf $css), $utf8)
[IO.File]::WriteAllText($rpPath, $r, $utf8)
[IO.File]::WriteAllText($pgPath, $t, $utf8)
Write-Host 'change15 lag gaya. Frontend refresh karein.' -ForegroundColor Green