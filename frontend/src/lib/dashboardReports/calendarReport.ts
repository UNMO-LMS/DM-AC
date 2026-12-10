import { calendarService } from "../../api/calendarService";
import { employeeService } from "../../api/employeeService";
import { apiEventToCalendarEvent } from "../calendarUtils";
import type { CalendarEvent } from "../../types/calendar.types";
import type { DashboardReport, DashboardReportCard, DashboardReportRow } from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_UPPER = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function monthBounds(now: Date) {
  return {
    start: new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0),
    end: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999),
  };
}

function overlaps(event: CalendarEvent, start: Date, end: Date) {
  const from = new Date(event.startAt).getTime();
  const to = new Date(event.endAt).getTime();
  if (Number.isNaN(from) || Number.isNaN(to)) return false;
  return from <= end.getTime() && to >= start.getTime();
}

function dayCount(event: CalendarEvent) {
  const from = new Date(event.startAt);
  const to = new Date(event.endAt);
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime();
  return Math.max(1, Math.round((end - start) / 86400000) + 1);
}

interface DateInterval {
  startDay: number;
  endDay: number;
  label: string; // "01 Sep – 07 Sep"
  startDate: Date;
  endDate: Date;
  weekLabel: string; // "week 1- 2"
}

function buildMonthIntervals(now: Date): DateInterval[] {
  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthName = MONTHS[month];

  const intervals: DateInterval[] = [];

  // Partition into intervals that cover 100% of the month's days:
  // 1–7, 8–14, 15–21, 22–28, 29–end
  const rawRanges = [
    { start: 1, end: 7, week: "week 1- 2" },
    { start: 8, end: 14, week: "week 2- 3" },
    { start: 15, end: 21, week: "week 3- 4" },
    { start: 22, end: 28, week: "week 4- 5" },
  ];

  if (daysInMonth >= 29) {
    rawRanges.push({ start: 29, end: daysInMonth, week: "week 5- 6" });
  }

  for (const r of rawRanges) {
    const end = Math.min(r.end, daysInMonth);
    const label = `${pad2(r.start)} ${monthName} – ${pad2(end)} ${monthName}`;
    const startDate = new Date(year, month, r.start, 0, 0, 0, 0);
    const endDate = new Date(year, month, end, 23, 59, 59, 999);
    intervals.push({
      startDay: r.start,
      endDay: end,
      label,
      startDate,
      endDate,
      weekLabel: r.week,
    });
  }

  return intervals;
}

function eventInInterval(event: CalendarEvent, interval: DateInterval): boolean {
  const from = new Date(event.startAt).getTime();
  const to = new Date(event.endAt).getTime();
  if (Number.isNaN(from) || Number.isNaN(to)) return false;
  return from <= interval.endDate.getTime() && to >= interval.startDate.getTime();
}

function getEventEmployeeNames(event: CalendarEvent, empMap: Map<number, string>): string[] {
  const names = new Set<string>();
  if (event.assignedUser?.fullName?.trim()) {
    names.add(event.assignedUser.fullName.trim());
  }
  if (Array.isArray(event.assignedTo)) {
    for (const idStr of event.assignedTo) {
      const id = Number(idStr);
      if (id && empMap.has(id)) {
        names.add(empMap.get(id)!);
      }
    }
  }
  if (event.raw?.assignedTo && empMap.has(event.raw.assignedTo)) {
    names.add(empMap.get(event.raw.assignedTo)!);
  }
  if (event.raw?.assignedUser?.fullName?.trim()) {
    names.add(event.raw.assignedUser.fullName.trim());
  }
  return Array.from(names);
}

function formatIntervalEmployees(events: CalendarEvent[], empMap: Map<number, string>): string {
  const empNames = new Set<string>();
  for (const ev of events) {
    const names = getEventEmployeeNames(ev, empMap);
    for (const n of names) {
      empNames.add(n);
    }
  }

  if (empNames.size === 0) {
    return "—";
  }
  if (empNames.size === 1) {
    return Array.from(empNames)[0];
  }
  // If tasks/events are for more than 1 person, show "2 employee", "3 employee" instead of name
  return `${empNames.size} employee`;
}

