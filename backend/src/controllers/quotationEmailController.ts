import { Request, Response } from "express";
import { getLastMailError, isOutboundEmailConfigured, resolveMailFrom, sendMailSafe } from "../config/mailer";
import { updateEntityStatus } from "../services/workflow/completionStrategies";
import { checkEdit, lockMessage, reportEdits, syncRecordTasks } from "../services/workflow/workflowTaskEngine";
import { evaluateStatusTransitions } from "../services/workflow/statusTransitionService";
import { AppDataSource } from "../config/data-source";
import { Quotation } from "../entity/Quotation";
import { generateQuotationPDF } from "../utils/pdfGenerator";
import { buildQuotationPdfData } from "./quotationController";
import fs from "fs";
import path from "path";
import { resolveUploadOnDisk } from "../utils/uploadsPath";
import { formatGbp, scheduleDirectorSummary } from "../services/directorSummary.service";

const escapeHtml = (s: string) =>
  (s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Converts lightweight markers into safe HTML.
 * Supported: **bold**, *italic*, __underline__ */
const formatEmailMessageHtml = (text: string) => {
  const escaped = escapeHtml(text || "");
  const withBreaks = escaped
    .split(/\r?\n/)
    .map((line) => line.trim())
    .map((line) => line || "&nbsp;")
    .join("<br/>");

  // Note: these are intentionally simple + non-greedy.
  return withBreaks
    .replace(/\*\*([\s\S]+?)\*\*/g, "<strong>$1</strong>")
    .replace(/__([\s\S]+?)__/g, "<u>$1</u>")
    .replace(/\*([\s\S]+?)\*/g, "<em>$1</em>");
};

const parseJsonArray = (value: any): string[] => {
  if (Array.isArray(value)) return value.map(String).map((s) => s.trim()).filter(Boolean);
  if (typeof value !== "string") return [];
  const raw = value.trim();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map(String).map((s) => s.trim()).filter(Boolean);
  } catch {
    // ignore
  }
  return [];
};

