import { api } from "../lib/api";
import type { Tag } from "../components/forms/TagMultiSelect";

export const tagService = {
  list: async (): Promise<Tag[]> => {
    const res = await api.get("/api/tags");
    return res.data?.tags ?? [];
  },

  create: async (label: string, color = "#A00000"): Promise<Tag> => {
    const res = await api.post("/api/tags", { label, color });
    return res.data.tag;
  },

  getVendorTags: async (vendorId: number): Promise<Tag[]> => {
    const res = await api.get(`/api/tags/vendors/${vendorId}`);
    return res.data?.tags ?? [];
  },

  setVendorTags: async (vendorId: number, tagIds: number[]): Promise<Tag[]> => {
    const res = await api.put(`/api/tags/vendors/${vendorId}`, { tagIds });
    return res.data?.tags ?? [];
  },

  getSuggestedVendors: async (itemId: number): Promise<{
    vendors: { id: number; name: string; matchedTags?: string[]; matched_tags?: string[] }[];
    components: string[];
  }> => {
    const res = await api.get(`/api/tags/suggested-vendors?itemId=${itemId}`);
    return {
      vendors: res.data?.vendors ?? [],
      components: Array.isArray(res.data?.components) ? res.data.components.map((name: unknown) => String(name || "").trim()).filter(Boolean) : [],
    };
  },
};
