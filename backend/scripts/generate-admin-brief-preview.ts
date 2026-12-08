import * as path from "path";
import * as fs from "fs";
import { renderDailyAdminBriefEmailHtml } from "../src/templates/DailyAdminBriefEmail";

async function main() {
  const imagesDir = path.join(__dirname, "..", "public", "assets", "AmpraCore Clock-in email", "images");
  const dailyAdminDir = path.join(__dirname, "..", "public", "assets", "emails", "daily-admin");

  const sampleData = {
    dateRangeLabel: "21 July - 25 July, 2026",
    revDate: "23/06/26",
    purchaseOrders: [
      { poNo: "PO 10001", itemName: "Metal Table", eta: "21 July, 2026", quantity: 123 },
      { poNo: "PO 10001", itemName: "Metal Table", eta: "21 July, 2026", quantity: 123 },
      { poNo: "PO 10001", itemName: "Metal Table", eta: "21 July, 2026", quantity: 123 },
      { poNo: "PO 10001", itemName: "Metal Table", eta: "21 July, 2026", quantity: 123 },
      { poNo: "PO 10001", itemName: "Metal Table", eta: "21 July, 2026", quantity: 123 },
      { poNo: "PO 10001", itemName: "Metal Table", eta: "21 July, 2026", quantity: 123 },
    ],
    salesOrders: [
      { soNo: "SO 10001", itemName: "Metal Table", quantity: 123, value: "£234,567" },
      { soNo: "SO 10001", itemName: "Metal Table", quantity: 123, value: "£234,567" },
      { soNo: "SO 10001", itemName: "Metal Table", quantity: 123, value: "£234,567" },
      { soNo: "SO 10001", itemName: "Metal Table", quantity: 123, value: "£234,567" },
      { soNo: "SO 10001", itemName: "Metal Table", quantity: 123, value: "£234,567" },
      { soNo: "SO 10001", itemName: "Metal Table", quantity: 123, value: "£234,567" },
    ],
    employeesOnLeave: [
      { name: "Jhon doe", department: "Design", leaveType: "Sick Leave", notes: "Medical Rest" },
      { name: "Jhon doe", department: "Design", leaveType: "Sick Leave", notes: "Medical Rest" },
      { name: "Jhon doe", department: "Design", leaveType: "Sick Leave", notes: "Medical Rest" },
      { name: "Jhon doe", department: "Design", leaveType: "Sick Leave", notes: "Medical Rest" },
      { name: "Jhon doe", department: "Design", leaveType: "Sick Leave", notes: "Medical Rest" },
      { name: "Jhon doe", department: "Design", leaveType: "Sick Leave", notes: "Medical Rest" },
    ],
    contractReviews: [
      { crNo: "CR 10001", customer: "Jhon Doe", daysPending: 13, responsible: "James Sie" },
      { crNo: "CR 10001", customer: "Jhon Doe", daysPending: 13, responsible: "James Sie" },
      { crNo: "CR 10001", customer: "Jhon Doe", daysPending: 13, responsible: "James Sie" },
      { crNo: "CR 10001", customer: "Jhon Doe", daysPending: 13, responsible: "James Sie" },
      { crNo: "CR 10001", customer: "Jhon Doe", daysPending: 13, responsible: "James Sie" },
      { crNo: "CR 10001", customer: "Jhon Doe", daysPending: 13, responsible: "James Sie" },
    ],
    imageAssets: {
      "Header.png": "images/Header.png",
      "si-logo.png": "images/si-logo.png",
      "header-calender.png": "images/header-calender.png",
      "strategic-watermark.png": "images/strategic-watermark.png",
      "dotted-watermark.png": "images/dotted-watermark.png",
      "mail-outline.png": "images/mail-outline.png",
      "ampracorelogo.png": "images/ampracorelogo.png",
      "po-icon.png": "../emails/daily-admin/PO.png",
      "so-icon.png": "../emails/daily-admin/SO.png",
      "leave-icon.png": "../emails/daily-admin/Employee-on-leave.png",
      "contract-icon.png": "../emails/daily-admin/CR.png",
    },
  };

  const html = renderDailyAdminBriefEmailHtml(sampleData);
  const outPath = path.join(imagesDir, "..", "preview-admin-brief-local.html");
  fs.writeFileSync(outPath, html, "utf8");
  console.log(`Successfully generated ${outPath}`);
}

main().catch(console.error);
