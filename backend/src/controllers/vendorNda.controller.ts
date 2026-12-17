import { Request, Response } from "express";
import fs from "fs";
import { AppDataSource } from "../config/data-source";
import { Vendor } from "../entity/Vendor";
import { VendorNdaSubmission } from "../entity/VendorNdaSubmission";
import {
  getVendorNdaHistory,
  getPendingSubmissionForVendor,
  getVendorNdaAttachmentForAdmin,
  renderSubmissionPdfForAdmin,
  sendVendorNdaRequest,
  acceptVendorNdaSubmission,
  rejectVendorNdaSubmission,
  vendorNdaFeatureEnabled,
} from "../services/vendorNda.service";

async function resolveSentToEmail(vendorId: number, bodyEmail: string): Promise<string> {
  const trimmed = bodyEmail.trim();
  if (trimmed) return trimmed;
  const vendor = await AppDataSource.getRepository(Vendor).findOne({ where: { id: vendorId } });
  return String(vendor?.emailAddress || "").trim();
}

export const getVendorNdaConfig = (_req: Request, res: Response) => {
  res.json({ ok: true, enabled: vendorNdaFeatureEnabled() });
};

export const postSendVendorNda = async (req: Request, res: Response) => {
  try {
    if (!vendorNdaFeatureEnabled()) {
      return res.status(404).json({ ok: false, message: "Vendor NDA is not enabled." });
    }
    const vendorId = Number(req.params.id);
    const { sent_to_email, sentToEmail, personal_message, personalMessage } = req.body || {};
    const email = await resolveSentToEmail(
      vendorId,
      String(sent_to_email || sentToEmail || "")
    );
    const result = await sendVendorNdaRequest({
      vendorId,
      sentToEmail: email,
      personalMessage: personal_message ?? personalMessage,
      sentByUserId: (req as any).userId ?? null,
      isResend: false,
    });
    res.json({ ok: true, ...result });
  } catch (err: any) {
    res.status(400).json({ ok: false, message: err.message || "Failed to send NDA." });
  }
};

export const postResendVendorNda = async (req: Request, res: Response) => {
  try {
    if (!vendorNdaFeatureEnabled()) {
      return res.status(404).json({ ok: false, message: "Vendor NDA is not enabled." });
    }
    const vendorId = Number(req.params.id);
    const { sent_to_email, sentToEmail, personal_message, personalMessage } = req.body || {};
    const email = await resolveSentToEmail(
      vendorId,
      String(sent_to_email || sentToEmail || "")
    );
    const result = await sendVendorNdaRequest({
      vendorId,
      sentToEmail: email,
      personalMessage: personal_message ?? personalMessage,
      sentByUserId: (req as any).userId ?? null,
      isResend: true,
    });
    res.json({ ok: true, ...result });
  } catch (err: any) {
    res.status(400).json({ ok: false, message: err.message || "Failed to resend NDA." });
  }
};

export const getVendorNdaHistoryHandler = async (req: Request, res: Response) => {
  try {
    if (!vendorNdaFeatureEnabled()) {
      return res.status(404).json({ ok: false, message: "Vendor NDA is not enabled." });
    }
    const vendorId = Number(req.params.id);
    const history = await getVendorNdaHistory(vendorId);
    const pending = await getPendingSubmissionForVendor(vendorId);
    res.json({ ok: true, history, pendingSubmission: pending });
  } catch (err: any) {
    res.status(500).json({ ok: false, message: err.message || "Failed to load NDA history." });
  }
};

export const postAcceptVendorNdaSubmission = async (req: Request, res: Response) => {
  try {
    if (!vendorNdaFeatureEnabled()) {
      return res.status(404).json({ ok: false, message: "Vendor NDA is not enabled." });
    }
    await acceptVendorNdaSubmission({
      vendorId: Number(req.params.id),
      submissionId: String(req.params.submissionId),
      decidedByUserId: Number((req as any).userId),
      internalAssessment: req.body?.internalAssessment,
    });
    res.json({ ok: true });
  } catch (err: any) {
    if (err.code === "ALREADY_DECIDED") {
      return res.status(409).json({ ok: false, code: "ALREADY_DECIDED", message: err.message });
    }
    res.status(400).json({ ok: false, message: err.message || "Accept failed." });
  }
};

