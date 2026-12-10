import { Request, Response } from "express";
import path from "path";
import fs from "fs";
import { getEstimationMaxUploadMb } from "../config/estimationConfig";
import { getUploadsRoot } from "../utils/uploadsPath";
import {
  assertPdfUpload,
  calculateSessionCost,
  confirmExtraction,
  createEstimationSession,
  getEstimationSession,
  handleEstimationChat,
  resolveEstimationAbsolutePath,
  runScanQuote,
  toPublicSession,
  updateBomRouting,
  updateEstimationForm,
} from "../services/estimation/estimationSessionService";
import {
  EstimateBomLine,
  EstimateRoutingOp,
} from "../services/estimation/computeEstimateCost";

function userIdOf(req: Request): number {
  // requireAuth attaches `userId` (not `user`) — same as other controllers
  return Number((req as any).userId || (req as any).user?.id || 0);
}

export async function createSession(req: Request, res: Response) {
  try {
    const uid = userIdOf(req);
    if (!uid) return res.status(401).json({ ok: false, message: "Unauthorized" });

    const file = req.file as Express.Multer.File | undefined;
    const maxMb = getEstimationMaxUploadMb();
    try {
      assertPdfUpload(file!, maxMb);
    } catch (e: any) {
      const status = e.status || 400;
      return res.status(status).json({ ok: false, message: e.message || "Invalid upload" });
    }

    const uploadsRoot = getUploadsRoot();
    const destDir = path.join(uploadsRoot, "estimations", String(uid));
    fs.mkdirSync(destDir, { recursive: true });
    const destName = path.basename(file!.filename || file!.path);
    const destPath = path.join(destDir, destName);
    if (path.resolve(file!.path) !== path.resolve(destPath)) {
      // /tmp and uploads often sit on different mounts (EXDEV on rename)
      try {
        fs.renameSync(file!.path, destPath);
      } catch (err: any) {
        if (err?.code !== "EXDEV") throw err;
        fs.copyFileSync(file!.path, destPath);
        fs.unlinkSync(file!.path);
      }
    }
    const relativePath = path.join("estimations", String(uid), destName).replace(/\\/g, "/");

    const session = await createEstimationSession({
      userId: uid,
      fileName: file!.originalname,
      relativePath,
      fileMime: file!.mimetype || "application/pdf",
      fileSize: file!.size,
      itemName: String(req.body.itemName || req.body.item_name || "").trim() || undefined,
      specification: String(req.body.specification || "").trim() || undefined,
      quantity: Number(req.body.quantity) || 1,
      material: String(req.body.material || "").trim() || undefined,
    });

    return res.json({ ok: true, data: toPublicSession(session) });
  } catch (err: any) {
    console.error("[estimation] createSession", err);
    return res.status(500).json({ ok: false, message: err?.message || "Failed to create session" });
  }
}

export async function getSession(req: Request, res: Response) {
  try {
    const uid = userIdOf(req);
    const id = Number(req.params.id);
    const session = await getEstimationSession(id, uid);
    if (!session) return res.status(404).json({ ok: false, message: "Session not found" });
    return res.json({ ok: true, data: toPublicSession(session) });
  } catch (err: any) {
    return res.status(500).json({ ok: false, message: err?.message || "Failed" });
  }
}

export async function patchSession(req: Request, res: Response) {
  try {
    const uid = userIdOf(req);
    const id = Number(req.params.id);
    const session = await updateEstimationForm(id, uid, {
      itemName: req.body.itemName,
      specification: req.body.specification,
      quantity: req.body.quantity != null ? Number(req.body.quantity) : undefined,
      material: req.body.material,
      grade: req.body.grade,
    });
    if (!session) return res.status(404).json({ ok: false, message: "Session not found" });
    return res.json({ ok: true, data: toPublicSession(session) });
  } catch (err: any) {
    return res.status(500).json({ ok: false, message: err?.message || "Failed" });
  }
}

export async function scanSession(req: Request, res: Response) {
  try {
    const uid = userIdOf(req);
    const id = Number(req.params.id);
    const session = await getEstimationSession(id, uid);
    if (!session || !session.filePath) {
      return res.status(404).json({ ok: false, message: "Session or PDF not found" });
    }
    const abs = resolveEstimationAbsolutePath(session.filePath);
    const result = await runScanQuote(id, uid, abs);
    return res.json({
      ok: result.ok,
      message: result.message,
      data: toPublicSession(result.session),
    });
  } catch (err: any) {
    console.error("[estimation] scan", err);
    const msg = err?.message || "Scan failed";
    const status = /timeout/i.test(msg) ? 504 : 500;
    return res.status(status).json({
      ok: false,
      message: /timeout/i.test(msg)
        ? "Vision service timed out — enter specs manually or retry"
        : msg,
    });
  }
}

export async function confirmSession(req: Request, res: Response) {
  try {
    const uid = userIdOf(req);
    const id = Number(req.params.id);
    const session = await confirmExtraction(id, uid, {
      material: req.body.material,
      grade: req.body.grade,
      tolerances: req.body.tolerances,
      threads: req.body.threads,
      acceptUnknownGrade: Boolean(req.body.acceptUnknownGrade),
    });
    if (!session) return res.status(404).json({ ok: false, message: "Session not found" });
    return res.json({ ok: true, data: toPublicSession(session) });
  } catch (err: any) {
    return res.status(500).json({ ok: false, message: err?.message || "Failed" });
  }
}

export async function putBomRouting(req: Request, res: Response) {
  try {
    const uid = userIdOf(req);
    const id = Number(req.params.id);
    const bom = req.body.bom as EstimateBomLine[] | undefined;
    const routing = req.body.routing as EstimateRoutingOp[] | undefined;
    const session = await updateBomRouting(id, uid, bom, routing);
    if (!session) return res.status(404).json({ ok: false, message: "Session not found" });
    return res.json({ ok: true, data: toPublicSession(session) });
  } catch (err: any) {
    return res.status(500).json({ ok: false, message: err?.message || "Failed" });
  }
}

export async function costSession(req: Request, res: Response) {
  try {
    const uid = userIdOf(req);
    const id = Number(req.params.id);
    const qty =
      req.body.quantity != null ? Number(req.body.quantity) : undefined;
    const result = await calculateSessionCost(id, uid, qty);
    return res.json({
      ok: result.ok,
      message: result.message,
      missing: result.missing,
      cost: result.cost,
      data: toPublicSession(result.session),
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, message: err?.message || "Failed" });
  }
}

export async function chatSession(req: Request, res: Response) {
  try {
    const uid = userIdOf(req);
    const id = Number(req.params.id);
    const message = String(req.body.message || "").trim();
    if (!message) return res.status(400).json({ ok: false, message: "Message required" });
    const result = await handleEstimationChat(id, uid, message);
    return res.json({
      ok: true,
      reply: result.reply,
      data: toPublicSession(result.session),
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, message: err?.message || "Chat failed" });
  }
}
