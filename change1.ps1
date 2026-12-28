# change6.ps1 - Naya event form, date picker aur double-click (sirf frontend). change1-5 ke baad.
# Run from the Code2 folder:  powershell -ExecutionPolicy Bypass -File .\change6.ps1
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { $root = $PSScriptRoot }
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { throw 'Ye script Code2 folder mein rakh kar chalayen.' }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$files = @{}
$crlf = @{}
function Get-Src($rel) {
    if (-not $files.ContainsKey($rel)) {
        $path = Join-Path $root $rel
        if (-not (Test-Path $path)) { throw "File nahi mili: $rel" }
        $text = [IO.File]::ReadAllText($path, $utf8)
        $crlf[$rel] = $text.Contains("`r`n")
        $files[$rel] = $text.Replace("`r`n", "`n")
    }
    return $files[$rel]
}
function Edit-Src($rel, $old, $new) {
    $text = Get-Src $rel
    $old = $old.Replace("`r`n", "`n")
    $new = $new.Replace("`r`n", "`n")
    $count = ($text.Length - $text.Replace($old, '').Length) / $old.Length
    if ($count -ne 1) { throw "$rel : anchor $count dafa mila (1 chahiye): $old -- Kuch change nahi kiya." }
    $files[$rel] = $text.Replace($old, $new)
}
$dir = 'frontend/src/components/calendar'
$modal = "$dir/EventCreateModal.tsx"
$view = 'frontend/src/pages/calendar/CalendarView.tsx'
if (Test-Path (Join-Path $root "$dir/EventModalParts.tsx")) { Write-Host 'change6 pehle se laga hua hai.' -ForegroundColor Yellow; return }
if (-not (Test-Path (Join-Path $root "$dir/CalendarMenus.tsx"))) { throw 'Pehle change5.ps1 chalayen.' }

