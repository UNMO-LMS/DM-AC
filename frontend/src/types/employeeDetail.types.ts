export type EmployeeStatus = "active" | "inactive" | "on_leave";

export interface EmployeeMachineAssignment {
  id: number;
  name: string;
  code?: string | null;
  machineType?: string | null;
}

export interface EmployeeRoleHistoryEntry {
  id: number;
  oldRole?: string | null;
  newRole: string;
  changedByUserId?: number | null;
  changedByName?: string | null;
  changedAt?: string | null;
}

export interface EmployeeEditHistoryEntry {
  id: number;
  action: string;
  updatedBy: string;
  updatedByUserId?: number | null;
  summary?: string | null;
  updatedAt: string;
}

export interface PendingProfileChangeRequest {
  id: number;
  proposedChanges: Record<string, any>;
  createdAt: string;
  rawCreatedAt?: string | Date;
}

export interface EmployeeDetail {
  id: string;
  employeeCode: string;
  name: string;
  status: EmployeeStatus;
  jobTitle: string;
  department: string;
  team: string;
  managerId: string;
  managerName: string;
  /** Immediate line manager first, then managers above them in the hierarchy. */
  managementChain?: { id: number; name: string; jobTitle: string }[];
  /** Derived from hierarchy: member under a manager, or lead of own team. */
  teamRole?: "member" | "lead" | "none";
  directReportCount?: number;
  joinedDate: string;
  location: string;
  shiftLabel: string;
  /** Unpaid break allowance in minutes (visible on profile). */
  breakMinutes?: number;
  avatarUrl?: string;
  avatarPresetId?: string;
  role?: string;
  alsoMachinistApproved?: boolean;
  roleHistory?: EmployeeRoleHistoryEntry[];
  editHistory?: EmployeeEditHistoryEntry[];
  assignedMachines?: EmployeeMachineAssignment[];
  pendingProfileChangeRequest?: PendingProfileChangeRequest | null;
  lastLogin?: string | null;
  liveStatus?: {
    currentShift: string;
    currentMachine: string;
    currentJob: string;
    attendanceToday: string;
  };
}

export type EmployeeWorkflowTag = {
  tagId: number;
  tagName: string;
  membershipId: number;
  priorityOrder: number;
  totalMembers: number;
  priorityLabel: "High" | "Medium" | "Low";
};

export interface EmployeeAnalytics {
  kpis: {
    totalWorkingHoursThisMonth: number;
    overtimeHoursThisMonth: number;
    averageDailyHours: number;
    leavesTakenThisMonth: number;
    holidayRemaining?: number;
    holidayEntitlement?: number;
    holidayTakenThisYear?: number;
  };
  attendancePercent: number;
  productivityPercent: number;
  qualityScorePercent: number;
  jobsCompletedPercent: number;
  timeDistribution: {
    workingPercent: number;
    breakPercent: number;
    idlePercent: number;
    totalHours: number;
  };
  inspectionTrend: { month: string; passed: number; failed: number; pending: number }[];
  productivityByMonth: { month: string; value: number }[];
  qualityTrendByDay: { day: number; value: number }[];
}

export type AttendanceCalendarDayStatus = "present" | "leave" | "absent" | "weekend" | "none";

export interface EmployeeAttendanceCalendar {
  month: string;
  presentCount: number;
  leaveCount: number;
  absentCount: number;
  days: Record<string, AttendanceCalendarDayStatus>;
}

export interface EmployeeActivityFeed {
  recentActivity: { id: string; label: string; detail: string; timestamp: string }[];
  clockRecords: { date: string; clockIn: string; clockOut: string; status: "present" | "late_in" | "late_out" }[];
  systemActivities: {
    id: string;
    title: string;
    category: string;
    timestamp: string;
    priority?: string;
    progress?: number;
    dueDate?: string;
    machine?: string;
    entityType?: string;
    entityId?: number;
  }[];
  trainingSchedule: { id: string; title: string; tag: "mandatory" | "important"; date: string; time: string; room: string }[];
}

export interface EmployeeSideInfo {
  managerNotes: string;
  contactEmergency: {
    personalPhone: string;
    emergencyContactName: string;
    emergencyContactPhone: string;
    reportingManagerName: string;
    reportingManagerPhone: string;
  };
  skills: { name: string; percent: number }[];
}

