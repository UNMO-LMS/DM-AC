import React, { useEffect, useState } from "react";
import {
  Calendar as CalendarIcon,
  Clock,
  Video,
  X,
  ArrowRight,
  ChevronDown,
  MapPin,
  AlertCircle,
  RefreshCw,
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
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);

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

  const handleAddInvitee = () => {
    if (!inviteText.trim()) return;
    const match = employees.find(
      e =>
        e.fullName?.toLowerCase().includes(inviteText.toLowerCase()) ||
        String(e.id).includes(inviteText)
    );
    if (match) {
      if (!invitedEmployees.some(x => x.id === match.id)) {
        setInvitedEmployees([...invitedEmployees, match]);
      }
      setInviteText("");
    } else {
      toast.error("Employee not found");
    }
  };

  const handleRemoveInvitee = (id: number) => {
    setInvitedEmployees(invitedEmployees.filter(x => x.id !== id));
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-[660px] bg-white rounded-[28px] shadow-[0_20px_50px_rgba(0,0,0,0.15)] overflow-hidden max-h-[90vh] flex flex-col border border-gray-100"
      >
        {/* Modal Header */}
        <div className="px-8 py-5 border-b border-[#EEEEEF] flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">
            {editEvent
              ? lockedType === "absence"
                ? "Edit Absence"
                : lockedType === "task"
                ? "Edit Task"
                : lockedType === "appointment"
                ? "Edit Appointment"
                : "Edit Meeting"
              : lockedType === "absence"
              ? "Request Leave"
              : lockedType === "task"
              ? "Create Task"
              : lockedType === "appointment"
              ? "Create Appointment"
              : "Create Meeting"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center transition-colors"
          >
            <X className="w-4.5 h-4.5 text-gray-500" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-8 space-y-6 overflow-y-auto overflow-x-hidden flex-1 min-w-0">
          {/* Title Input */}
          <div>
            <label className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-1">
              {lockedType === "absence"
                ? "Absence Reason"
                : lockedType === "task"
                ? "Task Title"
                : lockedType === "appointment"
                ? "Appointment Title"
                : "Meeting Title"}
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                lockedType === "absence"
                  ? "e.g. Annual Leave, Medical Appointment"
                  : lockedType === "task"
                  ? "e.g. Review PO #12345, Send Invoice"
                  : lockedType === "appointment"
                  ? "e.g. Supplier sync-up, Interview"
                  : "e.g. Daily Standup or Supply Meeting"
              }
              className="w-full text-base font-semibold rounded-xl border border-[#E8E8EA] px-4 py-3 outline-none focus:border-[#A00000] placeholder-gray-400 transition-colors"
              required
            />
          </div>

          {/* Event Category — hidden for machinists (leave-only); forced to absence */}
          {!absenceOnly && (
            <div>
              <label className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-1">
                Add Event Category
              </label>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setCategoryDropdownOpen(!categoryDropdownOpen)}
                  className="w-full flex items-center justify-between rounded-xl border border-[#E8E8EA] px-4 py-3 text-xs font-bold text-gray-800 bg-white hover:border-gray-300 focus:border-[#A00000] outline-none transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    {(() => {
                      const ActiveIcon = categoryOptions.find(c => c.type === eventType)?.icon || Video;
                      return <ActiveIcon className="w-4 h-4 text-[#A00000]" />;
                    })()}
                    <span className="capitalize">{categoryOptions.find(c => c.type === eventType)?.label || eventType}</span>
                  </div>
                  <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform ${categoryDropdownOpen ? "rotate-180" : ""}`} />
                </button>

                {categoryDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setCategoryDropdownOpen(false)}
                    />
                    <div className="absolute z-50 left-0 right-0 mt-1.5 bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden py-1 divide-y divide-gray-50 animate-in fade-in zoom-in-95 duration-150">
                      {categoryOptions.map((opt) => {
                        const OptIcon = opt.icon;
                        const isSelected = eventType === opt.type;
                        return (
                          <button
                            key={opt.type}
                            type="button"
                            onClick={() => {
                              setEventType(opt.type);
                              setCategoryDropdownOpen(false);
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
                            className={`w-full flex items-center gap-3 px-4 py-2.5 text-xs font-bold text-left transition-colors ${
                              isSelected ? "bg-red-50 text-[#A00000]" : "text-gray-700 hover:bg-gray-50"
                            }`}
                          >
                            <OptIcon className={`w-4 h-4 ${isSelected ? "text-[#A00000]" : "text-gray-500"}`} />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Leave Info Notice */}
          {lockedType === "absence" && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
              This leave is for you only. Use the calendar picker for start and end dates — selectable range is
              today through 31 December {leaveBounds.maxYear}. It goes to your line manager
              for approval and appears on the calendar after approval. If you are at the top of the working
              hierarchy (or report directly to a director), it is approved immediately.
            </p>
          )}

          {/* Leave Type Dropdown (Absence only) */}
          {lockedType === "absence" && (
            <div>
              <label className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-1">
                Leave Type
              </label>
              <select
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value)}
                className="w-full rounded-xl border border-[#E8E8EA] px-4 py-3 text-xs font-bold text-gray-800 outline-none focus:border-[#A00000] bg-white transition-colors"
              >
                <option value="paid_leave">Paid Leave</option>
                <option value="sickness">Sickness / Medical Leave</option>
                <option value="other">Other Absence</option>
              </select>
            </div>
          )}

          {/* Date & Time Picker Row */}
          <div>
            {lockedType === "absence" ? (
              <div className="flex flex-wrap gap-4">
                <LeaveDateSelect
                  label="Start Date"
                  value={date}
                  min={leaveBounds.min}
                  max={leaveBounds.max}
                  onChange={setDate}
                />
                <ArrowRight className="w-4 h-4 text-gray-400 shrink-0 mt-5 hidden md:block" />
                <LeaveDateSelect
                  label="End Date"
                  value={endDate}
                  min={leaveBounds.min}
                  max={leaveBounds.max}
                  onChange={setEndDate}
                />
              </div>
            ) : lockedType === "task" ? (
              <div className="flex flex-wrap gap-4">
                <div className="min-w-[240px] flex-1">
                  <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Due Date</label>
                  <div className="flex gap-2 rounded-xl border border-[#E8E8EA] p-3 items-center bg-gray-50/50">
                    <CalendarIcon className="w-4 h-4 text-gray-400 shrink-0" />
                    <input
                      type="date"
                      value={date}
                      min={calendarDateBounds.min}
                      max={calendarDateBounds.max}
                      onChange={(e) => setDate(e.target.value)}
                      className="bg-transparent text-xs font-semibold outline-none flex-1"
                    />
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-gray-400 shrink-0 mt-5 hidden md:block" />
                <div className="min-w-[240px] flex-1">
                  <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Due Time</label>
                  <div className="flex gap-2 rounded-xl border border-[#E8E8EA] p-3 items-center bg-gray-50/50">
                    <Clock className="w-4 h-4 text-gray-400 shrink-0" />
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="bg-transparent text-xs font-semibold outline-none flex-1"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start gap-4">
                  <div className="flex-1 min-w-0">
                    <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Start Date</label>
                    <div className="flex gap-2 rounded-xl border border-[#E8E8EA] p-3 items-center bg-gray-50/50">
                      <CalendarIcon className="w-4 h-4 text-gray-400 shrink-0" />
                      <input
                        type="date"
                        value={date}
                        min={calendarDateBounds.min}
                        max={calendarDateBounds.max}
                        onChange={(e) => setDate(e.target.value)}
                        className="bg-transparent text-xs font-semibold outline-none flex-1"
                      />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">End Date</label>
                    <div className="flex gap-2 rounded-xl border border-[#E8E8EA] p-3 items-center bg-gray-50/50">
                      <CalendarIcon className="w-4 h-4 text-gray-400 shrink-0" />
                      <input
                        type="date"
                        value={date}
                        min={calendarDateBounds.min}
                        max={calendarDateBounds.max}
                        onChange={(e) => setDate(e.target.value)}
                        className="bg-transparent text-xs font-semibold outline-none flex-1"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="flex-1 min-w-0">
                    <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Start Time</label>
                    <div className="flex gap-2 rounded-xl border border-[#E8E8EA] p-3 items-center bg-gray-50/50">
                      <Clock className="w-4 h-4 text-gray-400 shrink-0" />
                      <input
                        type="time"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="bg-transparent text-xs font-semibold outline-none flex-1 px-2"
                      />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">End Time</label>
                    <div className="flex gap-2 rounded-xl border border-[#E8E8EA] p-3 items-center bg-gray-50/50">
                      <Clock className="w-4 h-4 text-gray-400 shrink-0" />
                      <input
                        type="time"
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        className="bg-transparent text-xs font-semibold outline-none flex-1 px-2"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Description Text Area */}
          <div>
            <label className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-1">
              Description / Notes
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add details, links, or instructions..."
              className="w-full text-xs font-medium rounded-xl border border-[#E8E8EA] px-4 py-3 outline-none focus:border-[#A00000] placeholder-gray-400 transition-colors min-h-[80px]"
            />
          </div>

          {/* Video Link & Location (Shown for meetings only) */}
          {lockedType === "event" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-1">
                  Video Call Link
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={videoLink}
                    onChange={(e) => setVideoLink(e.target.value)}
                    placeholder="e.g. Google Meet or Zoom URL"
                    className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] pl-10 pr-4 py-3 outline-none focus:border-[#A00000] placeholder-gray-400 transition-colors"
                  />
                  <Video className="absolute left-3.5 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-1">
                  Location
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Conference Room A"
                    className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] pl-10 pr-4 py-3 outline-none focus:border-[#A00000] placeholder-gray-400 transition-colors"
                  />
                  <MapPin className="absolute left-3.5 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>
            </div>
          )}

          {/* Priority & Recurrence (Shown for non-absence events) */}
          {lockedType !== "absence" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-1">
                  Priority
                </label>
                <div className="relative">
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full rounded-xl border border-[#E8E8EA] pl-10 pr-4 py-3 text-xs font-bold text-gray-800 outline-none focus:border-[#A00000] appearance-none bg-white transition-colors"
                  >
                    <option value="low">Low Priority</option>
                    <option value="medium">Medium Priority</option>
                    <option value="high">High Priority</option>
                    <option value="urgent">Urgent</option>
                  </select>
                  <AlertCircle className="absolute left-3.5 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                  <ChevronDown className="absolute right-4 top-4 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-1">
                  Repeat Recurrence
                </label>
                <div className="relative">
                  <select
                    value={repeat}
                    onChange={(e) => setRepeat(e.target.value)}
                    className="w-full rounded-xl border border-[#E8E8EA] pl-10 pr-4 py-3 text-xs font-bold text-gray-800 outline-none focus:border-[#A00000] appearance-none bg-white transition-colors"
                  >
                    <option value="none">Does not repeat</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                  <RefreshCw className="absolute left-3.5 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                  <ChevronDown className="absolute right-4 top-4 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                </div>
              </div>
            </div>
          )}

          {/* Assignee / participants — not shown for leave (always self) */}
          {!absenceOnly && lockedType !== "absence" && (
            <>
              <div className="relative">
                <label className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-1">
                  {eventType === "task" ? "Assignee" : "Add Participant"}
                </label>
                <div className="flex gap-2 p-2 rounded-xl border border-blue-100 bg-blue-50/30 min-h-[50px] items-center flex-wrap">
                  {invitedEmployees.map((emp) => (
                    <span
                      key={emp.id}
                      className="inline-flex items-center gap-1 bg-white border border-blue-100 rounded-lg px-2.5 py-1 text-xs font-bold text-gray-800 shadow-sm"
                    >
                      <div className="w-4 h-4 rounded-full overflow-hidden shrink-0">
                        <EmployeeAvatar
                          name={emp.fullName || "?"}
                          avatarUrl={emp.profileImage || undefined}
                          avatarPresetId={emp.avatarPresetId}
                          size="xs"
                        />
                      </div>
                      {emp.fullName}
                      <button
                        type="button"
                        onClick={() => handleRemoveInvitee(emp.id)}
                        className="hover:text-red-500 ml-1 transition-colors"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    placeholder={
                      eventType === "task"
                        ? "Assign task to teammate"
                        : "Invite Individual participant or your groups"
                    }
                    value={inviteText}
                    onChange={(e) => setInviteText(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAddInvitee())}
                    className="flex-1 bg-transparent text-xs outline-none min-w-0 py-1 px-2"
                  />
                  <button
                    type="button"
                    onClick={handleAddInvitee}
                    className="shrink-0 bg-[#A00000] hover:bg-[#8A0000] text-white px-4 py-1.5 rounded-lg text-xs font-bold transition-colors"
                  >
                    Add
                  </button>
                </div>

                {/* Teammate Search Suggestions Dropdown */}
                {inviteText.trim() && (
                  <div className="absolute left-0 right-0 mt-1 bg-white border border-[#EEEEEF] rounded-xl shadow-lg z-[350] max-h-[160px] overflow-y-auto divide-y divide-gray-50">
                    {employees
                      .filter(
                        (emp) =>
                          (emp.fullName?.toLowerCase().includes(inviteText.toLowerCase()) ||
                            String(emp.id).includes(inviteText)) &&
                          !invitedEmployees.some((x) => x.id === emp.id)
                      )
                      .map((emp) => (
                        <button
                          key={emp.id}
                          type="button"
                          onClick={() => {
                            if (eventType === "task") {
                              setInvitedEmployees([emp]);
                            } else {
                              setInvitedEmployees([...invitedEmployees, emp]);
                            }
                            setInviteText("");
                          }}
                          className="w-full flex items-center gap-2 px-4 py-2 hover:bg-gray-50 text-left transition-colors"
                        >
                          <div className="w-6 h-6 rounded-full bg-gray-100 border border-gray-200 overflow-hidden shrink-0">
                            <EmployeeAvatar
                              name={emp.fullName || "?"}
                              avatarUrl={emp.profileImage || undefined}
                              avatarPresetId={emp.avatarPresetId}
                              size="xs"
                            />
                          </div>
                          <span className="text-xs font-bold text-gray-800">{emp.fullName}</span>
                          <span className="text-[10px] text-gray-400">ID #{emp.id}</span>
                        </button>
                      ))}
                  </div>
                )}
              </div>

              {/* Available Participants List */}
              <div>
                <label className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-2">
                  {eventType === "task"
                    ? "Available Teammates (Click to assign)"
                    : "Available Participants (Click to invite)"}
                </label>
                <div className="border border-[#EEEEEF] rounded-xl overflow-hidden divide-y divide-gray-50 max-h-[160px] overflow-y-auto">
                  {employees.slice(0, 5).map((emp) => {
                    const isAlreadyInvited = invitedEmployees.some((x) => x.id === emp.id);
                    return (
                      <div
                        key={emp.id}
                        onClick={() => {
                          if (!isAlreadyInvited) {
                            if (eventType === "task") {
                              setInvitedEmployees([emp]);
                            } else {
                              setInvitedEmployees([...invitedEmployees, emp]);
                            }
                          } else {
                            handleRemoveInvitee(emp.id);
                          }
                        }}
                        className={`flex items-center justify-between p-3 cursor-pointer hover:bg-gray-50 transition-colors ${
                          isAlreadyInvited ? "bg-blue-50/20" : ""
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-gray-100 border border-gray-200 overflow-hidden shrink-0">
                            <EmployeeAvatar
                              name={emp.fullName || "?"}
                              avatarUrl={emp.profileImage || undefined}
                              avatarPresetId={emp.avatarPresetId}
                              size="xs"
                            />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-gray-900">{emp.fullName}</p>
                            <p className="text-[10px] text-gray-400">
                              ID #{emp.id} {isAlreadyInvited && "✓"}
                            </p>
                          </div>
                        </div>
                        <span className="text-[10px] font-bold text-gray-400 bg-gray-50 border border-gray-100 px-2 py-0.5 rounded-md">
                          {date.split("-").reverse().join(" ")} | {startTime} - {endTime}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-8 py-5 border-t border-[#EEEEEF] bg-gray-50 flex items-center justify-between gap-3">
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
                className="px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold transition-colors"
              >
                Cancel Leave Request
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-bold transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-xl bg-[#A00000] hover:bg-[#8A0000] text-white text-xs font-bold transition-colors disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default EventCreateModal;