$newJsx = @'
  const TypeIcon = categoryOptions.find((o) => o.type === lockedType)?.icon ?? CalendarIcon;
  const timed = lockedType !== "absence";
  const bounds = timed ? calendarDateBounds : leaveBounds;

  const chooseType = (type: CalendarEventType) => {
    setEventType(type);
    if (type === "absence" && invitedEmployees.length === 0 && currentUser) {
      const self =
        employees.find((emp) => emp.id === currentUser.id) ||
        ({
          id: currentUser.id,
          fullName: currentUser.fullName || "Me",
          email: currentUser.email || "",
          role: currentUser.role || "employee",
        } as Employee);
      setInvitedEmployees([self]);
    }
  };
  const pickDate = (key: string) => {
    setDate(key);
    if (!timed && (!endDate || endDate < key)) setEndDate(key);
  };
  const addEmoji = (emoji: string) => setDescription((d) => d + emoji);
  const later = (label: string, icon: React.ReactNode, text?: string) => (
    <button type="button" className="evm-tool" disabled title={`${label} is not available yet`} aria-label={label}>
      {icon}
      {text}
    </button>
  );

  return (
    <div className="evm-backdrop">
      <form onSubmit={handleSubmit} role="dialog" aria-modal="true" aria-label={heading} className={`evm ${expanded ? "evm--full" : ""}`}>
        <header className="evm-head">
          <h2>{editEvent ? heading : lockedType === "absence" ? "Request leave" : "New event"}</h2>
          <span>
            <button type="button" aria-label={expanded ? "Restore size" : "Expand"} onClick={() => setExpanded((v) => !v)}>
              {expanded ? <Minimize2 /> : <Maximize2 />}
            </button>
            <button type="button" aria-label="Close" onClick={onClose}><X /></button>
          </span>
        </header>

        <div className="evm-bar">
          <button type="submit" className="evm-save" disabled={saving}><Save aria-hidden /> {saving ? "Saving..." : "Save"}</button>
          <i className="evm-sep" />
          <label className="evm-tool" title="Event type">
            <TypeIcon className="evm-ico" />
            <select aria-label="Event type" value={lockedType} disabled={absenceOnly} onChange={(e) => chooseType(e.target.value as CalendarEventType)}>
              {categoryOptions.map((o) => <option key={o.type} value={o.type}>{o.label}</option>)}
            </select>
          </label>
          {timed && (
            <label className="evm-tool" title="Series">
              <Repeat className="evm-ico" />
              <select aria-label="Repeat" value={repeat} onChange={(e) => setRepeat(e.target.value)}>
                <option value="none">Does not repeat</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </label>
          )}
          <i className="evm-sep" />
          {later("Show as", <Briefcase className="evm-ico" />, "Busy")}
          {later("Reminder", <Clock className="evm-ico" />)}
          {timed && (
            <label className="evm-tool" title="Priority">
              <Tag className="evm-ico" />
              <select aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="low">Low Priority</option>
                <option value="medium">Medium Priority</option>
                <option value="high">High Priority</option>
                <option value="urgent">Urgent</option>
              </select>
            </label>
          )}
          {later("Privacy", <Lock className="evm-ico" />)}
          {later("More options", <LayoutGrid className="evm-ico" />)}
          <button type="button" className="evm-tool" aria-label="Print" title="Print" onClick={() => window.print()}><Printer className="evm-ico" /></button>
          {editEvent && (editEvent.type === "absence" || editEvent.machinistAbsenceId) && onDelete && (
            <button
              type="button"
              className="evm-danger"
              onClick={async () => {
                if (window.confirm("Are you sure you want to cancel this leave request?")) {
                  onClose();
                  await onDelete(editEvent.id);
                }
              }}
            >
              Cancel Leave Request
            </button>
          )}
        </div>

        <div className="evm-body">
          <div className="evm-left">
            <section className="evm-card">
              <div className="evm-row evm-row--title">
                <TypeIcon className="evm-ico" />
                <input
                  autoFocus
                  aria-label={lockedType === "absence" ? "Absence reason" : `${kind} title`}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={lockedType === "absence" ? "Add absence reason" : "Add title"}
                  required
                />
              </div>

              {!absenceOnly && timed && (
                <div className="evm-row evm-row--wrap">
                  <Users className="evm-ico" />
                  {invitedEmployees.map((emp) => (
                    <span key={emp.id} className="evm-chip">
                      <span><EmployeeAvatar name={emp.fullName || "?"} avatarUrl={emp.profileImage || undefined} avatarPresetId={emp.avatarPresetId} size="xs" /></span>
                      {emp.fullName}
                      <button type="button" aria-label={`Remove ${emp.fullName}`} onClick={() => handleRemoveInvitee(emp.id)}><X /></button>
                    </span>
                  ))}
                  <input
                    type="text"
                    aria-label="Search teammates"
                    placeholder={eventType === "task" ? "Invite assignee" : "Invite required attendees"}
                    value={inviteText}
                    onFocus={() => setPeopleOpen(true)}
                    onBlur={() => setTimeout(() => setPeopleOpen(false), 150)}
                    onChange={(e) => { setInviteText(e.target.value); setPeopleOpen(true); }}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      if (!query) return;
                      if (matches[0]) pick(matches[0]);
                      else toast.error("Employee not found");
                    }}
                  />
                  {peopleOpen && matches.length > 0 && (
                    <div className="evm-people">
                      {matches.map((emp) => (
                        <button key={emp.id} type="button" title={`ID #${emp.id}`} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(emp)}>
                          <span><EmployeeAvatar name={emp.fullName || "?"} avatarUrl={emp.profileImage || undefined} avatarPresetId={emp.avatarPresetId} size="xs" /></span>
                          {emp.fullName}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {timed ? (
                <div className="evm-row evm-row--wrap">
                  <Clock className="evm-ico" />
                  <input type="date" aria-label={lockedType === "task" ? "Due date" : "Date"} value={date} min={calendarDateBounds.min} max={calendarDateBounds.max} onChange={(e) => setDate(e.target.value)} />
                  <input type="time" aria-label={lockedType === "task" ? "Due time" : "Starts"} value={startTime} onChange={(e) => setStartTime(e.target.value)} />
                  {lockedType !== "task" && (
                    <>
                      <span>to</span>
                      <input type="time" aria-label="Ends" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
                    </>
                  )}
                </div>
              ) : (
                <div className="evm-leave">
                  <p>
                    This leave is for you only, from today through 31 December {leaveBounds.maxYear}. It goes to your line
                    manager for approval and appears on the calendar after approval. At the top of the working hierarchy
                    (or reporting directly to a director), it is approved immediately.
                  </p>
                  <label>
                    Leave type
                    <select value={leaveType} onChange={(e) => setLeaveType(e.target.value)}>
                      <option value="paid_leave">Paid Leave</option>
                      <option value="sickness">Sickness / Medical Leave</option>
                      <option value="other">Other Absence</option>
                    </select>
                  </label>
                  <div>
                    <LeaveDateSelect label="Start Date" value={date} min={leaveBounds.min} max={leaveBounds.max} onChange={setDate} />
                    <ArrowRight className="evm-ico" />
                    <LeaveDateSelect label="End Date" value={endDate} min={leaveBounds.min} max={leaveBounds.max} onChange={setEndDate} />
                  </div>
                </div>
              )}

              {lockedType === "event" && (
                <>
                  <div className="evm-row">
                    <MapPin className="evm-ico" />
                    <input type="text" aria-label="Location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Search for a location" />
                  </div>
                  <div className="evm-row evm-row--wrap">
                    <button type="button" role="switch" aria-checked={online || Boolean(videoLink)} aria-label="Online meeting" className="evm-switch" onClick={() => { if (online || videoLink) setVideoLink(""); setOnline(!(online || videoLink)); }} />
                    <Video className="evm-ico" />
                    <span>Online meeting</span>
                    {(online || videoLink) && <input type="text" aria-label="Video call link" value={videoLink} onChange={(e) => setVideoLink(e.target.value)} placeholder="Teams, Google Meet or Zoom link" />}
                  </div>
                </>
              )}
            </section>

            <section className="evm-card evm-editor">
              <textarea aria-label="Description" value={description} spellCheck={spell} onChange={(e) => setDescription(e.target.value)} placeholder="Add details, links, or instructions" />
              <div className="evm-editor__bar">
                {later("Attach file", <Paperclip className="evm-ico" />)}
                {later("Insert image", <ImageIcon className="evm-ico" />)}
                <label className="evm-tool" title="Insert emoji">
                  <Smile className="evm-ico" />
                  <select aria-label="Insert emoji" value="" onChange={(e) => addEmoji(e.target.value)}>
                    <option value="" disabled>Emoji</option>
                    {["\u{1F642}", "\u{1F44D}", "\u{1F389}", "\u{2705}", "\u{1F4CC}", "\u{26A0}"].map((x) => <option key={x} value={x}>{x}</option>)}
                  </select>
                </label>
                {later("Formatting", <Type className="evm-ico" />)}
                <button type="button" className="evm-tool" aria-pressed={spell} title="Spell check" aria-label="Spell check" onClick={() => setSpell((v) => !v)}><SpellCheck className="evm-ico" /></button>
                {later("Accessibility check", <Accessibility className="evm-ico" />)}
              </div>
            </section>
          </div>

          <DayPreview
            date={date}
            min={bounds.min}
            max={bounds.max}
            start={startTime}
            end={lockedType === "task" ? startTime : endTime}
            timed={timed}
            title={title}
            events={events}
            editId={editEvent?.id}
            onDate={pickDate}
            onTimes={lockedType === "task" ? undefined : (s, e) => { setStartTime(s); setEndTime(e); }}
          />
        </div>
      </form>
    </div>
  );
};
'@

$parts = @'
import React, { useEffect, useRef, useState } from "react";
import { Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { CalendarEvent } from "../../types/calendar.types";
import { addDays, addMonths, eventOccursOnDay, formatDateKey, startOfWeek } from "../../lib/calendarUtils";

const HOUR = 44;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const fromKey = (key: string) => {
  const d = new Date(`${key}T00:00:00`);
  return Number.isNaN(d.getTime()) ? new Date() : d;
};
const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};
const toTime = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const hourLabel = (h: number) => (h === 0 ? "12 AM" : h < 12 ? `${h} AM` : h === 12 ? "12 PM" : `${h - 12} PM`);

export function DatePicker({ value, min, max, onPick, onClose }: { value: string; min: string; max: string; onPick: (key: string) => void; onClose: () => void }) {
  const [view, setView] = useState(() => fromKey(value));
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const outside = (e: MouseEvent) => {
      if (!ref.current?.parentElement?.contains(e.target as Node)) onClose();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Sirf picker band ho, poora modal nahi
      e.stopPropagation();
      onClose();
    };
    document.addEventListener("mousedown", outside);
    window.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("mousedown", outside);
      window.removeEventListener("keydown", esc, true);
    };
  }, [onClose]);

  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const today = formatDateKey(new Date());
  const allowed = (key: string) => key >= min && key <= max;
  const choose = (key: string) => {
    if (!allowed(key)) return;
    onPick(key);
    setView(fromKey(key));
  };
  const goMonth = (year: number, month: number) => {
    const day = Math.min(fromKey(value).getDate(), new Date(year, month + 1, 0).getDate());
    const key = formatDateKey(new Date(year, month, day));
    setView(fromKey(key));
    if (allowed(key)) onPick(key);
  };

  return (
    <div ref={ref} className="evm-picker" role="dialog" aria-label="Choose date">
      <section>
        <header>
          <b>{view.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</b>
          <span>
            <button type="button" aria-label="Previous month" onClick={() => setView(addMonths(first, -1))}><ChevronLeft /></button>
            <button type="button" aria-label="Next month" onClick={() => setView(addMonths(first, 1))}><ChevronRight /></button>
          </span>
        </header>
        <div className="evm-picker__days">
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <i key={i}>{d}</i>)}
          {Array.from({ length: 42 }, (_, i) => addDays(startOfWeek(first), i)).map((d) => {
            const key = formatDateKey(d);
            return (
              <button
                key={key}
                type="button"
                disabled={!allowed(key)}
                aria-pressed={key === value}
                className={`${d.getMonth() !== view.getMonth() ? "is-outside" : ""} ${key === today ? "is-today" : ""}`}
                onClick={() => choose(key)}
              >
                {d.getDate()}
              </button>
            );
          })}
        </div>
      </section>
      <section>
        <header>
          <b>{view.getFullYear()}</b>
          <span>
            <button type="button" aria-label="Previous year" onClick={() => setView(addMonths(first, -12))}><ChevronLeft /></button>
            <button type="button" aria-label="Next year" onClick={() => setView(addMonths(first, 12))}><ChevronRight /></button>
          </span>
        </header>
        <div className="evm-picker__months">
          {MONTHS.map((m, i) => (
            <button key={m} type="button" aria-pressed={view.getMonth() === i} onClick={() => goMonth(view.getFullYear(), i)}>{m}</button>
          ))}
        </div>
        <button type="button" className="evm-picker__today" disabled={!allowed(today)} onClick={() => choose(today)}>Today</button>
      </section>
    </div>
  );
}