/** Live calendar figures for the current month covering all dates. */
export async function buildCalendarAnalyticsReport(): Promise<DashboardReport> {
  const now = new Date();
  const { start, end } = monthBounds(now);

  const [rawEvents, employees] = await Promise.all([
    calendarService.getAll().catch(() => []),
    employeeService.getAll().catch(() => []),
  ]);

  const empMap = new Map<number, string>();
  for (const emp of employees) {
    if (emp.id && emp.fullName?.trim()) {
      empMap.set(emp.id, emp.fullName.trim());
    }
  }

  const events = rawEvents.map(apiEventToCalendarEvent).filter((event) => overlaps(event, start, end));

  const meetings = events.filter((event) => event.type === "event" && !event.linkedPO);
  const tasks = events.filter((event) => event.type === "task");
  const leaves = events.filter((event) => event.type === "absence" && Boolean(event.leaveType));
  const absences = events.filter((event) => event.type === "absence" && !event.leaveType);
  const appointments = events.filter((event) => event.type === "appointment");
  const reminders = events.filter((event) => event.type === "reminder");

  // Summary Metrics
  const upcoming = events.filter((event) => new Date(event.startAt).getTime() > now.getTime()).length;
  const pendingTasks = tasks.filter((event) => !event.isCompleted).length;
  const overdue = tasks.filter((event) => !event.isCompleted && new Date(event.endAt).getTime() < now.getTime()).length;

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const todayEnd = todayStart + 86400000;
  const busy = new Set<number>();
  for (const event of events) {
    if (event.isCompleted) continue;
    const from = new Date(event.startAt).getTime();
    const to = new Date(event.endAt).getTime();
    if (from < todayEnd && to >= todayStart && (event.type === "absence" || event.type === "appointment" || event.type === "event")) {
      for (const id of event.assignedTo) {
        const userId = Number(id);
        if (userId) busy.add(userId);
      }
    }
  }
  const teamAvailable = employees.filter((employee) => !busy.has(employee.id)).length;

  let minutes = 0;
  for (const event of events) {
    if (event.allDay) continue;
    const from = Math.max(new Date(event.startAt).getTime(), start.getTime());
    const to = Math.min(new Date(event.endAt).getTime(), end.getTime());
    if (to > from) minutes += (to - from) / 60000;
  }
  const scheduleHours = Math.round(minutes / 60);

  // Dynamic intervals covering all dates of the month (e.g., 01 Sep – 07 Sep, ..., 29 Sep – 30 Sep)
  const intervals = buildMonthIntervals(now);

  // 1. Meetings card rows
  const meetingRows: DashboardReportRow[] = intervals.map((interval) => {
    const evs = meetings.filter((e) => eventInInterval(e, interval));
    return {
      label: interval.label,
      value: `${evs.length} ${evs.length === 1 ? "Meeting" : "Meetings"}`,
      detail: formatIntervalEmployees(evs, empMap),
    };
  });

  // 2. Tasks card rows
  const taskRows: DashboardReportRow[] = intervals.map((interval) => {
    const evs = tasks.filter((e) => eventInInterval(e, interval));
    return {
      label: interval.label,
      value: `${evs.length} ${evs.length === 1 ? "Task" : "Tasks"}`,
      detail: formatIntervalEmployees(evs, empMap),
    };
  });

  // 3. Leaves card rows
  const leaveRows: DashboardReportRow[] = intervals.map((interval) => {
    const evs = leaves.filter((e) => eventInInterval(e, interval));
    return {
      label: interval.label,
      value: `${evs.length} ${evs.length === 1 ? "Leave" : "Leaves"}`,
      detail: formatIntervalEmployees(evs, empMap),
    };
  });

  // 4. Appointments card rows
  const appointmentRows: DashboardReportRow[] = intervals.map((interval, idx) => {
    const evs = appointments.filter((e) => eventInInterval(e, interval));
    let label = `Appointment ${pad2(idx + 1)}`;
    if (evs.length === 1 && evs[0].title) {
      label = evs[0].title;
    } else if (evs.length > 1) {
      label = `${evs.length} Appointments`;
    }
    return {
      label,
      value: interval.label,
    };
  });

  // 5. Absences card rows
  const absenceRows: DashboardReportRow[] = intervals.map((interval) => {
    const evs = absences.filter((e) => eventInInterval(e, interval));
    const totalDays = evs.reduce((sum, e) => sum + dayCount(e), 0);
    return {
      label: interval.label,
      value: `${totalDays} ${totalDays === 1 ? "Day" : "Days"}`,
      detail: formatIntervalEmployees(evs, empMap),
    };
  });

  // 6. Reminders card rows
  const reminderRows: DashboardReportRow[] = intervals.map((interval, idx) => {
    const evs = reminders.filter((e) => eventInInterval(e, interval));
    let label = `Reminder ${pad2(idx + 1)}`;
    if (evs.length === 1 && evs[0].title) {
      label = evs[0].title;
    } else if (evs.length > 1) {
      label = `${evs.length} Reminders`;
    }
    return {
      label,
      value: interval.label,
    };
  });

  const periodUpper = `${pad2(start.getDate())} ${MONTHS_UPPER[start.getMonth()]} – ${pad2(end.getDate())} ${MONTHS_UPPER[end.getMonth()]} ${end.getFullYear()}`;
  const periodDetail = `${pad2(start.getDate())} ${MONTHS[start.getMonth()]} ${start.getFullYear()} – ${pad2(end.getDate())} ${MONTHS[end.getMonth()]} ${end.getFullYear()}`;
  const stamp = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;

  const cards: DashboardReportCard[] = [
    { title: "Meetings", accent: "#10B981", rows: meetingRows },
    { title: "Tasks", accent: "#DC2626", rows: taskRows },
    { title: "Leaves", accent: "#7C3AED", rows: leaveRows },
    { title: "Appointments", accent: "#2563EB", rows: appointmentRows },
    { title: "Absences", accent: "#F59E0B", rows: absenceRows },
    { title: "Reminders", accent: "#10B981", rows: reminderRows },
  ];

  return {
    id: "calendar",
    title: "CALENDAR ANALYTICS",
    subtitle: "Monthly events, meetings, tasks, leaves & appointments",
    periodLabel: periodUpper,
    periodDetail,
    reportType: "CALENDAR ANALYTICS",
    fileName: `Calendar-Analytics-${stamp}.pdf`,
    columns: 2,
    breakRows: true,
    framedSection: true,
    glance: [
      { value: upcoming, label: "Upcoming Events", hint: "", accent: "#E11D48", tint: "#FDECEC" },
      { value: pendingTasks, label: "Pending Tasks", hint: "", accent: "#F59E0B", tint: "#FFF6E8" },
      { value: overdue, label: "Overdue", hint: "", accent: "#16A34A", tint: "#E9F9EF" },
      { value: teamAvailable, label: "Team Available", hint: "", accent: "#9CA3AF", tint: "#F3F4F6" },
      { value: `${scheduleHours} hr`, label: "Schedule Hours", hint: "", accent: "#2563EB", tint: "#EAF1FE" },
    ],
    sectionTitle: "CALENDAR DATA BREAKDOWN",
    sectionSubtitle: "Events, meetings, tasks & leave activity for the selected period",
    cards,
  };
}
