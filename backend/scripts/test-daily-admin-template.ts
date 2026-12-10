import dotenv from "dotenv";
import * as path from "path";
import * as fs from "fs";

// Load environment variables for the test
dotenv.config({ path: path.join(__dirname, "..", ".env.local") });

import { EmailTemplateService } from "../src/services/emailTemplateService";

const dummyData = {
  dateLabel: "Tuesday, March 3, 2026",
  purchaseOrdersSection: `
    <div style="margin-bottom:20px;">
      <h3 style="margin:0 0 8px;color:#111;">The following items for PO #1234 are expected today:</h3>
      <ul style="margin:0;padding-left:20px;color:#333;">
        <li>Widgets (100 units)</li>
        <li>Sprockets (50 units)</li>
      </ul>
    </div>`,
  salesOrdersSection: `
    <p style="color:#666;">No sales orders are expected to ship today.</p>
  `,
  employeesOnLeaveSection: `
    <h3 style="margin:20px 0 8px;color:#111;">People Absent Today</h3>
    <p style="margin:0 0 8px;">The following people are absent today:</p>
    <ul style="margin:0;padding-left:20px;color:#333;">
      <li>John Doe</li>
      <li>Jane Smith</li>
    </ul>
  `,
  contractReviewsSection: `
    <p style="color:#666;">No contract reviews scheduled for today.</p>
  `,
  invoicesSection: `
    <p style="color:#666;">3 pending invoices need attention.</p>
  `
};

const htmlOutput = EmailTemplateService.buildDailyAdminBrief(dummyData);

const outputPath = path.join(__dirname, "test-daily-admin-output.html");
fs.writeFileSync(outputPath, htmlOutput.html);

console.log("Template generated and saved to:", outputPath);