export const postRejectVendorNdaSubmission = async (req: Request, res: Response) => {
  try {
    if (!vendorNdaFeatureEnabled()) {
      return res.status(404).json({ ok: false, message: "Vendor NDA is not enabled." });
    }
    const reason = String(req.body?.reason || "").trim();
    await rejectVendorNdaSubmission({
      vendorId: Number(req.params.id),
      submissionId: String(req.params.submissionId),
      reason,
      decidedByUserId: Number((req as any).userId),
    });
    res.json({ ok: true });
  } catch (err: any) {
    if (err.code === "ALREADY_DECIDED") {
      return res.status(409).json({ ok: false, code: "ALREADY_DECIDED", message: err.message });
    }
    res.status(400).json({ ok: false, message: err.message || "Reject failed." });
  }
};

export const getVendorNdaSubmissionSignature = async (req: Request, res: Response) => {
  try {
    if (!vendorNdaFeatureEnabled()) {
      return res.status(404).json({ ok: false, message: "Vendor NDA is not enabled." });
    }
    const vendorId = Number(req.params.id);
    const submissionId = String(req.params.submissionId);
    const submission = await AppDataSource.getRepository(VendorNdaSubmission).findOne({
      where: { id: submissionId, vendorId },
    });
    const filePath = submission?.signatureStorageKey;
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ ok: false, message: "Signature not found." });
    }
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "private, no-store");
    fs.createReadStream(filePath).pipe(res);
  } catch (err: any) {
    res.status(500).json({ ok: false, message: err.message || "Failed to load signature." });
  }
};

export const getVendorNdaSubmissionPdf = async (req: Request, res: Response) => {
  try {
    if (!vendorNdaFeatureEnabled()) {
      return res.status(404).json({ ok: false, message: "Vendor NDA is not enabled." });
    }
    const vendorId = Number(req.params.id);
    const submissionId = String(req.params.submissionId);
    const rawDoc = String(req.query.doc || "combined").toLowerCase();
    const docType = rawDoc === "nda" ? "nda" : rawDoc === "assessment" ? "assessment" : "combined";

    const buf = await renderSubmissionPdfForAdmin({ vendorId, submissionId, docType });
    const filename =
      docType === "nda"
        ? `vendor-${vendorId}-nda.pdf`
        : docType === "assessment"
          ? `vendor-${vendorId}-supplier-assessment.pdf`
          : `vendor-${vendorId}-supplier-assessment-and-nda.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.send(buf);
  } catch (err: any) {
    res.status(400).json({ ok: false, message: err.message || "Failed to generate PDF." });
  }
};

export const getVendorNdaSignedPdf = async (req: Request, res: Response) => {
  try {
    if (!vendorNdaFeatureEnabled()) {
      return res.status(404).json({ ok: false, message: "Vendor NDA is not enabled." });
    }
    const vendorId = Number(req.params.id);
    const { AppDataSource } = await import("../config/data-source");
    const { Vendor } = await import("../entity/Vendor");
    const vendor = await AppDataSource.getRepository(Vendor).findOne({ where: { id: vendorId } });
    if (!vendor?.ndaSignedPdfPath || !fs.existsSync(vendor.ndaSignedPdfPath)) {
      return res.status(404).json({ ok: false, message: "Signed PDF not found." });
    }
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `inline; filename="vendor-${vendorId}-supplier-assessment-signed.pdf"`
    );
    fs.createReadStream(vendor.ndaSignedPdfPath).pipe(res);
  } catch (err: any) {
    res.status(500).json({ ok: false, message: err.message || "Failed to load PDF." });
  }
};

export const getVendorNdaAttachmentHandler = async (req: Request, res: Response) => {
  try {
    if (!vendorNdaFeatureEnabled()) {
      return res.status(404).json({ ok: false, message: "Not enabled." });
    }
    const vendorId = Number(req.params.id);
    const storageKey = String(req.query.key || "").trim();
    if (!storageKey) {
      return res.status(400).json({ ok: false, message: "key is required." });
    }
    const file = await getVendorNdaAttachmentForAdmin({ vendorId, storageKey });
    if (!file) {
      return res.status(404).json({ ok: false, message: "Attachment not found." });
    }
    const ext = file.originalName.split(".").pop()?.toLowerCase() || "";
    const mime =
      ext === "pdf"
        ? "application/pdf"
        : ext === "png"
          ? "image/png"
          : ext === "jpg" || ext === "jpeg"
            ? "image/jpeg"
            : ext === "webp"
              ? "image/webp"
              : ext === "gif"
                ? "image/gif"
                : ext === "txt"
                  ? "text/plain; charset=utf-8"
                  : "application/octet-stream";
    res.setHeader("Content-Type", mime);
    res.setHeader("Content-Disposition", `inline; filename="${file.originalName.replace(/"/g, "")}"`);
    res.setHeader("Cache-Control", "private, no-store");
    fs.createReadStream(file.absPath).pipe(res);
  } catch (err: any) {
    res.status(500).json({ ok: false, message: err.message || "Failed to load attachment." });
  }
};