export const sendQuotationEmail = async (req: Request, res: Response) => {
  try {
    const quotationId = Number(req.params.id);
    const { to, subject, message, cc, bcc, includePdf, attachmentPaths } = req.body as {
      to?: string;
      subject?: string;
      message?: string;
      cc?: string;
      bcc?: string;
      includePdf?: string | boolean;
      attachmentPaths?: string | string[];
    };

    if (!quotationId || Number.isNaN(quotationId)) {
      return res.status(400).json({ message: "Invalid quotation id" });
    }
    if (!to || !subject || !message) {
      return res.status(400).json({ message: "Missing email fields" });
    }

    const quotationRepo = AppDataSource.getRepository(Quotation);
    const quotation = await quotationRepo.findOne({
      where: { id: quotationId },
      relations: ["customer", "items", "items.item", "rfq"],
    });

    if (!quotation) {
      return res.status(404).json({ message: "Quotation not found" });
    }

    const userId = ((req as any).userId as number | undefined) ?? null;
    const findings = await checkEdit({
      entityType: "quotation",
      entityId: quotationId,
      changedKeys: [],
      touchedSections: ["quotation_send"],
      userId,
    });
    const locked = lockMessage("quotation", findings);
    if (locked) return res.status(403).json({ code: "TAG_LOCKED", message: locked });

    const attachments: any[] = [];
    const pdfFilename = `Quotation-${quotation.quotation_number || quotationId}.pdf`;

    const wantsPdf = includePdf === undefined ? true : String(includePdf).toLowerCase() !== "false";
    if (wantsPdf) {
      try {
        const pdfData = await buildQuotationPdfData(quotation);
        const pdfBuffer = await generateQuotationPDF(pdfData);
        attachments.push({ filename: pdfFilename, content: pdfBuffer, contentType: "application/pdf" });
      } catch (pdfErr) {
        console.error("Quotation PDF generation failed:", pdfErr);
        // If client uploaded a file as fallback, attach it.
        if (req.file) {
          attachments.push({ filename: req.file.originalname, content: req.file.buffer, contentType: req.file.mimetype });
        }
      }
    }

    // Attach selected uploaded files from the quotation (server reads from /uploads).
    const paths = parseJsonArray(attachmentPaths);
    for (const p of paths) {
      const resolved = resolveUploadOnDisk(p);
      if (!resolved) continue;
      const fileBuf = fs.readFileSync(resolved);
      attachments.push({
        filename: path.basename(resolved),
        content: fileBuf,
      });
    }

    const fromEmail = resolveMailFrom();
    if (!isOutboundEmailConfigured()) {
      return res.status(503).json({ message: "Email is not configured. Contact administrator." });
    }
    const htmlMessage = `
    <div style="background-color: #f9fafb; padding: 40px 20px; width: 100%; box-sizing: border-box;">
      <div style="background-color: #ffffff; border-radius: 12px; font-family: 'Inter', 'Nunito', Arial, sans-serif; color:#221c35; line-height:1.6; max-width: 600px; margin: 0 auto; padding: 40px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.02), 0 10px 15px rgba(0, 0, 0, 0.03); border: 1px solid #f3f4f6;">
        <div style="margin-bottom: 24px;">
          ${formatEmailMessageHtml(message)}
        </div>
        
        <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 20px; margin-bottom: 24px;">
          <h3 style="margin-top: 0; margin-bottom: 16px; font-size: 16px; color: #111827; border-bottom: 1px solid #e5e7eb; padding-bottom: 12px;">
            <span style="margin-right: 8px;">📄</span> Quotation Summary
          </h3>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
            <tr>
              <td style="padding: 8px 0; color: #4b5563; width: 40%;">Quotation Reference</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 500;">${quotation.quotation_number || quotationId}</td>
            </tr>
            <tr style="border-top: 1px solid #e5e7eb;">
              <td style="padding: 8px 0; color: #4b5563;">RFQ Number</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 500;">RFQ: ${quotation.rfq?.rfqNumber || quotation.customer_po || "----"}</td>
            </tr>
            <tr style="border-top: 1px solid #e5e7eb;">
              <td style="padding: 8px 0; color: #4b5563;">Customer</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 500;">${quotation.customer_name || quotation.customer?.customerName || "-"}</td>
            </tr>
            <tr style="border-top: 1px solid #e5e7eb;">
              <td style="padding: 8px 0; color: #4b5563;">Total Amount</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 600;">£${Number(quotation.total_amount || 0).toLocaleString("en-GB", { minimumFractionDigits: 2 })}</td>
            </tr>
          </table>
        </div>


        <div style="margin-top: 40px; font-size: 14px; color: #4b5563;">
          <p style="margin: 0 0 4px 0; font-weight: 600; color: #111827; font-size: 15px;">Sales Team</p>
          <p style="margin: 0 0 16px 0; font-size: 13px; color: #6b7280;">Strategic Innovations</p>
          
          <table style="border-collapse: collapse; font-size: 13px; color: #4b5563;">
            <tr>
              <td style="padding: 4px 8px 4px 0; color: #ef4444; font-size: 16px;">✉</td>
              <td style="padding: 4px 0;">enquiries@strategic-innovations.co.uk</td>
            </tr>
            <tr>
              <td style="padding: 4px 8px 4px 0; color: #ef4444; font-size: 16px;">📞</td>
              <td style="padding: 4px 0;">+1234567890</td>
            </tr>
            <tr>
              <td style="padding: 4px 8px 4px 0; color: #ef4444; font-size: 16px;">📍</td>
              <td style="padding: 4px 0;">123 abc road</td>
            </tr>
            <tr>
              <td style="padding: 4px 8px 4px 0; color: #ef4444; font-size: 16px;">🌐</td>
              <td style="padding: 4px 0;"><a href="http://www.strategic.com" style="color: #4b5563; text-decoration: none;">www.strategic.com</a></td>
            </tr>
          </table>
          
          <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #e5e7eb; display: flex; justify-content: space-between; align-items: center; font-size: 12px;">
            <div>
              <span style="font-weight: 500; color: #111827;">Strategic Innovation</span>
              <span style="margin: 0 8px; color: #d1d5db;">|</span>
              <span>Smarter Solution Greater Impact</span>
            </div>
          </div>
        </div>
      </div>
    </div>
    `;

    const ok = await sendMailSafe(
      {
        from: fromEmail,
        to,
        cc: cc?.trim() || undefined,
        bcc: bcc?.trim() || undefined,
        subject,
        html: htmlMessage,
        attachments,
      },
      "quotation"
    );
    if (!ok) {
      return res.status(503).json({
        message: "Email could not be sent. Email may not be configured.",
        detail: getLastMailError() || undefined,
      });
    }

    scheduleDirectorSummary({
      module: "Quotation",
      action: "Email sent",
      title: quotation.quotation_number || String(quotationId),
      details: [
        { label: "Quotation", value: quotation.quotation_number || quotationId },
        { label: "Customer", value: quotation.customer_name || quotation.customer?.customerName },
        { label: "Total", value: formatGbp(quotation.total_amount) },
        { label: "Sent to", value: to },
        { label: "CC", value: cc?.trim() || undefined },
        { label: "Subject", value: subject },
        { label: "Status", value: "Sent" },
      ],
    });

    await updateEntityStatus("quotation", quotationId, "Sent");
    // The email has gone: a workflow problem must not look like a failed send.
    try {
      if (userId && findings.length) {
        await reportEdits({
          entityType: "quotation",
          entityId: quotationId,
          recordLabel: `Quotation ${quotation.quotation_number || `#${quotationId}`}`,
          userId,
          findings,
          verb: "sent",
        });
      }
      await syncRecordTasks("quotation", quotationId, userId);
    } catch (err) {
      console.warn("[Workflow] after-send sync failed", err);
    }
    try {
      await evaluateStatusTransitions("quotation", quotationId);
    } catch {
      /* ignore */
    }

    return res.json({ message: "Email sent successfully.", status: "Sent" });
  } catch (error) {
    console.error("Quotation email send failed:", error);
    return res.status(500).json({ message: "Failed to send email." });
  }
};

