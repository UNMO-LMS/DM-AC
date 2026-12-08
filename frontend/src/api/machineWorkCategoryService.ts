import { api } from "../lib/api";

export type MachineWorkCategoryMachine = {
  id: number;
  name: string;
  code: string;
  imageUrl: string | null;
  description: string | null;
  hourlyCost: number;
  status: string;
  isActive: boolean;
  workCategoryId: number | null;
};

export type MachineWorkCategory = {
  id: number;
  name: string;
  machineCount: number;
  routingOperationCount: number;
  machines: MachineWorkCategoryMachine[];
};

export const machineWorkCategoryService = {
  list: async () => {
    const res = await api.get("/api/machine-work-categories");
    return res.data as {
      ok: boolean;
      categories: MachineWorkCategory[];
      unassignedMachines: MachineWorkCategoryMachine[];
    };
  },

  create: async (name: string) => {
    const res = await api.post("/api/machine-work-categories", { name });
    return res.data;
  },

  rename: async (id: number, name: string) => {
    const res = await api.put(`/api/machine-work-categories/${id}`, { name });
    return res.data;
  },

  remove: async (id: number) => {
    const res = await api.delete(`/api/machine-work-categories/${id}`);
    return res.data;
  },

  assignMachine: async (machineId: number, categoryId: number | null) => {
    const res = await api.put(`/api/machine-work-categories/machines/${machineId}/category`, {
      categoryId,
    });
    return res.data as { ok: boolean; warnings?: string[]; message?: string };
  },
};
