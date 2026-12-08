import { AppDataSource } from "../config/data-source";
import { AiChatHistory, AiContextType } from "../entity/AiChatHistory";
import { getAiHistoryLimit } from "../config/aiConfig";

export interface AiChatHistoryTurn {
  id: number;
  message: string;
  response: string | null;
  contextType: AiContextType;
  feedback?: "thumbs_up" | "thumbs_down" | null;
  confidenceScore?: number | null;
  createdAt: Date;
}

class AiChatHistoryService {
  async saveTurn(
    userId: number,
    message: string,
    response: string | null,
    contextType: AiContextType,
    tokensUsed?: number | null,
    sessionId?: string | null,
    confidenceScore?: number | null,
    feedback?: "thumbs_up" | "thumbs_down" | null
  ): Promise<AiChatHistory | null> {
    if (!AppDataSource.isInitialized || !userId) return null;
    const repo = AppDataSource.getRepository(AiChatHistory);
    const record = repo.create({
      userId,
      sessionId: sessionId ?? null,
      message,
      response,
      contextType,
      tokensUsed: tokensUsed ?? null,
      confidenceScore: confidenceScore != null ? Number(confidenceScore) : null,
      feedback: feedback ?? null,
    });
    return await repo.save(record);
  }

  async setFeedback(
    historyId: number,
    feedback: "thumbs_up" | "thumbs_down" | null
  ): Promise<AiChatHistory | null> {
    if (!AppDataSource.isInitialized || !historyId) return null;
    const repo = AppDataSource.getRepository(AiChatHistory);
    const record = await repo.findOne({ where: { id: historyId } });
    if (!record) return null;
    record.feedback = feedback;
    return await repo.save(record);
  }

  async getRecentHistory(
    userId: number,
    limit?: number,
    sessionId?: string | null
  ): Promise<AiChatHistoryTurn[]> {
    if (!AppDataSource.isInitialized || !userId) return [];
    const take = limit ?? getAiHistoryLimit();
    const repo = AppDataSource.getRepository(AiChatHistory);
    const rows = await repo.find({
      where: sessionId ? { userId, sessionId } : { userId },
      order: { createdAt: "DESC" },
      take,
      select: ["id", "message", "response", "contextType", "feedback", "confidenceScore", "createdAt"],
    });
    return rows.reverse().map((r) => ({
      id: r.id,
      message: r.message,
      response: r.response,
      contextType: r.contextType,
      feedback: r.feedback,
      confidenceScore: r.confidenceScore != null ? Number(r.confidenceScore) : null,
      createdAt: r.createdAt,
    }));
  }

  /** Last N turns as Ollama chat pairs (user + assistant). */
  async getConversationPairs(
    userId: number,
    maxTurns = 6,
    sessionId?: string | null
  ): Promise<Array<{ role: "user" | "assistant"; content: string }>> {
    const history = await this.getRecentHistory(userId, maxTurns, sessionId);
    const pairs: Array<{ role: "user" | "assistant"; content: string }> = [];
    for (const turn of history) {
      if (turn.message?.trim()) {
        pairs.push({ role: "user", content: turn.message.trim() });
      }
      if (turn.response?.trim()) {
        pairs.push({ role: "assistant", content: turn.response.trim() });
      }
    }
    return pairs.slice(-(maxTurns * 2));
  }
}

export const aiChatHistoryService = new AiChatHistoryService();
