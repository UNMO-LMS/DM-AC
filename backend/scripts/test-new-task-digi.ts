import { loadEnv } from "../src/config/loadEnv";
import { sendMailSafe, resolveMailFrom } from "../src/config/mailer";
import { EmailTemplateService } from "../src/services/emailTemplateService";

async function main() {
  loadEnv();
  const from = resolveMailFrom();
  const { html, attachments } = EmailTemplateService.buildNewTaskCreated({
    taskTitle: "New Quotation (QT-78719)", assignedTo: "All Employees",
    dueDate: "N/A", department: "Sales", priority: "Medium",
    createdBy: "Director", status: "Draft", description: "Test from Local Machine",
    relatedReferences: [], recipientEmail: "tabin@digiamplify.com"
  });
  await sendMailSafe({
    from, to: "tabin@digiamplify.com", subject: "Test New Task Created",
    html, attachments
  });
  console.log("✅ New Task email sent to tabin@digiamplify.com");
}
main().catch(console.error);