export function DayPreview({ date, min, max, start, end, timed, title, events, editId, onDate, onTimes }: {
  date: string;
  min: string;
  max: string;
  start: string;
  end: string;
  /** false = poore din wali cheez (leave) */
  timed: boolean;
  title: string;
  events: CalendarEvent[];
  editId?: string;
  onDate: (key: string) => void;
  onTimes?: (start: string, end: string) => void;
}) {
  const [picking, setPicking] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const day = fromKey(date);
  const step = (n: number) => {
    const key = formatDateKey(addDays(day, n));
    if (key >= min && key <= max) onDate(key);
  };

  useEffect(() => {
    if (body.current) body.current.scrollTop = Math.max(0, (toMin(start) / 60 - 1) * HOUR);
  }, [date]);

  const from = toMin(start);
  const to = Math.max(toMin(end), from + 15);
  const others = events.filter((e) => e.id !== editId && !e.allDay && eventOccursOnDay(e, day));

  const drag = (edge: "start" | "end") => (e: React.PointerEvent) => {
    if (!onTimes) return;
    e.preventDefault();
    const y = e.clientY;
    const origin = edge === "start" ? from : to;
    const move = (ev: PointerEvent) => {
      const next = Math.round((origin + ((ev.clientY - y) / HOUR) * 60) / 15) * 15;
      if (edge === "start") onTimes(toTime(Math.max(0, Math.min(next, to - 15))), end);
      else onTimes(start, toTime(Math.min(23 * 60 + 45, Math.max(next, from + 15))));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <aside className="evm-card evm-preview">
      <div className="evm-preview__head">
        <button type="button" aria-label="Previous day" onClick={() => step(-1)}><ChevronLeft /></button>
        <CalendarIcon aria-hidden />
        <button type="button" aria-label="Next day" onClick={() => step(1)}><ChevronRight /></button>
        <div className="evm-anchor">
          <button type="button" className="evm-preview__date" aria-expanded={picking} onClick={() => setPicking((p) => !p)}>
            {day.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric" })}
            <ChevronDown aria-hidden />
          </button>
          {picking && <DatePicker value={date} min={min} max={max} onPick={onDate} onClose={() => setPicking(false)} />}
        </div>
      </div>
      {!timed && <div className="evm-allday">{title || "Leave"} (all day)</div>}
      <div className="evm-preview__body" ref={body}>
        <div className="evm-timeline" style={{ height: 24 * HOUR }}>
          {Array.from({ length: 24 }, (_, h) => (
            <div key={h} className="evm-hour" style={{ height: HOUR }}><span>{hourLabel(h)}</span></div>
          ))}
          {others.map((e) => {
            const s = new Date(e.startAt);
            const f = new Date(e.endAt);
            const top = s.getHours() * 60 + s.getMinutes();
            const mins = Math.max(30, (f.getTime() - s.getTime()) / 60000);
            return <div key={e.id} className="evm-block evm-block--other" style={{ top: (top / 60) * HOUR, height: (mins / 60) * HOUR }}>{e.title}</div>;
          })}
          {timed && (
            <div className="evm-block" style={{ top: (from / 60) * HOUR, height: ((to - from) / 60) * HOUR }}>
              {onTimes && <i className="evm-handle evm-handle--start" onPointerDown={drag("start")} />}
              {title || "(No title)"}
              {onTimes && <i className="evm-handle evm-handle--end" onPointerDown={drag("end")} />}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
'@

$modalCss = @'
.evm-backdrop { position: fixed; inset: 0; z-index: 300; display: flex; align-items: center; justify-content: center; padding: 12px; background: rgba(31,41,55,.45); animation: evm-fade .2s ease-out; }
.evm { display: flex; flex-direction: column; width: 90vw; max-width: 1490px; height: 90vh; max-height: 850px; overflow: hidden; background: #fff; color: #1f2937; border-radius: 8px; box-shadow: 0 8px 32px rgba(0,0,0,.18); animation: evm-in .2s ease-out; }
.evm--full { width: 100%; max-width: none; height: 100%; max-height: none; }
@keyframes evm-fade { from { opacity: 0; } }
@keyframes evm-in { from { opacity: 0; transform: scale(.98); } }
@keyframes evm-drop { from { opacity: 0; transform: translateY(-5px); } }
.evm button, .evm input, .evm select, .evm textarea { font-family: inherit; }
.evm svg { flex-shrink: 0; }
.evm-ico { width: 20px; height: 20px; color: #64748b; }
.evm-head { display: flex; flex-shrink: 0; align-items: center; justify-content: space-between; height: 60px; padding: 0 22px; background: #f8f8f8; border-bottom: 1px solid #e5e7eb; }
.evm-head h2 { font-size: 17px; font-weight: 500; }
.evm-head span { display: flex; gap: 8px; }
.evm-head button { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 6px; }
.evm-head button svg { width: 20px; height: 20px; }
.evm-head button:hover { background: #f1f4f8; }
.evm-bar { display: flex; flex-shrink: 0; flex-wrap: wrap; align-items: center; gap: 4px; min-height: 56px; margin: 12px 20px; padding: 7px 10px; border: 1px solid #d5d9df; border-radius: 11px; }
.evm-save { display: inline-flex; align-items: center; justify-content: center; gap: 8px; width: 110px; height: 40px; border-radius: 7px; background: #a80000; color: #fff; font-size: 14px; font-weight: 600; }
.evm-save:hover:not(:disabled) { background: #8f0000; }
.evm-save:disabled { opacity: .6; }
.evm-save svg { width: 19px; height: 19px; }
.evm-sep { width: 1px; height: 26px; margin: 0 6px; background: #e5e7eb; }
.evm-tool { display: inline-flex; align-items: center; gap: 6px; height: 38px; padding: 0 8px; border-radius: 6px; font-size: 14px; transition: background-color .15s; }
.evm-tool:hover:not(:disabled) { background: #f8eeee; }
.evm-tool:disabled { opacity: .45; cursor: default; }
.evm-tool select { border: 0; background: transparent; font-size: 14px; outline: none; cursor: pointer; }
.evm-tool[aria-pressed="true"] { background: #f8eeee; }
.evm-danger { height: 36px; margin-left: auto; padding: 0 12px; border: 1px solid #fecaca; border-radius: 7px; background: #fef2f2; color: #b91c1c; font-size: 13px; font-weight: 600; }
.evm-body { display: grid; flex: 1; min-height: 0; grid-template-columns: minmax(0, 65fr) minmax(0, 35fr); gap: 18px; padding: 0 20px 20px; }
.evm-left { display: flex; flex-direction: column; gap: 14px; min-height: 0; overflow-y: auto; }
.evm-card { border: 1px solid #d5d9df; border-radius: 12px; background: #fff; }
.evm-left > .evm-card { flex-shrink: 0; padding: 8px 20px; }
.evm-row { position: relative; display: flex; align-items: center; gap: 14px; min-height: 54px; border-bottom: 1px solid #e5e7eb; font-size: 15px; }
.evm-row:last-child { border-bottom: 0; }
.evm-row--wrap { flex-wrap: wrap; gap: 10px 12px; padding: 6px 0; }
.evm-row input[type="text"], .evm-row input:not([type]) { flex: 1; min-width: 160px; height: 40px; border: 0; background: transparent; outline: none; font-size: 15px; }
.evm-row input[type="date"], .evm-row input[type="time"] { height: 36px; padding: 0 10px; border: 1px solid #d5d9df; border-radius: 7px; font-size: 14px; }
.evm-row--title { border-bottom: 2px solid #d5d9df; }
.evm-row--title:focus-within { border-bottom-color: #a80000; }
.evm-row--title input { flex: 1; min-width: 0; height: 52px; border: 0; outline: none; font-size: 19px; font-weight: 500; }
.evm-chip { display: inline-flex; align-items: center; gap: 6px; padding: 2px 8px 2px 3px; border-radius: 99px; background: #f1f4f8; font-size: 13px; }
.evm-chip > span, .evm-people button > span { width: 22px; height: 22px; overflow: hidden; border-radius: 50%; }
.evm-chip button svg { width: 13px; height: 13px; }
.evm-people { position: absolute; z-index: 5; top: 100%; left: 34px; display: flex; flex-direction: column; min-width: 240px; padding: 5px; background: #fff; border: 1px solid #d5d9df; border-radius: 8px; box-shadow: 0 6px 20px rgba(0,0,0,.14); animation: evm-drop .15s ease-out; }
.evm-people button { display: flex; align-items: center; gap: 10px; padding: 7px 10px; border-radius: 6px; font-size: 14px; text-align: left; }
.evm-people button:hover { background: #f8eeee; }
.evm-switch { position: relative; flex-shrink: 0; width: 48px; height: 28px; border-radius: 99px; background: #cbd5e1; transition: background-color .15s; }
.evm-switch::after { content: ""; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: #fff; transition: transform .15s; }
.evm-switch[aria-checked="true"] { background: #a80000; }
.evm-switch[aria-checked="true"]::after { transform: translateX(20px); }
.evm-leave { display: flex; flex-direction: column; gap: 12px; padding: 12px 0; font-size: 13px; }
.evm-leave p { padding: 8px 12px; border-radius: 8px; background: #fffbeb; color: #92400e; font-size: 12px; }
.evm-leave > label { display: flex; flex-direction: column; gap: 4px; font-weight: 600; }
.evm-leave select { height: 40px; padding: 0 10px; border: 1px solid #d5d9df; border-radius: 8px; font-weight: 400; }
.evm-leave > div { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.evm-left > .evm-editor { display: flex; flex: 1 0 250px; flex-direction: column; padding: 0; overflow: hidden; }
.evm-editor textarea { flex: 1; min-height: 180px; padding: 16px; border: 0; outline: none; resize: none; font-size: 14px; }
.evm-editor__bar { display: flex; flex-wrap: wrap; gap: 4px; padding: 6px 10px; background: #f8fafc; border-top: 1px solid #e5e7eb; }
.evm-editor__bar select { width: 66px; }
.evm-preview { display: flex; flex-direction: column; min-height: 0; }
.evm-preview__head { display: flex; flex-shrink: 0; align-items: center; gap: 8px; min-height: 64px; padding: 0 12px; border-bottom: 1px solid #e5e7eb; }
.evm-preview__head > button { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 6px; }
.evm-preview__head > button:hover, .evm-preview__date:hover { background: #f1f4f8; }
.evm-preview__head svg { width: 18px; height: 18px; }
.evm-anchor { position: relative; }
.evm-preview__date { display: flex; align-items: center; gap: 6px; padding: 6px 8px; border-radius: 6px; font-size: 15px; font-weight: 600; white-space: nowrap; }
.evm-preview__body { flex: 1; min-height: 0; overflow-y: auto; border-radius: 0 0 12px 12px; }
.evm-timeline { position: relative; }
.evm-hour { border-bottom: 1px solid #e5e7eb; }
.evm-hour span { display: inline-block; width: 58px; padding: 3px 8px; text-align: right; font-size: 13px; color: #64748b; }
.evm-block { position: absolute; z-index: 2; left: 66px; right: 10px; padding: 2px 8px; border-left: 4px solid #15803d; border-radius: 4px; background: #dcfce7; color: #14532d; font-size: 14px; line-height: 1.3; }
.evm-block--other { z-index: 1; overflow: hidden; border-left-color: #94a3b8; background: #f1f5f9; color: #475569; font-size: 12px; }
.evm-handle { position: absolute; z-index: 3; width: 11px; height: 11px; border: 2px solid #15803d; border-radius: 50%; background: #fff; cursor: ns-resize; touch-action: none; }
.evm-handle--start { top: -6px; left: 18px; }
.evm-handle--end { bottom: -6px; right: 18px; }
.evm-allday { flex-shrink: 0; margin: 8px 10px 0; padding: 6px 10px; border-radius: 4px; background: #dcfce7; color: #14532d; font-size: 14px; }
.evm-picker { position: absolute; z-index: 20; top: calc(100% + 6px); right: -12px; display: grid; grid-template-columns: 1fr 1fr; width: min(660px, calc(100vw - 48px)); background: #fff; border: 1px solid #d5d9df; border-radius: 8px; box-shadow: 0 6px 20px rgba(0,0,0,.14); font-weight: 400; animation: evm-drop .16s ease-out; }
.evm-picker section { display: flex; flex-direction: column; gap: 10px; padding: 18px; }
.evm-picker section + section { border-left: 1px solid #e5e7eb; }
.evm-picker header { display: flex; align-items: center; justify-content: space-between; font-size: 15px; }
.evm-picker button { display: inline-grid; place-items: center; border-radius: 6px; font-size: 14px; transition: background-color .15s; }
.evm-picker button:hover:not(:disabled) { background: #f8eeee; }
.evm-picker button:disabled { opacity: .35; }
.evm-picker header button { width: 30px; height: 30px; }
.evm-picker__days { display: grid; grid-template-columns: repeat(7, 1fr); justify-items: center; row-gap: 3px; }
.evm-picker__days i { font-style: normal; font-size: 12px; color: #64748b; }
.evm-picker__days button { width: 33px; height: 33px; border-radius: 50%; }
.evm-picker__days button.is-outside { color: #94a3b8; }
.evm-picker__days button.is-today { box-shadow: inset 0 0 0 1px #a80000; }
.evm-picker__days button[aria-pressed="true"] { background: #0f6cbd; color: #fff; }
.evm-picker__months { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.evm-picker__months button { height: 56px; }
.evm-picker__months button[aria-pressed="true"] { background: #f8eeee; color: #a80000; font-weight: 600; }
.evm-picker__today { align-self: flex-end; margin-top: auto; padding: 6px 12px; color: #a80000; font-weight: 600; }
@media (max-width: 900px) {
  .evm { width: 100%; height: 100%; }
  .evm-body { display: flex; flex-direction: column; overflow-y: auto; }
  .evm-left { flex-shrink: 0; overflow: visible; }
  .evm-preview { flex-shrink: 0; height: 460px; }
  .evm-picker { grid-template-columns: 1fr; right: auto; left: -110px; width: 300px; max-height: 340px; overflow-y: auto; }
}
@media (max-height: 700px) { .evm-bar { margin-block: 8px; } .evm-head { height: 50px; } .evm-picker { max-height: calc(100vh - 140px); overflow-y: auto; } }
@media (prefers-reduced-motion: reduce) { .evm-backdrop, .evm, .evm-picker, .evm-people { animation: none; } }
@media print {
  body:has(.evm-backdrop) * { visibility: hidden; }
  body:has(.evm-backdrop) .evm, body:has(.evm-backdrop) .evm * { visibility: visible; }
}
'@

# ===== Module 1: Event form =====
Edit-Src $modal @'
  absenceOnly?: boolean;
}
'@ @'
  absenceOnly?: boolean;
  events?: CalendarEvent[];
}
'@
Edit-Src $modal @'
  absenceOnly = false,
}) => {
'@ @'
  absenceOnly = false,
  events = [],
}) => {
  const [expanded, setExpanded] = useState(false);
  const [online, setOnline] = useState(false);
  const [spell, setSpell] = useState(true);
  const [peopleOpen, setPeopleOpen] = useState(false);
'@
Edit-Src $modal @'
    if (!open) return;
    if (absenceOnly) {
'@ @'
    if (!open) return;
    setOnline(false);
    setExpanded(false);
    if (absenceOnly) {
'@
Edit-Src $modal @'
} from "lucide-react";
'@ @'
  Accessibility,
  Briefcase,
  Clock,
  Image as ImageIcon,
  LayoutGrid,
  Lock,
  Maximize2,
  Minimize2,
  Paperclip,
  Printer,
  Repeat,
  Save,
  Smile,
  SpellCheck,
  Tag,
  Type,
  Users,
} from "lucide-react";
import { DayPreview } from "./EventModalParts";
import "./eventModal.css";
'@

# Purana layout hata kar naya (save / validation logic waisa hi)
$text = Get-Src $modal
$start = $text.IndexOf("  const labelCls =")
$pickAt = $text.IndexOf("  const pick = (emp: Employee)")
$retAt = $text.IndexOf("  return (`n    <div className=`"ecm-backdrop")
$end = $text.IndexOf("export default EventCreateModal;")
if ($start -lt 0 -or $pickAt -lt $start -or $retAt -lt $pickAt -or $end -lt $retAt) { throw 'EventCreateModal.tsx expected jaisi nahi. Kuch change nahi kiya.' }
$files[$modal] = $text.Substring(0, $start) + $text.Substring($pickAt, $retAt - $pickAt) + $newJsx.Replace("`r`n", "`n") + "`n`n" + $text.Substring($end)

# ===== Module 2: Double-click =====
Edit-Src $view @'
    setEditEvent(null);
    setModalType(isMachinistPortalView ? "absence" : type);
'@ @'
    setEditEvent(null);
    setDraftStart(undefined);
    setDraftEnd(undefined);
    setModalType(isMachinistPortalView ? "absence" : type);
'@
Edit-Src $view @'
    setPanelOpen(Boolean(ev));
  }, []);
'@ @'
    // Panel thori der baad, taake double-click beech mein na ruke
    if (ev) lastPicked.current = ev;
    clearTimeout(panelTimer.current);
    panelTimer.current = setTimeout(() => setPanelOpen(Boolean(ev)), 220);
  }, []);
'@
Edit-Src $view @'
  const pinned = useRef(false);
'@ @'
  const pinned = useRef(false);
  const lastPicked = useRef<CalendarEvent | null>(null);
  const lastSlot = useRef<{ start: Date; end: Date; at: number } | null>(null);
  const panelTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const slotTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
'@
Edit-Src $view @'
    setQuickCreate({ start, end, rect });
  };
'@ @'
    lastSlot.current = { start, end, at: Date.now() };
    clearTimeout(slotTimer.current);
    slotTimer.current = setTimeout(() => setQuickCreate({ start, end, rect }), 250);
  };

  const createOn = (day: Date, start?: Date, end?: Date) => {
    setSelectedDate(day);
    setAnchorDate(day);
    setEditEvent(null);
    setDraftTitle("");
    setDraftStart(start);
    setDraftEnd(end);
    setModalType(isMachinistPortalView ? "absence" : "event");
    setModalOpen(true);
  };

  // Double-click: event par edit, khali jagah par naya event
  const handleBoardDoubleClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    clearTimeout(panelTimer.current);
    clearTimeout(slotTimer.current);
    setQuickCreate(null);
    if (target.closest(".cal-chip, [data-event-block]")) {
      const picked = lastPicked.current;
      if (picked) {
        setPanelOpen(false);
        openEdit(picked);
      }
      return;
    }
    if (target.closest(".cal-more")) return;
    const label = target.closest(".cal-day")?.querySelector(".cal-day__num:not(:disabled)")?.getAttribute("aria-label");
    if (label) {
      createOn(new Date(label.split(",")[0]));
      return;
    }
    const slot = lastSlot.current;
    if (slot && Date.now() - slot.at < 800) createOn(slot.start, slot.start, slot.end);
  };
'@
Edit-Src $view @'
                        setSelectedDate(d);
                        setPanelOpen(true);
'@ @'
                        setSelectedDate(d);
                        clearTimeout(panelTimer.current);
                        panelTimer.current = setTimeout(() => setPanelOpen(true), 220);
'@
Edit-Src $view @'
<div className="calx-board 
'@ @'
<div onDoubleClick={handleBoardDoubleClick} className="calx-board 
'@
Edit-Src $view @'
        absenceOnly={isMachinistPortalView}
        onClose
'@ @'
        absenceOnly={isMachinistPortalView}
        events={filteredByPeople}
        onClose
'@

# ===== Save =====
$backup = Join-Path (Split-Path $root -Parent) ('calendar-backup6-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
foreach ($rel in @($files.Keys)) {
    $copy = Join-Path $backup $rel
    New-Item -ItemType Directory -Force (Split-Path $copy -Parent) | Out-Null
    Copy-Item (Join-Path $root $rel) $copy
}
[IO.File]::WriteAllText((Join-Path $root "$dir/EventModalParts.tsx"), $parts.Replace("`r`n", "`n") + "`n", $utf8)
[IO.File]::WriteAllText((Join-Path $root "$dir/eventModal.css"), $modalCss.Replace("`r`n", "`n") + "`n", $utf8)
foreach ($rel in @($files.Keys)) {
    $text = $files[$rel]
    if ($crlf[$rel]) { $text = $text.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText((Join-Path $root $rel), $text, $utf8)
    Write-Host "Updated: $rel" -ForegroundColor Green
}
Write-Host 'Added:   EventModalParts.tsx, eventModal.css' -ForegroundColor Green
Write-Host "Backup:  $backup" -ForegroundColor Gray