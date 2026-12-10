/**
 * List who receives automatic emails (PO/SO create, director summary, etc.)
 * and optionally fire one New Task notification through the real code path.
 *
 * Usage (from backend/):
 *   npm run diagnose:email
 *   npm run diagnose:email -- --send-test
 */

import { loadEnv } from "../src/config/loadEnv";
import { AppDataSource } from "../src/config/data-source";
import { In } from "typeorm";
import { User } from "../src/entity/User";
import {
  getAdminAndDirectorRecipientEmails,
  getDirectorRecipientEmails,
} from "../src/services/emailRecipients.service";
import { isEmailUnsubscribed } from "../src/services/unsubscribe.service";
import { NewTaskNotificationService } from "../src/services/newTaskNotificationService";
import { usesResend, resolveMailFrom } from "../src/config/mailer";

loadEnv();

async function main() {
  const sendTest = process.argv.includes("--send-test");

  console.log("─── Outbound transport ───");
  console.log("Provider:", usesResend() ? "Resend API" : "SMTP");
  console.log("From:    ", resolveMailFrom());
  console.log("");

  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
  }

  const allStaff = await AppDataSource.getRepository(User).find({
    where: { role: In(["director", "admin"]) },
    select: ["id", "fullName", "email", "role", "approvalStatus"],
    order: { role: "ASC", id: "ASC" },
  });

  console.log("─── All director/admin accounts in DB ───");
  if (!allStaff.length) {
    console.log("  (none — this is why automatic emails never send)");
  } else {
    for (const u of allStaff) {
      const email = u.email?.trim() || "(no email)";
      console.log(
        `  #${u.id} ${u.fullName || "?"} | ${u.role} | ${email} | approval=${u.approvalStatus || "?"}`
      );
    }
  }
  console.log("");

  const directors = await getDirectorRecipientEmails();
  const adminDirectors = await getAdminAndDirectorRecipientEmails();

  console.log("─── Eligible recipients (after filters) ───");
  console.log("Directors only (weekly report, director summary):", directors.length ? directors.join(", ") : "(none)");
  console.log(
    "Admins + directors (new PO/SO task email, daily brief):",
    adminDirectors.length ? adminDirectors.join(", ") : "(none)"
  );
  console.log("");

  if (adminDirectors.length) {
    console.log("─── Unsubscribe status ───");
    for (const email of adminDirectors) {
      const newTask = await isEmailUnsubscribed(email, "new_task");
      const director = await isEmailUnsubscribed(email, "director_summary");
      const weekly = await isEmailUnsubscribed(email, "weekly_attendance_email");
      const brief = await isEmailUnsubscribed(email, "daily_admin_brief");
      console.log(
        `  ${email}: new_task=${newTask ? "UNSUB" : "ok"} | director_summary=${director ? "UNSUB" : "ok"} | weekly=${weekly ? "UNSUB" : "ok"} | daily_brief=${brief ? "UNSUB" : "ok"}`
      );
    }
    console.log("");
  }

  if (!adminDirectors.length) {
    console.log("❌ No eligible recipients for automatic PO/SO emails.");
    console.log("   Fix: add director/admin users with a real email and approval_status = approved.");
    console.log("   Pending/rejected users are excluded.");
  } else {
    console.log("✅ Recipient list looks OK for automatic notifications.");
  }

  if (sendTest) {
    console.log("\n─── Sending test New Task notification (real code path) ───");
    await NewTaskNotificationService.sendNewTaskNotification({
      taskTitle: "Diagnostic Test PO (TEST-001)",
      headerTitleLine1: "NEW PURCHASE ORDER",
      headerTitleLine2: "CREATED",
      headerSubtitle: "Diagnostic test from npm run diagnose:email --send-test",
      priority: "Medium",
      department: "Purchasing",
      createdBy: "Email diagnostic script",
      assignedTo: "All Employees",
      dueDate: new Date().toISOString().slice(0, 10),
      status: "Draft",
      description: "If directors/admins receive this, automatic PO/SO emails should work too.",
      relatedReferences: [{ type: "Purchase Order", label: "TEST-001" }],
    });
    console.log("Done — check inboxes for the addresses listed above, and pm2 logs for Resend lines.");
  } else {
    console.log("\nTo send a real New Task email to all eligible recipients:");
    console.log("  npm run diagnose:email -- --send-test");
  }

  await AppDataSource.destroy();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
