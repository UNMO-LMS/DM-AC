import * as path from "path";
import * as fs from "fs";
import { renderNewTaskEmailHtml } from "../src/templates/NewTaskEmail";

async function main() {
  const imagesDir = path.join(__dirname, "..", "public", "assets", "AmpraCore Clock-in email", "images");

  const sampleData = {
    dateRangeLabel: "21 July - 25 July, 2026",
    revDate: "23/06/26",
    taskTitle: "New Purchase Order (PO#08423)",
    assignedTo: "All Employees",
    dueDate: "25 July, 2026",
    department: "Purchasing",
    priority: "Medium",
    createdBy: "James Jhon",
    status: "Approved",
    description:
      "Vendor: Ampracore Metal Supplies Ltd • Items: Stainless Steel Shaft 25mm (Qty: 50); CNC Milling Cutter (Qty: 2) • Notes: Priority delivery required for Job #100.",
    relatedReferences: [
      { type: "Purchase Order", label: "PO#08423", url: "#" },
      { type: "Sales Order", label: "SO-0064", url: "#" },
      { type: "Job", label: "#100", url: "#" },
    ],
    imageAssets: {
      "Header.png": "images/Header.png",
      "si-logo.png": "images/si-logo.png",
      "header-calender.png": "images/header-calender.png",
      "strategic-watermark.png": "images/strategic-watermark.png",
      "dotted-watermark.png": "images/dotted-watermark.png",
      "mail-outline.png": "images/mail-outline.png",
      "ampracorelogo.png": "images/ampracorelogo.png",
      "task-details-header.png": "../emails/new-task/task-details-header.png",
      "description-header.png": "../emails/new-task/description-header.png",
      "related-ref-header.png": "../emails/new-task/related-ref-header.png",
      "row-title.png": "../emails/new-task/row-title.png",
      "row-user.png": "../emails/new-task/row-user.png",
      "row-date.png": "../emails/new-task/row-date.png",
      "row-department.png": "../emails/new-task/row-department.png",
      "row-priority.png": "../emails/new-task/row-priority.png",
      "row-status.png": "../emails/new-task/row-status.png",
      "ref-so.png": "../emails/new-task/ref-so.png",
      "ref-po.png": "../emails/new-task/ref-po.png",
      "ref-cr.png": "../emails/new-task/ref-cr.png",
      "ref-job.png": "../emails/new-task/ref-job.png",
    },
  };

  const html = renderNewTaskEmailHtml(sampleData);
  const outPath = path.join(imagesDir, "..", "preview-new-task-local.html");
  fs.writeFileSync(outPath, html, "utf8");
  console.log(`Successfully generated ${outPath}`);
}

main().catch(console.error);
