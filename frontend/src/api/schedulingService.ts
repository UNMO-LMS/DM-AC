import { api } from "../lib/api";
import type { ScheduleAssignment, UnassignedJob } from "../types/scheduling.types";
import { logSchedulingReorder } from "../utils/schedulingReorderDebug";

export const schedulingService = {
  getAssignments: async (
    board?: "machines" | "subcontractors",
    opts?: { activeOnly?: boolean }
  ): Promise<ScheduleAssignment[]> => {
    const params = new URLSearchParams();
    if (board) params.set("board", board);
    // Live board only: server skips completed cards (Completed archive loads without this).
    if (opts?.activeOnly) params.set("scope", "active");
    params.set("_t", String(Date.now()));
    const res = await api.get(`/api/scheduling/assignments/all?${params.toString()}`, {
      headers: { "Cache-Control": "no-cache" },
    });
    return res.data?.assignments ?? [];
  },

  getUnassignedJobs: async (): Promise<UnassignedJob[]> => {
    const res = await api.get("/api/scheduling/jobs/unassigned");
    return res.data?.jobs ?? [];
  },

  assignJob: async (payload: {
    job_id: number;
    machine_id: number;
    setup_time_minutes?: number;
    estimated_runtime_minutes?: number;
    assigned_quantity?: number;
    override_machine_type_warning?: boolean;
  }) => {
    const res = await api.post("/api/scheduling/assign", payload);
    return res.data;
  },

  unassign: async (assignmentId: number) => {
    const res = await api.delete(`/api/scheduling/assignments/${assignmentId}`);
    return res.data;
  },

  reorderQueue: async (
    machineId: number,
    assignmentIds: number[],
    overrideBreakSetup = false,
    producedQty = 0,
    scrappedQty = 0,
    movedAssignmentId?: number
  ) => {
    const focusId = movedAssignmentId ?? assignmentIds[0];
    logSchedulingReorder(
      "reorderQueue:http",
      {
        machineId,
        assignmentIds,
        overrideBreakSetup,
        movedAssignmentId,
      },
      undefined,
      focusId
    );
    const res = await api.post("/api/scheduling/queue/reorder", {
      machineId,
      assignmentIds,
      override_break_setup: overrideBreakSetup,
      producedQty,
      scrappedQty,
      movedAssignmentId,
    });
    return res.data;
  },

  updateAssignment: async (
    assignmentId: number,
    payload: {
      machine_id?: number;
      scheduling_status?: string;
      sequence_order?: number;
      insert_before_assignment_id?: number | null;
      override_break_setup?: boolean;
      producedQty?: number;
      scrappedQty?: number;
    }
  ) => {
    const res = await api.put(`/api/scheduling/assignments/${assignmentId}`, payload);
    return res.data;
  },

  getTasksToday: async (date?: string) => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : "";
    const res = await api.get(`/api/scheduling/tasks/today${qs}`);
    return res.data?.tasks ?? res.data?.assignments ?? [];
  },

  getTimer: async (assignmentId: number) => {
    const res = await api.get(`/api/scheduling/tasks/${assignmentId}/timer`);
    return res.data?.timer ?? res.data;
  },

  breakSetup: async (assignmentId: number, producedQty?: number, scrappedQty?: number) => {
    const res = await api.post(`/api/scheduling/tasks/${assignmentId}/break-setup`, { producedQty, scrappedQty });
    return res.data;
  },

  startNext: async (assignmentId: number) => {
    const res = await api.post(`/api/scheduling/tasks/${assignmentId}/start-next`);
    return res.data;
  },

  finishSetup: async (assignmentId: number) => {
    const res = await api.post(`/api/scheduling/tasks/${assignmentId}/finish-setup`);
    return res.data;
  },

  submitTimeAppeal: async (
    assignmentId: number,
    payload: {
      phase: "Setup" | "Labor";
      clockSeconds: number;
      requestedSeconds: number;
      note: string;
      workDate?: string;
      workStartTime?: string;
      workEndTime?: string;
    }
  ) => {
    const res = await api.post(`/api/scheduling/tasks/${assignmentId}/time-appeal`, {
      phase: payload.phase,
      clock_seconds: payload.clockSeconds,
      requested_seconds: payload.requestedSeconds,
      note: payload.note,
      work_date: payload.workDate,
      work_start_time: payload.workStartTime,
      work_end_time: payload.workEndTime,
    });
    return res.data;
  },

  markSetupComplete: async (
    assignmentId: number,
    actualSetupSeconds?: number,
    startTimeIso?: string,
    completionTimeIso?: string,
    timeAppeal?: {
      phase: string;
      clockSeconds: number;
      requestedSeconds: number;
      note: string;
    } | null
  ) => {
    const res = await api.post(`/api/scheduling/tasks/${assignmentId}/mark-setup-complete`, {
      ...(actualSetupSeconds != null ? { actual_setup_seconds: Math.round(actualSetupSeconds) } : {}),
      ...(startTimeIso ? { actual_setup_start_time: startTimeIso } : {}),
      ...(completionTimeIso ? { actual_setup_end_time: completionTimeIso } : {}),
      ...(timeAppeal ? { time_appeal: timeAppeal } : {}),
    });
    return res.data;
  },

  pauseTask: async (assignmentId: number) => {
    const res = await api.post(`/api/scheduling/tasks/${assignmentId}/pause`);
    return res.data;
  },

  resumeTask: async (assignmentId: number) => {
    const res = await api.post(`/api/scheduling/tasks/${assignmentId}/resume`);
    return res.data;
  },

  completeManual: async (
    assignmentId: number,
    payload: {
      actual_start_time: string;
      actual_end_time: string;
      pause_count?: number;
      total_pause_duration_minutes?: number;
      actual_runtime_minutes?: number;
      actual_runtime_seconds?: number;
      produced_qty?: number;
      is_partial_completion?: boolean;
      time_appeal?: {
        phase: string;
        clockSeconds: number;
        requestedSeconds: number;
        note: string;
      } | null;
    }
  ) => {
    const res = await api.post(`/api/scheduling/tasks/${assignmentId}/complete-manual`, payload);
    return res.data;
  },
};
