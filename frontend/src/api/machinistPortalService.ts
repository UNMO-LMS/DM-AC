import { api } from "../lib/api";
import { notifyAuthLogout } from "../lib/profileSync";
import type { MachinistAssignment, MachinistMachine, MachinistStatusCounts } from "../types/machinist.types";

export const machinistPortalService = {
  login: async (email: string, pin: string) => {
    const res = await api.post("/api/users/login-machinist", { email, pin });
    return res.data;
  },

  /** PIN-only terminal login bound to a selected machine/process. Session lasts 5 minutes. */
  loginTerminal: async (pin: string, machineId: number) => {
    const res = await api.post("/api/users/login-machinist-terminal", { pin, machineId });
    return res.data as {
      ok: boolean;
      message?: string;
      token?: string;
      user?: { id: number; fullName: string; email?: string; role: string };
      machineId?: number;
      expiresAt?: number;
      activeAssignmentId?: number | null;
      redirect?: "operation" | "dashboard";
    };
  },

  /** Public live shop-floor machines/processes feed for the terminal login screen. */
  getShopFloor: async () => {
    const res = await api.get("/api/machinist-portal/shop-floor");
    return {
      machines: (res.data?.machines ?? []) as Array<Record<string, any>>,
      processes: (res.data?.processes ?? []) as Array<Record<string, any>>,
      updatedAt: res.data?.updatedAt as string | undefined,
    };
  },

  getJobs: async (params?: { status?: string; search?: string; machineId?: number; runnableOnly?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.search) qs.set("search", params.search);
    if (params?.machineId) qs.set("machineId", String(params.machineId));
    if (params?.runnableOnly) qs.set("runnableOnly", "true");
    const suffix = qs.toString() ? `?${qs}` : "";
    const res = await api.get(`/api/machinist-portal/jobs${suffix}`);
    return {
      assignments: (res.data?.assignments ?? []) as MachinistAssignment[],
      machines: (res.data?.machines ?? []) as MachinistMachine[],
      statusCounts: (res.data?.statusCounts ?? { ready: 0, running: 0, pending: 0, complete: 0 }) as MachinistStatusCounts,
    };
  },

  getAssignment: async (id: number | string) => {
    const res = await api.get(`/api/machinist-portal/assignments/${id}`);
    return res.data?.assignment ?? res.data;
  },

  getMyMachines: async () => {
    const res = await api.get("/api/machinist-portal/machines");
    return (res.data?.machines ?? []) as MachinistMachine[];
  },

  getAvailableMachines: async () => {
    const res = await api.get("/api/machinist-portal/machines/available");
    return (res.data?.machines ?? []) as MachinistMachine[];
  },

  addMachine: async (machineId: number) => {
    const res = await api.post("/api/machinist-portal/machines", { machineId });
    return res.data;
  },

  /** Request one or more machines — may be pending line-manager approval */
  requestMachines: async (machineIds: number[]) => {
    const res = await api.post("/api/machinist-portal/machines", { machineIds });
    return res.data as {
      ok: boolean;
      pending?: boolean;
      message?: string;
      machines?: MachinistMachine[];
    };
  },

  requestResourcesCheck: async (id: number, itemId: number) => {
    const res = await api.get(`/api/machinist-portal/assignments/${id}/request-resources-check?itemId=${itemId}`);
    return res.data;
  },

  requestResources: async (id: number, payload: { itemId: number; quantity: number; selectedGrnId?: number }) => {
    const res = await api.post(`/api/machinist-portal/assignments/${id}/request-resources`, payload);
    return res.data;
  },

  handoffAssignment: async (id: number) => {
    const res = await api.post(`/api/machinist-portal/assignments/${id}/handoff`);
    return res.data as {
      ok: boolean;
      responsibleUserId?: number;
      tagName?: string;
      message?: string;
    };
  },

  getMyWorkflowTeams: async () => {
    const res = await api.get("/api/machinist-portal/my-teams");
    return (res.data?.teams ?? []) as Array<{
      tagId: number;
      tagName: string;
      description?: string | null;
      tagType: string;
      resourceId?: number | null;
      resourceName?: string | null;
      resourceCategory?: string | null;
      myPriorityOrder: number;
      isCurrentResponsible: boolean;
      members: Array<{
        employeeId: number;
        name: string;
        avatarUrl?: string | null;
        avatarPresetId?: string | null;
        priorityOrder: number;
        isMe: boolean;
      }>;
    }>;
  },

  takeoverAssignment: async (id: number) => {
    const res = await api.post(`/api/scheduling/tasks/${id}/takeover`);
    return res.data;
  },

  reportIssue: async (id: number, payload: { title: string; severity: "warning" | "critical" | "quality"; description: string; stopOperation?: boolean }) => {
    const res = await api.post(`/api/machinist-portal/assignments/${id}/report-issue`, payload);
    return res.data;
  },

  resolveIssue: async (id: number, payload: { resolutionNotes?: string; issueId?: string }) => {
    const res = await api.post(`/api/machinist-portal/assignments/${id}/resolve-issue`, payload);
    return res.data;
  },

  checkToolStock: async (id: number, itemId: number) => {
    const res = await api.get(`/api/machinist-portal/assignments/${id}/check-tool-stock?itemId=${itemId}`);
    return res.data as {
      ok: boolean;
      itemName: string;
      qtyOnHand: number;
      qtyAvailable: number;
      remainingAllocated: number;
      isSingleQuantityOrOutOfStock: boolean;
      canContinueWithBackup: boolean;
      isFreeIssueJob?: boolean;
      isFreeIssueComponent?: boolean;
      availabilitySource?: "customer_free_issue_grn" | "warehouse";
    };
  },

  getReportableTools: async (assignmentId: number) => {
    const res = await api.get(`/api/machinist-portal/assignments/${assignmentId}/reportable-tools`);
    return {
      tools: (res.data?.tools ?? []) as Array<{
        componentItemId: number;
        componentItemName: string;
        requiredQuantity: number;
        availableQuantity: number;
        itemCategory?: string | null;
        availabilitySource?: "customer_free_issue_grn" | "warehouse";
        isFreeIssue?: boolean;
      }>,
      isFreeIssueJob: Boolean(res.data?.isFreeIssueJob),
    };
  },

  reportToolBreakage: async (
    id: number,
    payload: {
      componentItemId?: number;
      toolName?: string;
      brokenQuantity: number;
      notes?: string;
      userDecision: "continue" | "stop";
    }
  ) => {
    const res = await api.post(`/api/machinist-portal/assignments/${id}/report-tool-breakage`, payload);
    return res.data as {
      ok: boolean;
      isBlocked?: boolean;
      continuedRunning?: boolean;
      message: string;
      block?: any;
      alert?: any;
    };
  },

  requestToolResolution: async (id: number, payload: { replacementNotes?: string; toolId?: string; toolName?: string }) => {
    const res = await api.post(`/api/machinist-portal/assignments/${id}/request-tool-resolution`, payload);
    return res.data as {
      ok: boolean;
      message: string;
      pending_request?: any;
    };
  },

  getSwitchToNextOperationContext: async (assignmentId: number) => {
    const res = await api.get(
      `/api/machinist-portal/assignments/${assignmentId}/switch-to-next-operation/context`
    );
    return res.data as {
      ok: boolean;
      message?: string;
      produced_qty?: number;
      assigned_quantity?: number;
      switchable_qty?: number;
      next_operation_name?: string | null;
      has_next_operation?: boolean;
    };
  },

  switchToNextOperation: async (assignmentId: number, quantity: number) => {
    const res = await api.post(
      `/api/machinist-portal/assignments/${assignmentId}/switch-to-next-operation`,
      { quantity }
    );
    return res.data as {
      ok: boolean;
      message?: string;
      code?: string;
      moved_qty?: number;
      remaining_on_operation?: number;
      part_label?: string;
      merged?: boolean;
      next_operation_name?: string | null;
    };
  },

  resolveToolBlock: async (
    id: number,
    payload: {
      replacementNotes?: string;
      toolId?: string;
      toolName?: string;
      replacementGrnId?: number | string;
      replacementQuantity?: number;
      replacementItemId?: number;
      replacements?: Array<{ replacementItemId: number; replacementQuantity?: number; quantityToAdd?: number }>;
      quantityToAdd?: number;
    }
  ) => {
    const res = await api.post(`/api/machinist-portal/assignments/${id}/resolve-tool-block`, payload);
    return res.data as {
      ok: boolean;
      message: string;
    };
  },

  getPendingReusable: async (assignmentId: number | string) => {
    const res = await api.get(`/api/machinist-portal/assignments/${assignmentId}/pending-reusable`);
    return res.data as {
      ok: boolean;
      pending: boolean;
      jobCompleted: boolean;
      productionJobId?: number;
      productionJobStatus?: string | null;
      jobNumber?: string | null;
      summary?: any[];
      history?: any[];
    };
  },

  submitReusableComponentCondition: async (
    assignmentId: number | string,
    reusable: Array<{ componentItemId: number; quantity: number }>
  ) => {
    const res = await api.post(
      `/api/machinist-portal/assignments/${assignmentId}/component-condition/reusable`,
      { reusable }
    );
    return res.data;
  },

  returnAllReusableEligible: async (assignmentId: number | string) => {
    const res = await api.post(
      `/api/machinist-portal/assignments/${assignmentId}/component-condition/return-all-reusable`
    );
    return res.data;
  },

  logout: async () => {
    await api.post("/api/auth/logout", {});
    notifyAuthLogout();
  },
};
