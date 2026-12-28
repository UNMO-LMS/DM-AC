import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Calendar as CalendarIcon,
  Video,
  X,
  ArrowRight,
  MapPin,
  CheckSquare,
  UserX,
  Bell,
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
import toast from "react-hot-toast";
import type { CalendarEvent, CalendarEventType } from "../../types/calendar.types";
import {
  clampLeaveDateKey,
  formatDateKey,
  getCalendarDateInputBounds,
  getLeavePlanningBounds,
} from "../../lib/calendarUtils";
import { LeaveDateSelect } from "./LeaveDateSelect";
import { employeeService } from "../../api/employeeService";
import type { Employee } from "../../types/employee.types";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { api } from "../../lib/api";

const categoryOptions: { type: CalendarEventType; label: string; icon: React.FC<{ className?: string }> }[] = [
  { type: "event", label: "Meeting", icon: Video },
  { type: "task", label: "Task", icon: CheckSquare },
  { type: "appointment", label: "Appointment", icon: CalendarIcon },
  { type: "absence", label: "Absence", icon: UserX },
  { type: "reminder", label: "Reminder", icon: Bell },
];

interface Props {
  open: boolean;
  initialType?: CalendarEventType;
  initialDate?: Date;
  editEvent?: CalendarEvent | null;
  draftTitle?: string;
  draftStart?: Date;
  draftEnd?: Date;
  myTasks: CalendarEvent[];
  onClose: () => void;
  onSave: (payload: Record<string, unknown>, id?: string) => Promise<void>;
  onDelete?: (id: string | number) => Promise<void>;
  absenceOnly?: boolean;
  events?: CalendarEvent[];
}

