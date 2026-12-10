import { Request, Response } from "express";
import { AiContextType } from "../entity/AiChatHistory";
import { adminAiChatHistoryService } from "../services/adminAiChatHistoryService";

const CONTEXT_TYPES = new Set<string>([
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
]);

function parseFilters(req: Request) {
  const page = parseInt(String(req.query.page || "1"), 10);
  const pageSize = parseInt(String(req.query.pageSize || "50"), 10);
  const contextType = String(req.query.contextType || req.query.context_type || "").trim();
  const feedbackRaw = String(req.query.feedback || "").trim().toLowerCase();
  const feedback =
    feedbackRaw === "thumbs_up" || feedbackRaw === "thumbs_down" || feedbackRaw === "unrated"
      ? (feedbackRaw as "thumbs_up" | "thumbs_down" | "unrated")
      : ("" as const);
  const minConfidence = req.query.minConfidence != null ? parseFloat(String(req.query.minConfidence)) : undefined;
  const maxConfidence = req.query.maxConfidence != null ? parseFloat(String(req.query.maxConfidence)) : undefined;
  const search = String(req.query.search || req.query.q || "").trim();
  const from = String(req.query.from || req.query.dateFrom || "").trim();
  const to = String(req.query.to || req.query.dateTo || "").trim();
  const userIdRaw = parseInt(String(req.query.userId || ""), 10);

  return {
    page: Number.isFinite(page) ? page : 1,
    pageSize: Number.isFinite(pageSize) ? pageSize : 50,
    contextType:
      contextType && CONTEXT_TYPES.has(contextType)
        ? (contextType as AiContextType)
        : ("" as const),
    feedback,
    minConfidence: Number.isFinite(minConfidence) ? minConfidence : undefined,
    maxConfidence: Number.isFinite(maxConfidence) ? maxConfidence : undefined,
    search: search || undefined,
    from: from || undefined,
    to: to || undefined,
    userId: Number.isFinite(userIdRaw) ? userIdRaw : undefined,
  };
}

export const adminAiChatHistoryController = {
  async list(req: Request, res: Response) {
    try {
      const result = await adminAiChatHistoryService.list(parseFilters(req));
      return res.json({ ok: true, ...result });
    } catch (err: any) {
      console.error("[adminAiChatHistory] list error:", err);
      return res.status(500).json({ ok: false, message: "Failed to load AI chat history" });
    }
  },

  async exportCsv(req: Request, res: Response) {
    try {
      const filters = parseFilters(req);
      const rows = await adminAiChatHistoryService.listAllForExport(filters);
      const csv = adminAiChatHistoryService.buildCsv(rows);
      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="ai-chat-history-${stamp}.csv"`
      );
      return res.send("\uFEFF" + csv);
    } catch (err: any) {
      console.error("[adminAiChatHistory] export CSV error:", err);
      return res.status(500).json({ ok: false, message: "Failed to export CSV" });
    }
  },

  async exportMarkdown(req: Request, res: Response) {
    try {
      const filters = parseFilters(req);
      const rows = await adminAiChatHistoryService.listAllForExport(filters);
      const md = adminAiChatHistoryService.buildMarkdown(rows, filters);
      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader("Content-Type", "text/markdown; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="ai-chat-history-${stamp}.md"`
      );
      return res.send(md);
    } catch (err: any) {
      console.error("[adminAiChatHistory] export MD error:", err);
      return res.status(500).json({ ok: false, message: "Failed to export markdown" });
    }
  },
};
