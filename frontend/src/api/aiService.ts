import { api } from "../lib/api";

export interface AiStatus {
  ok: boolean;
  enabled: boolean;
  provider: string;
  model?: string;
  userName?: string | null;
  connected?: boolean;
  online?: boolean;
  models?: string[];
  error?: string;
}

export interface AiHistoryMessage {
  id?: number;
  role: "user" | "assistant";
  content: string;
  createdAt?: string;
  feedback?: "thumbs_up" | "thumbs_down" | null;
  confidenceScore?: number | null;
}

export interface AiChatSessionSummary {
  id: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
}

export interface AiChatSessionListResult {
  sessions: AiChatSessionSummary[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export interface AiQuickReply {
  label: string;
  value: string;
}

export interface AiChatResponse {
  ok: boolean;
  reply?: string;
  contextType?: string;
  tokensUsed?: number;
  sessionId?: string;
  historyId?: number;
  confidenceScore?: number;
  feedback?: "thumbs_up" | "thumbs_down" | null;
  message?: string;
  quickReplies?: AiQuickReply[];
}

interface AiHistoryTurn {
  id?: number;
  message: string;
  response: string | null;
  feedback?: "thumbs_up" | "thumbs_down" | null;
  confidenceScore?: number | null;
  createdAt?: string;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LEGACY_LOCAL_RE = /^session_\d+$/i;

export function isValidAiSessionId(sessionId: string | null | undefined): boolean {
  if (!sessionId || typeof sessionId !== "string") return false;
  const trimmed = sessionId.trim();
  if (!trimmed || LEGACY_LOCAL_RE.test(trimmed)) return false;
  return UUID_RE.test(trimmed);
}

export function turnsToMessages(turns: AiHistoryTurn[]): AiHistoryMessage[] {
  const messages: AiHistoryMessage[] = [];
  for (const turn of turns) {
    if (turn.message?.trim()) {
      messages.push({
        id: turn.id,
        role: "user",
        content: turn.message.trim(),
        createdAt: turn.createdAt,
      });
    }
    if (turn.response?.trim()) {
      messages.push({
        id: turn.id,
        role: "assistant",
        content: turn.response.trim(),
        createdAt: turn.createdAt,
        feedback: turn.feedback,
        confidenceScore: turn.confidenceScore,
      });
    }
  }
  return messages;
}

export const aiService = {
  async status(): Promise<AiStatus> {
    try {
      const res = await api.get<AiStatus>("/api/ai/status");
      const data = res.data;
      const online = data.online ?? data.connected ?? false;
      return { ...data, online, connected: data.connected ?? online };
    } catch {
      return { ok: false, enabled: false, provider: "none", online: false, connected: false };
    }
  },

  async history(sessionId?: string | null): Promise<AiHistoryMessage[]> {
    if (sessionId && !isValidAiSessionId(sessionId)) return [];
    try {
      const res = await api.get<{ ok: boolean; history: AiHistoryTurn[] }>("/api/ai/history", {
        params: sessionId ? { sessionId } : {},
      });
      const turns = Array.isArray(res.data?.history) ? res.data.history : [];
      return turnsToMessages(turns);
    } catch {
      return [];
    }
  },

  async listSessions(opts?: {
    limit?: number;
    page?: number;
    pageSize?: number;
  }): Promise<AiChatSessionListResult> {
    try {
      const res = await api.get<{ ok: boolean } & AiChatSessionListResult>("/api/ai/sessions", {
        params: {
          limit: opts?.limit,
          page: opts?.page,
          pageSize: opts?.pageSize,
        },
      });
      return {
        sessions: Array.isArray(res.data?.sessions) ? res.data.sessions : [],
        total: res.data?.total ?? 0,
        page: res.data?.page ?? 1,
        pageSize: res.data?.pageSize ?? opts?.pageSize ?? 5,
        hasMore: Boolean(res.data?.hasMore),
      };
    } catch {
      return { sessions: [], total: 0, page: 1, pageSize: opts?.pageSize ?? 5, hasMore: false };
    }
  },

  async getSession(
    sessionId: string
  ): Promise<{ session: AiChatSessionSummary; messages: AiHistoryMessage[] } | null> {
    if (!isValidAiSessionId(sessionId)) return null;
    try {
      const res = await api.get<{
        ok: boolean;
        session: AiChatSessionSummary;
        history: AiHistoryTurn[];
      }>(`/api/ai/sessions/${sessionId}`);
      if (!res.data?.ok || !res.data.session) return null;
      return {
        session: res.data.session,
        messages: turnsToMessages(Array.isArray(res.data.history) ? res.data.history : []),
      };
    } catch {
      return null;
    }
  },

  async createSession(title?: string | null): Promise<AiChatSessionSummary | null> {
    try {
      const res = await api.post<{ ok: boolean; session: AiChatSessionSummary }>(
        "/api/ai/sessions",
        title ? { title } : {}
      );
      return res.data?.session ?? null;
    } catch {
      return null;
    }
  },

  async deleteSession(sessionId: string): Promise<boolean> {
    if (!isValidAiSessionId(sessionId)) return false;
    try {
      await api.delete(`/api/ai/sessions/${sessionId}`);
      return true;
    } catch {
      return false;
    }
  },

  async renameSession(sessionId: string, title: string): Promise<AiChatSessionSummary | null> {
    if (!isValidAiSessionId(sessionId) || !title.trim()) return null;
    try {
      const res = await api.patch<{ ok: boolean; session: AiChatSessionSummary }>(
        `/api/ai/sessions/${sessionId}`,
        { title: title.trim() }
      );
      return res.data?.session ?? null;
    } catch {
      return null;
    }
  },

  async clearAllSessions(): Promise<boolean> {
    try {
      await api.delete("/api/ai/sessions");
      return true;
    } catch {
      return false;
    }
  },

  async chat(
    message: string,
    sessionId?: string | null,
    pageJobId?: number | null
  ): Promise<AiChatResponse> {
    try {
      const res = await api.post<AiChatResponse>("/api/ai/chat", {
        message,
        sessionId: isValidAiSessionId(sessionId) ? sessionId : undefined,
        pageJobId: pageJobId ?? undefined,
      });
      return res.data;
    } catch (err: any) {
      const msg = err?.response?.data?.message || "The AI service is currently unavailable.";
      return { ok: false, message: msg };
    }
  },

  async submitFeedback(
    historyId: number,
    feedback: "thumbs_up" | "thumbs_down" | null
  ): Promise<{ ok: boolean; historyId?: number; feedback?: string | null }> {
    try {
      const res = await api.post<{ ok: boolean; historyId: number; feedback: string | null }>(
        "/api/ai/feedback",
        { historyId, feedback }
      );
      return res.data;
    } catch {
      return { ok: false };
    }
  },
};
