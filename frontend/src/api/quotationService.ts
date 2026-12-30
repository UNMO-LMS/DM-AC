import { api } from "../lib/api";
import { downloadBlobFromApi } from "../lib/downloadBlob";
import { sortBySearchRelevance } from "../utils/searchRelevance";
import type {
  CatalogItem,
  ItemCostResponse,
  Quotation,
  QuotationCustomerLite,
  QuotationHeaderPayload,
  QuotationItemDto,
} from "../types/quotation.types";
import { shareInFlight } from "../lib/shareInFlight";

export const quotationService = {
  getNextNumber: async (): Promise<string> => {
    const res = await api.get("/api/quotations/next-number");
    return res.data?.nextNumber ?? "";
  },

  getById: async (id: number | string): Promise<Quotation> => {
    const res = await api.get(`/api/quotations/${id}`);
    if (!res.data?.quotation) {
      throw new Error(res.data?.message || "Quotation not found");
    }
    return res.data.quotation;
  },

  getAll: async (): Promise<Quotation[]> => {
    const res = await shareInFlight("quotations/all", () =>
      api.get("/api/quotations/all").then((r) => ({ data: r.data }))
    );
    return res.data.quotations ?? [];
  },

  linkSalesOrder: async (
    quotationId: number | string,
    salesOrderId: number | string,
    options?: { transfer_items?: boolean; quotation_item_ids?: number[] }
  ) => {
    const res = await api.patch(`/api/quotations/${quotationId}/link-sales-order`, {
      sales_order_id: salesOrderId,
      transfer_items: options?.transfer_items !== false,
      ...(options?.quotation_item_ids?.length
        ? { quotation_item_ids: options.quotation_item_ids }
        : {}),
    });
    return res.data;
  },

  unlinkSalesOrder: async (quotationId: number | string) => {
    const res = await api.post(`/api/quotations/${quotationId}/unlink-sales-order`);
    return res.data;
  },

  convertToSalesOrder: async (quotationId: number | string) => {
    const res = await api.post(`/api/quotations/${quotationId}/convert-to-sales-order`);
    return res.data;
  },

  getTemporaryItems: async (
    quotationId: number | string
  ): Promise<{
    ok: boolean;
    hasTemporaryItems: boolean;
    items: Array<{
      lineId: number;
      itemTitle: string;
      itemId: number | null;
      status: string | null;
      isManual: boolean;
    }>;
    itemsMissingBomRouting?: Array<{
      lineId: number;
      itemTitle: string;
      itemId: number;
      missingBom: boolean;
      missingRouting: boolean;
    }>;
  }> => {
    const res = await api.get(`/api/quotations/${quotationId}/temporary-items`);
    return res.data;
  },

  materializeTemporaryItems: async (
    quotationId: number | string,
    quotationItemIds?: number[]
  ): Promise<{
    ok: boolean;
    materializedItems: Array<{ id: number; itemName: string; itemPath: string }>;
  }> => {
    const res = await api.post(`/api/quotations/${quotationId}/materialize-temporary-items`, {
      quotation_item_ids: quotationItemIds?.length ? quotationItemIds : undefined,
    });
    return res.data;
  },


  create: async (
    payload: QuotationHeaderPayload & { auto_status_enabled?: boolean }
  ): Promise<{
    quotation: Quotation;
    workflowViolations?: string[];
    workflowTransitions?: string[];
  }> => {
    const res = await api.post("/api/quotations/add", payload);
    return {
      quotation: res.data.quotation,
      workflowViolations: res.data.workflowViolations,
      workflowTransitions: res.data.workflowTransitions,
    };
  },

  update: async (
    id: number | string,
    payload: Partial<QuotationHeaderPayload>
  ): Promise<{
    quotation: Quotation;
    workflowViolations?: string[];
    workflowTransitions?: string[];
    wonSalesOrderSync?: {
      action: "noop" | "appended" | "prompt_new_so" | "keep_partial_prompt_new_so";
      salesOrderId?: number | null;
      salesOrderNumber?: string | null;
      addedCount?: number;
      pendingItemCount?: number;
      pendingItemTitles?: string[];
      message?: string;
    } | null;
  }> => {
    const res = await api.put(`/api/quotations/${id}`, payload);
    return {
      quotation: res.data.quotation,
      workflowViolations: res.data.workflowViolations,
      workflowTransitions: res.data.workflowTransitions,
      wonSalesOrderSync: res.data.wonSalesOrderSync ?? null,
    };
  },

  getItemEditHistory: async (quotationId: number | string) => {
    const res = await api.get(`/api/quotations/${quotationId}/item-edit-history`);
    return res.data as {
      ok: boolean;
      versions: Array<{
        versionGroupId: string;
        createdAt: string;
        updatedBy: string | null;
        summaries: string[];
        entries: Array<{
          id: number;
          quotationItemId: number | null;
          itemTitle: string | null;
          changeType: string;
          fieldName: string | null;
          oldValue: string | null;
          newValue: string | null;
        }>;
      }>;
    };
  },

  restoreItemEditHistory: async (quotationId: number | string, versionGroupId: string) => {
    const res = await api.post(`/api/quotations/${quotationId}/item-edit-history/restore`, {
      versionGroupId,
    });
    return res.data;
  },

  markItemEditHistoryRestored: async (quotationId: number | string, versionGroupId: string) => {
    const res = await api.post(`/api/quotations/${quotationId}/item-edit-history/mark-restored`, {
      versionGroupId,
    });
    return res.data as { ok: boolean; logged?: number; versions?: any[]; message?: string };
  },

  /** Replaces all line items for a quotation in one call. */
  saveItems: async (id: number | string, items: Partial<QuotationItemDto>[]) => {
    const res = await api.put(`/api/quotation-items/${id}/bulk`, { items });
    return res.data as {
      items: QuotationItemDto[];
      quotation?: Quotation;
      workflowViolations?: string[];
      workflowTransitions?: string[];
      wonSalesOrderSync?: {
        action?: string;
        message?: string;
        addedCount?: number;
        salesOrderId?: number | null;
      } | null;
    };
  },

  remove: async (id: number | string) => {
    const res = await api.delete(`/api/quotations/${id}`);
    return res.data;
  },

  /** BOM + Routing cost engine for a single catalog item. */
  getItemCost: async (
    itemId: number | string,
    quantity: number,
    options?: {
      freeIssue?: boolean;
      freeIssueComponents?: number[];
      /** Formula gate — pass true when quotation or sales order flag is set. */
      useMaterialFormulaPricing?: boolean;
      debugCost?: boolean;
    }
  ): Promise<ItemCostResponse> => {
    const qty = Math.max(1, Math.floor(quantity) || 1);
    let url = `/api/quotations/item-cost/${itemId}?quantity=${qty}`;
    if (options?.debugCost) {
      url += "&debugCost=true";
    }
    if (options?.freeIssue) {
      url += "&freeIssue=true";
    }
    if (options?.freeIssueComponents && options.freeIssueComponents.length > 0) {
      url += `&freeIssueComponents=${options.freeIssueComponents.join(",")}`;
    }
    if (options?.useMaterialFormulaPricing) {
      url += "&useMaterialFormulaPricing=true";
    }
    const res = await api.get(url);
    return res.data;
  },

  searchItems: async (
    term: string,
    forQuotation: boolean = false,
    forBlankSo: boolean = false,
    filters?: { inventoryCategory?: string; materialForm?: string; browse?: boolean }
  ): Promise<CatalogItem[]> => {
    let url = `/api/items/search?q=${encodeURIComponent(term)}`;
    if (forBlankSo) {
      url += `&forBlankSo=true`;
    } else if (forQuotation) {
      url += `&forQuotation=true`;
    }
    if (filters?.inventoryCategory?.trim()) {
      url += `&inventoryCategory=${encodeURIComponent(filters.inventoryCategory.trim())}`;
      url += `&forBomPick=true`;
    }
    if (filters?.browse) {
      url += `&browse=true`;
    }
    if (filters?.materialForm?.trim()) {
      url += `&materialForm=${encodeURIComponent(filters.materialForm.trim())}`;
    }
    const res = await api.get(url);
    const items: CatalogItem[] = res.data?.items ?? [];
    return sortBySearchRelevance(items, term, (it) => [
      { text: it.itemName || it.itemTitle, weight: 1.0 },
      { text: it.itemId, weight: 0.9 },
      { text: it.itemSubtitle, weight: 0.8 },
      { text: (it as any).description, weight: 0.5 },
    ]);
  },

  searchCustomers: async (term: string): Promise<QuotationCustomerLite[]> => {
    const res = await api.get(`/api/customers/search?q=${encodeURIComponent(term)}`);
    const list: QuotationCustomerLite[] = Array.isArray(res.data)
      ? res.data
      : res.data?.customers ?? [];
    // Backend excludes explicit Inactive; mirror that here (don't require Active only).
    const activeList = list.filter((c) => !c.status || c.status.toLowerCase() !== "inactive");
    return sortBySearchRelevance(activeList, term, (c) => [
      { text: c.customerName, weight: 1.0 },
      { text: (c as any).customerCode, weight: 0.9 },
      { text: c.company, weight: 0.8 },
      { text: c.emailAddress, weight: 0.5 },
    ]);
  },

  getCustomer: async (id: number | string): Promise<QuotationCustomerLite> => {
    const res = await api.get(`/api/customers/${id}`);
    return res.data.customer ?? res.data;
  },

  sendEmail: async (id: number | string, form: FormData) => {
    const res = await api.post(`/api/quotations/${id}/email`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data;
  },

  /** Downloads the server-generated quotation PDF (same design as SO/PO). */
  downloadPdf: async (id: number | string, filename?: string) => {
    await downloadBlobFromApi(`/api/quotations/${id}/pdf`, filename);
  },

  getComments: async (id: number | string): Promise<QuotationComment[]> => {
    const res = await api.get(`/api/quotation-comments/${id}`);
    return Array.isArray(res.data) ? res.data : res.data?.comments ?? [];
  },

  addComment: async (id: number | string, comment: string) => {
    const res = await api.post("/api/quotation-comments/add", {
      quotation_id: Number(id),
      comment,
    });
    return res.data;
  },

  updateComment: async (commentId: number, comment: string) => {
    const res = await api.patch(`/api/quotation-comments/${commentId}`, { comment });
    return res.data;
  },

  deleteComment: async (commentId: number) => {
    const res = await api.delete(`/api/quotation-comments/${commentId}`);
    return res.data;
  },

  getAssociatedRecords: async (id: number | string): Promise<any[]> => {
    const res = await api.get(`/api/quotations/${id}/associated-records`);
    return Array.isArray(res.data?.records) ? res.data.records : [];
  },

  /** Clone selected pending lines into a new Draft quotation (same customer / qty / prices). */
  createFromRemainingItems: async (id: number | string, quotationItemIds: number[]) => {
    const res = await api.post(`/api/quotations/${id}/create-from-remaining-items`, {
      quotation_item_ids: quotationItemIds,
    });
    return res.data as {
      ok: boolean;
      message?: string;
      quotation: { id: number; quotation_number: string; status?: string };
      items?: unknown[];
      source_quotation_number?: string;
      moved_item_titles?: string[];
    };
  },

  downloadPeriodReport: async (startDate: string, endDate: string) => {
    const qs = new URLSearchParams({ start_date: startDate, end_date: endDate });
    const filename = `Quotation-Report_${startDate}_to_${endDate}.pdf`;
    await downloadBlobFromApi(`/api/quotations/report.pdf?${qs.toString()}`, filename);
  },
};

export interface QuotationComment {
  id: number;
  comment: string;
  created_by: string;
  attachment_path?: string | null;
  created_at: string;
}
