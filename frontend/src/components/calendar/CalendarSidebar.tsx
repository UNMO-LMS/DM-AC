import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { TeamPanels, type TeamSection } from "./TeamPanels";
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
  only?: TeamSection;
  eventsLoading?: boolean;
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
  only,
  eventsLoading = false,
}) => {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [empLoading, setEmpLoading] = useState(true);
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
      } finally {
        setEmpLoading(false);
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
        layers={layers}
        onLayersChange={onLayersChange}
        anchor={anchor}
        selected={selected}
        events={allEvents}
        onSelectDay={onSelectDay}
        onMonthChange={onMonthChange}
      />
    );
  }

  return (
    <TeamPanels
      only={only}
      loading={empLoading || eventsLoading}
      types={LAYER_TYPES}
      layers={layers}
      onLayersChange={onLayersChange}
      getCategoryCount={getCategoryCount}
      groups={groupedEmployees}
      people={filteredEmployees}
      peopleSearch={peopleSearch}
      onPeopleSearch={onPeopleSearch}
      detailModal={detailModal}
      setDetailModal={setDetailModal}
      getDetail={getUserActiveEventDetail}
      resolveAvatarUrl={resolveAvatarUrl}
      renderAvatarStack={renderAvatarStack}
      onOpenEmployee={(id) => navigate(`/employees/${id}`)}
    />
  );
};
