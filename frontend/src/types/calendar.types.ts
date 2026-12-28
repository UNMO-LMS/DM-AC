export type CalendarEventType = "event" | "task" | "appointment" | "absence" | "reminder";
export type CalendarViewMode = "month" | "week" | "day" | "agenda" | "year";
export type CalendarEventStatus = "scheduled" | "in_progress" | "completed" | "overdue" | "cancelled";

export interface LinkedPO {
  poId: string;
  poNumber: string;
  itemName: string;
  quantity: number;
}

export interface CalendarUserBrief {
  id: number;
  fullName: string;
  email?: string;
  profileImage?: string | null;
  avatarPresetId?: string | null;
  initials?: string;
}

/** Normalized event used by all calendar views */
export interface CalendarEvent {
  id: string;
  type: CalendarEventType;
  title: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  location?: string;
  description?: string;
  assignedTo: string[];
  assignedUser?: CalendarUserBrief | null;
  status: CalendarEventStatus;
  recurrenceRule?: string | null;
  reminderMinutesBefore?: number;
  linkedPO?: LinkedPO;
  color?: string;
  isCompleted: boolean;
  priority?: string;
  leaveType?: string | null;
  approvedByName?: string | null;
  machinistAbsenceId?: number;
  approvalStatus?: string | null;
  guests?: number[];
  videoLink?: string | null;
  linkedEntityType?: "purchase_order" | "sales_order" | "quotation" | "job";
  linkedEntityId?: number;
  statusOverride?: string | null;
  quantity?: number | null;
  customerName?: string | null;
  raw: ApiCalendarEvent;
}

/** Shape returned by /api/calendar-events */
export interface ApiCalendarEvent {
  id: number;
  type: string;
  title: string;
  description?: string | null;
  date?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  isFullDay?: boolean;
  fullDay?: boolean;
  deadline?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  leaveType?: string | null;
  approvedByName?: string | null;
  machinistAbsenceId?: number;
  approvalStatus?: string | null;
  source?: string;
  repeat?: string;
  guests?: number[];
  location?: string | null;
  videoLink?: string | null;
  priority?: string;
  notifyBeforeMinutes?: number;
  reminderMinutes?: number;
  assignedUser?: CalendarUserBrief | null;
  assignedTo?: number | null;
  isCompleted?: boolean;
  completedAt?: string | null;
  statusOverride?: string | null;
  createdBy?: number | null;
  createdAt?: string;
  linkedEntityType?: "purchase_order" | "sales_order" | "quotation" | "job";
  linkedEntityId?: number;
  quantity?: number | null;
  customerName?: string | null;
}

export interface CalendarFilters {
  search: string;
  priority: string;
  assignedUserId: string;
  fullDay: string;
  /** Filter menu mein uncheck ki hui cheezen */
  hidden?: string[];
}

export const CALENDAR_LAYER_DEFAULTS: Record<CalendarEventType, boolean> = {
  event: true,
  task: true,
  appointment: true,
  absence: true,
  reminder: true,
};
