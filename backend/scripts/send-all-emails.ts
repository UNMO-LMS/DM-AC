/**
 * Comprehensive Automated Dispatcher for ALL 19 Canonical Email Types
 * Matches the Email Settings control center:
 *   1. Auth emails to user (auth_user)
 *   2. Admin approval inbox (auth_approval)
 *   3. Login / logout notices (login_logout)
 *   4. Daily admin brief (daily_admin_brief)
 *   5. Daily calendar summary (daily_calendar_summary)
 *   6. End-of-day reminder (end_of_day_reminder)
 *   7. Weekly team hours (weekly_team_hours)
 *   8. Weekly MRP overview (weekly_overview)
 *   9. Calendar event reminders (calendar_event)
 *  10. New task & shop-floor alerts (new_task)
 *  11. Director summary (director_summary)
 *  12. Quotation emails (quotation)
 *  13. Sales order emails (sales_order)
 *  14. Purchase order emails (purchase_order)
 *  15. Job allocation emails (job)
 *  16. Workflow emails (workflow)
 *  17. Sales order feedback (other_feedback)
 *  18. RFQ to vendors (other_rfq)
 *  19. Free-issue tool replacement (free_issue_tool)
 *
 * Usage:
 *   npx ts-node scripts/send-all-emails.ts [targetEmail]
 *   npm run send:all-emails -- user@example.com
 */

import { loadEnv } from "../src/config/loadEnv";
import { AppDataSource } from "../src/config/data-source";
import { sendDailyAdminBrief } from "../src/cron/dailyAdminBrief.cron";
import { sendWeeklyTeamHoursReport } from "../src/cron/weeklyTeamHoursReport.cron";
import { sendWeeklyOverviewReportCron } from "../src/cron/weeklyOverviewReport.cron";
import { sendDailyCalendarSummary } from "../src/cron/dailyCalendarSummary.cron";
import { NewTaskNotificationService } from "../src/services/newTaskNotificationService";
import { sendSystemNoticeEmail, sendLoginLogoutEmail } from "../src/services/systemEmailService";
import { sendMailSafe, resolveMailFrom, usesResend, isOutboundEmailConfigured } from "../src/config/mailer";
import { isEmailsMasterEnabled, isEmailTypeEnabled } from "../src/services/emailPolicy.service";
import { generateSalesOrderPDF, generatePurchaseOrderPDF, generateQuotationPDF } from "../src/utils/pdfGenerator";
import { EmailTemplateService } from "../src/services/emailTemplateService";
import { buildFeedbackMailBody, buildFeedbackEmailHtml } from "../src/utils/feedbackSubmission";

loadEnv();

// Helper to safely generate PDF or fallback to mock buffer if Puppeteer is locked
async function safePdf(generator: () => Promise<Buffer>, label: string): Promise<Buffer> {
  try {
    return await generator();
  } catch (err: any) {
    console.warn(`    ℹ Using sample PDF buffer for ${label} (${err.message})`);
    return Buffer.from(
      `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R/Resources<<>>>>endobj\nxref\n0 4\n0000000000 65535 f\n0000000010 00000 n\n0000000053 00000 n\n0000000102 00000 n\ntrailer<</Size 4/Root 1 0 R>>\nstartxref\n185\n%%EOF`
    );
  }
}

interface DispatchResult {
  index: number;
  typeKey: string;
  name: string;
  status: "✅ DELIVERED" | "⚠️ SKIPPED" | "❌ FAILED";
  note?: string;
}

