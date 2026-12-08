import { api } from "../lib/api";
import type { ScheduleMachine } from "../types/scheduling.types";

export interface CostVariable {
  id: number;
  label: string;
  price: number;
}

export interface Shift {
  id: number;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  isActive: boolean;
}

export interface MaintenanceRecord {
  id: number;
  type: string;
  description: string;
  cost: number;
  scheduledAt: string;
  completedAt?: string | null;
  status: string;
}

export interface MachineAssignedUser {
  id: number;
  fullName: string;
  role: string;
  alsoMachinistApproved: boolean;
}

function mapMaintenanceRecord(
  m: any,
  fallbackDesc?: string,
  fallbackCost?: number,
  fallbackStatus?: string
): MaintenanceRecord {
  let frontendType = m?.maintenanceType || m?.type || "preventive";
  if (frontendType === "breakdown") frontendType = "repair";
  if (frontendType === "scheduled") frontendType = "inspection";

  const desc = m?.description || fallbackDesc || "";
  let cost = fallbackCost ?? 0;
  let cleanDesc = desc;
  if (typeof desc === "string" && desc.startsWith("Cost: £")) {
    const match = desc.match(/^Cost: £([0-9.]+)\s*\|\s*(.*)$/);
    if (match) {
      cost = Number(match[1]) || 0;
      cleanDesc = match[2];
    }
  } else if (fallbackDesc) {
    cleanDesc = fallbackDesc;
  }

  const rawStatus = String(m?.status || fallbackStatus || "scheduled").toLowerCase();
  const status = rawStatus === "completed" ? "completed" : rawStatus === "cancelled" ? "cancelled" : "scheduled";

  return {
    id: m?.id,
    type: frontendType,
    description: cleanDesc,
    cost,
    scheduledAt: m?.startDatetime || m?.scheduledAt || m?.createdAt,
    completedAt: m?.completedAt || null,
    status,
  };
}

export interface MachineDetail extends ScheduleMachine {
  description?: string | null;
  location?: string | null;
  capacityPerHour?: number;
  characteristicImages?: string[];
  galleryImages?: string[];
  specifications?: any;
  characteristics?: any;
  costVariables?: CostVariable[];
  shifts?: Shift[];
  maintenanceRecords?: MaintenanceRecord[];
}

