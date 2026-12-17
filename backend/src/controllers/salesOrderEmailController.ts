import { Request, Response } from "express";
import { getLastMailError, isOutboundEmailConfigured, resolveMailFrom, sendMailSafe } from "../config/mailer";
import { AppDataSource } from "../config/data-source";
import { SalesOrder } from "../entity/SalesOrder";
import { User } from "../entity/User";
import { Notification } from "../entity/Notification";
import { generateSalesOrderPDF } from "../utils/pdfGenerator";
import { buildSalesOrderPdfData } from "./salesOrderController";
import { EmailTemplateService } from "../services/emailTemplateService";
import fs from "fs";
import path from "path";
import { resolveUploadOnDisk } from "../utils/uploadsPath";
import { formatGbp, scheduleDirectorSummary } from "../services/directorSummary.service";
import { feedbackFormUrl } from "../utils/urlHelper";
import { isEmailTypeEnabled } from "../services/emailPolicy.service";

const parseJsonArray = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.map(String).map((s) => s.trim()).filter(Boolean);
  if (typeof value !== "string") return [];
  const raw = value.trim();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map(String).map((s) => s.trim()).filter(Boolean);
  } catch {
    /* ignore */
  }
  return [];
};

export const sendSalesOrderEmail = async (req: Request, res: Response) => {
  try {
    const orderId = Number(req.params.id);
    const { to, subject, message, cc, bcc, includePdf, attachmentPaths } = req.body as {
      to?: string;
      subject?: string;
      message?: string;
      cc?: string;
      bcc?: string;
      includePdf?: string | boolean;
      attachmentPaths?: string | string[];
    };

    if (!to || !subject) return res.status(400).json({ message: "Missing email fields" });

    const repo = AppDataSource.getRepository(SalesOrder);
    const order = await repo.findOne({
      where: { id: orderId },
      relations: ["customer", "items", "quotation"],
    });

    if (!order) return res.status(404).json({ message: "Sales Order not found" });

    const pdfData = await buildSalesOrderPdfData(order);

    const attachments: { filename: string; content: Buffer; contentType?: string }[] = [];
    const pdfFilename = `SalesOrder-${pdfData.salesOrderNumber}.pdf`;
    const wantsPdf = includePdf === undefined ? true : String(includePdf).toLowerCase() !== "false";

    if (wantsPdf) {
      try {
        const pdfBuffer = req.file?.buffer ?? (await generateSalesOrderPDF(pdfData));
        attachments.push({ filename: pdfFilename, content: pdfBuffer, contentType: "application/pdf" });
      } catch (pdfErr) {
        console.error("Sales Order PDF generation failed:", pdfErr);
        if (req.file?.buffer) {
          attachments.push({
            filename: req.file.originalname || pdfFilename,
            content: req.file.buffer,
            contentType: req.file.mimetype || "application/pdf",
          });
        }
      }
    } else if (req.file?.buffer) {
      attachments.push({
        filename: req.file.originalname || pdfFilename,
        content: req.file.buffer,
        contentType: req.file.mimetype || "application/pdf",
      });
    }

    for (const p of parseJsonArray(attachmentPaths)) {
      const resolved = resolveUploadOnDisk(p);
      if (!resolved) continue;
      attachments.push({
        filename: path.basename(resolved),
        content: fs.readFileSync(resolved),
      });
    }

    // Prepare HTML email message
    const htmlMessage = `
    <div style="background-color: #f9fafb; padding: 40px 20px; width: 100%; box-sizing: border-box;">
      <div style="background-color: #ffffff; border-radius: 12px; font-family: 'Inter', 'Nunito', Arial, sans-serif; color:#221c35; line-height:1.6; max-width: 600px; margin: 0 auto; padding: 40px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.02), 0 10px 15px rgba(0, 0, 0, 0.03); border: 1px solid #f3f4f6;">
        <div style="margin-bottom: 24px;">
          ${(message || "").replace(/\n/g, '<br/>')}
        </div>
        
        <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 20px; margin-bottom: 24px;">
          <h3 style="margin-top: 0; margin-bottom: 16px; font-size: 16px; color: #111827; border-bottom: 1px solid #e5e7eb; padding-bottom: 12px;">
            <span style="margin-right: 8px;">📄</span> Sales Order Summary
          </h3>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
            <tr>
              <td style="padding: 8px 0; color: #4b5563; width: 40%;">Sales Order</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 500;">${pdfData.salesOrderNumber}</td>
            </tr>
            <tr style="border-top: 1px solid #e5e7eb;">
              <td style="padding: 8px 0; color: #4b5563;">Customer</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 500;">${pdfData.customer}</td>
            </tr>
            <tr style="border-top: 1px solid #e5e7eb;">
              <td style="padding: 8px 0; color: #4b5563;">Total Amount</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 600;">£${Number(pdfData.total).toLocaleString("en-GB", { minimumFractionDigits: 2 })}</td>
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

    if (!isOutboundEmailConfigured()) {
      return res.status(503).json({ message: "Email is not configured. Contact administrator." });
    }
    const ok = await sendMailSafe(
      {
        from: resolveMailFrom(),
        to,
        cc: cc || undefined,
        bcc: bcc || undefined,
        subject,
        html: htmlMessage,
        attachments,
      },
      "sales_order"
    );
    if (!ok) {
      return res.status(503).json({
        message: "Email could not be sent. Email may not be configured.",
        detail: getLastMailError() || undefined,
      });
    }

    scheduleDirectorSummary({
      module: "Sales Order",
      action: "Email sent",
      title: pdfData.salesOrderNumber,
      details: [
        { label: "Sales Order", value: pdfData.salesOrderNumber },
        { label: "Customer", value: pdfData.customer },
        { label: "Total", value: formatGbp(pdfData.total) },
        { label: "Sent to", value: to },
        { label: "CC", value: cc || undefined },
        { label: "Subject", value: subject },
        { label: "Status", value: order.status },
      ],
    });

    console.log("✅ Email sent successfully with PDF attachment");
    return res.json({ message: "Email sent successfully with PDF attachment" });
  } catch (error: any) {
    console.error("❌ ERROR IN sendSalesOrderEmail:", error);
    res.status(500).json({ 
      message: "Server Error Sending Email", 
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
};

export const dispatchSalesOrderInProgressEmail = async (orderId: number) => {
  try {
    const repo = AppDataSource.getRepository(SalesOrder);
    const order = await repo.findOne({ where: { id: orderId }, relations: ["customer"] });
    if (!order || !order.customer_email) return;

    const emailData = EmailTemplateService.buildSalesOrderInProgress({
      customerName: order.customer_name || order.customer?.customerName || "Customer",
      salesOrderNumber: order.sales_order_number || String(order.id)
    });

    const ok = await sendMailSafe(
      {
        from: resolveMailFrom(),
        to: order.customer_email,
        subject: `Your Order is In Progress: ${order.sales_order_number || order.id}`,
        html: emailData.html,
        attachments: emailData.attachments,
      },
      "sales_order"
    );

    if (ok) {
      console.log(`✅ In Progress email auto-sent for SO ${order.id}`);
    }
  } catch (error) {
    console.error("❌ Error auto-sending In Progress email:", error);
  }
};

async function notifyDirectorsFeedbackDispatched(
  order: SalesOrder,
  customerName: string,
  salesOrderNumber: string,
  feedbackUrl: string
) {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const notificationRepo = AppDataSource.getRepository(Notification);

    const directors = await userRepo.find({
      where: [
        { role: "director" },
        { role: "admin" },
      ],
    });

    if (!directors.length) return;

    // 1. In-App Notifications
    const payloads = directors.map((d) =>
      notificationRepo.create({
        userId: d.id,
        message: `Customer feedback email automatically sent for Sales Order ${salesOrderNumber} (${customerName}).`,
        type: "system_notice",
        icon: "mail",
        meta: {
          salesOrderId: order.id,
          salesOrderNumber,
          customerName,
          feedbackUrl,
        },
        isRead: 0,
      })
    );
    await notificationRepo.save(payloads);

    // 2. Director Summary Email via SystemNoticeEmail (list-backed after seed)
    const { resolveListRecipients, writeEmailLog } = await import("../services/emailPolicy.service");
    const resolved = await resolveListRecipients("director_summary");
    if (!resolved.to.length) {
      await writeEmailLog({
        typeKey: "director_summary",
        to: [],
        status: "skipped",
        skipReason: "no_recipients",
        subject: `[Director Summary] Feedback Survey Emailed for Order ${salesOrderNumber}`,
      });
    } else {
      const { html, attachments } = EmailTemplateService.buildSystemNotice({
        mainTitle: "DIRECTOR SUMMARY",
        title: "Customer Feedback Email Dispatched",
        greeting: "Hello Director,",
        subtitle: "A customer feedback survey has been automatically emailed following order completion.",
        bodyHtml: "",
        details: [
          { label: "Sales Order", value: salesOrderNumber },
          { label: "Customer Name", value: customerName },
          { label: "Customer Email", value: order.customer_email || "—" },
          { label: "Dispatched Date", value: new Date().toLocaleString("en-GB") },
          { label: "Status", value: "Completed & Feedback Requested", isStatus: true },
        ],
      });

      for (const to of resolved.to) {
        await sendMailSafe(
          {
            from: resolveMailFrom(),
            to,
            subject: `[Director Summary] Feedback Survey Emailed for Order ${salesOrderNumber}`,
            html,
            attachments,
          },
          "director_summary"
        );
      }
    }
  } catch (err) {
    console.error("❌ Failed to notify directors of feedback email dispatch:", err);
  }
}

export const dispatchSalesOrderFeedbackEmail = async (orderId: number, req?: Request) => {
  try {
    const gate = await isEmailTypeEnabled("customer_feedback");
    if (!gate.enabled) {
      console.log(
        `[SalesOrder] Skipping customer feedback email for SO ${orderId} (${gate.reason || "disabled"})`
      );
      return;
    }
    const repo = AppDataSource.getRepository(SalesOrder);
    const order = await repo.findOne({ where: { id: orderId }, relations: ["customer"] });
    if (!order || !order.customer_email) return;

    const feedbackUrl = feedbackFormUrl(order.id, req);
    if (!feedbackUrl) {
      console.error(
        `[SalesOrder] Skipping customer feedback email for SO ${orderId}: this server has no site URL. Set APP_URL to this deployment only.`
      );
      return;
    }
    const customerName = order.customer_name || order.customer?.customerName || "Customer";
    const salesOrderNumber = order.sales_order_number || String(order.id);

    const emailData = EmailTemplateService.buildSalesOrderCompleted({
      customerName,
      salesOrderNumber,
      feedbackUrl
    });

    const ok = await sendMailSafe(
      {
        from: resolveMailFrom(),
        to: order.customer_email,
        subject: `Your Order is Completed: ${salesOrderNumber}`,
        html: emailData.html,
        attachments: emailData.attachments,
      },
      "sales_order"
    );

    if (ok) {
      console.log(`✅ Feedback email auto-sent for SO ${order.id}`);
      await notifyDirectorsFeedbackDispatched(order, customerName, salesOrderNumber, feedbackUrl);
    }
  } catch (error) {
    console.error("❌ Error auto-sending Feedback email:", error);
  }
};