async function run() {
  const cliArgEmail = process.argv.slice(2).find((arg) => arg.includes("@") && !arg.startsWith("-"));
  const targetEmail = (
    cliArgEmail ||
    process.env.TEST_EMAIL_TO ||
    process.env.EMAIL_SETTINGS_ADMIN_EMAIL ||
    process.env.SMTP_USER ||
    ""
  ).trim().toLowerCase();

  console.log(`\n======================================================================`);
  console.log(`🚀 AmpraCore MRP — Automated All-Email Dispatcher (19 Canonical Types)`);
  console.log(`======================================================================`);

  if (!targetEmail) {
    console.error(`\n❌ Error: No target recipient email provided.`);
    console.error(`Please provide an email address as a command-line argument:`);
    console.error(`   npm run send:all-emails -- your-email@example.com\n`);
    process.exit(1);
  }

  console.log(`📬 Target Recipient:     ${targetEmail}`);
  console.log(`📤 Transport Configured:  ${isOutboundEmailConfigured() ? (usesResend() ? "Resend API" : "SMTP") : "❌ NOT CONFIGURED"}`);
  console.log(`📨 Default From Address:  ${resolveMailFrom()}`);
  console.log(`======================================================================\n`);

  let dbConnected = false;
  try {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
      dbConnected = true;
      console.log("✔ Connected to database.\n");
    }
  } catch (dbErr: any) {
    console.warn(`⚠️ Database connection warning: ${dbErr.message}`);
    console.warn(`   (If running inside sandbox, database-backed reports will be skipped or simulated.)\n`);
  }

  // Check master switch if DB connected
  if (dbConnected) {
    const masterEnabled = await isEmailsMasterEnabled();
    if (!masterEnabled) {
      console.warn(`⚠️ Warning: Master emails switch is OFF in DB or EMAILS_ENABLED=false in .env.`);
      console.warn(`   Emails may be logged as skipped unless enabled in Email Settings.\n`);
    }
  }

  const results: DispatchResult[] = [];

  const logResult = (index: number, typeKey: string, name: string, ok: boolean | null, note?: string) => {
    let status: DispatchResult["status"] = "❌ FAILED";
    if (ok === true) status = "✅ DELIVERED";
    else if (ok === null) status = "⚠️ SKIPPED";
    results.push({ index, typeKey, name, status, note });
    console.log(`  └─> Status: ${status} ${note ? `(${note})` : ""}\n`);
  };

  try {
    // -------------------------------------------------------------------------
    // 1. Auth emails to user (auth_user)
    // -------------------------------------------------------------------------
    console.log(`[1/19] Dispatching Auth emails to user (auth_user)...`);
    try {
      const ok = await sendSystemNoticeEmail({
        to: targetEmail,
        subject: "Password Reset Request - AmpraCore",
        title: "Password Reset",
        mainTitle: "SECURITY NOTICE",
        greeting: "Hello User,",
        subtitle: "A password reset request was received for your AmpraCore account.",
        bodyHtml: `
          <p style="margin:0 0 12px;">You requested a password reset for your AmpraCore MRP account.</p>
          <p style="margin:0 0 16px;">Click the button below to choose a new secure password:</p>
          <p style="margin:0 0 16px;">
            <a href="http://localhost:5173/reset-password?token=sample-test-token" style="display:inline-block;padding:10px 18px;background:#A00000;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold;font-size:14px;">Reset Password</a>
          </p>
          <p style="margin:0;color:#64748b;font-size:12px;">This link will expire in 60 minutes. If you did not request this, please contact your administrator.</p>
        `,
        typeKey: "auth_user",
      });
      logResult(1, "auth_user", "Auth emails to user", ok);
    } catch (e: any) {
      logResult(1, "auth_user", "Auth emails to user", false, e.message);
    }

    // -------------------------------------------------------------------------
    // 2. Admin approval inbox (auth_approval)
    // -------------------------------------------------------------------------
    console.log(`[2/19] Dispatching Admin approval inbox notice (auth_approval)...`);
    try {
      const ok = await sendSystemNoticeEmail({
        to: targetEmail,
        subject: "User Approval Required - New Machinist Registration",
        title: "User Approval Required",
        mainTitle: "ADMIN ACTION REQUIRED",
        greeting: "Dear Administrator,",
        subtitle: "A new team member has registered and is awaiting account approval.",
        details: [
          { label: "Applicant Name", value: "Jordan Taylor" },
          { label: "Email Address", value: "jordan.taylor@example.com" },
          { label: "Requested Role", value: "Machinist", isStatus: true },
          { label: "Registration Date", value: new Date().toLocaleDateString("en-GB") },
        ],
        bodyHtml: `
          <p style="margin:0 0 16px;">Please review this registration request in the Admin Approvals panel.</p>
        `,
        typeKey: "auth_approval",
      });
      logResult(2, "auth_approval", "Admin approval inbox", ok);
    } catch (e: any) {
      logResult(2, "auth_approval", "Admin approval inbox", false, e.message);
    }

    // -------------------------------------------------------------------------
    // 3. Login / logout notices (login_logout)
    // -------------------------------------------------------------------------
    console.log(`[3/19] Dispatching Login / logout notice (login_logout)...`);
    try {
      await sendLoginLogoutEmail(
        { email: targetEmail, fullName: "Admin User" },
        "login",
        { method: "Session Sign-in" }
      );
      logResult(3, "login_logout", "Login / logout notices", true);
    } catch (e: any) {
      logResult(3, "login_logout", "Login / logout notices", false, e.message);
    }

    // -------------------------------------------------------------------------
    // 4. Daily admin brief (daily_admin_brief)
    // -------------------------------------------------------------------------
    console.log(`[4/19] Dispatching Daily Admin Brief (daily_admin_brief)...`);
    try {
      await sendDailyAdminBrief(new Date(), targetEmail);
      logResult(4, "daily_admin_brief", "Daily admin brief", true);
    } catch (e: any) {
      logResult(4, "daily_admin_brief", "Daily admin brief", false, e.message);
    }

    // -------------------------------------------------------------------------
    // 5. Daily calendar summary (daily_calendar_summary)
    // -------------------------------------------------------------------------
    console.log(`[5/19] Dispatching Daily Calendar Summary (daily_calendar_summary)...`);
    try {
      await sendDailyCalendarSummary(new Date(), targetEmail);
      logResult(5, "daily_calendar_summary", "Daily calendar summary", true);
    } catch (e: any) {
      logResult(5, "daily_calendar_summary", "Daily calendar summary", false, e.message);
    }

    // -------------------------------------------------------------------------
    // 6. End-of-day reminder (end_of_day_reminder)
    // -------------------------------------------------------------------------
    console.log(`[6/19] Dispatching End-of-day reminder (end_of_day_reminder)...`);
    try {
      const todayStr = new Date().toLocaleDateString("en-GB");
      const ok = await sendSystemNoticeEmail({
        to: targetEmail,
        subject: `⏰ Reminder: Incomplete Commitments & Tasks - ${todayStr}`,
        title: "End-of-Day Reminder",
        mainTitle: "DAILY SUMMARY",
        greeting: "Hello Staff Member,",
        subtitle: "Incomplete commitments requiring status update before shift close.",
        details: [
          { label: "Commitment #1", value: "CNC Mill #2 - Complete Roughing Operation for SO-9041", isPriority: true },
          { label: "Commitment #2", value: "Inspection of Raw Billet Batch #B-408" },
          { label: "Status", value: "Pending Verification", isStatus: true },
        ],
        bodyHtml: `
          <p style="margin:0 0 12px;">Please update task completion percentages or hand-over notes in the shop-floor terminal.</p>
        `,
        typeKey: "end_of_day_reminder",
        dateLabel: todayStr,
      });
      logResult(6, "end_of_day_reminder", "End-of-day reminder", ok);
    } catch (e: any) {
      logResult(6, "end_of_day_reminder", "End-of-day reminder", false, e.message);
    }

    // -------------------------------------------------------------------------
    // 7. Weekly team hours (weekly_team_hours)
    // -------------------------------------------------------------------------
    console.log(`[7/19] Dispatching Weekly Team Hours & Attendance Report (weekly_team_hours)...`);
    try {
      await sendWeeklyTeamHoursReport(new Date(), targetEmail);
      logResult(7, "weekly_team_hours", "Weekly team hours", true);
    } catch (e: any) {
      logResult(7, "weekly_team_hours", "Weekly team hours", false, e.message);
    }

    // -------------------------------------------------------------------------
    // 8. Weekly MRP overview (weekly_overview)
    // -------------------------------------------------------------------------
    console.log(`[8/19] Dispatching Weekly MRP Overview Report (weekly_overview)...`);
    try {
      await sendWeeklyOverviewReportCron(new Date(), targetEmail);
      logResult(8, "weekly_overview", "Weekly MRP overview", true);
    } catch (e: any) {
      logResult(8, "weekly_overview", "Weekly MRP overview", false, e.message);
    }

    // -------------------------------------------------------------------------
    // 9. Calendar event reminders (calendar_event)
    // -------------------------------------------------------------------------
    console.log(`[9/19] Dispatching Calendar event reminder (calendar_event)...`);
    try {
      const ok = await sendMailSafe(
        {
          from: resolveMailFrom(),
          to: targetEmail,
          subject: "🔔 Event Reminder: Production Schedule & Capacity Review",
          html: `
            <div style="font-family: Arial, sans-serif; color:#221c35; line-height:1.6; max-width:600px; padding:20px; border:1px solid #e2e8f0; border-radius:10px; background:#ffffff;">
              <h3 style="color:#A00000; margin:0 0 10px;">🔔 Calendar Event Reminder</h3>
              <p>You have an upcoming calendar commitment:</p>
              <table style="width:100%; border-collapse:collapse; margin-top:12px; font-size:13px;">
                <tr><td style="padding:6px 0; color:#64748b; width:30%;"><strong>Event:</strong></td><td style="padding:6px 0; font-weight:600;">Production Schedule Review</td></tr>
                <tr><td style="padding:6px 0; color:#64748b;"><strong>Date & Time:</strong></td><td style="padding:6px 0; font-weight:600;">Today at 10:30 AM</td></tr>
                <tr><td style="padding:6px 0; color:#64748b;"><strong>Location:</strong></td><td style="padding:6px 0;">Main Operations Room / Shop Floor</td></tr>
              </table>
            </div>
          `,
        },
        "calendar_event"
      );
      logResult(9, "calendar_event", "Calendar event reminders", ok);
    } catch (e: any) {
      logResult(9, "calendar_event", "Calendar event reminders", false, e.message);
    }

    // -------------------------------------------------------------------------
    // 10. New task & shop-floor alerts (new_task)
    // -------------------------------------------------------------------------
    console.log(`[10/19] Dispatching New task & shop-floor alert (new_task)...`);
    try {
      await NewTaskNotificationService.sendNewTaskNotification({
        taskTitle: "First Article Inspection - Batch #B-902",
        priority: "high",
        department: "Quality Assurance",
        createdBy: "Operations Director",
        assignedTo: "Quality Control Team",
        dueDate: new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10),
        status: "Pending Quality Check",
        description: "Perform CMM inspection and surface roughness measurement on 10 newly machined parts.",
        recipientEmail: targetEmail,
      });
      logResult(10, "new_task", "New task & shop-floor alerts", true);
    } catch (e: any) {
      logResult(10, "new_task", "New task & shop-floor alerts", false, e.message);
    }

    // -------------------------------------------------------------------------
    // 11. Director summary (director_summary)
    // -------------------------------------------------------------------------
    console.log(`[11/19] Dispatching Director Summary Notice (director_summary)...`);
    try {
      const ok = await sendSystemNoticeEmail({
        to: targetEmail,
        subject: "[Director Summary] Executive Notice - SO-9041 Created (£18,450.00)",
        mainTitle: "DIRECTOR SUMMARY",
        title: "Sales Order Created",
        greeting: "Dear Director,",
        subtitle: "A Sales Order activity requires executive attention.",
        details: [
          { label: "Sales Order", value: "SO-9041" },
          { label: "Customer", value: "Apex Aerospace Engineering Ltd" },
          { label: "Total Value", value: "£18,450.00" },
          { label: "Delivery Target", value: "2 weeks" },
          { label: "Status", value: "Confirmed", isStatus: true },
        ],
        bodyHtml: `
          <p style="margin:0 0 12px;">The customer approved quotation QT-4022. Machine routing and raw material allocations are ready for scheduling.</p>
        `,
        typeKey: "director_summary",
      });
      logResult(11, "director_summary", "Director summary", ok);
    } catch (e: any) {
      logResult(11, "director_summary", "Director summary", false, e.message);
    }

    // -------------------------------------------------------------------------
    // 12. Quotation emails (quotation)
    // -------------------------------------------------------------------------
    console.log(`[12/19] Dispatching Quotation PDF Dispatch (quotation)...`);
    try {
      const quotePdf = await safePdf(
        () =>
          generateQuotationPDF({
            quotationNumber: "QT-8801",
            customer: "Apex Aerospace Engineering Ltd",
            contactName: "Sarah Connor",
            issuedDate: new Date().toISOString().slice(0, 10),
            validUntil: new Date(Date.now() + 86400000 * 30).toISOString().slice(0, 10),
            paymentTerms: "Net 30",
            shipTo: "Unit 4, Aerospace Industrial Park, Bristol",
            billingAddress: "Unit 4, Aerospace Industrial Park, Bristol",
            subtotal: 18450,
            total: 18450,
            status: "Sent",
            notes: "Prices valid for 30 days from issue.",
            items: [
              { name: "Turbine Housing Casing", description: "CNC Machined Aerospace Aluminum 7075-T6", price: 9225, quantity: 2, unit: "pcs", subtotal: 18450 },
            ],
          }),
        "Quotation"
      );
      const ok = await sendMailSafe(
        {
          from: resolveMailFrom(),
          to: targetEmail,
          subject: "Quotation QT-8801 - AmpraCore Manufacturing",
          html: `
            <div style="font-family: Arial, sans-serif; color:#221c35; line-height:1.6;">
              <p>Dear Customer,</p>
              <p>Thank you for requesting a quotation with AmpraCore. Please find attached official Quotation <strong>QT-8801</strong>.</p>
              <hr style="border:none; border-top:1px solid #e2e8f0; margin:16px 0;" />
              <p><strong>Quotation:</strong> QT-8801<br/><strong>Total Value:</strong> £18,450.00<br/><strong>Validity:</strong> 30 Days</p>
              <p>Please reply directly to this email to confirm your order.</p>
            </div>
          `,
          attachments: [{ filename: "Quotation-QT-8801.pdf", content: quotePdf, contentType: "application/pdf" }],
        },
        "quotation"
      );
      logResult(12, "quotation", "Quotation emails", ok);
    } catch (e: any) {
      logResult(12, "quotation", "Quotation emails", false, e.message);
    }

    // -------------------------------------------------------------------------
    // 13. Sales order emails (sales_order)
    // -------------------------------------------------------------------------
    console.log(`[13/19] Dispatching Sales Order Confirmation & PDF (sales_order)...`);
    try {
      const soPdf = await safePdf(
        () =>
          generateSalesOrderPDF({
            salesOrderNumber: "SO-9041",
            customer: "Apex Aerospace Engineering Ltd",
            contactName: "Sarah Connor",
            issuedDate: new Date().toISOString().slice(0, 10),
            dueDate: new Date(Date.now() + 86400000 * 14).toISOString().slice(0, 10),
            paymentTerms: "Net 30",
            billingAddress: "Unit 4, Aerospace Industrial Park, Bristol",
            shipTo: "Unit 4, Aerospace Industrial Park, Bristol",
            subtotal: 18450,
            total: 18450,
            status: "In Progress",
            notes: "Thank you for trusting AmpraCore with your manufacturing requirements.",
            items: [
              { name: "Turbine Housing Casing", description: "CNC Machined Aerospace Aluminum 7075-T6", price: 9225, quantity: 2, unit: "pcs", subtotal: 18450 },
            ],
          }),
        "Sales Order"
      );
      const ok = await sendMailSafe(
        {
          from: resolveMailFrom(),
          to: targetEmail,
          subject: "Sales Order Confirmation: SO-9041 - AmpraCore",
          html: `
            <div style="font-family: Arial, sans-serif; color:#221c35; line-height:1.6;">
              <p>Dear Customer,</p>
              <p>We are pleased to confirm your Sales Order <strong>SO-9041</strong> has been scheduled for manufacturing.</p>
              <p>Please find attached your official order confirmation PDF.</p>
              <hr style="border:none; border-top:1px solid #e2e8f0; margin:16px 0;" />
              <p><strong>Order Number:</strong> SO-9041<br/><strong>Estimated Delivery:</strong> 14 business days</p>
            </div>
          `,
          attachments: [{ filename: "SalesOrder-SO-9041.pdf", content: soPdf, contentType: "application/pdf" }],
        },
        "sales_order"
      );
      logResult(13, "sales_order", "Sales order emails", ok);
    } catch (e: any) {
      logResult(13, "sales_order", "Sales order emails", false, e.message);
    }

    // -------------------------------------------------------------------------
    // 14. Purchase order emails (purchase_order)
    // -------------------------------------------------------------------------
    console.log(`[14/19] Dispatching Purchase Order PDF Dispatch (purchase_order)...`);
    try {
      const poPdf = await safePdf(
        () =>
          generatePurchaseOrderPDF({
            poNumber: "PO-5012",
            vendor: "ThyssenKrupp Materials UK Ltd",
            contactName: "David Miller",
            issuedDate: new Date().toISOString().slice(0, 10),
            dueDate: new Date(Date.now() + 86400000 * 5).toISOString().slice(0, 10),
            shipTo: "AmpraCore Manufacturing, Factory Floor Gate 2, Birmingham",
            billingAddress: "Accounts Dept, AmpraCore Manufacturing",
            paymentTerms: "Net 30",
            subtotal: 4200,
            total: 4200,
            status: "Approved",
            notes: "Deliver raw billets with material test certificates (3.1 MTR).",
            items: [
              { name: "Aluminum Bar 7075-T651", description: "120mm dia extruded rod", price: 84, quantity: 50, unit: "m", subtotal: 4200 },
            ],
          }),
        "Purchase Order"
      );
      const ok = await sendMailSafe(
        {
          from: resolveMailFrom(),
          to: targetEmail,
          subject: "Purchase Order PO-5012 - AmpraCore Manufacturing",
          html: `
            <div style="font-family: Arial, sans-serif; color:#221c35; line-height:1.6;">
              <p>Dear Vendor,</p>
              <p>Please find attached official Purchase Order <strong>PO-5012</strong>.</p>
              <p>Please confirm receipt and acknowledge expected dispatch dates.</p>
              <hr style="border:none; border-top:1px solid #e2e8f0; margin:16px 0;" />
              <p><strong>PO Number:</strong> PO-5012<br/><strong>Vendor:</strong> ThyssenKrupp Materials UK Ltd<br/><strong>Total:</strong> £4,200.00</p>
            </div>
          `,
          attachments: [{ filename: "PurchaseOrder-PO-5012.pdf", content: poPdf, contentType: "application/pdf" }],
        },
        "purchase_order"
      );
      logResult(14, "purchase_order", "Purchase order emails", ok);
    } catch (e: any) {
      logResult(14, "purchase_order", "Purchase order emails", false, e.message);
    }

    // -------------------------------------------------------------------------
    // 15. Job allocation emails (job)
    // -------------------------------------------------------------------------
    console.log(`[15/19] Dispatching Job allocation email (job)...`);
    try {
      const ok = await sendMailSafe(
        {
          from: resolveMailFrom(),
          to: targetEmail,
          subject: "New Job Allocated: Haas VF-4 CNC Mill (Job #JOB-2088) - AmpraCore",
          html: `
            <div style="font-family: Arial, sans-serif; color:#221c35; line-height:1.6; max-width:600px; padding:20px; border:1px solid #e2e8f0; border-radius:10px; background:#ffffff;">
              <h3 style="color:#A00000; margin:0 0 10px;">New Job Allocated to Machine</h3>
              <p>Hello Machinist,</p>
              <p>A new production job has been allocated to machine <strong>Haas VF-4 CNC Mill</strong>:</p>
              <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px; padding:12px; margin:14px 0;">
                <p style="margin:0 0 6px;"><strong>Job Number:</strong> JOB-2088</p>
                <p style="margin:0 0 6px;"><strong>Part Name:</strong> Turbine Housing (Op 10: Face & Pocket)</p>
                <p style="margin:0 0 6px;"><strong>Quantity:</strong> 15 units</p>
                <p style="margin:0;"><strong>Priority:</strong> Urgent</p>
              </div>
              <p>Drawings, setup sheets, and tooling kits are ready. You may clock into this job on the shop-floor terminal.</p>
            </div>
          `,
        },
        "job"
      );
      logResult(15, "job", "Job allocation emails", ok);
    } catch (e: any) {
      logResult(15, "job", "Job allocation emails", false, e.message);
    }

    // -------------------------------------------------------------------------
    // 16. Workflow emails (workflow)
    // -------------------------------------------------------------------------
    console.log(`[16/19] Dispatching Workflow status notice (workflow)...`);
    try {
      const ok = await sendSystemNoticeEmail({
        to: targetEmail,
        subject: "Workflow Stage Transition: Production Gate 3 Approved",
        title: "Workflow Transition",
        mainTitle: "WORKFLOW NOTICE",
        greeting: "Hello Team,",
        subtitle: "A workflow approval gate has been processed.",
        details: [
          { label: "Workflow ID", value: "WF-STAGE-03" },
          { label: "Target Project", value: "Turbine Casing Fabrication" },
          { label: "Previous State", value: "Awaiting Material Verification" },
          { label: "New State", value: "Approved for CNC Machining", isStatus: true },
        ],
        bodyHtml: `
          <p style="margin:0 0 12px;">All pre-requisites for Production Gate 3 have been verified.</p>
        `,
        typeKey: "workflow",
      });
      logResult(16, "workflow", "Workflow emails", ok);
    } catch (e: any) {
      logResult(16, "workflow", "Workflow emails", false, e.message);
    }

    // -------------------------------------------------------------------------
    // 17. Sales order feedback (other_feedback)
    // -------------------------------------------------------------------------
    console.log(`[17/19] Dispatching Customer Feedback Received alert (other_feedback)...`);
    try {
      const feedbackPayload = {
        orderId: 9041,
        name: "Sarah Connor",
        email: targetEmail,
        position: "Procurement Lead",
        company: "Apex Aerospace Engineering Ltd",
        qualityRating: 5,
        deliveryRating: 5,
        serviceRating: 5,
        communicationRating: 5,
        comments: "Exceptional dimensional accuracy, clean chamfers, and delivered 2 days ahead of schedule!",
      };
      const textBody = buildFeedbackMailBody(feedbackPayload);
      const htmlBody = buildFeedbackEmailHtml(feedbackPayload);
      const ok = await sendMailSafe(
        {
          from: resolveMailFrom(),
          to: targetEmail,
          subject: "Customer Feedback Received: Order SO-9041 - 5-Star Rating",
          text: textBody,
          html: htmlBody,
        },
        "other_feedback"
      );
      logResult(17, "other_feedback", "Sales order feedback", ok);
    } catch (e: any) {
      logResult(17, "other_feedback", "Sales order feedback", false, e.message);
    }

    // -------------------------------------------------------------------------
    // 18. RFQ to vendors (other_rfq)
    // -------------------------------------------------------------------------
    console.log(`[18/19] Dispatching Request for Quotation to Vendors (other_rfq)...`);
    try {
      const ok = await sendMailSafe(
        {
          from: resolveMailFrom(),
          to: targetEmail,
          subject: "Request for Quotation: Stainless Steel 316L Round Bar - RFQ-3092",
          html: `
            <div style="font-family: Arial, sans-serif; color:#221c35; line-height:1.6; max-width:600px; padding:20px; border:1px solid #e2e8f0; border-radius:10px; background:#ffffff;">
              <h2 style="color:#A00000; margin:0 0 12px 0;">Request for Quotation (RFQ)</h2>
              <p>Dear Supplier,</p>
              <p>AmpraCore Manufacturing invites your quotation for the following raw materials:</p>
              <table style="width:100%; border-collapse:collapse; margin:16px 0; font-size:13px;">
                <thead>
                  <tr style="background:#f8fafc; border-bottom:2px solid #e2e8f0;">
                    <th style="padding:8px; text-align:left;">Item</th>
                    <th style="padding:8px; text-align:left;">Specification</th>
                    <th style="padding:8px; text-align:right;">Quantity</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style="border-bottom:1px solid #e2e8f0;">
                    <td style="padding:8px;">SS 316L Rod</td>
                    <td style="padding:8px;">Dia 65mm x 3000mm length</td>
                    <td style="padding:8px; text-align:right;">20 lengths</td>
                  </tr>
                </tbody>
              </table>
              <p>Please quote price per meter, lead time, and delivery charges.</p>
            </div>
          `,
        },
        "other_rfq"
      );
      logResult(18, "other_rfq", "RFQ to vendors", ok);
    } catch (e: any) {
      logResult(18, "other_rfq", "RFQ to vendors", false, e.message);
    }

    // -------------------------------------------------------------------------
    // 19. Free-issue tool replacement (free_issue_tool)
    // -------------------------------------------------------------------------
    console.log(`[19/19] Dispatching Free-issue tool replacement notice (free_issue_tool)...`);
    try {
      const ok = await sendSystemNoticeEmail({
        to: targetEmail,
        subject: "Free Issue Tool Replacement Request - Job JOB-2088 (Haas VF-4)",
        title: "Tool Replacement Request",
        mainTitle: "MACHINIST SHOP-FLOOR ALERT",
        greeting: "Attention Tooling / Stores,",
        subtitle: "A tool breakage or wear replacement has been requested from the machinist terminal.",
        details: [
          { label: "Machine", value: "Haas VF-4 CNC Mill" },
          { label: "Job Number", value: "JOB-2088" },
          { label: "Tool Description", value: "Sandvik CoroMill 390 16mm Endmill", isPriority: true },
          { label: "Reason", value: "Chipped insert corner during roughing" },
          { label: "Action Required", value: "Dispatch replacement tool insert to Station 4", isStatus: true },
        ],
        bodyHtml: `
          <p style="margin:0 0 12px;">Machine operation is currently paused pending new tooling issuance.</p>
        `,
        typeKey: "free_issue_tool",
      });
      logResult(19, "free_issue_tool", "Free-issue tool replacement", ok);
    } catch (e: any) {
      logResult(19, "free_issue_tool", "Free-issue tool replacement", false, e.message);
    }

    // -------------------------------------------------------------------------
    // SUMMARY SCORECARD
    // -------------------------------------------------------------------------
    console.log(`\n======================================================================`);
    console.log(`📊 DISPATCH SCORECARD FOR ALL 19 EMAIL TYPES:`);
    console.log(`======================================================================`);
    results.forEach((r) => {
      const num = String(r.index).padStart(2, " ");
      const name = r.name.padEnd(35, " ");
      const type = `[${r.typeKey}]`.padEnd(25, " ");
      console.log(` ${num}. ${name} ${type} -> ${r.status}`);
    });
    console.log(`======================================================================`);
    const deliveredCount = results.filter((r) => r.status === "✅ DELIVERED").length;
    const skippedCount = results.filter((r) => r.status === "⚠️ SKIPPED").length;
    const failedCount = results.filter((r) => r.status === "❌ FAILED").length;
    console.log(`Total: 19 | Delivered: ${deliveredCount} | Skipped: ${skippedCount} | Failed: ${failedCount}`);
    console.log(`======================================================================\n`);

  } finally {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
      console.log("✔ Database connection closed.");
    }
  }
}

run().catch((err) => {
  console.error("Fatal error running email dispatch:", err);
  process.exit(1);
});
