import { HOUR_HEIGHT } from "./calendarTheme";
import type {
  ApiCalendarEvent,
  CalendarEvent,
  CalendarEventStatus,
  CalendarEventType,
  LinkedPO,
} from "../types/calendar.types";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Hard cap for calendar navigation and date pickers (inclusive). */
export const CALENDAR_MAX_YEAR = 2036;

/** @deprecated Use CALENDAR_MAX_YEAR; kept for leave copy that referenced a sliding window. */
export const CALENDAR_NAV_YEARS = Math.max(0, CALENDAR_MAX_YEAR - new Date().getFullYear());

export function getCalendarNavBounds(now = new Date()): {
  minDate: Date;
  maxDate: Date;
  minYear: number;
  maxYear: number;
} {
  const y = now.getFullYear();
  return {
    minYear: y,
    maxYear: CALENDAR_MAX_YEAR,
    minDate: new Date(y, 0, 1),
    maxDate: new Date(CALENDAR_MAX_YEAR, 11, 31),
  };
}

export function getCalendarDateInputBounds(now = new Date()): { min: string; max: string } {
  const { minDate, maxDate } = getCalendarNavBounds(now);
  return { min: formatDateKey(minDate), max: formatDateKey(maxDate) };
}

export function formatCalendarNavRangeLabel(now = new Date()): string {
  const { minYear, maxYear } = getCalendarNavBounds(now);
  return `${minYear}–${maxYear}`;
}

export function isWithinCalendarNavBounds(d: Date, now = new Date()): boolean {
  const { minDate, maxDate } = getCalendarNavBounds(now);
  const day = toDateOnly(d).getTime();
  return day >= minDate.getTime() && day <= maxDate.getTime();
}

/** True when any day in the anchor's month lies inside the allowed calendar window. */
export function canNavigateToMonth(anchor: Date, now = new Date()): boolean {
  const { minDate, maxDate } = getCalendarNavBounds(now);
  const monthStart = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const monthEnd = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  return monthEnd.getTime() >= minDate.getTime() && monthStart.getTime() <= maxDate.getTime();
}

export function clampCalendarAnchor(d: Date, now = new Date()): Date {
  const { minDate, maxDate } = getCalendarNavBounds(now);
  const day = toDateOnly(d);
  if (day.getTime() < minDate.getTime()) return minDate;
  if (day.getTime() > maxDate.getTime()) return maxDate;
  return d;
}

/** Leave may be planned from today through the same horizon as the main calendar (max year + CALENDAR_NAV_YEARS). */
export function getLeavePlanningBounds(now = new Date()): {
  min: string;
  max: string;
  minYear: number;
  maxYear: number;
} {
  const { maxYear, maxDate } = getCalendarNavBounds(now);
  const minYear = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const max = `${maxDate.getFullYear()}-${String(maxDate.getMonth() + 1).padStart(2, "0")}-${String(maxDate.getDate()).padStart(2, "0")}`;
  return {
    min: `${minYear}-${m}-${day}`,
    max,
    minYear,
    maxYear,
  };
}

export function getLeavePlanningYearOptions(now = new Date()): number[] {
  const { minYear, maxYear } = getLeavePlanningBounds(now);
  return Array.from({ length: maxYear - minYear + 1 }, (_, i) => minYear + i);
}

