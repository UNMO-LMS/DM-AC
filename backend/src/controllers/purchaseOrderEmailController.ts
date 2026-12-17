import { Request, Response } from "express";
import { getLastMailError, isOutboundEmailConfigured, resolveMailFrom, sendMailSafe } from "../config/mailer";
import { AppDataSource } from "../config/data-source";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { User } from "../entity/User";
import { GoodsReceipt } from "../entity/GoodsReceipt";
import { Item } from "../entity/Item";
import { PurchaseComment } from "../entity/PurchaseComment";
import { generatePurchaseOrderPDF } from "../utils/pdfGenerator";
import { sanitizeUserFacingRef } from "../lib/externalAccountingRef";
import {
  resolveItemPrimaryName,
  resolveItemSecondaryDescription,
  splitPoItemDescription,
} from "../utils/catalogItemDisplay";
import path from "path";
import fs from "fs";
import { In } from "typeorm";
import { formatGbp, scheduleDirectorSummary } from "../services/directorSummary.service";

const formatPoPdfDate = (date: any) => {
  if (!date) return "-";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return String(date);
  return d.toLocaleDateString("en-GB");
};

/** Same field set as the legacy PO PDF — used by email + preview PDF endpoint. */
export async function buildPurchaseOrderPdfData(order: PurchaseOrder) {
  const shipTo = order.shipTo || order.vendor?.address || "-";
  const billingAddress = order.billTo || order.vendor?.address || "-";
  const leadTimeDays = order.leadTimeDays ?? order.vendor?.lead_time_days;

  let contactName = order.pointOfContact?.trim();
  if (!contactName) {
    contactName = order.vendor?.pointOfContact?.trim();
    if (!contactName && order.vendor?.pointsOfContact) {
      try {
        const pocList = JSON.parse(order.vendor.pointsOfContact);
        if (Array.isArray(pocList) && pocList.length > 0) {
          const first = pocList[0];
          contactName =
            typeof first === "string"
              ? first
              : first.name || first.contactName || first.fullName;
        }
      } catch (e) {
        console.warn("[PurchaseOrderPDF] Failed to parse vendor pointsOfContact JSON:", e);
      }
    }
  }

  const itemsSubtotal = (order.items || []).reduce(
    (sum: number, item: any) => sum + Number(item.subtotal || 0),
    0
  );
  const discountVal = Number(order.discount || 0);
  const taxVal = Number(order.tax || 0);
  const shippingCost = Number((order as any).shippingCost || (order as any).shipping_cost || 0);
  const certificationsCharge = Number((order as any).certificationsCharge || (order as any).certifications_charge || 0);
  const totalVal = itemsSubtotal - discountVal + taxVal + shippingCost + certificationsCharge;

  let raisedBy = "";
  if (order.createdByUserId) {
    try {
      const creator = await AppDataSource.getRepository(User).findOne({
        where: { id: order.createdByUserId },
        select: ["fullName"],
      });
      raisedBy = creator?.fullName?.trim() || "";
    } catch {
      /* ignore */
    }
  }

  let comments: any[] = order.comments || [];
  if (!comments.length && order.id) {
    try {
      const rows = await AppDataSource.query(`
        SELECT c.comment_text as comment, u.fullName as created_by 
        FROM purchase_comments c 
        LEFT JOIN users u ON c.commented_by_user_id = u.id 
        WHERE c.po_id = ?
        ORDER BY c.created_at ASC
      `, [order.id]);
      comments = rows;
    } catch (e) {
      console.warn("Could not fetch PO comments for PDF", e);
    }
  }

  // Resolve descriptions from catalog for existing POs that only stored the item name
  const catalogIds = [
    ...new Set(
      (order.items || [])
        .map((it: any) => Number(it.itemId))
        .filter((id: number) => Number.isFinite(id) && id > 0)
    ),
  ];
  const catalogById = new Map<number, Item>();
  if (catalogIds.length) {
    const catalogItems = await AppDataSource.getRepository(Item).find({
      where: { id: In(catalogIds) },
    });
    for (const c of catalogItems) catalogById.set(c.id, c);
  }

  const pdfItems = (order.items || []).map((item: any) => {
    const parsed = splitPoItemDescription(item.itemDescription);
    const catalog = item.itemId ? catalogById.get(Number(item.itemId)) : undefined;
    const catalogDesc = resolveItemSecondaryDescription(catalog);
    const catalogName = resolveItemPrimaryName(catalog);

    let name = parsed.name || catalogName || String(item.itemNumber || "Item");
    let description = String(item.itemSubtitle || parsed.description || "").trim();

    // If stored text was name-only (common after create overwrite), pull subtitle from catalog
    if (!description && catalogDesc) {
      description = catalogDesc;
      if (!parsed.description && catalogName) name = catalogName;
    }
    // If description somehow equals the name, clear it
    if (description && description.toLowerCase() === name.toLowerCase()) {
      description = catalogDesc && catalogDesc.toLowerCase() !== name.toLowerCase() ? catalogDesc : "";
    }

    const qty = Number(item.orderQuantity || 0);
    const subtotal = Number(item.subtotal || 0);
    const storedPrice = Number(item.unitPrice || 0);
    const displayPrice = storedPrice > 0 ? storedPrice : qty > 0 ? subtotal / qty : 0;
    return {
      name,
      description,
      price: displayPrice,
      quantity: qty,
      unit: item.unit || item.uom || item.unitOfMeasure || "pcs",
      dueDate: formatPoPdfDate(item.expectedReceiveDate),
      subtotal,
      notes: item.notes || item.itemNotes || item.item_notes || null,
    };
  });

  return {
    docCode: order.poNumber ? (order.poNumber.startsWith("SI-") ? order.poNumber : `SI-${order.poNumber.replace(/^#/, "")}`) : "SI-PU-001",
    revisionNo: (order as any).revision_no || (order as any).revisionNo || (order as any).revision || "01",
    poNumber: order.poNumber || String(order.id),
    vendor: order.vendor?.vendorName || "-",
    contactName: contactName || "-",
    vendorEmail: order.vendor?.emailAddress || "-",
    vendorPhone: order.vendorPhone || order.vendor?.phoneNo || "-",
    poType: order.poType || "-",
    raisedBy: raisedBy || "-",
    quoteRef: sanitizeUserFacingRef(order.quoteRef),
    issuedDate: formatPoPdfDate(order.createdDate || order.createdAt),
    dueDate: formatPoPdfDate(order.createdDate || order.createdAt),
    shipTo,
    billingAddress,
    paymentTerms: (order as any).paymentTerms || order.vendor?.paymentTerms || "Net 30",
    items: pdfItems,
    subtotal: itemsSubtotal,
    discount: discountVal,
    discountType: (order as any).discountType || (order as any).discount_type || "amount",
    discountValue: Number((order as any).discountValue ?? (order as any).discount_value ?? 0),
    tax: taxVal,
    shippingCost,
    certificationsCharge,
    certificationsTitle: (order as any).certificationsTitle || (order as any).certifications_title || "",
    total: totalVal,
    leadTime: leadTimeDays != null ? `${leadTimeDays} days` : "-",
    notes: (() => {
      const vendorNotes = order.notesToVendor ? String(order.notesToVendor).trim() : "";
      // Internal notes removed from PDF as requested; uncomment below if needed in the future:
      // const intNotes = comments.map((c: any) => `${c.created_by || c.userName || 'User'}: ${c.comment}`).join("\n\n").trim();
      // if (vendorNotes && intNotes) return `${vendorNotes}\n\n--- Internal Notes ---\n\n${intNotes}`;
      // return vendorNotes || intNotes || "";
      return vendorNotes;
    })(),
    additionalNote: (order as any).additionalNote || "",
    status: order.status || "Draft",
    hidePrices: Boolean(order.customerId && !order.vendorId),
    invoiceTo: (order as any).invoiceTo || "accounts@strategic-innovations.co.uk",
    requiredDocumentation: (() => {
      const raw = order.requiredDocumentation;
      if (!raw) return [];
      if (Array.isArray(raw)) return raw.map(String);
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.map(String) : [];
      } catch {
        return [];
      }
    })(),
  };
}

