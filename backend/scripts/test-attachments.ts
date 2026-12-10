import { loadEnv } from "../src/config/loadEnv";
import { EmailTemplateService } from "../src/services/emailTemplateService";

async function main() {
  loadEnv();
  const { html, attachments } = EmailTemplateService.buildNewTaskCreated({
    taskTitle: "New Quotation (QT-78719) - N/A",
    assignedTo: "All Employees",
    dueDate: "N/A",
    department: "Sales",
    priority: "Medium",
    createdBy: "director",
    status: "Draft",
    description: "Customer: Muhammad Tabin Noor - Notes: None",
    relatedReferences: [],
    recipientEmail: "tabinnoor2@gmail.com"
  });

  console.log("Attachments:", attachments.map(a => a.filename));
}

main().catch(console.error);