export const EventCreateModal: React.FC<Props> = ({
  open,
  initialType = "event",
  initialDate,
  editEvent,
  draftTitle,
  draftStart,
  draftEnd,
  onClose,
  onSave,
  onDelete,
  absenceOnly = false,
  events = [],
}) => {
  const [expanded, setExpanded] = useState(false);
  const [online, setOnline] = useState(false);
  const [spell, setSpell] = useState(true);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const { user: currentUser, refetch: refetchCurrentUser } = useCurrentUser();
  const [title, setTitle] = useState("");
  const [eventType, setEventType] = useState<CalendarEventType>(initialType);
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("14:00");
  const [endTime, setEndTime] = useState("15:00");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const [leaveType, setLeaveType] = useState("paid_leave");
  const [endDate, setEndDate] = useState("");
  const [videoLink, setVideoLink] = useState("");
  const [location, setLocation] = useState("");
  const [priority, setPriority] = useState("low");
  const [repeat, setRepeat] = useState("none");

  // Invite state
  const [inviteText, setInviteText] = useState("");
  const [invitedEmployees, setInvitedEmployees] = useState<Employee[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);

  useEffect(() => {
    if (open) refetchCurrentUser();
  }, [open, refetchCurrentUser]);

  useEffect(() => {
    const fetchEmployees = async () => {
      if (absenceOnly) return;
      try {
        const data = await employeeService.getAll();
        setEmployees(data);
      } catch (err) {
        console.error("Failed to load employees for modal:", err);
      }
    };
    if (open) fetchEmployees();
  }, [open, absenceOnly]);

  useEffect(() => {
    if (!open) return;
    setOnline(false);
    setExpanded(false);
    if (absenceOnly) {
      setEventType("absence");
    }
    if (editEvent) {
      setTitle(editEvent.title);
      setEventType(absenceOnly ? "absence" : editEvent.type);
      setDate(editEvent.raw.date || formatDateKey(new Date(editEvent.startAt)));
      setStartTime(editEvent.raw.startTime || "09:00");
      setEndTime(editEvent.raw.endTime || "10:00");
      setDescription(editEvent.description || "");
      setLeaveType(editEvent.raw.leaveType || "paid_leave");
      setEndDate(editEvent.raw.endDate || editEvent.raw.date || formatDateKey(new Date(editEvent.startAt)));
      setVideoLink(editEvent.raw.videoLink || "");
      setLocation(editEvent.raw.location || "");
      setPriority(editEvent.raw.priority || "low");
      setRepeat(editEvent.raw.repeat || "none");

      if (editEvent.assignedUser) {
        const matching = employees.find(e => e.id === editEvent.assignedUser?.id);
        if (matching) setInvitedEmployees([matching]);
      }
    } else {
      setTitle(draftTitle || "");
      setEventType(absenceOnly ? "absence" : initialType);
      const seed = initialDate || draftStart || new Date();
      const bounds = getLeavePlanningBounds();
      const seedKey = clampLeaveDateKey(formatDateKey(seed), bounds.min, bounds.max);
      setDate(seedKey);
      setEndDate(seedKey);
      if (draftStart && draftEnd) {
        setStartTime(`${String(draftStart.getHours()).padStart(2, "0")}:${String(draftStart.getMinutes()).padStart(2, "0")}`);
        setEndTime(`${String(draftEnd.getHours()).padStart(2, "0")}:${String(draftEnd.getMinutes()).padStart(2, "0")}`);
      } else {
        setStartTime("14:00");
        setEndTime("15:00");
      }
      setDescription("");
      setLeaveType("paid_leave");
      setVideoLink("");
      setLocation("");
      setPriority("low");
      setRepeat("none");
      setInvitedEmployees([]);
      if ((initialType === "absence" || absenceOnly) && currentUser) {
        const self =
          employees.find((e) => e.id === currentUser.id) ||
          ({
            id: currentUser.id,
            fullName: currentUser.fullName || "Me",
            email: currentUser.email || "",
            role: currentUser.role || "employee",
          } as Employee);
        setInvitedEmployees([self]);
      }
    }
  }, [open, editEvent, initialType, initialDate, draftTitle, draftStart, draftEnd, employees, currentUser, absenceOnly]);

  useEffect(() => {
    if (!open || !absenceOnly || !currentUser) return;
    setEventType("absence");
    setInvitedEmployees([
      {
        id: currentUser.id,
        fullName: currentUser.fullName || "Me",
        email: currentUser.email || "",
        role: currentUser.role || "employee",
      } as Employee,
    ]);
  }, [open, absenceOnly, currentUser]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const lockedType: CalendarEventType = absenceOnly ? "absence" : eventType;
  const leaveBounds = getLeavePlanningBounds();
  const calendarDateBounds = getCalendarDateInputBounds();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Event title is required");
      return;
    }
    setSaving(true);
    try {
      const payload: any = {
        type: lockedType,
        title,
        description,
        priority,
        repeat,
      };

      if (lockedType === "absence") {
        const leaveStart = date;
        const leaveEnd = endDate || date;
        if (
          leaveStart < leaveBounds.min ||
          leaveStart > leaveBounds.max ||
          leaveEnd < leaveBounds.min ||
          leaveEnd > leaveBounds.max
        ) {
          toast.error(`Leave can only be planned from today through ${leaveBounds.maxYear}.`);
          setSaving(false);
          return;
        }

        let userId = currentUser?.id ?? null;
        if (!userId) {
          try {
            const res = await api.get("/api/auth/me");
            userId = res.data?.user?.id ?? null;
            if (res.data?.user) await refetchCurrentUser();
          } catch {
            userId = null;
          }
        }
        if (!userId) {
          toast.error(
            "Unable to identify your account for the leave request. Refresh the page and try again."
          );
          setSaving(false);
          return;
        }
        payload.startDate = date;
        payload.endDate = endDate || date;
        payload.leaveType = leaveType;
        payload.isFullDay = true;
        payload.fullDay = true;
        payload.assignedTo = userId;
      } else if (eventType === "task") {
        payload.date = date;
        payload.deadline = `${date}T${startTime}:00`;
        payload.assignedTo = invitedEmployees[0]?.id || null;
      } else {
        payload.date = date;
        payload.startTime = startTime;
        payload.endTime = endTime;
        payload.isFullDay = false;
        payload.assignedTo = invitedEmployees[0]?.id || null;
        payload.videoLink = videoLink || null;
        payload.location = location || null;
      }

      await onSave(payload, editEvent?.id);
      onClose();
    } catch {
      // Handled in view
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveInvitee = (id: number) => {
    setInvitedEmployees(invitedEmployees.filter(x => x.id !== id));
  };

  const kind = lockedType === "absence" ? "Absence" : lockedType === "task" ? "Task" : lockedType === "appointment" ? "Appointment" : "Meeting";
  const heading = editEvent ? `Edit ${kind}` : lockedType === "absence" ? "Request Leave" : `Create ${kind}`;
  const pick = (emp: Employee) => {
    setInvitedEmployees(eventType === "task" ? [emp] : [...invitedEmployees, emp]);
    setInviteText("");
  };
  const query = inviteText.trim().toLowerCase();
  const matches = employees
    .filter((emp) => !invitedEmployees.some((x) => x.id === emp.id))
    .filter((emp) => !query || emp.fullName?.toLowerCase().includes(query) || String(emp.id).includes(query))
    .slice(0, 6);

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

  return createPortal(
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
    </div>,
    document.body
  );
};

export default EventCreateModal;
