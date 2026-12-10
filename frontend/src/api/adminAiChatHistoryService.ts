import { api } from "../lib/api";
import { downloadBlobFromApi } from "../lib/downloadBlob";

export type AiChatLogContextType =
  | "greeting"
  | "quick"
  | "job"
  | "machine"
  | "quotation"
  | "sales_order"
  | "invoice"
  | "delivery"
  | "purchase_order"
  | "customer"
  | "vendor"
  | "general"
  | "";

export type AiChatFeedbackType = "thumbs_up" | "thumbs_down" | "unrated" | "all" | "";

export interface AiChatLogRow {
  id: number;
  userId: number;
  userName: string | null;
  userEmail: string | null;
  sessionId: string | null;
  message: string;
  response: string | null;
  responsePreview: string;
  contextType: AiChatLogContextType;
  tokensUsed: number | null;
  feedback: "thumbs_up" | "thumbs_down" | null;
  confidenceScore: number | null;
  createdAt: string;
}

export interface AiChatLogFilters {
  page?: number;
  pageSize?: number;
  contextType?: AiChatLogContextType;
  feedback?: AiChatFeedbackType;
  minConfidence?: number;
  maxConfidence?: number;
  search?: string;
  from?: string;
  to?: string;
  userId?: number;
}

export interface AiChatLogListResult {
  ok: boolean;
  rows: AiChatLogRow[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

function buildQuery(filters: AiChatLogFilters): string {
  const params = new URLSearchParams();
  if (filters.page) params.set("page", String(filters.page));
  if (filters.pageSize) params.set("pageSize", String(filters.pageSize));
  if (filters.contextType) params.set("contextType", filters.contextType);
  if (filters.feedback && filters.feedback !== "all") params.set("feedback", filters.feedback);
  if (filters.minConfidence != null) params.set("minConfidence", String(filters.minConfidence));
  if (filters.maxConfidence != null) params.set("maxConfidence", String(filters.maxConfidence));
  if (filters.search) params.set("search", filters.search);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.userId) params.set("userId", String(filters.userId));
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export const adminAiChatHistoryApi = {
  async list(filters: AiChatLogFilters = {}): Promise<AiChatLogListResult> {
    const res = await api.get<AiChatLogListResult>(
      `/api/admin/ai-chat-history${buildQuery(filters)}`
    );
    return res.data;
  },

  async updateFeedback(
    historyId: number,
    feedback: "thumbs_up" | "thumbs_down" | null
  ): Promise<{ ok: boolean; historyId?: number; feedback?: string | null }> {
    const res = await api.post<{ ok: boolean; historyId: number; feedback: string | null }>(
      "/api/ai/feedback",
      { historyId, feedback }
    );
    return res.data;
  },

  async downloadCsv(filters: AiChatLogFilters = {}): Promise<void> {
    await downloadBlobFromApi(
      `/api/admin/ai-chat-history/export.csv${buildQuery(filters)}`,
      "ai-chat-history.csv"
    );
  },

  async downloadMarkdown(filters: AiChatLogFilters = {}): Promise<void> {
    await downloadBlobFromApi(
      `/api/admin/ai-chat-history/export.md${buildQuery(filters)}`,
      "ai-chat-history.md"
    );
  },
};
