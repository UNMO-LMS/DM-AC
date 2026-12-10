import { api } from "../lib/api";
import type {
  EmployeeActivityFeed,
  EmployeeAnalytics,
  EmployeeAttendanceCalendar,
  EmployeeDetail,
  EmployeeSideInfo,
} from "../types/employeeDetail.types";

export const employeeDetailService = {
  getDetail: async (employeeId: string) => {
    const res = await api.get<{ ok: boolean; detail: EmployeeDetail }>(`/api/employees/${employeeId}/detail`);
    return res.data.detail;
  },

  getAnalytics: async (employeeId: string) => {
    const res = await api.get<{ ok: boolean; analytics: EmployeeAnalytics }>(
      `/api/employees/${employeeId}/analytics`,
      { params: { range: "year" } }
    );
    return res.data.analytics;
  },

  getActivityFeed: async (employeeId: string) => {
    const res = await api.get<{ ok: boolean; activity: EmployeeActivityFeed }>(
      `/api/employees/${employeeId}/activity-feed`
    );
    return res.data.activity;
  },

  getAttendanceCalendar: async (employeeId: string, month: string) => {
    const res = await api.get<{ ok: boolean; calendar: EmployeeAttendanceCalendar }>(
      `/api/employees/${employeeId}/attendance-calendar`,
      { params: { month } }
    );
    return res.data.calendar;
  },

  getSideInfo: async (employeeId: string) => {
    const res = await api.get<{ ok: boolean; sideInfo: EmployeeSideInfo }>(
      `/api/employees/${employeeId}/side-info`
    );
    return res.data.sideInfo;
  },

  getWorkflowTags: async (employeeId: string) => {
    const res = await api.get<{
      ok: boolean;
      tags: import("../types/employeeDetail.types").EmployeeWorkflowTag[];
      canAssignToEmployee: boolean;
      assignableTagIds: number[];
    }>(`/api/employees/${employeeId}/workflow-tags`);
    return res.data;
  },

  exportClockHistoryCsv: (
    employeeId: string,
    opts?: { from?: string; to?: string }
  ) => {
    const params = new URLSearchParams();
    if (opts?.from) params.set("from", opts.from);
    if (opts?.to) params.set("to", opts.to);
    const qs = params.toString();
    const url = `/api/employees/${employeeId}/export-clock-history${qs ? `?${qs}` : ""}`;
    return api.get(url, { responseType: "blob" }).then((res) => {
      const blob = new Blob([res.data], { type: "text/csv;charset=utf-8;" });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      const contentDisposition = res.headers["content-disposition"];
      let filename = `clock-history-${employeeId}.csv`;
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="?([^"]+)"?/);
        if (match && match[1]) filename = match[1];
      }
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
    });
  },
};

