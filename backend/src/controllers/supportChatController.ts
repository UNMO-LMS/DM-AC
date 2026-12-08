import { Request, Response } from "express";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";

const COOKIE_NAME = "support_chat_token";

function resolveUserId(req: Request): number | null {
  const token = req.cookies?.auth_token;
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as { id: number };
    return decoded.id;
  } catch {
    return null;
  }
}

function ensureGuestToken(req: Request, res: Response): string {
  let token = req.cookies?.[COOKIE_NAME];
  if (!token) {
    token = crypto.randomBytes(16).toString("hex");
    res.cookie(COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      path: "/",
      maxAge: 1000 * 60 * 60 * 24 * 30,
    });
  }
  return token;
}

async function resolveUserEmail(userId: number): Promise<string | null> {
  const user = await AppDataSource.getRepository(User).findOne({
    where: { id: userId },
    select: ["email"],
  });
  return user?.email || null;
}

function getSupportApiBaseUrl(): string {
  const base = String(process.env.SUPPORT_API_URL || "").trim();
  if (!base) {
    throw new Error("SUPPORT_API_URL is not configured");
  }
  return base.replace(/\/+$/, "");
}

function getSupportApiKey(): string {
  const key = String(process.env.SUPPORT_API_KEY || "").trim();
  if (!key) {
    throw new Error("SUPPORT_API_KEY is not configured");
  }
  return key;
}

async function supportApiRequest(path: string, options: RequestInit) {
  const url = `${getSupportApiBaseUrl()}${path}`;
  const headers: any = {
    Authorization: `Bearer ${getSupportApiKey()}`,
    ...(options.headers || {}),
  };

  // Only set application/json if not sending FormData
  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(url, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || `Support API error (${response.status})`);
  }
  return data;
}

export const SupportChatController = {
  async list(req: Request, res: Response) {
    try {
      console.log("[SupportChat] list messages");
      const userId = resolveUserId(req);
      const forceNewThread = String(req.headers["x-support-new-thread"] || "0") === "1";
      const userEmail = userId ? await resolveUserEmail(userId) : null;
      const guestToken = userEmail ? null : req.cookies?.[COOKIE_NAME] || null;

      const shouldReset = forceNewThread && !userEmail;

      if (shouldReset) {
        await supportApiRequest("/api/conversations/reset", {
          method: "POST",
          body: JSON.stringify({ user_email: userEmail, guest_token: guestToken }),
        });
        return res.json({ ok: true, messages: [], threadStarted: true });
      }

      if (!userEmail && !guestToken) {
        return res.json({ ok: true, messages: [] });
      }

      const params = new URLSearchParams();
      if (userEmail) params.set("user_email", userEmail);
      if (guestToken) params.set("guest_token", guestToken);

      const data = await supportApiRequest(`/api/messages?${params.toString()}`, {
        method: "GET",
      });

      const baseUrl = getSupportApiBaseUrl();
      const messages = (Array.isArray(data.messages) ? data.messages : []).map((msg: any) => ({
        ...msg,
        attachmentPath: msg.attachmentPath ? `${baseUrl}${msg.attachmentPath}` : null
      }));

      // If we skipped reset for a logged-in user who requested a new thread, 
      // we still tell them the thread started so the client stops sending the flag.
      const threadStarted = forceNewThread ? true : undefined;

      return res.json({ ok: true, messages, threadStarted });
    } catch (err: any) {
      console.error("[SupportChat] list error:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async create(req: Request, res: Response) {
    try {
      console.log("[SupportChat] create message");
      const message = String(req.body?.message || "").trim();
      const file = (req as any).file as Express.Multer.File | undefined;

      if (!message && !file) {
        return res.status(400).json({ ok: false, message: "Message or file is required" });
      }

      const userId = resolveUserId(req);
      const sessionEmail = userId ? await resolveUserEmail(userId) : null;
      const explicitEmail = String(req.body?.user_email || req.body?.userEmail || "").trim() || null;
      const userEmail = explicitEmail || sessionEmail;
      const guestToken = userEmail ? null : ensureGuestToken(req, res);
      const forceNewThread = String(req.headers["x-support-new-thread"] || "0") === "1" || String(req.body?.forceNewThread || "0") === "1";

      const formData = new FormData();
      if (userEmail) formData.append("user_email", userEmail);
      if (guestToken) formData.append("guest_token", guestToken);
      if (message) formData.append("message", message);
      if (req.body?.subject) formData.append("subject", String(req.body.subject));
      if (req.body?.category) formData.append("category", String(req.body.category));
      if (req.body?.origin) formData.append("origin", String(req.body.origin));
      if (req.body?.source) formData.append("source", String(req.body.source));
      if (req.body?.response_channel) formData.append("response_channel", String(req.body.response_channel));
      if (req.body?.user_name || req.body?.userName) formData.append("user_name", String(req.body.user_name || req.body.userName));
      if (forceNewThread) formData.append("forceNewThread", "1");
      if (req.body?.conversation_id || req.body?.conversationId) {
        formData.append("conversation_id", String(req.body.conversation_id || req.body.conversationId));
      }

      if (file) {
        formData.append("file", new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }), file.originalname);
      }

      const headers: any = {};
      if (forceNewThread) {
        headers["x-support-new-thread"] = "1";
      }

      const data = await supportApiRequest("/api/messages", {
        method: "POST",
        headers,
        body: formData,
      });

      const baseUrl = getSupportApiBaseUrl();
      const messages = (Array.isArray(data.messages) ? data.messages : []).map((msg: any) => ({
        ...msg,
        attachmentPath: msg.attachmentPath ? `${baseUrl}${msg.attachmentPath}` : null
      }));

      return res.json({ ok: true, messages });
    } catch (err: any) {
      console.error("[SupportChat] create error:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async reset(req: Request, res: Response) {
    try {
      console.log("[SupportChat] reset conversation");
      const userId = resolveUserId(req);
      const userEmail = userId ? await resolveUserEmail(userId) : null;
      const guestToken = userEmail ? null : req.cookies?.[COOKIE_NAME] || null;

      if (userEmail || guestToken) {
        await supportApiRequest("/api/conversations/reset", {
          method: "POST",
          body: JSON.stringify({ user_email: userEmail, guest_token: guestToken }),
        });
      }

      res.clearCookie(COOKIE_NAME, {
        httpOnly: true,
        sameSite: "lax",
        secure: false,
        path: "/",
      });

      return res.json({ ok: true });
    } catch (err: any) {
      console.error("[SupportChat] reset error:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },
};
