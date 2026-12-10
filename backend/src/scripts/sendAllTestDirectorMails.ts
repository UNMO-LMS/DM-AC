import { AppDataSource } from "../config/data-source";
import { sendMailSafe } from "../config/mailer";
import { EmailTemplateService } from "../services/emailTemplateService";
import { sendDailyAdminBrief } from "../cron/dailyAdminBrief.cron";
import { sendWeeklyOverviewReportCron } from "../cron/weeklyOverviewReport.cron";

async function run() {
  const targetEmail = process.argv[2] || "tabinnoor2@gmail.com";
  console.log(`🚀 Starting Director Test Email Dispatcher... Target: ${targetEmail}`);

  let isConnected = false;
  try {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
      isConnected = true;
      console.log("✅ Database Connected.");
    }
  } catch (err) {
    console.warn("⚠️ Database connection failed, proceeding with fallback test data:", (err as any)?.message || err);
  }

  let count = 0;

  // 1. Daily Admin Brief Email
  try {
    console.log(`\n1️⃣ Sending Daily Admin Brief Report to ${targetEmail}...`);
    await sendDailyAdminBrief(new Date(), targetEmail);
    count++;
    console.log("  ✔ Sent Daily Admin Brief");
  } catch (err) {
    console.error("  ❌ Failed to send Daily Admin Brief:", (err as any)?.message || err);
  }

  // 2. Weekly Business Overview Report Email
  try {
    console.log(`\n2️⃣ Sending Weekly Business Overview Report to ${targetEmail}...`);
    await sendWeeklyOverviewReportCron(new Date(), targetEmail);
    count++;
    console.log("  ✔ Sent Weekly Business Overview Report");
  } catch (err) {
    console.error("  ❌ Failed to send Weekly Business Overview Report:", (err as any)?.message || err);
  }

  // 3. Director Summary Executive Alert Email
  try {
    console.log(`\n3️⃣ Sending Director Executive Alert Email to ${targetEmail}...`);
    const { html, attachments } = EmailTemplateService.buildSystemNotice({
      mainTitle: "EXECUTIVE DIRECTIVE",
      title: "Commercial Contract & High-Value Order Alert",
      greeting: "Hello Director,",
      subtitle: "A high-value quotation (QT-00040) and sales order require executive review.",
      bodyHtml: "",
      details: [
        { label: "Document Code", value: "QT-00040 / SO-11060" },
        { label: "Customer Name", value: "Glen Test Facility / Ian M. Cheyne Building" },
        { label: "Total Value", value: "£5,012.82" },
        { label: "VAT Amount", value: "£835.47 (20%)" },
        { label: "Status", value: "Requires Director Sign-off", isStatus: true },
      ],
    });

    const ok = await sendMailSafe(
      {
        to: targetEmail,
        subject: "[Director Executive Summary] High-Value Order Approval Required (QT-00040 / £5,012.82)",
        html,
        attachments,
      },
      "director_summary"
    );
    if (ok) count++;
    console.log(ok ? "  ✔ Sent Director Executive Alert Email" : "  ❌ Failed sending Director Executive Alert Email");
  } catch (err) {
    console.error("  ❌ Failed to send Director Executive Alert Email:", (err as any)?.message || err);
  }

  // 4. New Task Created / Commercial Review Notification
  try {
    console.log(`\n4️⃣ Sending New Task / Commercial Review Notification to ${targetEmail}...`);
    const { html, attachments } = EmailTemplateService.buildNewTaskCreated({
      taskTitle: "Commercial Contract Review for Customer Order #SO-11060",
      createdBy: "System Automation",
      assignedTo: "Director Board",
      dueDate: new Date(Date.now() + 86400000 * 3).toLocaleDateString("en-GB"),
      priority: "HIGH",
      description: "Please review and approve the updated pricing, shipping charges, and certification fees for Glen Test Facility.",
      recipientEmail: targetEmail,
    });

    const ok = await sendMailSafe(
      {
        to: targetEmail,
        subject: "New Executive Task: Commercial Contract Review for Order #SO-11060",
        html,
        attachments,
      },
      "new_task"
    );
    if (ok) count++;
    console.log(ok ? "  ✔ Sent New Task Notification Email" : "  ❌ Failed sending New Task Notification Email");
  } catch (err) {
    console.error("  ❌ Failed to send New Task Notification Email:", (err as any)?.message || err);
  }

  // 5. Machinist Profile Change Request Notification
  try {
    console.log(`\n5️⃣ Sending Machinist Profile Change Request Email to ${targetEmail}...`);
    const { html, attachments } = EmailTemplateService.buildSystemNotice({
      mainTitle: "PROFILE APPROVAL REQUEST",
      title: "Machinist Profile Changes Pending Review",
      greeting: "Hello Line Manager / Director,",
      subtitle: "Machinist Dave submitted updated profile details requiring line manager approval.",
      bodyHtml: "",
      details: [
        { label: "Employee Name", value: "Machinist Dave" },
        { label: "Role", value: "Machinist" },
        { label: "Field Changed", value: "Phone Number & Emergency Contact" },
        { label: "Proposed Value", value: "+44 7111 222333" },
        { label: "Status", value: "Pending Line Manager Approval", isStatus: true },
      ],
    });

    const ok = await sendMailSafe(
      {
        to: targetEmail,
        subject: "🔔 Action Required: Machinist Profile Update Request for Machinist Dave",
        html,
        attachments,
      },
      "director_summary"
    );
    if (ok) count++;
    console.log(ok ? "  ✔ Sent Profile Approval Request Email" : "  ❌ Failed sending Profile Approval Request Email");
  } catch (err) {
    console.error("  ❌ Failed to send Profile Approval Request Email:", (err as any)?.message || err);
  }

  // 6. Leave & Holiday Request Notification
  try {
    console.log(`\n6️⃣ Sending Leave & Holiday Request Email to ${targetEmail}...`);
    const { html, attachments } = EmailTemplateService.buildSystemNotice({
      mainTitle: "LEAVE & ABSENCE REQUEST",
      title: "Annual Leave Request Submitted",
      greeting: "Hello Director,",
      subtitle: "An annual leave request has been submitted for executive approval.",
      bodyHtml: "",
      details: [
        { label: "Employee Name", value: "Alexander Wright" },
        { label: "Department", value: "CNC Machining & Tooling" },
        { label: "Leave Type", value: "Annual Holiday" },
        { label: "Start Date", value: "01 Sep 2026" },
        { label: "End Date", value: "05 Sep 2026 (5 Days)" },
        { label: "Status", value: "Pending Approval", isStatus: true },
      ],
    });

    const ok = await sendMailSafe(
      {
        to: targetEmail,
        subject: "🏖️ Leave Approval Required: Alexander Wright (01 Sep 2026 – 05 Sep 2026)",
        html,
        attachments,
      },
      "director_summary"
    );
    if (ok) count++;
    console.log(ok ? "  ✔ Sent Leave Request Email" : "  ❌ Failed sending Leave Request Email");
  } catch (err) {
    console.error("  ❌ Failed to send Leave Request Email:", (err as any)?.message || err);
  }

  // 7. Machine Breakdown & Maintenance Alert
  try {
    console.log(`\n7️⃣ Sending Machine Maintenance Alert Email to ${targetEmail}...`);
    const { html, attachments } = EmailTemplateService.buildSystemNotice({
      mainTitle: "CRITICAL MACHINE ALERT",
      title: "Urgent Machine Breakdown & Maintenance Notice",
      greeting: "Hello Director,",
      subtitle: "A critical machine issue has been reported on the shop floor.",
      bodyHtml: "",
      details: [
        { label: "Machine Code", value: "CNC-MILL-01 (Haas VF-2)" },
        { label: "Location", value: "Main Production Bay 2" },
        { label: "Reported By", value: "Shop Floor Lead" },
        { label: "Issue", value: "Spindle Error Code E-401 (Unscheduled Maintenance Required)" },
        { label: "Status", value: "Machine Offline / Maintenance In Progress", isStatus: true },
      ],
    });

    const ok = await sendMailSafe(
      {
        to: targetEmail,
        subject: "🚨 Critical Alert: CNC-MILL-01 Breakdown & Maintenance Required",
        html,
        attachments,
      },
      "director_summary"
    );
    if (ok) count++;
    console.log(ok ? "  ✔ Sent Machine Maintenance Alert Email" : "  ❌ Failed sending Machine Maintenance Alert Email");
  } catch (err) {
    console.error("  ❌ Failed to send Machine Maintenance Alert Email:", (err as any)?.message || err);
  }

  // 8. Sales Order Delivery Due Reminder
  try {
    console.log(`\n8️⃣ Sending Sales Order Delivery Due Reminder Email to ${targetEmail}...`);
    const { html, attachments } = EmailTemplateService.buildSystemNotice({
      mainTitle: "SALES ORDER DUE REMINDER",
      title: "Upcoming Delivery Due Dates Notice",
      greeting: "Hello Director,",
      subtitle: "The following sales orders are scheduled for shipment within the next 48 hours.",
      bodyHtml: "",
      details: [
        { label: "Sales Order", value: "SO-11060" },
        { label: "Customer", value: "Glen Test Facility" },
        { label: "Item", value: "Solid Carbide Stub Drill & Reamers" },
        { label: "Promised Due Date", value: new Date(Date.now() + 86400000 * 2).toLocaleDateString("en-GB") },
        { label: "Fulfillment Status", value: "Final Quality Check Passed", isStatus: true },
      ],
    });

    const ok = await sendMailSafe(
      {
        to: targetEmail,
        subject: "⏰ Shipment Reminder: Sales Order #SO-11060 Promised Delivery Approaching",
        html,
        attachments,
      },
      "director_summary"
    );
    if (ok) count++;
    console.log(ok ? "  ✔ Sent Sales Order Due Reminder Email" : "  ❌ Failed sending Sales Order Due Reminder Email");
  } catch (err) {
    console.error("  ❌ Failed to send Sales Order Due Reminder Email:", (err as any)?.message || err);
  }

  console.log(`\n🎉 Test email dispatch completed! Successfully processed ${count} test emails for ${targetEmail}.`);

  if (isConnected) {
    await AppDataSource.destroy();
  }
  process.exit(0);
}

run().catch((err) => {
  console.error("Fatal error running test mail script:", err);
  process.exit(1);
});
