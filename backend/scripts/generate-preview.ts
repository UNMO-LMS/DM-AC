import fs from "fs";
import path from "path";
import { renderAttendanceEmailHtml } from "../src/templates/AttendanceEmail";

const rawHtml = renderAttendanceEmailHtml({
  dateRangeLabel: "21 July - 25 July, 2026",
  revDate: "23/06/26",
  totalEmployees: 123,
  employeesWithOvertime: 56,
  employeesWithAbsences: 14,
  totalOvertimeHours: "143h",
  rows: [
    { name: "Jhon doe", contractualMinutes: 2400, totalMinutes: 2580, overtimeMinutes: 180 },
    { name: "Jhon doe", contractualMinutes: 2400, totalMinutes: 2580, overtimeMinutes: 0 },
    { name: "Jhon doe", contractualMinutes: 2400, totalMinutes: 2580, overtimeMinutes: 0 },
    { name: "Jhon doe", contractualMinutes: 2400, totalMinutes: 2580, overtimeMinutes: 0 },
    { name: "Jhon doe", contractualMinutes: 2400, totalMinutes: 2580, overtimeMinutes: 0 },
    { name: "Jhon doe", contractualMinutes: 2400, totalMinutes: 2580, overtimeMinutes: 0 },
  ],
  imageAssets: {
    "Header.png": "images/Header.png",
    "si-logo.png": "images/si-logo.png",
    "header-calender.png": "images/header-calender.png",
    "dotted-watermark.png": "images/dotted-watermark.png",
    "strategic-watermark.png": "images/strategic-watermark.png",
    "TotalEmployees.png": "images/TotalEmployees.png",
    "employeeovertime.png": "images/employeeovertime.png",
    "employeeabsent.png": "images/employeeabsent.png",
    "totalovertimehours.png": "images/totalovertimehours.png",
    "employee-breakdown.png": "images/employee-breakdown.png",
    "mail-outline.png": "images/mail-outline.png",
    "ampracorelogo.png": "images/ampracorelogo.png",
  },
  websiteUrl: "www.strategic-innovations.co.uk",
  phone: "+44 1234 5567 890",
  address: "63 Myrekirk Road, Gourdie Industrial Estate, Dundee DD2 4WB",
});

const previewPath = path.join(__dirname, "../public/assets/AmpraCore Clock-in email/preview-local.html");
fs.writeFileSync(previewPath, rawHtml, "utf8");
console.log("Successfully generated preview-local.html");
