import { api } from "../lib/api";

export const contractTemplateService = {
  getActive: async () => {
    const res = await api.get("/api/contract-templates/active");
    return res.data;
  },
  
  getLatest: async () => {
    const res = await api.get("/api/contract-templates/active");
    return res.data;
  },
  
  create: async (schema: any, applyToIncomplete: boolean = false) => {
    const res = await api.post("/api/contract-templates", { schema, applyToIncomplete });
    return res.data;
  }
};
