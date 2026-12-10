import { api } from "../lib/api";

export type SignatureTemplateKind = "drawn" | "typed";

export type SignatureTemplateListItem = {
  id: number;
  label: string;
  kind: SignatureTemplateKind;
  payload?: string;
  hasDrawnPayload?: boolean;
  createdAt?: string;
};

export type ShipmentSignaturePayload =
  | { kind: "typed"; payload: string; displayName: string }
  | { kind: "drawn"; payload: string; displayName: string };

export const signatureTemplateService = {
  async list(): Promise<SignatureTemplateListItem[]> {
    const res = await api.get("/api/user/signature-templates");
    return res.data?.templates ?? [];
  },

  async create(label: string, kind: SignatureTemplateKind, payload: string) {
    const res = await api.post("/api/user/signature-templates", { label, kind, payload });
    return res.data;
  },

  async delete(id: number) {
    const res = await api.delete(`/api/user/signature-templates/${id}`);
    return res.data;
  },

  async getPayload(id: number): Promise<{
    id: number;
    label: string;
    kind: SignatureTemplateKind;
    payload: string;
  }> {
    const res = await api.get(`/api/user/signature-templates/${id}/payload`);
    return res.data.template;
  },
};
