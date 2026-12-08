import { api } from "../lib/api";

export const routingService = {
  getRouting: async (itemId: number | string) => {
    const res = await api.get(`/api/routing/item/${itemId}`);
    return res.data?.routing ?? res.data?.operations ?? [];
  },

  getItemRouting: async (itemId: number | string) => {
    const res = await api.get(`/api/routing/item/${itemId}`);
    return {
      routing: res.data?.routing ?? res.data?.operations ?? [],
      workCategories: (res.data?.workCategories ?? []) as { id: number; name: string }[],
    };
  },

  create: async (data: any) => {
    const payload: any = {
      itemId: data.itemId,
      operationName: data.operationName,
      operationSequence: data.sequence,
    };
    if (data.machineType !== undefined) payload.machineType = data.machineType;
    if (data.machineWorkCategoryId !== undefined) payload.machineWorkCategoryId = data.machineWorkCategoryId;
    Object.assign(payload, {
      setupTimeMinutes: data.setupTime,
      runtimePerUnitMinutes: data.runTime,
      firstOffRequired: data.firstOffRequired !== undefined ? Boolean(data.firstOffRequired) : false,
      firstOffDurationMinutes: data.firstOffDurationMinutes !== undefined ? Number(data.firstOffDurationMinutes) : 0,
      firstOffCost: data.firstOffCost !== undefined ? Number(data.firstOffCost) : 0,
      isSubcontracted: data.isSubcontracted,
      vendorId: data.vendorId,
      expectedLeadTimeDays: data.expectedLeadTimeDays !== undefined ? Number(data.expectedLeadTimeDays) : null,
      assignedMachinistId: data.assignedMachinistId,
      assignedMachinistName: data.assignedMachinistName,
      notes: data.notes,
    });
    const res = await api.post("/api/routing", payload);
    return res.data?.routingStep ?? res.data?.routing ?? res.data;
  },

  update: async (id: number | string, data: any) => {
    const payload: any = {};
    if (data.operationName !== undefined) payload.operationName = data.operationName;
    if (data.sequence !== undefined) payload.operationSequence = data.sequence;
    if (data.machineType !== undefined) payload.machineType = data.machineType;
    if (data.machineWorkCategoryId !== undefined) payload.machineWorkCategoryId = data.machineWorkCategoryId;
    if (data.setupTime !== undefined) payload.setupTimeMinutes = data.setupTime;
    if (data.runTime !== undefined) payload.runtimePerUnitMinutes = data.runTime;
    if (data.firstOffRequired !== undefined) payload.firstOffRequired = Boolean(data.firstOffRequired);
    if (data.firstOffDurationMinutes !== undefined) payload.firstOffDurationMinutes = Number(data.firstOffDurationMinutes);
    if (data.firstOffCost !== undefined) payload.firstOffCost = Number(data.firstOffCost);
    if (data.refreshHourlyCost !== undefined) payload.refreshHourlyCost = Boolean(data.refreshHourlyCost);
    if (data.isSubcontracted !== undefined) payload.isSubcontracted = data.isSubcontracted;
    if (data.vendorId !== undefined) payload.vendorId = data.vendorId;
    if (data.expectedLeadTimeDays !== undefined) payload.expectedLeadTimeDays = Number(data.expectedLeadTimeDays);
    if (data.assignedMachinistId !== undefined) payload.assignedMachinistId = data.assignedMachinistId;
    if (data.assignedMachinistName !== undefined) payload.assignedMachinistName = data.assignedMachinistName;
    if (data.notes !== undefined) payload.notes = data.notes;
    
    const res = await api.put(`/api/routing/${id}`, payload);
    return res.data?.routingStep ?? res.data;
  },

  delete: async (id: number | string) => {
    const res = await api.delete(`/api/routing/${id}`);
    return res.data;
  },

  reorder: async (itemId: number | string, operations: Record<string, unknown>[], movedRoutingId?: number) => {
    const res = await api.put("/api/routing/reorder", {
      itemId,
      operations,
      movedRoutingId: movedRoutingId ?? undefined,
    });
    return res.data;
  },

  listSequenceTemplates: async () => {
    const res = await api.get("/api/routing/sequence-templates");
    return res.data?.templates ?? [];
  },

  saveSequenceTemplateFromItem: async (
    itemId: number | string,
    payload: { name: string; description?: string; includeRoutingNotes?: boolean }
  ) => {
    const res = await api.post(`/api/routing/sequence-templates/from-item/${itemId}`, payload);
    return res.data?.template ?? res.data;
  },

  applySequenceTemplate: async (
    templateId: number,
    itemId: number | string,
    payload?: { mode?: "replace" | "append"; applyRoutingNotes?: boolean }
  ) => {
    const res = await api.post(
      `/api/routing/sequence-templates/${templateId}/apply/${itemId}`,
      payload ?? {}
    );
    return res.data;
  },

  deleteSequenceTemplate: async (id: number) => {
    const res = await api.delete(`/api/routing/sequence-templates/${id}`);
    return res.data;
  },
};
