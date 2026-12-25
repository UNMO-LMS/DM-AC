import React, { useEffect, useState } from "react";
import {
  Calendar as CalendarIcon,
  Video,
  X,
  ArrowRight,
  MapPin,
  CheckSquare,
  UserX,
  Bell,
} from "lucide-react";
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
}) => {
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
  const labelCls = "block mb-1 text-xs font-semibold text-gray-600";
  const fieldCls = "w-full h-10 rounded-lg border border-gray-200 bg-white px-3 text-[13px] text-gray-900 outline-none placeholder-gray-400 transition-colors focus:border-[#A00000] focus:ring-2 focus:ring-[#A00000]/10";

  const pick = (emp: Employee) => {
    setInvitedEmployees(eventType === "task" ? [emp] : [...invitedEmployees, emp]);
    setInviteText("");
  };
  const query = inviteText.trim().toLowerCase();
  const matches = employees
    .filter((emp) => !invitedEmployees.some((x) => x.id === emp.id))
    .filter((emp) => !query || emp.fullName?.toLowerCase().includes(query) || String(emp.id).includes(query))
    .slice(0, 6);

  return (
    <div className="ecm-backdrop fixed inset-0 z-[300] flex items-center justify-center p-3 sm:p-4 bg-black/45">
      <style>{`
        .ecm-backdrop { animation: ecm-fade .12s ease-out; }
        .ecm-panel { animation: ecm-rise .16s ease-out; }
        @keyframes ecm-fade { from { opacity: 0; } }
        @keyframes ecm-rise { from { opacity: 0; transform: translateY(8px) scale(.985); } }
        @media (prefers-reduced-motion: reduce) { .ecm-backdrop, .ecm-panel { animation: none; } }
      `}</style>
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label={heading}
        className="ecm-panel w-full max-w-[600px] max-h-[92vh] flex flex-col overflow-hidden rounded-2xl bg-white shadow-[0_20px_50px_rgba(0,0,0,0.18)]"
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
          <h2 className="text-base font-bold text-gray-900">{heading}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center">
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>

        <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden px-5 py-4 space-y-4">
          {!absenceOnly && (
            <div role="group" aria-label="Event category" className="flex flex-wrap gap-1.5">
              {categoryOptions.map((opt) => {
                const OptIcon = opt.icon;
                const selected = eventType === opt.type;
                return (
                  <button
                    key={opt.type}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setEventType(opt.type);
                      if (opt.type === "absence" && invitedEmployees.length === 0 && currentUser) {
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
                    }}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-xs font-semibold transition-colors ${
                      selected ? "border-[#A00000] bg-[#FCEAEA] text-[#A00000]" : "border-gray-200 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    <OptIcon className="w-3.5 h-3.5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          <input
            autoFocus
            aria-label={lockedType === "absence" ? "Absence reason" : `${kind} title`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={lockedType === "absence" ? "Add absence reason" : `Add ${kind.toLowerCase()} title`}
            className="w-full border-0 border-b-2 border-gray-200 bg-transparent px-0 py-2 text-lg font-semibold text-gray-900 outline-none placeholder-gray-400 focus:border-[#A00000]"
            required
          />

          {lockedType === "absence" && (
            <>
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
                This leave is for you only, from today through 31 December {leaveBounds.maxYear}. It goes to your line
                manager for approval and appears on the calendar after approval. At the top of the working hierarchy
                (or reporting directly to a director), it is approved immediately.
              </p>
              <label className="block">
                <span className={labelCls}>Leave type</span>
                <select value={leaveType} onChange={(e) => setLeaveType(e.target.value)} className={fieldCls}>
                  <option value="paid_leave">Paid Leave</option>
                  <option value="sickness">Sickness / Medical Leave</option>
                  <option value="other">Other Absence</option>
                </select>
              </label>
              <div className="flex flex-wrap gap-3">
                <LeaveDateSelect label="Start Date" value={date} min={leaveBounds.min} max={leaveBounds.max} onChange={setDate} />
                <ArrowRight className="w-4 h-4 text-gray-400 shrink-0 mt-5 hidden md:block" />
                <LeaveDateSelect label="End Date" value={endDate} min={leaveBounds.min} max={leaveBounds.max} onChange={setEndDate} />
              </div>
            </>
          )}

          {lockedType !== "absence" && (
            <div className={`grid grid-cols-2 gap-3 ${lockedType === "task" ? "" : "sm:grid-cols-[1.4fr_1fr_1fr]"}`}>
              <label className={lockedType === "task" ? "" : "col-span-2 sm:col-span-1"}>
                <span className={labelCls}>{lockedType === "task" ? "Due date" : "Date"}</span>
                <input type="date" value={date} min={calendarDateBounds.min} max={calendarDateBounds.max} onChange={(e) => setDate(e.target.value)} className={fieldCls} />
              </label>
              <label>
                <span className={labelCls}>{lockedType === "task" ? "Due time" : "Starts"}</span>
                <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={fieldCls} />
              </label>
              {lockedType !== "task" && (
                <label>
                  <span className={labelCls}>Ends</span>
                  <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={fieldCls} />
                </label>
              )}
            </div>
          )}

          {!absenceOnly && lockedType !== "absence" && (
            <div>
              <span className={labelCls}>{eventType === "task" ? "Assignee" : "Participants"}</span>
              <div className="flex flex-wrap items-center gap-1.5 min-h-10 rounded-lg border border-gray-200 px-2 py-1 focus-within:border-[#A00000]">
                {invitedEmployees.map((emp) => (
                  <span key={emp.id} className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 pl-1 pr-2 py-0.5 text-xs font-semibold text-gray-800">
                    <span className="w-5 h-5 rounded-full overflow-hidden shrink-0">
                      <EmployeeAvatar name={emp.fullName || "?"} avatarUrl={emp.profileImage || undefined} avatarPresetId={emp.avatarPresetId} size="xs" />
                    </span>
                    {emp.fullName}
                    <button type="button" aria-label={`Remove ${emp.fullName}`} onClick={() => handleRemoveInvitee(emp.id)} className="hover:text-red-600">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  aria-label="Search teammates"
                  placeholder="Search by name or ID"
                  value={inviteText}
                  onChange={(e) => setInviteText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    if (!query) return;
                    if (matches[0]) pick(matches[0]);
                    else toast.error("Employee not found");
                  }}
                  className="flex-1 min-w-[140px] border-0 bg-transparent px-1 py-1 text-[13px] outline-none"
                />
              </div>
              {matches.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {matches.map((emp) => (
                    <button key={emp.id} type="button" title={`ID #${emp.id}`} onClick={() => pick(emp)} className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 pl-1 pr-2.5 py-0.5 text-xs text-gray-700 hover:border-[#A00000] hover:bg-[#FCEAEA]">
                      <span className="w-5 h-5 rounded-full overflow-hidden shrink-0">
                        <EmployeeAvatar name={emp.fullName || "?"} avatarUrl={emp.profileImage || undefined} avatarPresetId={emp.avatarPresetId} size="xs" />
                      </span>
                      {emp.fullName}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {lockedType === "event" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label>
                <span className={labelCls}>Video call link</span>
                <span className="relative block">
                  <Video className="absolute left-3 top-3 w-4 h-4 text-gray-400 pointer-events-none" />
                  <input type="text" value={videoLink} onChange={(e) => setVideoLink(e.target.value)} placeholder="Google Meet or Zoom URL" className={`${fieldCls} !pl-9`} />
                </span>
              </label>
              <label>
                <span className={labelCls}>Location</span>
                <span className="relative block">
                  <MapPin className="absolute left-3 top-3 w-4 h-4 text-gray-400 pointer-events-none" />
                  <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Conference Room A" className={`${fieldCls} !pl-9`} />
                </span>
              </label>
            </div>
          )}

          {lockedType !== "absence" && (
            <div className="grid grid-cols-2 gap-3">
              <label>
                <span className={labelCls}>Priority</span>
                <select value={priority} onChange={(e) => setPriority(e.target.value)} className={fieldCls}>
                  <option value="low">Low Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="high">High Priority</option>
                  <option value="urgent">Urgent</option>
                </select>
              </label>
              <label>
                <span className={labelCls}>Repeat</span>
                <select value={repeat} onChange={(e) => setRepeat(e.target.value)} className={fieldCls}>
                  <option value="none">Does not repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </label>
            </div>
          )}

          <label className="block">
            <span className={labelCls}>Description</span>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add details, links, or instructions"
              className={`${fieldCls} !h-auto py-2`}
            />
          </label>
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-gray-100">
          <div>
            {editEvent && (editEvent.type === "absence" || editEvent.machinistAbsenceId) && onDelete && (
              <button
                type="button"
                onClick={async () => {
                  if (window.confirm("Are you sure you want to cancel this leave request?")) {
                    onClose();
                    await onDelete(editEvent.id);
                  }
                }}
                className="h-9 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-[13px] font-semibold"
              >
                Cancel Leave Request
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="h-9 px-4 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-[13px] font-semibold">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="h-9 px-6 rounded-lg bg-[#A00000] hover:bg-[#8A0000] text-white text-[13px] font-semibold disabled:opacity-50">
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default EventCreateModal;