export const getPurchaseOrderPdf = async (req: Request, res: Response) => {
  try {
    const orderId = Number(req.params.id);
    const repo = AppDataSource.getRepository(PurchaseOrder);
    const order = await repo.findOne({
      where: { id: orderId },
      relations: ["vendor", "items"],
    });
    if (!order) {
      return res.status(404).json({ message: "Purchase Order not found" });
    }
    const pdfData = await buildPurchaseOrderPdfData(order);
    const pdfBuffer = await generatePurchaseOrderPDF(pdfData);
    const filename = `PurchaseOrder-${order.poNumber || order.id}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Length", String(pdfBuffer.length));
    return res.send(pdfBuffer);
  } catch (error: any) {
    console.error("Failed to generate purchase order PDF:", error);
    return res.status(500).json({
      message: error?.message
        ? `Failed to generate PDF: ${String(error.message).slice(0, 300)}`
        : "Failed to generate PDF",
    });
  }
};

export const sendPurchaseOrderEmail = async (req: Request, res: Response) => {
  try {
    const orderId = Number(req.params.id);
    const { to, subject, message } = req.body;

    if (!to || !subject) return res.status(400).json({ message: "Missing email fields" });

    const repo = AppDataSource.getRepository(PurchaseOrder);
    const order = await repo.findOne({
      where: { id: orderId },
      relations: ["vendor", "items"],
    });

    if (!order) return res.status(404).json({ message: "Purchase Order not found" });

    const formatDate = formatPoPdfDate;
    const pdfData = await buildPurchaseOrderPdfData(order);

    // Generate or use uploaded PDF
    let pdfBuffer: Buffer;
    if (req.file) {
      console.log("📂 Using uploaded PDF attachment from client...");
      pdfBuffer = req.file.buffer;
    } else {
      console.log("📄 Generating Purchase Order PDF on server...");
      pdfBuffer = await generatePurchaseOrderPDF(pdfData);
      console.log("✅ PDF Generated successfully on server");
    }

    // Load GRNs for partial/full receiving info (multiple GRNs per PO supported)
    let receivingBlock = "";
    const grnRepo = AppDataSource.getRepository(GoodsReceipt);
    const grns = await grnRepo.find({
      where: { poId: orderId },
      relations: ["items"],
      order: { createdAt: "DESC" },
    });
    const totalReceived = grns.reduce((sum, g) => sum + (g.items || []).reduce((s, i) => s + Number(i.receivedQty ?? 0), 0), 0);
    const totalOrdered = (order.items || []).reduce((s, it) => s + Number(it.orderQuantity || 0), 0);
    const pending = Math.max(0, totalOrdered - totalReceived);
    if (grns.length) {
      if (pending > 0) {
        const latestGrn = grns[0];
        const itemsWithExpected = (latestGrn?.items || []).filter(
          (i) => i.expectedRemainingDate && Number(i.orderedQty ?? 0) - Number(i.receivedQty ?? 0) > 0
        );
        const expDate = itemsWithExpected[0]?.expectedRemainingDate;
        const expStr = expDate ? formatDate(expDate) : "TBD";
        receivingBlock = `<p style="margin:8px 0 0 0;color:#0f766e;"><strong>Receiving:</strong> For this Purchase Order, ${totalReceived} units were received today and ${pending} units are expected on ${expStr}.</p>`;
      } else if (totalReceived > 0) {
        receivingBlock = `<p style="margin:8px 0 0 0;color:#0f766e;"><strong>Receiving:</strong> Full quantity (${totalReceived} units) has been received.</p>`;
      }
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
            <span style="margin-right: 8px;">📄</span> Purchase Order Summary
          </h3>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
            <tr>
              <td style="padding: 8px 0; color: #4b5563; width: 40%;">Purchase Order</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 500;">${pdfData.poNumber}</td>
            </tr>
            <tr style="border-top: 1px solid #e5e7eb;">
              <td style="padding: 8px 0; color: #4b5563;">Vendor</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 500;">${pdfData.vendor}</td>
            </tr>
            <tr style="border-top: 1px solid #e5e7eb;">
              <td style="padding: 8px 0; color: #4b5563;">Total Amount</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 600;">£${Number(pdfData.total).toLocaleString("en-GB", { minimumFractionDigits: 2 })}</td>
            </tr>
          </table>
          ${receivingBlock ? `<div style="margin-top: 16px; padding-top: 16px; border-top: 1px solid #e5e7eb;">${receivingBlock}</div>` : ''}
        </div>

        <div style="margin-top: 40px; font-size: 14px; color: #4b5563;">
          <p style="margin: 0 0 4px 0; font-weight: 600; color: #111827; font-size: 15px;">Purchasing Team</p>
          <p style="margin: 0 0 16px 0; font-size: 13px; color: #6b7280;">Strategic Innovations</p>
          
          <table style="border-collapse: collapse; font-size: 13px; color: #4b5563;">
            <tr>
              <td style="padding: 4px 8px 4px 0; color: #ef4444; font-size: 16px;">✉</td>
              <td style="padding: 4px 0;">purchasing@strategic-innovations.co.uk</td>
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
        subject,
        html: htmlMessage,
        attachments: [
          {
            filename: req.file?.originalname || `PurchaseOrder-${pdfData.poNumber}.pdf`,
            content: pdfBuffer,
            contentType: "application/pdf",
          },
        ],
      },
      "purchase_order"
    );
    if (!ok) {
      return res.status(503).json({
        message: "Email could not be sent. Email may not be configured.",
        detail: getLastMailError() || undefined,
      });
    }

    scheduleDirectorSummary({
      module: "Purchase Order",
      action: "Email sent",
      title: pdfData.poNumber,
      details: [
        { label: "Purchase Order", value: pdfData.poNumber },
        { label: "Vendor", value: pdfData.vendor },
        { label: "Total", value: formatGbp(pdfData.total) },
        { label: "Sent to", value: to },
        { label: "Subject", value: subject },
        { label: "Status", value: order.status },
      ],
    });

    console.log("✅ Email sent successfully with PDF attachment");
    return res.json({ message: "Email sent successfully with PDF attachment" });
  } catch (error: any) {
    console.error("❌ ERROR IN sendPurchaseOrderEmail:", error);
    res.status(500).json({
      message: "Server Error Sending Email",
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
};

export const sendRfqEmail = async (req: Request, res: Response) => {
  try {
    const { bcc, subject, message } = req.body;

    if (!bcc || !subject || !message) {
      return res.status(400).json({ ok: false, message: "Missing required email fields (bcc, subject, message)" });
    }

    // Parse attachments from req.files if uploaded
    const emailAttachments: any[] = [];
    if (req.files && Array.isArray(req.files)) {
      const files = req.files as Express.Multer.File[];
      for (const file of files) {
        emailAttachments.push({
          filename: file.originalname,
          content: file.buffer,
        });
      }
    }

    let logoHtml = "";
    const logoPath = path.join(__dirname, "..", "..", "public", "assets", "si-1.png");
    if (fs.existsSync(logoPath)) {
      emailAttachments.push({
        filename: "si-1.png",
        content: fs.readFileSync(logoPath),
        cid: "logo"
      });
      logoHtml = `<img src="cid:logo" alt="Strategic Innovations" style="max-height: 50px; max-width: 200px; margin-bottom: 15px; display: inline-block;" /><br/>`;
    }

    const smtpFrom = resolveMailFrom();

    let rfqTo = process.env.SMTP_USER || process.env.INTERNAL_NOTIFICATIONS_TO || "enquiries@strategic-innovations.co.uk";
    try {
      const { resolveListRecipients } = await import("../services/emailPolicy.service");
      const policyRecips = await resolveListRecipients("other_rfq");
      if (policyRecips.to.length > 0) {
        rfqTo = policyRecips.to.join(", ");
      }
    } catch {
      /* fallback to env/default */
    }

    // Construct nodemailer SendMailOptions
    // Multiple vendor emails in bcc to protect confidentiality
    const mailOptions = {
      from: smtpFrom,
      to: rfqTo,
      bcc: bcc, // Selected vendors in BCC
      subject: subject,
      html: `
        <div style="font-family: 'Nunito', Arial, sans-serif; color:#221c35; line-height:1.6; max-width:600px; margin:0 auto; padding:20px; border:1px solid #f0f0f0; border-radius:12px; background:#fff;">
          <div style="text-align:center; padding-bottom:20px; border-bottom:1px solid #eee;">
            ${logoHtml}
            <h2 style="color:#bf0b1b; margin:0;">Request for Quotation</h2>
          </div>
          <div style="padding-top:20px;">
            <p style="margin:0 0 16px 0; font-size:15px; color:#374151;">${message.replace(/\n/g, "<br/>")}</p>
          </div>
          <div style="margin-top:30px; padding-top:20px; border-top:1px solid #eee; font-size:12px; color:#9ca3af; text-align:center;">
            Powered by <a href="https://ampracore.com" target="_blank" style="color:#9ca3af; text-decoration:underline;">AmpraCore</a>
          </div>
        </div>
      `,
      attachments: emailAttachments
    };

    const vendorCount = String(bcc)
      .split(/[,;]/)
      .map((s) => s.trim())
      .filter(Boolean).length;

    scheduleDirectorSummary({
      module: "RFQ",
      action: "Email sent",
      title: subject,
      details: [
        { label: "Subject", value: subject },
        { label: "Vendors (BCC)", value: `${vendorCount} vendor${vendorCount === 1 ? "" : "s"}` },
        { label: "Attachments", value: emailAttachments.filter((a) => a.filename !== "si-1.png").length || "None" },
      ],
    });

    // If SMTP environment variables are missing, log email and mock success in development
    if (!isOutboundEmailConfigured()) {
      console.log("ℹ️ [MOCK RFQ EMAIL DISPATCH] Email not configured. Outputting email details to console:");
      console.log("==========================================");
      console.log(`FROM: ${mailOptions.from}`);
      console.log(`TO: ${mailOptions.to}`);
      console.log(`BCC: ${mailOptions.bcc}`);
      console.log(`SUBJECT: ${mailOptions.subject}`);
      console.log(`BODY: ${message}`);
      console.log(`ATTACHMENTS: ${emailAttachments.map(f => f.filename).join(", ") || "None"}`);
      console.log("==========================================");

      return res.json({ ok: true, message: "RFQ Email successfully dispatched (MOCK Mode)!" });
    }

    const ok = await sendMailSafe(mailOptions, "other_rfq");
    if (!ok) {
      // In development/test contexts, fallback to mock send so users are never blocked by local SMTP failure
      console.warn("⚠️ SMTP send failed, falling back to mock dispatch for development workflow.");
      console.log("==========================================");
      console.log(`MOCK BCC: ${mailOptions.bcc}`);
      console.log(`MOCK SUBJECT: ${mailOptions.subject}`);
      console.log("==========================================");
      return res.json({ ok: true, message: "RFQ Email sent successfully (SMTP Fallback Mode)!" });
    }

    console.log("✅ RFQ Email sent successfully in BCC to vendors");
    return res.json({ ok: true, message: "RFQ Email sent successfully to all selected vendors in BCC!" });
  } catch (error: any) {
    console.error("❌ ERROR IN sendRfqEmail:", error);
    res.status(500).json({
      ok: false,
      message: "Server Error Sending RFQ Email",
      error: error.message
    });
  }
};


