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
  const targetEmail = (process.argv[2] || "tabinnoor2@gmail.com").trim();
  console.log(`🚀 Dispatching sample test emails to: ${targetEmail}...\n`);

  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
    console.log("✔ Database connected.");
  }

  try {
    // 1. Director Summary
    console.log("1. Director Summary Email...");
    await sendDirectorSummary({
      module: "Sales Order",
      action: "Created",
      title: "SO-2026-TEST",
      details: [
        { label: "Sales Order", value: "SO-2026-TEST" },
        { label: "Customer", value: "Acme Corp Ltd" },
        { label: "Total Value", value: "£12,450.00" },
        { label: "Status", value: "Pending Approval" },
      ],
    });

    // 2. New Task Created Notification
    console.log("2. New Task Created Email...");
    await NewTaskNotificationService.sendNewTaskNotification({
      taskTitle: "Perform Quality Inspection on Batch #842",
      priority: "high",
      department: "Quality Control",
      createdBy: "Production Manager",
      assignedTo: "Tabin Noor",
      dueDate: "2026-08-25",
      status: "Pending Inspection",
      description: "Perform dimensional check and surface roughness test on 50 machined components.",
      recipientEmail: targetEmail,
    });

    // 3. New Job Created for Machine (Machinist Notice)
    console.log("3. Machinist Job Notice Email...");
    await sendMailSafe(
      {
        from: resolveMailFrom(),
        to: targetEmail,
        subject: "New job created for Haas VF-2 CNC Mill - AmpraCore",
        html: `
          <p>Hello Tabin Noor (Machinist),</p>
          <p>A new job has been allocated to your machine <strong>Haas VF-2 CNC Mill</strong>.</p>
          <p><strong>Job #JOB-1042</strong>: Aluminum Mounting Bracket (Qty: 25)</p>
          <p>Resources have been allocated. You can start this operation from the Machinist Portal when ready.</p>
        `,
      },
      "job"
    );

    // 4. User Signup Approval Required (Admin Notice)
    console.log("4. User Approval Required Email...");
    await sendSystemNoticeEmail({
      to: targetEmail,
      subject: "User Approval Required - AmpraCore",
      title: "User approval required",
      kind: "auth",
      bodyHtml: `
        <p style="margin:0 0 12px;">A new user has signed up and is awaiting approval.</p>
        <p style="margin:0 0 6px;"><strong>Name:</strong> Alex Mercer</p>
        <p style="margin:0 0 6px;"><strong>Email:</strong> alex.mercer@example.com</p>
        <p style="margin:0 0 16px;"><strong>Role:</strong> machinist</p>
        <p style="margin:0;">
          <a href="#" style="padding:8px 12px; background:#16a34a; color:#fff; text-decoration:none; border-radius:6px;">Approve</a>
          <a href="#" style="padding:8px 12px; background:#dc2626; color:#fff; text-decoration:none; border-radius:6px; margin-left:8px;">Reject</a>
        </p>
      `,
    });

    // 5. Account Approval Status Notification
    console.log("5. Account Approval Status Email...");
    await sendSystemNoticeEmail({
      to: targetEmail,
      subject: "Account Approved - AmpraCore",
      title: "Account Approved",
      kind: "auth",
      bodyHtml: `
        <p style="margin:0 0 12px;">Hello Tabin Noor,</p>
        <p style="margin:0;">Congratulations! You are now part of the AmpraCore family. Please login to start working.</p>
      `,
    });

    // 6. Password Reset Link
    console.log("6. Password Reset Link Email...");
    await sendSystemNoticeEmail({
      to: targetEmail,
      subject: "Password Reset - AmpraCore",
      title: "Password reset",
      kind: "auth",
      bodyHtml: `
        <p style="margin:0 0 12px;">Hello Tabin Noor,</p>
        <p style="margin:0 0 12px;">You requested a password reset. Click below to set a new password:</p>
        <p style="margin:0 0 12px;"><a href="#" target="_blank" style="display:inline-block;padding:10px 16px;background:#d31a1c;color:#fff;text-decoration:none;border-radius:6px;font-weight:700;">Reset password</a></p>
        <p style="margin:0;color:#666;font-size:13px;">This link will expire in 15 minutes.</p>
      `,
    });

    // 7. Login / Logout Security Notice
    console.log("7. Login / Logout Security Email...");
    await sendLoginLogoutEmail({ email: targetEmail, fullName: "Tabin Noor" }, "login", { method: "password" });

    // 8. Sales Order Email (Customer PDF)
    console.log("8. Sales Order Customer Email...");
    const sampleSoPdf = await generateSalesOrderPDF({
      salesOrderNumber: "SO-9001",
      customer: "Strategic Innovations Ltd",
      contactName: "John Smith",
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
    await sendMailSafe(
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

    // 9. Sales Order In-Progress Auto-Email
    console.log("9. Sales Order In-Progress Email...");
    const inProgressTpl = EmailTemplateService.buildSalesOrderInProgress({
      customerName: "Tabin Noor",
      salesOrderNumber: "SO-9001",
    });
    await sendMailSafe(
      {
        from: resolveMailFrom(),
        to: targetEmail,
        subject: "Your Order is In Progress: SO-9001",
        html: inProgressTpl.html,
        attachments: inProgressTpl.attachments,
      },
      "sales_order"
    );

    // 10. Sales Order Completed & Feedback Request Auto-Email
    console.log("10. Sales Order Completed & Feedback Request Email...");
    const completedTpl = EmailTemplateService.buildSalesOrderCompleted({
      customerName: "Tabin Noor",
      salesOrderNumber: "SO-9001",
      feedbackUrl: feedbackFormUrl(9001) || "http://localhost:4000/feedback/sales-order/9001",
    });
    await sendMailSafe(
      {
        from: resolveMailFrom(),
        to: targetEmail,
        subject: "Your Order is Completed: SO-9001",
        html: completedTpl.html,
        attachments: completedTpl.attachments,
      },
      "sales_order"
    );

    // 11. Purchase Order Email (Vendor PDF)
    console.log("11. Purchase Order Vendor Email...");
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
    await sendMailSafe(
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

    // 12. Quotation Email (Customer Quote PDF)
    console.log("12. Quotation Customer Email...");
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
    await sendMailSafe(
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

    // 13. Request for Quotation (RFQ) Email
    console.log("13. Request for Quotation (RFQ) Email...");
    await sendMailSafe(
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

    console.log("\n✨ DISPATCH COMPLETED SUCCESSFULLY! ✨");
  } catch (err) {
    console.error("❌ Error sending remaining emails:", err);
  } finally {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  }
}

run();
