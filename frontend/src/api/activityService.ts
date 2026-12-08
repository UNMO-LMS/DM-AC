import { api } from "../lib/api";

export interface EmployeeUsageSummary {
  dailyUsage: { date: string; activeMinutes: number }[];
  loginCount30d: number;
  avgDailyMinutes: number;
  lastActivityAt?: string | null;
}

export const activityService = {
  sendHeartbeat: async () => {
    const res = await api.post("/api/activity/heartbeat");
    return res.data;
  },

  getEmployeeUsage: async (employeeId: string | number): Promise<EmployeeUsageSummary> => {
    const res = await api.get<{ ok: boolean; usage: EmployeeUsageSummary }>(
      `/api/employees/${employeeId}/usage`
    );
    return res.data.usage;
  },
};
