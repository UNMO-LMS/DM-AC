import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { UserSignatureTemplate } from "../entity/UserSignatureTemplate";
import {
  validateDrawnSignatureDataUri,
  validateTypedSignatureName,
} from "../utils/shipmentSignatureValidation";

export async function listUserSignatureTemplates(req: Request, res: Response) {
  try {
    const userId = Number((req as any).userId);
    if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });
    const rows = await AppDataSource.getRepository(UserSignatureTemplate).find({
      where: { userId },
      order: { createdAt: "DESC" },
    });
    return res.json({
      ok: true,
      templates: rows.map((t) => ({
        id: t.id,
        label: t.label,
        kind: t.kind,
        payload: t.kind === "typed" ? t.payload : undefined,
        hasDrawnPayload: t.kind === "drawn",
        createdAt: t.createdAt,
      })),
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, message: err?.message || "Failed to list templates" });
  }
}

export async function createUserSignatureTemplate(req: Request, res: Response) {
  try {
    const userId = Number((req as any).userId);
    if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });
    const { label, kind, payload } = req.body || {};
    const kindNorm = String(kind || "").trim().toLowerCase();
    if (kindNorm !== "drawn" && kindNorm !== "typed") {
      return res.status(400).json({ ok: false, message: "Invalid signature kind." });
    }
    const labelStr = String(label || "").trim() || "My signature";
    if (labelStr.length > 128) {
      return res.status(400).json({ ok: false, message: "Label is too long." });
    }

    let storedPayload: string;
    if (kindNorm === "drawn") {
      const err = validateDrawnSignatureDataUri(String(payload || ""));
      if (err) return res.status(400).json({ ok: false, message: err });
      storedPayload = String(payload).trim();
    } else {
      const err = validateTypedSignatureName(String(payload || ""));
      if (err) return res.status(400).json({ ok: false, message: err });
      storedPayload = String(payload).trim();
    }

    const repo = AppDataSource.getRepository(UserSignatureTemplate);
    const row = repo.create({
      userId,
      label: labelStr,
      kind: kindNorm as "drawn" | "typed",
      payload: storedPayload,
    });
    await repo.save(row);
    return res.json({ ok: true, template: { id: row.id, label: row.label, kind: row.kind } });
  } catch (err: any) {
    return res.status(500).json({ ok: false, message: err?.message || "Failed to save template" });
  }
}

export async function deleteUserSignatureTemplate(req: Request, res: Response) {
  try {
    const userId = Number((req as any).userId);
    const id = Number(req.params.id);
    if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });
    const repo = AppDataSource.getRepository(UserSignatureTemplate);
    const row = await repo.findOne({ where: { id, userId } });
    if (!row) return res.status(404).json({ ok: false, message: "Template not found" });
    await repo.delete({ id, userId });
    return res.json({ ok: true });
  } catch (err: any) {
    return res.status(500).json({ ok: false, message: err?.message || "Failed to delete template" });
  }
}

export async function getUserSignatureTemplatePayload(req: Request, res: Response) {
  try {
    const userId = Number((req as any).userId);
    const id = Number(req.params.id);
    if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });
    const row = await AppDataSource.getRepository(UserSignatureTemplate).findOne({
      where: { id, userId },
    });
    if (!row) return res.status(404).json({ ok: false, message: "Template not found" });
    return res.json({
      ok: true,
      template: {
        id: row.id,
        label: row.label,
        kind: row.kind,
        payload: row.payload,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, message: err?.message || "Failed to load template" });
  }
}