export const machineService = {
  getAll: async (): Promise<ScheduleMachine[]> => {
    const res = await api.get("/api/machines/all");
    return res.data?.machines ?? [];
  },

  getById: async (id: number | string): Promise<MachineDetail> => {
    const res = await api.get(`/api/machines/${id}`);
    return res.data?.machine;
  },

  create: async (payload: Record<string, unknown>): Promise<MachineDetail> => {
    const res = await api.post("/api/machines/create", payload);
    return res.data?.machine;
  },

  update: async (id: number | string, payload: Record<string, unknown>): Promise<MachineDetail> => {
    const res = await api.put(`/api/machines/${id}`, payload);
    return res.data?.machine;
  },

  delete: async (id: number | string): Promise<void> => {
    await api.delete(`/api/machines/${id}`);
  },

  getShifts: async (id: number | string): Promise<Shift[]> => {
    const res = await api.get(`/api/machines/${id}/shifts`);
    return res.data?.shifts ?? [];
  },

  createShift: async (id: number | string, payload: Record<string, unknown>): Promise<Shift> => {
    const res = await api.post(`/api/machines/${id}/shifts`, payload);
    return res.data?.shift;
  },

  updateShift: async (
    id: number | string,
    shiftId: number | string,
    payload: Record<string, unknown>
  ): Promise<Shift> => {
    const res = await api.put(`/api/machines/${id}/shifts/${shiftId}`, payload);
    return res.data?.shift;
  },

  deleteShift: async (id: number | string, shiftId: number | string): Promise<void> => {
    await api.delete(`/api/machines/${id}/shifts/${shiftId}`);
  },

  getMaintenance: async (id: number | string): Promise<MaintenanceRecord[]> => {
    const res = await api.get(`/api/machines/${id}/maintenance`);
    const list = res.data?.maintenanceRecords ?? res.data?.records ?? [];
    return list.map((m: any) => mapMaintenanceRecord(m));
  },

  createMaintenance: async (id: number | string, payload: Record<string, any>): Promise<MaintenanceRecord> => {
    let type = payload.type || "preventive";
    if (type === "repair") type = "breakdown";
    if (type === "inspection") type = "scheduled";

    const dateStr = payload.scheduledAt || new Date().toISOString().split("T")[0];
    const startDatetime = `${dateStr}T08:00:00.000Z`;
    const endDatetime = `${dateStr}T17:00:00.000Z`;

    const costVal = Number(payload.cost) || 0;
    const finalDesc = costVal > 0 ? `Cost: £${costVal.toFixed(2)} | ${payload.description}` : payload.description;

    const body = {
      maintenanceType: type,
      startDatetime,
      endDatetime,
      description: finalDesc,
      status: payload.status || "scheduled",
    };

    const res = await api.post(`/api/machines/${id}/maintenance`, body);
    const m = res.data?.record || res.data?.maintenance;
    return mapMaintenanceRecord(m, payload.description, costVal, payload.status || "scheduled");
  },

  updateMaintenance: async (
    id: number | string,
    recordId: number | string,
    payload: Record<string, any>
  ): Promise<MaintenanceRecord> => {
    let type = payload.type;
    if (type === "repair") type = "breakdown";
    if (type === "inspection") type = "scheduled";

    const body: Record<string, unknown> = {};
    if (type !== undefined) body.maintenanceType = type;
    if (payload.description !== undefined || payload.cost !== undefined) {
      const costVal = Number(payload.cost) || 0;
      const desc = payload.description ?? "";
      body.description = costVal > 0 ? `Cost: £${costVal.toFixed(2)} | ${desc}` : desc;
    }
    if (payload.scheduledAt) {
      const dateStr = payload.scheduledAt;
      body.startDatetime = `${dateStr}T08:00:00.000Z`;
      body.endDatetime = `${dateStr}T17:00:00.000Z`;
    }
    if (payload.status !== undefined) body.status = payload.status;

    const res = await api.put(`/api/machines/${id}/maintenance/${recordId}`, body);
    const m = res.data?.maintenance || res.data?.record;
    return mapMaintenanceRecord(m, payload.description, Number(payload.cost) || undefined, payload.status);
  },

  deleteMaintenance: async (id: number | string, recordId: number | string): Promise<void> => {
    await api.delete(`/api/machines/${id}/maintenance/${recordId}`);
  },

  getCostVariables: async (id: number | string): Promise<CostVariable[]> => {
    const res = await api.get(`/api/machines/${id}/cost-variables`);
    return (res.data?.variables ?? []).map((v: any) => ({
      id: v.id,
      label: v.variableName || v.label || "",
      price: Number(v.price) || 0,
      notes: v.notes || null,
    }));
  },

  addCostVariable: async (id: number | string, payload: Record<string, any>): Promise<CostVariable> => {
    const body = {
      variableName: payload.label || payload.variableName || "",
      price: payload.price,
      notes: payload.notes,
    };
    const res = await api.post(`/api/machines/${id}/cost-variables`, body);
    const v = res.data?.variable;
    return {
      id: v?.id,
      label: v?.variableName || v?.label || "",
      price: Number(v?.price) || 0,
    };
  },

  updateCostVariable: async (id: number | string, varId: number | string, payload: Record<string, any>): Promise<CostVariable> => {
    const body = {
      variableName: payload.label || payload.variableName || "",
      price: payload.price,
      notes: payload.notes,
    };
    const res = await api.put(`/api/machines/${id}/cost-variables/${varId}`, body);
    const v = res.data?.variable;
    return {
      id: v?.id,
      label: v?.variableName || v?.label || "",
      price: Number(v?.price) || 0,
    };
  },

  deleteCostVariable: async (id: number | string, varId: number | string): Promise<void> => {
    await api.delete(`/api/machines/${id}/cost-variables/${varId}`);
  },

  getAssignedUsers: async (id: number | string): Promise<MachineAssignedUser[]> => {
    const res = await api.get(`/api/machines/${id}/assigned-users`);
    return res.data?.users ?? [];
  },

  setAssignedUsers: async (
    id: number | string,
    userIds: number[]
  ): Promise<{ users: MachineAssignedUser[]; message?: string }> => {
    const res = await api.put(`/api/machines/${id}/assigned-users`, { userIds });
    return { users: res.data?.users ?? [], message: res.data?.message };
  },

  /** Upload main/gallery image for a machine (multipart field name: `image`). */
  uploadImage: async (
    machineId: number,
    file: File,
    type: "main" | "gallery" | "characteristic" = "main"
  ): Promise<{ ok: boolean; filePath?: string; machine?: ScheduleMachine }> => {
    const form = new FormData();
    form.append("image", file);
    form.append("type", type);
    const res = await api.post(`/api/machines/${machineId}/images`, form);
    return res.data;
  },

  /** Resolve shop-floor Machine Down — unlocks the whole machine. */
  resolveBreakdown: async (
    machineId: number | string,
    payload?: { resolutionNotes?: string }
  ): Promise<{ ok: boolean; machine?: ScheduleMachine; message?: string }> => {
    const res = await api.post(`/api/machines/${machineId}/resolve-breakdown`, payload || {});
    return res.data;
  },
};
