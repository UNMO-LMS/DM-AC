import { Request, Response } from "express";
import { writeSecurityAudit } from "../services/securityAuditService";
import {
  publicGetVendorNda,
  publicGetVendorNdaAttachment,
  publicSaveVendorNdaDraft,
  publicSubmitVendorNda,
  publicUploadVendorNdaAttachment,
} from "../services/vendorNda.service";

function guessContentType(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  if (ext === "pdf") return "application/pdf";
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  if (ext === "txt") return "text/plain; charset=utf-8";
  if (ext === "doc") return "application/msword";
  if (ext === "docx") return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  return "application/octet-stream";
}

function clientIp(req: Request): string | null {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || null;
}

export const publicGetVendorNdaHandler = async (req: Request, res: Response) => {
  const token = String(req.params.token || "");
  const ip = clientIp(req);
  try {
    const result = await publicGetVendorNda(token, ip);
    if ("code" in result) {
      if (result.code === "INVALID") {
        await writeSecurityAudit({
          action: "vendor_nda_public_invalid_token",
          message: "Invalid vendor NDA public token",
          req,
          meta: { code: result.code },
        });
      }
      return res.status(result.status).json({ ok: false, code: result.code, message: result.message });
    }
    res.json({
      ok: true,
      vendorName: result.vendorName,
      bodyHtml: result.bodyHtml,
      formSchema: result.formSchema,
      expiresAt: result.expiresAt,
      draftAnswers: result.draftAnswers,
      draftUpdatedAt: result.draftUpdatedAt,
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, message: err.message || "Failed to load form." });
  }
};

export const publicPutVendorNdaDraftHandler = async (req: Request, res: Response) => {
  const token = String(req.params.token || "");
  const ip = clientIp(req);
  try {
    const result = await publicSaveVendorNdaDraft({
      rawToken: token,
      answers: req.body?.answers || {},
      clientIp: ip,
    });
    if ("code" in result) {
      return res.status(result.status).json({ ok: false, code: result.code, message: result.message });
    }
    res.json({ ok: true, draftUpdatedAt: result.draftUpdatedAt });
  } catch (err: any) {
    res.status(500).json({ ok: false, message: err.message || "Failed to save draft." });
  }
};

export const publicPostVendorNdaAttachmentHandler = async (req: Request, res: Response) => {
  const token = String(req.params.token || "");
  const ip = clientIp(req);
  try {
    const file = (req as any).file as Express.Multer.File | undefined;
    if (!file?.buffer?.length) {
      return res.status(400).json({ ok: false, code: "VALIDATION", message: "File is required." });
    }
    const result = await publicUploadVendorNdaAttachment({
      rawToken: token,
      sectionKey: String(req.body?.sectionKey || req.query?.sectionKey || ""),
      file,
      clientIp: ip,
    });
    if ("code" in result) {
      return res.status(result.status).json({ ok: false, code: result.code, message: result.message });
    }
    res.json({ ok: true, file: result.file });
  } catch (err: any) {
    res.status(500).json({ ok: false, message: err.message || "Upload failed." });
  }
};

export const publicGetVendorNdaAttachmentHandler = async (req: Request, res: Response) => {
  const token = String(req.params.token || "");
  const storageKey = String(req.query.key || "").trim();
  if (!storageKey) {
    return res.status(400).json({ ok: false, message: "key is required." });
  }
  try {
    const result = await publicGetVendorNdaAttachment({ rawToken: token, storageKey });
    if ("code" in result) {
      return res.status(result.status).json({ ok: false, code: result.code, message: result.message });
    }
    res.setHeader("Content-Type", guessContentType(result.originalName));
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${result.originalName.replace(/"/g, "")}"`
    );
    res.setHeader("Cache-Control", "private, no-store");
    const fs = await import("fs");
    fs.createReadStream(result.absPath).pipe(res);
  } catch (err: any) {
    res.status(500).json({ ok: false, message: err.message || "Failed to load attachment." });
  }
};

export const publicPostVendorNdaHandler = async (req: Request, res: Response) => {
  const token = String(req.params.token || "");
  const ip = clientIp(req);
  try {
    const result = await publicSubmitVendorNda({
      rawToken: token,
      answers: req.body?.answers || {},
      signatureDataUrl: String(req.body?.signatureDataUrl || ""),
      clientIp: ip,
    });
    if ("code" in result) {
      if (result.code === "INVALID" || result.code === "VALIDATION") {
        await writeSecurityAudit({
          action: "vendor_nda_public_submit_rejected",
          message: "Vendor Supplier Assessment public submit rejected",
          req,
          meta: { code: result.code },
        });
      }
      return res.status(result.status).json({ ok: false, code: result.code, message: result.message });
    }
    res.json({
      ok: true,
      message: "Thank you. Your Supplier Assessment Form has been submitted for review.",
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, message: err.message || "Submit failed." });
  }
};
