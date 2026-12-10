import { api } from "../lib/api";
import type { CadModel, CadModelUploadResult } from "../types/cad.types";

export const cadService = {
  listItemModels: async (itemId: number | string): Promise<CadModel[]> => {
    const res = await api.get(`/api/items/${itemId}/cad-models`);
    return res.data?.cadModels ?? res.data?.models ?? [];
  },

  uploadItemModel: async (itemId: number | string, file: File, revision?: string) => {
    const form = new FormData();
    form.append("file", file);
    if (revision) form.append("revision", revision);
    const res = await api.post<CadModelUploadResult>(`/api/items/${itemId}/cad-models`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data;
  },

  replaceItemModel: async (itemId: number | string, modelId: number | string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    const res = await api.put<CadModelUploadResult>(`/api/items/${itemId}/cad-models/${modelId}`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data;
  },

  deleteItemModel: async (itemId: number | string, modelId: number | string) => {
    const res = await api.delete(`/api/items/${itemId}/cad-models/${modelId}`);
    return res.data;
  },

  uploadThumbnail: async (itemId: number | string, modelId: number | string, blob: Blob) => {
    const form = new FormData();
    form.append("thumbnail", blob, `thumb-${modelId}.png`);
    const res = await api.post<CadModelUploadResult>(
      `/api/items/${itemId}/cad-models/${modelId}/thumbnail`,
      form,
      { headers: { "Content-Type": "multipart/form-data" } }
    );
    return res.data;
  },
};

