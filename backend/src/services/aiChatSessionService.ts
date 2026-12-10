import { randomUUID } from "crypto";
import { AppDataSource } from "../config/data-source";
import { AiChatHistory } from "../entity/AiChatHistory";
import { AiChatSession } from "../entity/AiChatSession";
import { isValidAiSessionId } from "../utils/aiSessionId";
import type {
  AiLastListContext,
  AiSessionTopicContext,
  AiTopicEntity,
  CustomerActionSession,
  CustomerSessionFocus,
} from "./aiListPagination";
import {
  isPaginatedListReply,
  listContextToTopic,
  parseSessionTopicContext,
  topicToListContext,
} from "./aiListPagination";

export interface AiChatSessionSummary {
  id: string;
  title: string | null;
  createdAt: Date;
  updatedAt: Date;
  messageCount: number;
}

export interface AiChatSessionListResult {
  sessions: AiChatSessionSummary[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

function truncateTitle(raw: string, max = 48): string {
  const t = raw.trim();
  if (!t) return "New chat";
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

class AiChatSessionService {
  private async resolveTitle(
    userId: number,
    sessionId: string,
    storedTitle: string | null
  ): Promise<string> {
    if (storedTitle?.trim()) return truncateTitle(storedTitle);
    const historyRepo = AppDataSource.getRepository(AiChatHistory);
    const first = await historyRepo.findOne({
      where: { userId, sessionId },
      order: { createdAt: "ASC" },
      select: ["message"],
    });
    return truncateTitle(first?.message || "New chat");
  }

  async listSessions(
    userId: number,
    options: { limit?: number; page?: number; pageSize?: number } = {}
  ): Promise<AiChatSessionListResult> {
    if (!AppDataSource.isInitialized || !userId) {
      return { sessions: [], total: 0, page: 1, pageSize: 5, hasMore: false };
    }

    const pageSize = Math.min(
      Math.max(options.pageSize ?? options.limit ?? 5, 1),
      50
    );
    const page = Math.max(options.page ?? 1, 1);
    const offset = (page - 1) * pageSize;

    // Sessions with at least one message (hides empty orphans from fragmentation)
    const rows: Array<{
      id: string;
      title: string | null;
      created_at: Date;
      updated_at: Date;
      message_count: string;
    }> = await AppDataSource.query(
      `
      SELECT
        s.id,
        s.title,
        s.created_at,
        s.updated_at,
        COUNT(h.id) AS message_count
      FROM ai_chat_sessions s
      INNER JOIN ai_chat_history h
        ON h.session_id = s.id AND h.user_id = s.user_id
      WHERE s.user_id = ?
      GROUP BY s.id, s.title, s.created_at, s.updated_at
      ORDER BY s.updated_at DESC
      LIMIT ? OFFSET ?
      `,
      [userId, pageSize, offset]
    );

    const countRows: Array<{ total: string }> = await AppDataSource.query(
      `
      SELECT COUNT(*) AS total FROM (
        SELECT s.id
        FROM ai_chat_sessions s
        INNER JOIN ai_chat_history h
          ON h.session_id = s.id AND h.user_id = s.user_id
        WHERE s.user_id = ?
        GROUP BY s.id
      ) t
      `,
      [userId]
    );
    const total = parseInt(countRows[0]?.total || "0", 10) || 0;

    const sessions: AiChatSessionSummary[] = [];
    for (const row of rows) {
      const messageCount = parseInt(row.message_count || "0", 10) || 0;
      const title = await this.resolveTitle(userId, row.id, row.title);
      sessions.push({
        id: row.id,
        title,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        messageCount,
      });
    }

    return {
      sessions,
      total,
      page,
      pageSize,
      hasMore: offset + sessions.length < total,
    };
  }

  async createSession(userId: number, title?: string | null): Promise<AiChatSession> {
    const repo = AppDataSource.getRepository(AiChatSession);
    const session = repo.create({
      id: randomUUID(),
      userId,
      title: title?.trim() ? truncateTitle(title) : null,
    });
    return repo.save(session);
  }

  async getOrCreateSession(userId: number, sessionId?: string | null): Promise<string> {
    if (!AppDataSource.isInitialized || !userId) {
      return isValidAiSessionId(sessionId) ? sessionId!.trim() : randomUUID();
    }
    const repo = AppDataSource.getRepository(AiChatSession);
    if (isValidAiSessionId(sessionId)) {
      const existing = await repo.findOne({ where: { id: sessionId!.trim(), userId } });
      if (existing) return existing.id;
    }
    const created = await this.createSession(userId);
    return created.id;
  }

  async touchSession(sessionId: string, userId: number, firstMessage?: string): Promise<void> {
    if (!AppDataSource.isInitialized) return;
    const repo = AppDataSource.getRepository(AiChatSession);
    const session = await repo.findOne({ where: { id: sessionId, userId } });
    if (!session) return;
    if (!session.title && firstMessage) {
      session.title = truncateTitle(firstMessage);
    }
    // Always bump so reused chats rise to the top of Recent
    session.updatedAt = new Date();
    await repo.save(session);
  }

  async getSession(
    userId: number,
    sessionId: string
  ): Promise<{ session: AiChatSessionSummary; history: AiChatHistory[] } | null> {
    if (!AppDataSource.isInitialized || !userId || !isValidAiSessionId(sessionId)) {
      return null;
    }
    const sessionRepo = AppDataSource.getRepository(AiChatSession);
    const historyRepo = AppDataSource.getRepository(AiChatHistory);
    const session = await sessionRepo.findOne({ where: { id: sessionId, userId } });
    if (!session) return null;

    const history = await historyRepo.find({
      where: { userId, sessionId },
      order: { createdAt: "ASC" },
    });
    const title = await this.resolveTitle(userId, sessionId, session.title);
    return {
      session: {
        id: session.id,
        title,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
        messageCount: history.length,
      },
      history,
    };
  }

  async renameSession(userId: number, sessionId: string, title: string): Promise<AiChatSessionSummary | null> {
    if (!AppDataSource.isInitialized || !userId || !isValidAiSessionId(sessionId)) return null;
    const repo = AppDataSource.getRepository(AiChatSession);
    const session = await repo.findOne({ where: { id: sessionId, userId } });
    if (!session) return null;
    session.title = truncateTitle(title);
    await repo.save(session);
    const historyRepo = AppDataSource.getRepository(AiChatHistory);
    const messageCount = await historyRepo.count({ where: { userId, sessionId } });
    return {
      id: session.id,
      title: session.title,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      messageCount,
    };
  }

  async clearAllSessions(userId: number): Promise<number> {
    if (!AppDataSource.isInitialized || !userId) return 0;
    const sessionRepo = AppDataSource.getRepository(AiChatSession);
    const historyRepo = AppDataSource.getRepository(AiChatHistory);
    await historyRepo.delete({ userId });
    const result = await sessionRepo.delete({ userId });
    return result.affected ?? 0;
  }

  async deleteSession(userId: number, sessionId: string): Promise<boolean> {
    if (!AppDataSource.isInitialized || !userId) return false;
    const sessionRepo = AppDataSource.getRepository(AiChatSession);
    const historyRepo = AppDataSource.getRepository(AiChatHistory);

    const session = await sessionRepo.findOne({ where: { id: sessionId, userId } });
    if (!session) return false;

    await historyRepo.delete({ userId, sessionId });
    await sessionRepo.delete({ id: sessionId, userId });
    return true;
  }

  async getTopicContext(
    userId: number,
    sessionId: string
  ): Promise<AiSessionTopicContext | null> {
    if (!AppDataSource.isInitialized || !userId || !isValidAiSessionId(sessionId)) {
      return null;
    }
    const repo = AppDataSource.getRepository(AiChatSession);
    const session = await repo.findOne({ where: { id: sessionId, userId } });
    return parseSessionTopicContext(session?.lastListContext);
  }

  async setTopicContext(
    userId: number,
    sessionId: string,
    context: AiSessionTopicContext | null
  ): Promise<void> {
    if (!AppDataSource.isInitialized || !userId || !isValidAiSessionId(sessionId)) return;
    const repo = AppDataSource.getRepository(AiChatSession);
    const session = await repo.findOne({ where: { id: sessionId, userId } });
    if (!session) return;
    session.lastListContext = context;
    session.updatedAt = new Date();
    await repo.save(session);
  }

  /**
   * Remember last entity after any turn. Optionally set/clear list pagination
   * without wiping the entity (topic switch clears list only).
   */
  async touchTopic(
    userId: number,
    sessionId: string,
    opts: {
      entity?: AiTopicEntity | null;
      listContext?: AiLastListContext | null;
      clearList?: boolean;
      ambiguousCandidates?: string[] | null;
      clearAmbiguous?: boolean;
      lastCustomer?: CustomerSessionFocus | null;
      customerAction?: CustomerActionSession | null;
      clearCustomerAction?: boolean;
    }
  ): Promise<void> {
    if (!AppDataSource.isInitialized || !userId || !isValidAiSessionId(sessionId)) return;
    const existing = await this.getTopicContext(userId, sessionId);
    const now = new Date().toISOString();

    if (opts.listContext) {
      const topic = listContextToTopic(opts.listContext);
      await this.setTopicContext(userId, sessionId, {
        ...topic,
        ambiguousCandidates: opts.clearAmbiguous
          ? undefined
          : opts.ambiguousCandidates ?? existing?.ambiguousCandidates,
        lastCustomer:
          opts.lastCustomer !== undefined ? opts.lastCustomer : existing?.lastCustomer,
        customerAction: opts.clearCustomerAction
          ? null
          : opts.customerAction !== undefined
            ? opts.customerAction
            : existing?.customerAction,
      });
      return;
    }

    const entity = opts.entity ?? existing?.entity ?? null;
    if (!entity) {
      if ((opts.clearList || opts.clearAmbiguous) && existing) {
        await this.setTopicContext(userId, sessionId, {
          ...existing,
          list: opts.clearList ? null : existing.list ?? null,
          ambiguousCandidates: opts.clearAmbiguous
            ? undefined
            : opts.ambiguousCandidates ?? existing.ambiguousCandidates,
          updatedAt: now,
        });
      } else if (opts.ambiguousCandidates) {
        await this.setTopicContext(userId, sessionId, {
          entity: existing?.entity ?? "customer",
          updatedAt: now,
          list: existing?.list ?? null,
          ambiguousCandidates: opts.ambiguousCandidates,
        });
      }
      return;
    }

    await this.setTopicContext(userId, sessionId, {
      entity,
      updatedAt: now,
      list: opts.clearList ? null : existing?.list ?? null,
      ambiguousCandidates: opts.clearAmbiguous
        ? undefined
        : opts.ambiguousCandidates ?? existing?.ambiguousCandidates,
      lastCustomer:
        opts.lastCustomer !== undefined ? opts.lastCustomer : existing?.lastCustomer ?? null,
      customerAction: opts.clearCustomerAction
        ? null
        : opts.customerAction !== undefined
          ? opts.customerAction
          : existing?.customerAction ?? null,
    });
  }

  async getLastListContext(
    userId: number,
    sessionId: string
  ): Promise<AiLastListContext | null> {
    const topic = await this.getTopicContext(userId, sessionId);
    return topicToListContext(topic);
  }

  async setLastListContext(
    userId: number,
    sessionId: string,
    context: AiLastListContext | null
  ): Promise<void> {
    if (context) {
      await this.setTopicContext(userId, sessionId, listContextToTopic(context));
      return;
    }
    // Clear list only — keep last entity for conversational follow-ups
    const existing = await this.getTopicContext(userId, sessionId);
    if (!existing) {
      await this.setTopicContext(userId, sessionId, null);
      return;
    }
    await this.setTopicContext(userId, sessionId, {
      ...existing,
      list: null,
      updatedAt: new Date().toISOString(),
    });
  }

  async clearLastListContext(userId: number, sessionId: string): Promise<void> {
    await this.setLastListContext(userId, sessionId, null);
  }

  /**
   * "show more" is only valid when the immediately preceding assistant reply
   * was a paginated list (not after an unrelated question).
   */
  async lastAssistantReplyWasList(
    userId: number,
    sessionId: string
  ): Promise<boolean> {
    if (!AppDataSource.isInitialized || !userId || !isValidAiSessionId(sessionId)) {
      return false;
    }
    const historyRepo = AppDataSource.getRepository(AiChatHistory);
    const last = await historyRepo.findOne({
      where: { userId, sessionId },
      order: { createdAt: "DESC" },
      select: ["response"],
    });
    return isPaginatedListReply(last?.response ?? null);
  }
}

export const aiChatSessionService = new AiChatSessionService();
