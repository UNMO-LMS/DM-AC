import type { CalendarEventType } from "../types/calendar.types";

export const CAL_COLORS: Record<
  CalendarEventType | "po_linked",
  { main: string; tint: string; label: string }
> = {
  event: { main: "#3B82F6", tint: "#EFF6FF", label: "Events" },
  task: { main: "#F59E0B", tint: "#FFFBEB", label: "Tasks" },
  appointment: { main: "#8B5CF6", tint: "#F5F3FF", label: "Appointments" },
  absence: { main: "#6B7280", tint: "#F3F4F6", label: "Absences" },
  reminder: { main: "#0D9488", tint: "#F0FDFA", label: "Reminders" },
  po_linked: { main: "#A00000", tint: "#FCEAEA", label: "PO Jobs" },
};

export function layerColor(type: CalendarEventType, poLinked?: boolean) {
  if (poLinked) return CAL_COLORS.po_linked;
  return CAL_COLORS[type] ?? CAL_COLORS.event;
}

export const HOUR_HEIGHT = 56;
export const DAY_START_HOUR = 0;
export const DAY_END_HOUR = 24;
