import { Request, Response } from "express";
import { getAiHistoryLimit, isOllamaEnabled } from "../config/aiConfig";
import { aiChatHistoryService } from "../services/aiChatHistoryService";
import { aiChatSessionService } from "../services/aiChatSessionService";
import { aiService } from "../services/aiService";
import { buildJobsCsvContent } from "../services/jobsCsvExport";
import { buildCustomersCsvContent } from "../services/customersCsvExport";
import { ollamaService } from "../services/ollamaService";
import { isValidAiSessionId } from "../utils/aiSessionId";

export const aiController = {
  async getStatus(req: Request, res: Response) {
    try {
      const userId = (req as any).userId as number | undefined;
      const status = await aiService.getStatus(userId);
      return res.json({ ok: true, ...status });
    } catch (err: any) {
      console.error("[AI] status error:", err);
      return res.status(500).json({ ok: false, message: "Failed to get AI status" });
    }
  },

  async getHealth(_req: Request, res: Response) {
    if (!isOllamaEnabled()) {
      return res.json({
        ok: false,
        message: "Ollama is not the active AI provider",
      });
    }
    try {
      const health = await ollamaService.healthCheck();
      return res.json({ ok: health.ok, models: health.models, error: health.error });
    } catch (err: any) {
      console.error("[AI] health error:", err);
      return res.status(500).json({ ok: false, message: "Health check failed" });
    }
  },

  async getHistory(req: Request, res: Response) {
    const userId = (req as any).userId as number | undefined;
    if (!userId) {
      return res.status(401).json({ ok: false, message: "Unauthorized" });
    }
    try {
      const limitParam = parseInt(String(req.query.limit || ""), 10);
      const limit = Number.isFinite(limitParam) && limitParam > 0
        ? Math.min(limitParam, 100)
        : getAiHistoryLimit();
      const sessionId =
        typeof req.query.sessionId === "string" && req.query.sessionId.trim()
          ? req.query.sessionId.trim()
          : null;
      if (sessionId && !isValidAiSessionId(sessionId)) {
        return res.json({ ok: true, history: [], sessionId: null });
      }
      const history = await aiChatHistoryService.getRecentHistory(userId, limit, sessionId);
      return res.json({ ok: true, history, sessionId });
    } catch (err: any) {
      console.error("[AI] history error:", err);
      return res.status(500).json({ ok: false, message: "Failed to load chat history" });
    }
  },

  async listSessions(req: Request, res: Response) {
    const userId = (req as any).userId as number | undefined;
    if (!userId) {
      return res.status(401).json({ ok: false, message: "Unauthorized" });
    }
    try {
      const limitParam = parseInt(String(req.query.limit || ""), 10);
      const pageParam = parseInt(String(req.query.page || ""), 10);
      const pageSizeParam = parseInt(String(req.query.pageSize || ""), 10);

      const result = await aiChatSessionService.listSessions(userId, {
        limit: Number.isFinite(limitParam) && limitParam > 0 ? limitParam : undefined,
        page: Number.isFinite(pageParam) && pageParam > 0 ? pageParam : undefined,
        pageSize: Number.isFinite(pageSizeParam) && pageSizeParam > 0 ? pageSizeParam : undefined,
      });
      return res.json({ ok: true, ...result });
    } catch (err: any) {
      console.error("[AI] sessions list error:", err);
      return res.status(500).json({ ok: false, message: "Failed to list chat sessions" });
    }
  },

  async getSession(req: Request, res: Response) {
    const userId = (req as any).userId as number | undefined;
    if (!userId) {
      return res.status(401).json({ ok: false, message: "Unauthorized" });
    }
    const sessionId = String(req.params.sessionId || "").trim();
    if (!isValidAiSessionId(sessionId)) {
      return res.status(400).json({ ok: false, message: "Valid sessionId is required" });
    }
    try {
      const result = await aiChatSessionService.getSession(userId, sessionId);
      if (!result) {
        return res.status(404).json({ ok: false, message: "Session not found" });
      }
      return res.json({ ok: true, session: result.session, history: result.history });
    } catch (err: any) {
      console.error("[AI] get session error:", err);
      return res.status(500).json({ ok: false, message: "Failed to load chat session" });
    }
  },

  async createSession(req: Request, res: Response) {
    const userId = (req as any).userId as number | undefined;
    if (!userId) {
      return res.status(401).json({ ok: false, message: "Unauthorized" });
    }
    try {
      const title = typeof req.body?.title === "string" ? req.body.title : null;
      const session = await aiChatSessionService.createSession(userId, title);
      return res.json({ ok: true, session });
    } catch (err: any) {
      console.error("[AI] create session error:", err);
      return res.status(500).json({ ok: false, message: "Failed to create chat session" });
    }
  },

  async deleteSession(req: Request, res: Response) {
    const userId = (req as any).userId as number | undefined;
    if (!userId) {
      return res.status(401).json({ ok: false, message: "Unauthorized" });
    }
    const sessionId = String(req.params.sessionId || "").trim();
    if (!sessionId) {
      return res.status(400).json({ ok: false, message: "sessionId is required" });
    }
    try {
      const deleted = await aiChatSessionService.deleteSession(userId, sessionId);
      if (!deleted) {
        return res.status(404).json({ ok: false, message: "Session not found" });
      }
      return res.json({ ok: true });
    } catch (err: any) {
      console.error("[AI] delete session error:", err);
      return res.status(500).json({ ok: false, message: "Failed to delete chat session" });
    }
  },

  async renameSession(req: Request, res: Response) {
    const userId = (req as any).userId as number | undefined;
    if (!userId) {
      return res.status(401).json({ ok: false, message: "Unauthorized" });
    }
    const sessionId = String(req.params.sessionId || "").trim();
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    if (!isValidAiSessionId(sessionId) || !title) {
      return res.status(400).json({ ok: false, message: "sessionId and title are required" });
    }
    try {
      const session = await aiChatSessionService.renameSession(userId, sessionId, title);
      if (!session) {
        return res.status(404).json({ ok: false, message: "Session not found" });
      }
      return res.json({ ok: true, session });
    } catch (err: any) {
      console.error("[AI] rename session error:", err);
      return res.status(500).json({ ok: false, message: "Failed to rename chat session" });
    }
  },

  async clearAllSessions(req: Request, res: Response) {
    const userId = (req as any).userId as number | undefined;
    if (!userId) {
      return res.status(401).json({ ok: false, message: "Unauthorized" });
    }
    try {
      const cleared = await aiChatSessionService.clearAllSessions(userId);
      return res.json({ ok: true, cleared });
    } catch (err: any) {
      console.error("[AI] clear sessions error:", err);
      return res.status(500).json({ ok: false, message: "Failed to clear chat history" });
    }
  },

  async exportJobsCsv(_req: Request, res: Response) {
    try {
      const csv = await buildJobsCsvContent();
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="jobs-export.csv"');
      return res.send("\uFEFF" + csv);
    } catch (err: any) {
      console.error("[AI] jobs CSV export error:", err);
      return res.status(500).json({ ok: false, message: "Failed to export jobs CSV" });
    }
  },

  async exportCustomersCsv(_req: Request, res: Response) {
    try {
      const csv = await buildCustomersCsvContent();
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="customers-export.csv"');
      return res.send("\uFEFF" + csv);
    } catch (err: any) {
      console.error("[AI] customers CSV export error:", err);
      return res.status(500).json({ ok: false, message: "Failed to export customers CSV" });
    }
  },

  async chat(req: Request, res: Response) {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message) {
      return res.status(400).json({ ok: false, message: "message is required" });
    }

    const userId = (req as any).userId as number | undefined;
    const rawPageJobId = body.pageJobId ?? body.contextJobId;
    const pageJobId =
      rawPageJobId != null && Number.isFinite(Number(rawPageJobId))
        ? Number(rawPageJobId)
        : null;
    const sessionId =
      typeof body.sessionId === "string" && body.sessionId.trim()
        ? body.sessionId.trim()
        : null;
    const normalizedSessionId = isValidAiSessionId(sessionId) ? sessionId : null;

    try {
      const result = await aiService.chat(message, { userId, pageJobId, sessionId: normalizedSessionId });
      if (!result.ok) {
        return res.status(503).json({
          ok: false,
          message: result.error || "AI service unavailable",
        });
      }
      return res.json({
        ok: true,
        reply: result.reply,
        contextType: result.contextType,
        tokensUsed: result.tokensUsed,
        sessionId: result.sessionId,
        historyId: result.historyId,
        confidenceScore: result.confidenceScore,
        quickReplies: result.quickReplies,
      });
    } catch (err: any) {
      console.error("[AI] chat error:", err);
      return res.status(500).json({ ok: false, message: "Chat request failed" });
    }
  },

  async submitFeedback(req: Request, res: Response) {
    const userId = (req as any).userId as number | undefined;
    if (!userId) {
      return res.status(401).json({ ok: false, message: "Unauthorized" });
    }
    const body = req.body || {};
    const historyId = parseInt(String(body.historyId || req.params.historyId || ""), 10);
    const feedback = body.feedback === "thumbs_up" || body.feedback === "thumbs_down" ? body.feedback : null;

    if (!historyId || isNaN(historyId)) {
      return res.status(400).json({ ok: false, message: "Valid historyId is required" });
    }

    try {
      const updated = await aiChatHistoryService.setFeedback(historyId, feedback);
      if (!updated) {
        return res.status(404).json({ ok: false, message: "Chat history record not found" });
      }
      return res.json({ ok: true, historyId, feedback: updated.feedback });
    } catch (err: any) {
      console.error("[AI] feedback error:", err);
      return res.status(500).json({ ok: false, message: "Failed to submit feedback" });
    }
  },
};
