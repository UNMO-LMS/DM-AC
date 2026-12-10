import { api } from "../lib/api";

export interface DespatchNoteItem {
  itemNumber: number;
  productCode: string;
  description?: string;
  poLine?: string | number;
  batchRef?: string;
  quantity: number;
  unit?: string;
}

export interface DespatchNoteData {
  id?: number;
  salesOrderId: number;
  despatchNumber: string;
  customerName?: string;
  customerPo?: string;
  salesOrderNumber?: string;
  shippingAddress?: string;
  packageLength?: string;
  packageWidth?: string;
  packageHeight?: string;
  packageWeight?: string;
  boxDimensionsText?: string;
  notes?: string;
  version: number;
  /** Document revision shown on PDF (editable). */
  revisionNo?: string | null;
  items?: DespatchNoteItem[];
  isDraft?: boolean;
  createdByUserId?: number;
  createdByName?: string;
  updatedByUserId?: number;
  updatedByName?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DespatchNoteHistoryEntry {
  id: number;
  despatchNoteId: number;
  salesOrderId: number;
  version: number;
  revisionNo?: string | null;
  boxDimensionsText?: string;
  packageLength?: string;
  packageWidth?: string;
  packageHeight?: string;
  packageWeight?: string;
  notes?: string;
  itemsSnapshot?: string;
  updatedByUserId?: number;
  updatedByName?: string;
  summary?: string;
  createdAt: string;
}

export const despatchNoteService = {
  async getDespatchNote(
    salesOrderId: number,
    despatchNoteId?: number
  ): Promise<{ ok: boolean; despatchNote: DespatchNoteData }> {
    const q = despatchNoteId ? `?despatchNoteId=${despatchNoteId}` : "";
    const res = await api.get(`/api/sales-orders/${salesOrderId}/despatch-note${q}`);
    return res.data;
  },

  async listDespatchNotes(salesOrderId: number): Promise<{ ok: boolean; despatchNotes: DespatchNoteData[] }> {
    const res = await api.get(`/api/sales-orders/${salesOrderId}/despatch-note?list=1`);
    return res.data;
  },

  async saveDespatchNote(
    salesOrderId: number,
    payload: Partial<DespatchNoteData>
  ): Promise<{ ok: boolean; message: string; despatchNote: DespatchNoteData }> {
    const res = await api.post(`/api/sales-orders/${salesOrderId}/despatch-note`, payload);
    return res.data;
  },

  async getHistory(
    salesOrderId: number,
    despatchNoteId?: number
  ): Promise<{ ok: boolean; history: DespatchNoteHistoryEntry[] }> {
    const q = despatchNoteId ? `?despatchNoteId=${despatchNoteId}` : "";
    const res = await api.get(`/api/sales-orders/${salesOrderId}/despatch-note/history${q}`);
    return res.data;
  },

  getPdfUrl(salesOrderId: number, version?: number, despatchNoteId?: number): string {
    const params = new URLSearchParams();
    if (version) params.set("version", String(version));
    if (despatchNoteId) params.set("despatchNoteId", String(despatchNoteId));
    const query = params.toString() ? `?${params.toString()}` : "";
    return `/api/sales-orders/${salesOrderId}/despatch-note/pdf${query}`;
  },

  async downloadPdfBlob(
    salesOrderId: number,
    version?: number,
    despatchNoteId?: number
  ): Promise<Blob> {
    const params = new URLSearchParams();
    if (version) params.set("version", String(version));
    if (despatchNoteId) params.set("despatchNoteId", String(despatchNoteId));
    const query = params.toString() ? `?${params.toString()}` : "";
    const res = await api.get(`/api/sales-orders/${salesOrderId}/despatch-note/pdf${query}`, {
      responseType: "blob",
    });
    return res.data;
  },
};
