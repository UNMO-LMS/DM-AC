import { loadEnv } from "../src/config/loadEnv";
import { AppDataSource } from "../src/config/data-source";
import { sendDirectorSummary } from "../src/services/directorSummary.service";
import { NewTaskNotificationService } from "../src/services/newTaskNotificationService";
import { sendSystemNoticeEmail, sendLoginLogoutEmail } from "../src/services/systemEmailService";
import { sendMailSafe, resolveMailFrom } from "../src/config/mailer";
import { generateSalesOrderPDF, generatePurchaseOrderPDF, generateQuotationPDF } from "../src/utils/pdfGenerator";
import { EmailTemplateService } from "../src/services/emailTemplateService";
import { feedbackFormUrl } from "../src/utils/urlHelper";
import { buildFeedbackMailBody, buildFeedbackEmailHtml } from "../src/utils/feedbackSubmission";

loadEnv();

async function run() {
  const targetEmail = (process.argv[2] || "imfahadmughall@gmail.com").trim();
  console.log(`=======================================================`);
  console.log(`🚀 Dispatching System Test Emails to: ${targetEmail}`);
  console.log(`=======================================================\n`);

  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
    console.log("✔ Database connected.\n");
  }

  const results: { index: number; name: string; status: string }[] = [];

  const logResult = (index: number, name: string, ok: boolean) => {
    const status = ok ? "✅ DELIVERED" : "❌ FAILED";
    results.push({ index, name, status });
    console.log(`[${index}] ${name}: ${status}\n`);
  };

  try {
    // 1. Director Summary Executive Notice
    console.log("--> Dispatching Director Summary Notice...");
    try {
      const ok = await sendSystemNoticeEmail({
        to: targetEmail,
        subject: "[Director Summary] Executive Notice - SO-2026-TEST Created",
        mainTitle: "DIRECTOR SUMMARY",
        title: "Sales Order Created",
        greeting: "Dear Director,",
        subtitle: "A Sales Order activity requires executive attention (Created).",
        details: [
          { label: "Sales Order", value: "SO-2026-TEST" },
          { label: "Customer", value: "Acme Industrial Corp" },
          { label: "Total Value", value: "£14,850.00" },
          { label: "Status", value: "Pending Approval", isStatus: true },
        ],
        kind: "director_summary",
      });
      logResult(1, "Director Summary Executive Notice", ok);
    } catch (e: any) {
      console.error("Failed 1:", e.message);
      logResult(1, "Director Summary Executive Notice", false);
    }

    // 2. New Task / Item Creation Notice
    console.log("--> Dispatching New Task Creation Notice...");
    try {
      await NewTaskNotificationService.sendNewTaskNotification({
        taskTitle: "Perform Quality Inspection on Batch #842",
        priority: "high",
        department: "Quality Assurance",
        createdBy: "Production Manager",
        assignedTo: "Fahad Mughal",
        dueDate: "2026-08-25",
        status: "Pending Inspection",
        description: "Perform dimensional check and surface roughness test on 50 machined components.",
        recipientEmail: targetEmail,
      });
      logResult(2, "New Task / Item Creation Notice", true);
    } catch (e: any) {
      console.error("Failed 2:", e.message);
      logResult(2, "New Task / Item Creation Notice", false);
    }

    // 3. Customer Feedback Request Email (Order Completed)
    console.log("--> Dispatching Customer Feedback Request Email...");
    try {
      const completedTpl = EmailTemplateService.buildSalesOrderCompleted({
        customerName: "Fahad Mughal",
        salesOrderNumber: "SO-9001",
        feedbackUrl: feedbackFormUrl(9001) || "http://localhost:4000/feedback/sales-order/9001",
      });
      const ok = await sendMailSafe(
        {
          from: resolveMailFrom(),
          to: targetEmail,
          subject: "Your Order is Completed: SO-9001",
          html: completedTpl.html,
          attachments: completedTpl.attachments,
        },
        "sales_order"
      );
      logResult(3, "Customer Feedback Request Email (Order Completed)", ok);
    } catch (e: any) {
      console.error("Failed 3:", e.message);
      logResult(3, "Customer Feedback Request Email", false);
    }

    // 4. Customer Feedback Received Alert (Staff Notification)
    console.log("--> Dispatching Customer Feedback Received Alert...");
    try {
      const feedbackPayload = {
        orderId: 9001,
        name: "Fahad Mughal",
        email: targetEmail,
        position: "Director",
        company: "Strategic Innovations",
        qualityRating: 5,
        deliveryRating: 5,
        serviceRating: 5,
        communicationRating: 5,
        comments: "Outstanding machining precision and ahead-of-schedule delivery!",
      };
      const textBody = buildFeedbackMailBody(feedbackPayload);
      const htmlBody = buildFeedbackEmailHtml(feedbackPayload);
      const ok = await sendMailSafe(
        {
          from: resolveMailFrom(),
          to: targetEmail,
          subject: "Sales order feedback received (Order SO-9001)",
          text: textBody,
          html: htmlBody,
        },
        "other"
      );
      logResult(4, "Customer Feedback Received Alert (Staff Alert)", ok);
    } catch (e: any) {
      console.error("Failed 4:", e.message);
      logResult(4, "Customer Feedback Received Alert", false);
    }

    // 5. Sales Order In-Progress Alert
    console.log("--> Dispatching Sales Order In-Progress Email...");
    try {
      const inProgressTpl = EmailTemplateService.buildSalesOrderInProgress({
        customerName: "Fahad Mughal",
        salesOrderNumber: "SO-9001",
      });
      const ok = await sendMailSafe(
        {
          from: resolveMailFrom(),
          to: targetEmail,
          subject: "Your Order is In Progress: SO-9001",
          html: inProgressTpl.html,
          attachments: inProgressTpl.attachments,
        },
        "sales_order"
      );
      logResult(5, "Sales Order In-Progress Alert", ok);
    } catch (e: any) {
      console.error("Failed 5:", e.message);
      logResult(5, "Sales Order In-Progress Alert", false);
    }

    // 6. Sales Order PDF Confirmation Dispatch
    console.log("--> Dispatching Sales Order PDF Dispatch...");
    try {
      const sampleSoPdf = await generateSalesOrderPDF({
        salesOrderNumber: "SO-9001",
        customer: "Strategic Innovations Ltd",
        contactName: "Fahad Mughal",
        issuedDate: "2026-08-21",
        dueDate: "2026-09-01",
        paymentTerms: "Net 30",
        billingAddress: "Unit 4, Business Park, London",
        shipTo: "Unit 4, Business Park, London",
        subtotal: 8450,
        total: 8450,
        status: "Confirmed",
        notes: "Thank you for your business.",
        items: [{ name: "Precision Shaft", description: "Stainless 316 Shaft", price: 845, quantity: 10, unit: "pcs", subtotal: 8450 }],
      });
      const ok = await sendMailSafe(
        {
          from: resolveMailFrom(),
          to: targetEmail,
          subject: "Sales Order SO-9001 Confirmation - AmpraCore",
          html: `
            <div style="font-family: Arial, sans-serif; color:#221c35; line-height:1.6;">
              <p style="margin:0 0 12px 0;">Dear Customer,<br/>Thank you for your order. Please find attached your official Sales Order PDF confirmation.</p>
              <hr style="border:none;border-top:1px solid #eee;margin:24px 0;" />
              <p style="margin:0;">
                <strong>Sales Order:</strong> SO-9001<br/>
                <strong>Customer:</strong> Strategic Innovations Ltd<br/>
                <strong>Total:</strong> £8,450.00
              </p>
            </div>
          `,
          attachments: [{ filename: "SalesOrder-SO-9001.pdf", content: sampleSoPdf, contentType: "application/pdf" }],
        },
        "sales_order"
      );
      logResult(6, "Sales Order PDF Confirmation Dispatch", ok);
    } catch (e: any) {
      console.error("Failed 6:", e.message);
      logResult(6, "Sales Order PDF Confirmation Dispatch", false);
    }

    // 7. Purchase Order PDF Dispatch
    console.log("--> Dispatching Purchase Order PDF Dispatch...");
    try {
      const samplePoPdf = await generatePurchaseOrderPDF({
        poNumber: "PO-4050",
        vendor: "Metal Supplies UK Ltd",
        contactName: "David Miller",
        issuedDate: "2026-08-21",
        dueDate: "2026-08-28",
        shipTo: "Factory Floor, Gate 2",
        billingAddress: "Accounts Dept, Main Building",
        paymentTerms: "Net 30",
        subtotal: 3200,
        total: 3200,
        status: "Approved",
        notes: "Deliver to Bay 3",
        items: [{ name: "Aluminum Bar 6061-T6", description: "50mm dia rod", price: 64, quantity: 50, unit: "m", subtotal: 3200 }],
      });
      const ok = await sendMailSafe(
        {
          from: resolveMailFrom(),
          to: targetEmail,
          subject: "Purchase Order PO-4050 - AmpraCore",
          html: `
            <div style="font-family: Arial, sans-serif; color:#221c35; line-height:1.6;">
              <p style="margin:0 0 12px 0;">Dear Supplier,<br/>Please find attached official Purchase Order PO-4050.</p>
              <hr style="border:none;border-top:1px solid #eee;margin:24px 0;" />
              <p style="margin:0;">
                <strong>Purchase Order:</strong> PO-4050<br/>
                <strong>Vendor:</strong> Metal Supplies UK Ltd<br/>
                <strong>Total:</strong> £3,200.00
              </p>
            </div>
          `,
          attachments: [{ filename: "PurchaseOrder-PO-4050.pdf", content: samplePoPdf, contentType: "application/pdf" }],
        },
        "purchase_order"
      );
      logResult(7, "Purchase Order PDF Dispatch", ok);
    } catch (e: any) {
      console.error("Failed 7:", e.message);
      logResult(7, "Purchase Order PDF Dispatch", false);
    }

    // 8. Quotation PDF Dispatch
    console.log("--> Dispatching Quotation PDF Dispatch...");
    try {
      const sampleQuotePdf = await generateQuotationPDF({
        quotationNumber: "QT-7020",
        customer: "Apex Engineering",
        contactName: "Sarah Connor",
        issuedDate: "2026-08-21",
        validUntil: "2026-09-21",
        paymentTerms: "Net 30",
        shipTo: "Unit 4, Business Park",
        billingAddress: "Unit 4, Business Park",
        subtotal: 15800,
        total: 15800,
        status: "Sent",
        notes: "Prices valid for 30 days.",
        items: [{ name: "Custom Gearbox Casing", description: "CNC Machined Aluminum Casing", price: 7900, quantity: 2, unit: "pcs", subtotal: 15800 }],
      });
      const ok = await sendMailSafe(
        {
          from: resolveMailFrom(),
          to: targetEmail,
          subject: "Quotation QT-7020 - AmpraCore",
          html: `
            <div style="font-family: Arial, sans-serif; color:#221c35; line-height:1.6;">
              <p style="margin:0 0 12px 0;">Dear Apex Engineering,<br/>Thank you for your inquiry. Please find attached Quotation QT-7020.</p>
              <hr style="border:none;border-top:1px solid #eee;margin:24px 0;" />
              <p style="margin:0;">
                <strong>Quotation:</strong> QT-7020<br/>
                <strong>Customer:</strong> Apex Engineering<br/>
                <strong>Total:</strong> £15,800.00
              </p>
            </div>
          `,
          attachments: [{ filename: "Quotation-QT-7020.pdf", content: sampleQuotePdf, contentType: "application/pdf" }],
        },
        "quotation"
      );
      logResult(8, "Quotation PDF Dispatch", ok);
    } catch (e: any) {
      console.error("Failed 8:", e.message);
      logResult(8, "Quotation PDF Dispatch", false);
    }

    // 9. Request for Quotation (RFQ) Email
    console.log("--> Dispatching Request for Quotation (RFQ) Email...");
    try {
      const ok = await sendMailSafe(
        {
          from: resolveMailFrom(),
          to: targetEmail,
          subject: "Request for Quotation: Stainless Steel Raw Material Batch - AmpraCore",
          html: `
            <div style="font-family: Arial, sans-serif; color:#221c35; line-height:1.6; max-width:600px; margin:0 auto; padding:20px; border:1px solid #f0f0f0; border-radius:12px; background:#fff;">
              <h2 style="color:#bf0b1b; margin:0 0 12px 0;">Request for Quotation</h2>
              <p style="margin:0 0 16px 0; font-size:15px; color:#374151;">Please provide your best quotation and lead time for 500 meters of 316L Stainless Steel Rod.</p>
            </div>
          `,
        },
        "other"
      );
      logResult(9, "Request for Quotation (RFQ) Email", ok);
    } catch (e: any) {
      console.error("Failed 9:", e.message);
      logResult(9, "Request for Quotation (RFQ) Email", false);
    }

    console.log("=======================================================");
    console.log("📊 DISPATCH SUMMARY:");
    console.log("=======================================================");
    results.forEach((r) => console.log(` [${r.index}] ${r.name.padEnd(52)} -> ${r.status}`));
    console.log("=======================================================\n");

  } finally {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  }
}

run();
