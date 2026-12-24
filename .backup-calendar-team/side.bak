import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Eye, EyeOff, Search, X } from "lucide-react";
import { layerColor, CAL_COLORS } from "../../lib/calendarTheme";
import type { CalendarEvent, CalendarEventType } from "../../types/calendar.types";
import { GlassCalendar } from "./GlassCalendar";
import { employeeService } from "../../api/employeeService";
import type { Employee } from "../../types/employee.types";
import { formatAvatarUrl } from "../../lib/calendarUtils";
import { PRESET_AVATAR_MAP } from "../../lib/avatarPresets";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";

interface Props {
  anchor: Date;
  selected: Date;
  events: CalendarEvent[];
  allEvents: CalendarEvent[];
  layers: Record<CalendarEventType, boolean>;
  onLayersChange: (layers: Record<CalendarEventType, boolean>) => void;
  onSelectDay: (d: Date) => void;
  onMonthChange: (d: Date) => void;
  onCreate: (type: CalendarEventType) => void;
  peopleSearch: string;
  onPeopleSearch: (s: string) => void;
  machinistMode?: boolean;
  section: "picker" | "team";
}

const LAYER_TYPES: CalendarEventType[] = ["event", "task", "appointment", "absence", "reminder"];

export const CalendarSidebar: React.FC<Props> = ({
  anchor,
  selected,
  events: _events,
  allEvents,
  layers,
  onLayersChange,
  onSelectDay,
  onMonthChange,
  onCreate,
  peopleSearch,
  onPeopleSearch,
  machinistMode = false,
  section,
}) => {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [detailModal, setDetailModal] = useState<{
    status: "available" | "meeting" | "busy" | "leave";
    title: string;
    list: Employee[];
  } | null>(null);

  // Fetch real employees for teammate list and availability (admin calendar only)
  useEffect(() => {
    if (machinistMode || section !== "team") return;
    const fetchEmployees = async () => {
      try {
        const data = await employeeService.getAll();
        setEmployees(data);
      } catch (err) {
        console.error("Failed to load employees for calendar sidebar:", err);
      }
    };
    fetchEmployees();
  }, [machinistMode, section]);

  if (machinistMode) {
    if (section === "team") return null;
    return (
      <aside className="w-full max-w-full overflow-hidden space-y-5">
        <button
          type="button"
          onClick={() => onCreate("absence")}
          className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#A00000] hover:bg-[#8A0000] text-white text-sm font-semibold shadow-sm transition-colors"
        >
          <Plus className="w-4.5 h-4.5" />
          Apply for Leave
        </button>

        <GlassCalendar
          anchor={anchor}
          selected={selected}
          events={allEvents}
          onSelectDay={onSelectDay}
          onMonthChange={onMonthChange}
        />
      </aside>
    );
  }

  // Compute live availability statuses
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const todayEnd = todayStart + 24 * 60 * 60 * 1000;

  const userStatusMap = React.useMemo(() => {
    const statuses: Record<number, "available" | "meeting" | "busy" | "leave"> = {};

    // Set default as available
    employees.forEach(emp => {
      statuses[emp.id] = "available";
    });

    // Check today's events for statuses
    allEvents.forEach(ev => {
      if (ev.isCompleted) return;

      const start = new Date(ev.startAt).getTime();
      const end = new Date(ev.endAt).getTime();

      // If event occurs today
      if (start < todayEnd && end >= todayStart) {
        ev.assignedTo.forEach(userIdStr => {
          const uId = Number(userIdStr);
          if (!uId || !statuses[uId]) return;

          if (ev.type === "absence") {
            statuses[uId] = "leave";
          } else if (ev.type === "appointment" || (ev.type === "event" && !ev.linkedPO)) {
            // If currently happening
            const current = now.getTime();
            if (start <= current && end >= current) {
              statuses[uId] = "meeting";
            }
          } else if (ev.type === "task" && statuses[uId] === "available") {
            statuses[uId] = "busy";
          }
        });
      }
    });

    return statuses;
  }, [employees, allEvents]);

  // Find detailed event notes for a user based on their active status
  const getUserActiveEventDetail = (userId: number, status: "meeting" | "busy" | "leave") => {
    const todayEvents = allEvents.filter(ev => {
      if (ev.isCompleted || !ev.assignedTo.includes(String(userId))) return false;
      const start = new Date(ev.startAt).getTime();
      const end = new Date(ev.endAt).getTime();
      return start < todayEnd && end >= todayStart;
    });

    if (status === "leave") {
      const leaveEv = todayEvents.find(ev => ev.type === "absence");
      if (leaveEv) {
        return {
          detail: leaveEv.title || "Annual Leave",
          span: `${leaveEv.raw?.startDate || "Today"} to ${leaveEv.raw?.endDate || leaveEv.raw?.startDate || "Today"}`,
        };
      }
      return { detail: "Annual Leave", span: "Today" };
    }

    if (status === "meeting") {
      const meetingEv = todayEvents.find(
        (ev) =>
          (ev.type === "appointment" || (ev.type === "event" && !ev.linkedPO)) &&
          new Date(ev.startAt).getTime() <= now.getTime() &&
          new Date(ev.endAt).getTime() >= now.getTime()
      );
      if (meetingEv) {
        return {
          detail: meetingEv.title || "In a meeting",
          span: `${meetingEv.raw?.startTime || "00:00"} - ${meetingEv.raw?.endTime || "23:59"}`,
        };
      }
      return { detail: "Client Meeting", span: "Today" };
    }

    if (status === "busy") {
      const taskEv = todayEvents.find((ev) => ev.type === "task");
      if (taskEv) {
        return {
          detail: taskEv.title || "Working on task",
          span: taskEv.raw?.deadline
            ? `Due: ${new Date(taskEv.raw.deadline).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
            : "Today",
        };
      }
      return { detail: "Working on tasks", span: "Today" };
    }

    return null;
  };

  // Group employees by status
  const groupedEmployees = React.useMemo(() => {
    const groups = {
      available: [] as Employee[],
      meeting: [] as Employee[],
      busy: [] as Employee[],
      leave: [] as Employee[],
    };

    employees.forEach(emp => {
      const status = userStatusMap[emp.id] || "available";
      groups[status].push(emp);
    });

    return groups;
  }, [employees, userStatusMap]);

  // Filter employees by search query
  const filteredEmployees = employees.filter(emp =>
    emp.fullName?.toLowerCase().includes(peopleSearch.toLowerCase())
  );

  // Helper to resolve avatar URL for an employee (guards against empty strings from DB)
  const resolveAvatarUrl = (emp: Employee): string | null => {
    const img = emp.profileImage?.trim();
    if (img) return formatAvatarUrl(img);
    if (emp.avatarPresetId && PRESET_AVATAR_MAP[emp.avatarPresetId]) return PRESET_AVATAR_MAP[emp.avatarPresetId];
    return null;
  };

  // Helper to render Avatar stacks
  const renderAvatarStack = (list: Employee[]) => {
    return (
      <div className="flex -space-x-1.5 overflow-hidden">
        {list.slice(0, 3).map((emp, i) => (
          <div
            key={emp.id}
            className="inline-block h-5 w-5 rounded-full ring-2 ring-white overflow-hidden shrink-0"
            style={{ zIndex: 10 - i }}
          >
            <EmployeeAvatar
              name={emp.fullName || "?"}
              avatarUrl={resolveAvatarUrl(emp) ?? undefined}
              avatarPresetId={emp.avatarPresetId}
              size="xs"
            />
          </div>
        ))}
        {list.length > 3 && (
          <span className="flex items-center justify-center h-5 w-5 rounded-full bg-gray-50 border border-gray-200 text-[8px] font-bold text-gray-500 ring-2 ring-white">
            +{list.length - 3}
          </span>
        )}
      </div>
    );
  };

  // Helper to calculate category counts
  const getCategoryCount = (type: CalendarEventType) => {
    return allEvents.filter(e => e.type === type).length;
  };

  if (section === "picker") {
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
      <div className="grid md:grid-cols-3 border-y border-gray-200 divide-y md:divide-y-0 md:divide-x divide-gray-200">
      {/* Categories Layer Toggle Card */}
      <div className="min-w-0 py-4 md:px-4">
        <p className="text-base font-semibold text-gray-900 mb-3">Categories</p>
        <div className="space-y-2.5">
          {LAYER_TYPES.map((t) => {
            const label = CAL_COLORS[t].label;
            const isVisible = layers[t];
            const count = getCategoryCount(t);
            return (
              <div key={t} className="flex items-center justify-between group">
                <button
                  type="button"
                  onClick={() => onLayersChange({ ...layers, [t]: !isVisible })}
                  className={`flex items-center gap-3 text-xs font-medium text-left transition-colors ${isVisible ? "text-gray-700 font-semibold" : "text-gray-400 line-through"
                    }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: isVisible ? layerColor(t).main : "#d1d5db" }} />
                  {label}
                </button>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-gray-400 bg-gray-50 border border-gray-100 px-1.5 py-0.5 rounded-md min-w-[20px] text-center">
                    {count}
                  </span>
                  <button
                    type="button"
                    onClick={() => onLayersChange({ ...layers, [t]: !isVisible })}
                    className="text-gray-300 hover:text-gray-500 transition-colors"
                  >
                    {isVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-gray-400" />}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Team Availability */}
      <div className="min-w-0 py-4 md:px-4">
        <p className="text-base font-semibold text-gray-900 mb-3">Team Availability</p>
        <div className="space-y-3">
          {/* Available */}
          <button
            type="button"
            onClick={() => setDetailModal({
              status: "available",
              title: "Available Employees",
              list: groupedEmployees.available
            })}
            className="w-full flex items-center justify-between text-xs font-medium hover:bg-gray-50 p-1.5 rounded-lg transition-colors text-left"
          >
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-green-500" />
              <span className="text-gray-700">Available</span>
            </div>
            <div className="flex items-center gap-2">
              {renderAvatarStack(groupedEmployees.available)}
              <span className="text-gray-500 font-bold w-4 text-right">{groupedEmployees.available.length}</span>
            </div>
          </button>

          {/* In Meetings */}
          <button
            type="button"
            onClick={() => setDetailModal({
              status: "meeting",
              title: "Employees in Meetings",
              list: groupedEmployees.meeting
            })}
            className="w-full flex items-center justify-between text-xs font-medium hover:bg-gray-50 p-1.5 rounded-lg transition-colors text-left"
          >
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-red-500" />
              <span className="text-gray-700">In Meetings</span>
            </div>
            <div className="flex items-center gap-2">
              {renderAvatarStack(groupedEmployees.meeting)}
              <span className="text-gray-500 font-bold w-4 text-right">{groupedEmployees.meeting.length}</span>
            </div>
          </button>

          {/* Busy */}
          <button
            type="button"
            onClick={() => setDetailModal({
              status: "busy",
              title: "Busy Employees",
              list: groupedEmployees.busy
            })}
            className="w-full flex items-center justify-between text-xs font-medium hover:bg-gray-50 p-1.5 rounded-lg transition-colors text-left"
          >
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-yellow-500" />
              <span className="text-gray-700">Busy</span>
            </div>
            <div className="flex items-center gap-2">
              {renderAvatarStack(groupedEmployees.busy)}
              <span className="text-gray-500 font-bold w-4 text-right">{groupedEmployees.busy.length}</span>
            </div>
          </button>

          {/* On Leave */}
          <button
            type="button"
            onClick={() => setDetailModal({
              status: "leave",
              title: "Employees on Leave",
              list: groupedEmployees.leave
            })}
            className="w-full flex items-center justify-between text-xs font-medium hover:bg-gray-50 p-1.5 rounded-lg transition-colors text-left"
          >
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-gray-400" />
              <span className="text-gray-700">On Leave</span>
            </div>
            <div className="flex items-center gap-2">
              {renderAvatarStack(groupedEmployees.leave)}
              <span className="text-gray-500 font-bold w-4 text-right">{groupedEmployees.leave.length}</span>
            </div>
          </button>
        </div>
      </div>

      {/* Teammates Search & List */}
      <div className="min-w-0 py-4 md:px-4">
        <p className="text-base font-semibold text-gray-900 mb-2">People</p>
        <div className="relative mb-3">
          <input
            type="text"
            value={peopleSearch}
            onChange={(e) => onPeopleSearch(e.target.value)}
            placeholder="Search teammates..."
            className="w-full text-xs rounded-full border border-gray-100 bg-gray-50 px-8 py-2.5 outline-none focus:bg-white focus:border-red-100 transition-all placeholder-gray-400"
          />
          <Search className="absolute left-3 top-3 w-3.5 h-3.5 text-gray-400" />
        </div>

        <div className="space-y-3 max-h-[220px] overflow-y-auto pr-1">
          {filteredEmployees.length === 0 ? (
            <p className="text-[10px] text-gray-400 text-center py-2">No teammates found</p>
          ) : (
            filteredEmployees.map((emp) => {
              const isOnline = emp.lastActivityAt
                ? (Date.now() - new Date(emp.lastActivityAt).getTime()) < 45 * 1000
                : false;
              const statusDotColor = isOnline ? "bg-green-500" : "bg-gray-300";
              const avatarSrc = resolveAvatarUrl(emp);
              return (
                <button
                  key={emp.id}
                  onClick={() => navigate(`/employees/${emp.id}`)}
                  className="w-full flex items-center justify-between hover:bg-gray-50 p-1.5 rounded-lg transition-colors text-left"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-full overflow-hidden shrink-0">
                      <EmployeeAvatar
                        name={emp.fullName || "?"}
                        avatarUrl={avatarSrc ?? undefined}
                        avatarPresetId={emp.avatarPresetId}
                        size="sm"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-gray-900 truncate leading-tight">{emp.fullName}</p>
                      <p className="text-[9px] text-gray-400 truncate">{emp.designation || emp.role || "Staff"}</p>
                    </div>
                  </div>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${statusDotColor}`}
                    title={isOnline ? "Online" : "Offline"}
                  />
                </button>
              );
            })
          )}
        </div>
      </div>

      </div>

      {/* Team Status Detail Modal popup */}
      {detailModal && (
        <div className="fixed inset-0 z-[350] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-[24px] shadow-xl w-full max-w-md max-h-[80vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h3 className="text-sm font-bold text-gray-900">{detailModal.title}</h3>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="p-1 rounded-full hover:bg-gray-100 text-gray-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
              {detailModal.list.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-6">No employees currently under this status.</p>
              ) : (
                detailModal.list.map((emp) => {
                  const evDetail = detailModal.status !== "available" ? getUserActiveEventDetail(emp.id, detailModal.status) : null;
                  return (
                    <button
                      key={emp.id}
                      onClick={() => {
                        setDetailModal(null);
                        navigate(`/employees/${emp.id}`);
                      }}
                      className="w-full flex items-start justify-between p-3 rounded-xl border border-gray-55 hover:bg-gray-50 text-left transition-colors"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full overflow-hidden shrink-0 mt-0.5">
                          <EmployeeAvatar
                            name={emp.fullName || "?"}
                            avatarUrl={resolveAvatarUrl(emp) ?? undefined}
                            avatarPresetId={emp.avatarPresetId}
                            size="sm"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-gray-900 leading-tight">{emp.fullName}</p>
                          <p className="text-[9px] text-gray-400 mt-0.5">{emp.designation || emp.role || "Staff"}</p>
                          {evDetail && (
                            <div className="mt-2 text-[10px] font-semibold text-[#A00000] bg-[#FCEAEA] px-2 py-0.5 rounded-md inline-block">
                              {evDetail.detail}
                            </div>
                          )}
                        </div>
                      </div>
                      {evDetail?.span && (
                        <span className="text-[9px] font-bold text-gray-400 shrink-0">
                          {evDetail.span}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
