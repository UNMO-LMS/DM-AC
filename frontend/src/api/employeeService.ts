import { api } from "../lib/api";
import { downloadBlobFromApi } from "../lib/downloadBlob";
import type { Employee, EmployeeRole } from "../types/employee.types";
import { shareInFlight } from "../lib/shareInFlight";

export type EmployeeSession = {
  id: string;
  loginAt: string;
  logoutAt: string | null;
  lastHeartbeatAt: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  deviceLabel: string;
  locationLabel?: string | null;
  active: boolean;
};

export const employeeService = {
  getAll: async (): Promise<Employee[]> => {
    try {
      const res = await shareInFlight("users/employees", () =>
        api.get("/api/users/employees").then((r) => ({ data: r.data }))
      );
      return res.data?.employees ?? [];
    } catch {
      // Fallback for non-director roles (and legacy compatibility)
      const res = await api.get("/api/auth/all");
      return res.data?.users ?? [];
    }
  },

  updateRole: async (id: number, role: EmployeeRole, alsoMachinistApproved?: boolean, machineIds?: number[]) => {
    const res = await api.put(`/api/users/employees/${id}/role`, { role, alsoMachinistApproved, machineIds });
    return res.data;
  },

  deleteEmployee: async (id: number) => {
    const res = await api.delete(`/api/users/employees/${id}`);
    return res.data;
  },

  getPendingDeletions: async () => {
    const res = await api.get(`/api/users/employees/pending-deletions`);
    return res.data as { ok: boolean; employees: any[] };
  },

  approveDeletion: async (id: number) => {
    const res = await api.post(`/api/users/employees/${id}/approve-deletion`);
    return res.data;
  },

  rejectDeletion: async (id: number) => {
    const res = await api.post(`/api/users/employees/${id}/reject-deletion`);
    return res.data;
  },

  block: async (id: number) => {
    const res = await api.post(`/api/users/employees/${id}/block`);
    return res.data;
  },

  approve: async (id: number) => {
    const res = await api.post(`/api/users/employees/${id}/approve`);
    return res.data;
  },

  reject: async (id: number) => {
    const res = await api.post(`/api/users/employees/${id}/reject`);
    return res.data;
  },

  unblock: async (id: number) => {
    const res = await api.post(`/api/users/employees/${id}/unblock`);
    return res.data;
  },

  create: async (payload: {
    fullName: string;
    email: string;
    password: string;
    designation?: string;
    role: EmployeeRole;
    pin?: string;
    machineIds?: number[];
  }) => {
    const res = await api.post("/api/users/employees", {
      fullName: payload.fullName,
      email: payload.email,
      password: payload.password,
      confirmPassword: payload.password,
      role: payload.role,
      designation: payload.designation,
      pin: payload.pin,
      machineIds: payload.machineIds || [],
    });
    return res.data;
  },

  resetPassword: async (employeeId: string, mode: "temp" | "link") => {
    const res = await api.post(`/api/users/employees/${employeeId}/reset-password`, { mode });
    return res.data as {
      ok: boolean;
      success?: boolean;
      tempPassword?: string;
      message?: string;
    };
  },

  setEmployeePassword: async (
    employeeId: string,
    newPassword: string,
    logoutOtherDevices = true
  ) => {
    const res = await api.post(`/api/users/employees/${employeeId}/reset-password`, {
      mode: "set",
      newPassword,
      logoutOtherDevices,
    });
    return res.data as {
      ok: boolean;
      success?: boolean;
      message?: string;
      loggedOutDevices?: boolean;
    };
  },

  listSessions: async (employeeId: string) => {
    const res = await api.get(`/api/users/employees/${employeeId}/sessions`);
    return res.data as {
      ok: boolean;
      sessions: EmployeeSession[];
      activeCount: number;
      note?: string;
    };
  },

  logoutDevices: async (employeeId: string) => {
    const res = await api.post(`/api/users/employees/${employeeId}/logout-devices`);
    return res.data as { ok: boolean; message?: string };
  },

  getAdminProfile: async (employeeId: string) => {
    const res = await api.get(`/api/users/employees/${employeeId}/profile`);
    return res.data as {
      ok: boolean;
      user: {
        id: number;
        fullName: string;
        email: string;
        designation?: string | null;
        role: EmployeeRole;
        profileImage?: string | null;
        avatarPresetId?: string | null;
      };
    };
  },

  getRoleHistory: async () => {
    const res = await api.get(`/api/users/employees/role-history`);
    return res.data as {
      ok: boolean;
      history: Array<{
        id: number;
        userId: number;
        userName: string;
        oldRole?: string | null;
        newRole: string;
        changedByUserId?: number | null;
        changedByName?: string | null;
        changedAt?: string | null;
      }>;
    };
  },

  updateBreakMinutes: async (employeeId: string | number, breakMinutes: number) => {
    const res = await api.patch(`/api/users/employees/${employeeId}/break-minutes`, { breakMinutes });
    return res.data;
  },

  updateAdminProfile: async (
    employeeId: string,
    payload: Record<string, any>,
    avatarFile?: File | null
  ) => {
    const form = new FormData();
    Object.keys(payload).forEach((key) => {
      if (payload[key] !== undefined && payload[key] !== null) {
        form.append(key, String(payload[key]));
      }
    });
    if (avatarFile) form.append("profileImage", avatarFile);
    const res = await api.post(`/api/users/employees/${employeeId}/profile`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data as { ok: boolean; user: any };
  },

  downloadPeriodReport: async (startDate: string, endDate: string) => {
    const qs = new URLSearchParams({ start_date: startDate, end_date: endDate });
    const filename = `Employee-Report_${startDate}_to_${endDate}.pdf`;
    await downloadBlobFromApi(`/api/users/employees/report.pdf?${qs.toString()}`, filename);
  },
};