export function clampLeaveDateKey(value: string, min: string, max: string): string {
  if (!value || !DATE_RE.test(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function toDateOnly(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function formatDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function addMonths(d: Date, n: number): Date {
  const x = new Date(d);
  x.setMonth(x.getMonth() + n);
  return x;
}

export function startOfWeek(d: Date, weekStartsOn = 1): Date {
  const day = d.getDay();
  const diff = (day < weekStartsOn ? 7 : 0) + day - weekStartsOn;
  return addDays(toDateOnly(d), -diff);
}

export function endOfWeek(d: Date, weekStartsOn = 1): Date {
  return addDays(startOfWeek(d, weekStartsOn), 6);
}

export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function endOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}

export function isSameDay(a: Date, b: Date): boolean {
  return formatDateKey(a) === formatDateKey(b);
}

export function isToday(d: Date): boolean {
  return isSameDay(d, new Date());
}

function normalizeTime(t?: string | null, fallback = "00:00"): string {
  if (!t) return fallback;
  const parts = t.split(":");
  return `${parts[0]?.padStart(2, "0") || "00"}:${parts[1]?.padStart(2, "0") || "00"}`;
}

export function parseLinkedPO(ev: ApiCalendarEvent): LinkedPO | undefined {
  const txt = `${ev.title || ""} ${ev.description || ""}`;
  const poMatch =
    txt.match(/PO#\s*(\d+)/i) ||
    txt.match(/PO:\s*([^\n—]+)/i) ||
    txt.match(/Purchase Order\s+(\d+)/i);
  if (!poMatch) return undefined;

  const poNumber = poMatch[0].includes("PO") ? poMatch[0].replace(/PO:\s*/i, "").trim() : `PO#${poMatch[1]}`;
  const poId = (txt.match(/PO#?\s*(\d+)/i) || [])[1] || poMatch[1] || "";

  let itemName = "";
  let quantity = 0;
  const itemMatch = txt.match(/(?:—|–|-)\s*([^·\n]+)(?:\s*·\s*Qty\s*(\d+))?/i);
  if (itemMatch) {
    itemName = itemMatch[1]?.trim() || "";
    quantity = itemMatch[2] ? Number(itemMatch[2]) : 0;
  }
  const qtyMatch = txt.match(/Qty[:\s]*(\d+)/i);
  if (qtyMatch) quantity = Number(qtyMatch[1]);

  return {
    poId: String(poId),
    poNumber: poNumber.startsWith("PO") ? poNumber : `PO#${poNumber}`,
    itemName: itemName || ev.title || "",
    quantity,
  };
}

function computeStatus(ev: ApiCalendarEvent, startAt: string, endAt: string, now = new Date()): CalendarEventStatus {
  if (ev.isCompleted || ev.statusOverride === "completed" || ev.statusOverride === "finished") {
    return "completed";
  }
  const start = new Date(startAt);
  const end = new Date(endAt);
  if (ev.type === "task" && end < now) return "overdue";
  if (start <= now && end >= now) return "in_progress";
  if (end < now) return ev.type === "task" ? "overdue" : "completed";
  return "scheduled";
}

export function apiEventToCalendarEvent(ev: ApiCalendarEvent): CalendarEvent {
  const type = (["event", "task", "appointment", "absence", "reminder"].includes(ev.type)
    ? ev.type
    : "event") as CalendarEventType;

  let startAt = "";
  let endAt = "";
  let allDay = Boolean(ev.isFullDay || ev.fullDay);

  // Helper to extract YYYY-MM-DD from string or Date object
  const toYYYYMMDD = (val: any): string => {
    if (!val) return "";
    if (typeof val === "string") {
      if (val.includes("T")) return val.split("T")[0];
      const parsed = new Date(val);
      if (!Number.isNaN(parsed.getTime())) {
        const y = parsed.getFullYear();
        const m = String(parsed.getMonth() + 1).padStart(2, "0");
        const d = String(parsed.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
      }
      return val.trim();
    }
    if (val instanceof Date) {
      const y = val.getFullYear();
      const m = String(val.getMonth() + 1).padStart(2, "0");
      const d = String(val.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
    return "";
  };

  const parsedDate = toYYYYMMDD(ev.date);
  const parsedStartDate = toYYYYMMDD(ev.startDate);
  const parsedEndDate = toYYYYMMDD(ev.endDate);

  if (type === "task" && ev.deadline) {
    startAt = ev.deadline;
    endAt = ev.deadline;
    allDay = true;
  } else if (type === "absence") {
    const sd = parsedStartDate || parsedEndDate || "";
    const ed = parsedEndDate || parsedStartDate || sd;
    startAt = sd ? `${sd}T00:00:00` : new Date().toISOString();
    endAt = ed ? `${ed}T23:59:59` : startAt;
    allDay = true;
  } else if (parsedDate && DATE_RE.test(parsedDate)) {
    if (allDay || (!ev.startTime && !ev.endTime)) {
      startAt = `${parsedDate}T00:00:00`;
      endAt = `${parsedDate}T23:59:59`;
      allDay = true;
    } else {
      const st = normalizeTime(ev.startTime, "09:00");
      const et = normalizeTime(ev.endTime, "10:00");
      startAt = `${parsedDate}T${st}:00`;
      endAt = `${parsedDate}T${et}:00`;
    }
  } else {
    startAt = ev.createdAt || new Date().toISOString();
    endAt = startAt;
  }

  const linkedPO = parseLinkedPO(ev);
  const assignedTo = ev.assignedUser?.id
    ? [String(ev.assignedUser.id)]
    : ev.assignedTo
    ? [String(ev.assignedTo)]
    : [];

  return {
    id: String(ev.id),
    type,
    title: ev.title || "Untitled",
    startAt,
    endAt,
    allDay,
    location: ev.location || undefined,
    description: ev.description || undefined,
    assignedTo,
    assignedUser: ev.assignedUser || null,
    status: computeStatus(ev, startAt, endAt),
    recurrenceRule: ev.repeat && ev.repeat !== "none" ? ev.repeat : null,
    reminderMinutesBefore: ev.notifyBeforeMinutes ?? ev.reminderMinutes,
    linkedPO,
    isCompleted: Boolean(ev.isCompleted),
    priority: ev.priority,
    leaveType: ev.leaveType,
    approvedByName: ev.approvedByName || null,
    machinistAbsenceId: ev.machinistAbsenceId,
    approvalStatus: ev.approvalStatus || null,
    guests: ev.guests || [],
    videoLink: ev.videoLink,
    linkedEntityType: ev.linkedEntityType,
    linkedEntityId: ev.linkedEntityId,
    statusOverride: ev.statusOverride,
    quantity: ev.quantity,
    customerName: ev.customerName,
    raw: ev,
  };
}

// Har event ki start/end date sirf 1 dafa parse hoti hai (month grid ise hazaron dafa poochta hai).
const eventDayRange = new WeakMap<CalendarEvent, [number, number]>();

export function eventOccursOnDay(ev: CalendarEvent, day: Date): boolean {
  let range = eventDayRange.get(ev);
  if (!range) {
    range = [toDateOnly(new Date(ev.startAt)).getTime(), toDateOnly(new Date(ev.endAt)).getTime()];
    eventDayRange.set(ev, range);
  }
  const target = toDateOnly(day).getTime();
  return target >= range[0] && target <= range[1];
}

export function formatTimeRange(ev: CalendarEvent): string {
  if (ev.allDay) return "All day";
  const s = new Date(ev.startAt);
  const e = new Date(ev.endAt);
  const fmt = (d: Date) =>
    d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true });
  return `${fmt(s)} – ${fmt(e)}`;
}

export function formatPeriodLabel(view: string, anchor: Date): { primary: string; secondary: string } {
  if (view === "month") {
    return {
      primary: anchor.toLocaleDateString("en-GB", { month: "long", year: "numeric" }),
      secondary: "Month overview",
    };
  }
  if (view === "day") {
    return {
      primary: anchor.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
      secondary: "Day view",
    };
  }
  if (view === "agenda") {
    return { primary: "Agenda", secondary: anchor.toLocaleDateString("en-GB", { month: "long", year: "numeric" }) };
  }
  const ws = startOfWeek(anchor);
  const we = endOfWeek(anchor);
  const sameMonth = ws.getMonth() === we.getMonth();
  const primary = sameMonth
    ? `${ws.getDate()} ${ws.toLocaleDateString("en-GB", { weekday: "short" })} – ${we.getDate()} ${we.toLocaleDateString("en-GB", { weekday: "short" })}, ${we.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}`
    : `${ws.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} – ${we.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`;
  return { primary, secondary: "Week overview" };
}

export function minutesSinceMidnight(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

export function eventTopAndHeight(ev: CalendarEvent, day: Date): { top: number; height: number } | null {
  if (!eventOccursOnDay(ev, day) || ev.allDay) return null;
  const start = new Date(ev.startAt);
  const end = new Date(ev.endAt);
  let sMin = minutesSinceMidnight(start);
  let eMin = minutesSinceMidnight(end);
  if (!isSameDay(start, day)) sMin = 0;
  if (!isSameDay(end, day)) eMin = 24 * 60;
  if (eMin <= sMin) eMin = sMin + 60;
  const top = (sMin / 60) * HOUR_HEIGHT;
  const height = Math.max(((eMin - sMin) / 60) * HOUR_HEIGHT, 24);
  return { top, height };
}

export function formatAvatarUrl(url?: string | null): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) return url;
  if (url.startsWith("/")) return url;
  return `/${url}`;
}

export function buildPoDescription(poNumber: string, itemName: string, qty: number): string {
  return `PO: ${poNumber} — ${itemName} · Qty ${qty}`;
}
