import { api } from "../lib/api";

export type LeavePendingItem = {
  id: number;
  employeeId: number;
  employeeName: string;
  startDate: string;
  endDate: string;
  absenceType: string;
  notes: string | null;
  createdAt: string;
  approvalStatus: string;
};

export type LeaveRecordItem = LeavePendingItem & {
  reviewedBy: number | null;
  reviewedByName?: string | null;
  reviewedAt: string | null;
};

export type OvertimePendingItem = {
  id: number;
  kind: "overtime";
  employeeId: number;
  employeeName: string;
  weekStart: string;
  weekEnd: string;
  weekLabel: string;
  contractedHours: number;
  workedHours: number;
  overtimeHours: number;
  approvalStatus: string;
  createdAt: string;
};

export type MachineAssignmentPendingItem = {
  id: number;
  kind: "machine_assignment";
  employeeId: number;
  employeeName: string;
  machineIds: number[];
  machineNames: string[];
  createdAt: string;
  approvalStatus: string;
};

export type OvertimeHistoryItem = OvertimePendingItem & {
  reviewedBy: number | null;
  reviewedByName?: string | null;
  reviewedAt: string | null;
};

export type WeeklyHoursRow = {
  userId: number;
  fullName: string;
  contractedHours: number;
  workedHours: number;
  overtimeHours: number;
  pendingHours: number;
  isOverContract: boolean;
  overtimeApprovalStatus?: string | null;
  overtimeApprovalId?: number | null;
};

export type PayslipItem = {
  id: number;
  userId: number;
  employeeName: string;
  periodLabel: string;
  periodStart: string | null;
  periodEnd: string | null;
  amount: string | null;
  currency: string;
  fileUrl: string | null;
  notes: string | null;
  uploadedBy: number;
  createdAt: string;
};

export type ToolResolutionPendingItem = {
  assignmentId: number;
  jobId: number;
  jobNumber: string;
  operationName: string;
  machineName: string;
  toolName: string;
  requestedByUserId: number | null;
  requestedByName: string | null;
  requestedAt: string;
  resolutionNotes: string | null;
};

export type OperationTimePendingItem = {
  assignmentId: number;
  appealId: string;
  phase: string;
  plannedSeconds: number;
  requestedSeconds: number;
  clockSeconds: number;
  note: string;
  requestedAt: string;
  employeeId: number | null;
  employeeName: string;
  jobId: number | null;
  jobNumber: string | null;
  operationName: string;
  machineName: string;
};

export type ProfileChangePendingItem = {
  id: number;
  employeeId: number;
  employeeName: string;
  profileImage?: string | null;
  avatarPresetId?: string | null;
  currentValues?: Record<string, any>;
  proposedChanges: Record<string, any>;
  status: string;
  createdAt: string;
};

export const teamOpsService = {
  getApprovals: async () => {
    const res = await api.get("/api/org/team-ops/approvals");
    return {
      pending: (res.data?.pending || []) as LeavePendingItem[],
      pendingOvertime: (res.data?.pendingOvertime || []) as OvertimePendingItem[],
      pendingMachines: (res.data?.pendingMachines || []) as MachineAssignmentPendingItem[],
      pendingToolResolutions: (res.data?.pendingToolResolutions || []) as ToolResolutionPendingItem[],
      pendingProfileChanges: (res.data?.pendingProfileChanges || []) as ProfileChangePendingItem[],
      pendingOperationTimes: (res.data?.pendingOperationTimes || []) as OperationTimePendingItem[],
    };
  },

  getLeaveRecords: async () => {
    const res = await api.get("/api/org/team-ops/leave-records");
    return (res.data?.records || []) as LeaveRecordItem[];
  },

  getWeeklyHours: async () => {
    const res = await api.get("/api/org/team-ops/weekly-hours");
    return res.data as {
      weekLabel: string;
      weekStart: string;
      weekEnd: string;
      rows: WeeklyHoursRow[];
    };
  },

  getOvertimeHistory: async () => {
    const res = await api.get("/api/org/team-ops/overtime-history");
    return (res.data?.records || []) as OvertimeHistoryItem[];
  },

  downloadOvertimeCsv: async () => {
    const res = await api.get("/api/org/team-ops/overtime-history.csv", {
      responseType: "blob",
    });
    const blob = new Blob([res.data], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `overtime-history-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  getPayslips: async () => {
    const res = await api.get("/api/org/team-ops/payslips");
    return (res.data?.payslips || []) as PayslipItem[];
  },

  createPayslip: async (form: FormData) => {
    const res = await api.post("/api/org/team-ops/payslips", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data;
  },

  requestLeave: async (payload: {
    startDate: string;
    endDate: string;
    absenceType: string;
    notes?: string;
  }) => {
    const res = await api.post("/api/machinist-absences", {
      start_date: payload.startDate,
      end_date: payload.endDate,
      absence_type: payload.absenceType,
      notes: payload.notes || null,
    });
    return res.data;
  },

  reviewLeave: async (id: number, status: "approved" | "rejected") => {
    const res = await api.post(`/api/machinist-absences/${id}/review`, { status });
    return res.data;
  },

  reviewOvertime: async (id: number, status: "approved" | "rejected") => {
    const res = await api.post(`/api/org/team-ops/overtime/${id}/review`, { status });
    return res.data;
  },

  reviewMachineAssignment: async (id: number, status: "approved" | "rejected") => {
    const res = await api.post(`/api/org/team-ops/machine-assignments/${id}/review`, { status });
    return res.data;
  },

  reviewToolResolution: async (assignmentId: number, replacementNotes?: string) => {
    const res = await api.post(`/api/org/team-ops/tool-resolutions/${assignmentId}/review`, { replacementNotes });
    return res.data;
  },

  reviewOperationTime: async (assignmentId: number, appealId: string, status: "approved" | "rejected") => {
    const safeId = encodeURIComponent(String(appealId || "").trim());
    const res = await api.post(`/api/org/team-ops/operation-time/${assignmentId}/${safeId}/review`, {
      status,
    });
    return res.data;
  },
};
