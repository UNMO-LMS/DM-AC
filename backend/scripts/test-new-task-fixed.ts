import { loadEnv } from "../src/config/loadEnv";
import { sendMailSafe, resolveMailFrom } from "../src/config/mailer";
import { EmailTemplateService } from "../src/services/emailTemplateService";

async function main() {
  loadEnv();
  const emails = ["tabinnoor2@gmail.com", "tabin@digiamplify.com"];
  const from = resolveMailFrom();
  
  const { html, attachments } = EmailTemplateService.buildNewTaskCreated({
    taskTitle: "New Quotation (QT-78719) - N/A",
    assignedTo: "All Employees",
    dueDate: "N/A",
    department: "Sales",
    priority: "Medium",
    createdBy: "director",
    status: "Draft",
    description: "Customer: Muhammad Tabin Noor - Notes: None",
    relatedReferences: [{
      referenceType: "Quotation",
      referenceNumber: "QT-78719",
      link: "https://example.com"
    }],
    recipientEmail: "tabinnoor2@gmail.com"
  });

  for (const to of emails) {
    await sendMailSafe({
      from,
      to,
      subject: "Test New Task Created",
      html,
      attachments
    });
    console.log("Sent New Task test to " + to);
  }
}

main().catch(console.error);
