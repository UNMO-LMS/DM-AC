import { AppDataSource } from "../config/data-source";
import { AiChatHistory, AiContextType } from "../entity/AiChatHistory";
import { User } from "../entity/User";

export interface AdminAiChatHistoryFilters {
  page?: number;
  pageSize?: number;
  contextType?: AiContextType | "";
  feedback?: "thumbs_up" | "thumbs_down" | "unrated" | "all" | "";
  minConfidence?: number;
  maxConfidence?: number;
  search?: string;
  from?: string;
  to?: string;
  userId?: number;
}

export interface AdminAiChatHistoryRow {
  id: number;
  userId: number;
  userName: string | null;
  userEmail: string | null;
  sessionId: string | null;
  message: string;
  response: string | null;
  responsePreview: string;
  contextType: AiContextType;
  tokensUsed: number | null;
  feedback: "thumbs_up" | "thumbs_down" | null;
  confidenceScore: number | null;
  createdAt: Date;
}

export interface AdminAiChatHistoryListResult {
  rows: AdminAiChatHistoryRow[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

const CONTEXT_TYPES: AiContextType[] = [
  "greeting",
  "quick",
  "job",
  "machine",
  "quotation",
  "sales_order",
  "invoice",
  "delivery",
  "purchase_order",
  "customer",
  "vendor",
  "general",
];

function previewText(text: string | null | undefined, max = 160): string {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

function parseDateStart(value?: string): Date | null {
  if (!value?.trim()) return null;
  const d = new Date(value.trim());
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
}

function parseDateEnd(value?: string): Date | null {
  if (!value?.trim()) return null;
  const d = new Date(value.trim());
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(23, 59, 59, 999);
  return d;
}

import { SelectQueryBuilder } from "typeorm";

function applyFilters(qb: SelectQueryBuilder<AiChatHistory>, filters: AdminAiChatHistoryFilters) {
  if (filters.contextType && CONTEXT_TYPES.includes(filters.contextType)) {
    qb.andWhere("h.context_type = :contextType", { contextType: filters.contextType });
  }
  if (filters.userId && Number.isFinite(filters.userId)) {
    qb.andWhere("h.user_id = :userId", { userId: filters.userId });
  }
  if (filters.feedback === "thumbs_up") {
    qb.andWhere("h.feedback = 'thumbs_up'");
  } else if (filters.feedback === "thumbs_down") {
    qb.andWhere("h.feedback = 'thumbs_down'");
  } else if (filters.feedback === "unrated") {
    qb.andWhere("(h.feedback IS NULL OR h.feedback = '')");
  }
  if (filters.minConfidence != null && !isNaN(filters.minConfidence)) {
    qb.andWhere("h.confidence_score >= :minConfidence", { minConfidence: filters.minConfidence });
  }
  if (filters.maxConfidence != null && !isNaN(filters.maxConfidence)) {
    qb.andWhere("h.confidence_score <= :maxConfidence", { maxConfidence: filters.maxConfidence });
  }
  const from = parseDateStart(filters.from);
  if (from) {
    qb.andWhere("h.created_at >= :from", { from });
  }
  const to = parseDateEnd(filters.to);
  if (to) {
    qb.andWhere("h.created_at <= :to", { to });
  }
  const search = filters.search?.trim();
  if (search) {
    qb.andWhere("(h.message LIKE :search OR h.response LIKE :search)", {
      search: `%${search}%`,
    });
  }
}

class AdminAiChatHistoryService {
  async list(filters: AdminAiChatHistoryFilters = {}): Promise<AdminAiChatHistoryListResult> {
    if (!AppDataSource.isInitialized) {
      return { rows: [], total: 0, page: 1, pageSize: 50, hasMore: false };
    }

    const page = Math.max(filters.page ?? 1, 1);
    const pageSize = Math.min(Math.max(filters.pageSize ?? 50, 1), 200);
    const offset = (page - 1) * pageSize;

    const repo = AppDataSource.getRepository(AiChatHistory);
    const countQb = repo
      .createQueryBuilder("h")
      .select("COUNT(*)", "count");
    applyFilters(countQb, filters);
    const countRow = await countQb.getRawOne<{ count: string }>();
    const total = parseInt(countRow?.count || "0", 10) || 0;

    const qb = repo
      .createQueryBuilder("h")
      .leftJoin(User, "u", "u.id = h.user_id")
      .select([
        "h.id AS id",
        "h.user_id AS userId",
        "u.fullName AS userName",
        "u.email AS userEmail",
        "h.session_id AS sessionId",
        "h.message AS message",
        "h.response AS response",
        "h.context_type AS contextType",
        "h.tokens_used AS tokensUsed",
        "h.feedback AS feedback",
        "h.confidence_score AS confidenceScore",
        "h.created_at AS createdAt",
      ])
      .orderBy("h.created_at", "DESC")
      .offset(offset)
      .limit(pageSize);
    applyFilters(qb, filters);

    const rawRows: Array<{
      id: string;
      userId: string;
      userName: string | null;
      userEmail: string | null;
      sessionId: string | null;
      message: string;
      response: string | null;
      contextType: AiContextType;
      tokensUsed: string | null;
      feedback: "thumbs_up" | "thumbs_down" | null;
      confidenceScore: string | number | null;
      createdAt: Date;
    }> = await qb.getRawMany();

    const rows: AdminAiChatHistoryRow[] = rawRows.map((r) => ({
      id: Number(r.id),
      userId: Number(r.userId),
      userName: r.userName,
      userEmail: r.userEmail,
      sessionId: r.sessionId,
      message: r.message,
      response: r.response,
      responsePreview: previewText(r.response),
      contextType: r.contextType,
      tokensUsed: r.tokensUsed != null ? Number(r.tokensUsed) : null,
      feedback: r.feedback || null,
      confidenceScore: r.confidenceScore != null ? Number(r.confidenceScore) : null,
      createdAt: r.createdAt,
    }));

    return {
      rows,
      total,
      page,
      pageSize,
      hasMore: offset + rows.length < total,
    };
  }

  async listAllForExport(filters: AdminAiChatHistoryFilters = {}): Promise<AdminAiChatHistoryRow[]> {
    const pageSize = 500;
    const all: AdminAiChatHistoryRow[] = [];
    let page = 1;
    while (true) {
      const batch = await this.list({ ...filters, page, pageSize });
      all.push(...batch.rows);
      if (!batch.hasMore) break;
      page += 1;
      if (page > 200) break;
    }
    return all;
  }

  buildCsv(rows: AdminAiChatHistoryRow[]): string {
    const headers = [
      "id",
      "created_at",
      "user_id",
      "user_name",
      "user_email",
      "session_id",
      "context_type",
      "feedback",
      "confidence_score",
      "message",
      "response",
      "tokens_used",
    ];
    const escape = (v: string | number | null | undefined) => {
      const s = v == null ? "" : String(v);
      if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };
    const lines = rows.map((r) =>
      [
        r.id,
        r.createdAt.toISOString(),
        r.userId,
        r.userName || "",
        r.userEmail || "",
        r.sessionId || "",
        r.contextType,
        r.feedback || "unrated",
        r.confidenceScore != null ? r.confidenceScore : "",
        r.message,
        r.response || "",
        r.tokensUsed ?? "",
      ]
        .map(escape)
        .join(",")
    );
    return [headers.join(","), ...lines].join("\n");
  }

  buildMarkdown(rows: AdminAiChatHistoryRow[], filters: AdminAiChatHistoryFilters): string {
    const filterLines: string[] = [];
    if (filters.contextType) filterLines.push(`- context_type: ${filters.contextType}`);
    if (filters.feedback) filterLines.push(`- feedback: ${filters.feedback}`);
    if (filters.minConfidence != null) filterLines.push(`- min_confidence: ${filters.minConfidence}`);
    if (filters.search) filterLines.push(`- search: ${filters.search}`);
    if (filters.from) filterLines.push(`- from: ${filters.from}`);
    if (filters.to) filterLines.push(`- to: ${filters.to}`);
    if (filters.userId) filterLines.push(`- user_id: ${filters.userId}`);

    const parts = [
      "# AI Chat History Export",
      "",
      `Exported: ${new Date().toISOString()}`,
      `Rows: ${rows.length}`,
      "",
      "## Filters",
      filterLines.length ? filterLines.join("\n") : "- (none)",
      "",
    ];

    for (const r of rows) {
      const when = r.createdAt.toISOString();
      const who = r.userName || r.userEmail || `user#${r.userId}`;
      const feedbackPill = r.feedback ? `[${r.feedback.toUpperCase()}]` : "[UNRATED]";
      const confScore = r.confidenceScore != null ? `${r.confidenceScore}/10` : "N/A";
      parts.push(
        `---`,
        ``,
        `## #${r.id} · ${when} · ${r.contextType} · ${feedbackPill} · Confidence: ${confScore}`,
        ``,
        `**User:** ${who}${r.sessionId ? ` · session \`${r.sessionId}\`` : ""}`,
        ``,
        `**Message:**`,
        ``,
        r.message,
        ``,
        `**Response:**`,
        ``,
        r.response || "(no response)",
        ``
      );
    }
    return parts.join("\n");
  }
}

export const adminAiChatHistoryService = new AdminAiChatHistoryService();
