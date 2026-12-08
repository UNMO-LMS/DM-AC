import path from "path";
import fs from "fs";
import { subDays } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { ClockSession } from "../entity/ClockSession";
import { AttendanceEmailRow, renderAttendanceEmailHtml } from "../templates/AttendanceEmail";
import {
  clockInImagesUrl,
  pruneUnusedCidAttachments,
  resolveEmailAssetBase,
  usesHostedEmailAssets,
} from "./emailAssetBase";

export interface WeeklyAttendanceEmailOptions {
  recipientEmail: string;
  startDate?: string;
  endDate?: string;
  unsubscribeUrl?: string;
}

export interface AttendanceEmailData {
  dateRangeLabel: string;
  revDate: string;
  totalEmployees: number;
  employeesWithOvertime: number;
  employeesWithAbsences: number;
  totalOvertimeHours: string;
  rows: AttendanceEmailRow[];
  weekStart: string;
  weekEnd: string;
}

const IMAGES_DIR = path.join(__dirname, "..", "..", "public", "assets", "clock-in-email", "images");
const UK_TZ = "Europe/London";

function formatDateRev(d: Date): string {
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = String(d.getFullYear()).slice(-2);
  return `${day}/${month}/${year}`;
}

function formatWeekRangeLabel(weekStart: string, weekEnd: string): string {
  const startDate = new Date(weekStart + "T12:00:00Z");
  const endDate = new Date(weekEnd + "T12:00:00Z");
  const startDay = formatInTimeZone(startDate, UK_TZ, "d");
  const startMonth = formatInTimeZone(startDate, UK_TZ, "MMMM");
  const endDay = formatInTimeZone(endDate, UK_TZ, "d");
  const endMonth = formatInTimeZone(endDate, UK_TZ, "MMMM");
  const year = formatInTimeZone(endDate, UK_TZ, "yyyy");
  return `${startDay} ${startMonth} - ${endDay} ${endMonth}, ${year}`;
}

export async function fetchWeeklyAttendanceData(
  startDateInput?: string | Date,
  endDateInput?: string
): Promise<AttendanceEmailData> {
  let start: Date;
  let end: Date;

  if (startDateInput instanceof Date) {
    const ukDateStr = formatInTimeZone(startDateInput, UK_TZ, "yyyy-MM-dd");
    const ukNoon = fromZonedTime(`${ukDateStr}T12:00:00`, UK_TZ);
    const isoDay = Number(formatInTimeZone(ukNoon, UK_TZ, "i"));
    const thisMonday = subDays(ukNoon, isoDay - 1);
    start = subDays(thisMonday, 7);
    end = subDays(thisMonday, 1);
  } else if (typeof startDateInput === "string" && endDateInput) {
    start = new Date(startDateInput);
    end = new Date(endDateInput);
  } else if (typeof startDateInput === "string") {
    start = new Date(startDateInput);
    end = new Date(start);
    end.setDate(start.getDate() + 6);
  } else {
    const now = new Date();
    const ukDateStr = formatInTimeZone(now, UK_TZ, "yyyy-MM-dd");
    const ukNoon = fromZonedTime(`${ukDateStr}T12:00:00`, UK_TZ);
    const isoDay = Number(formatInTimeZone(ukNoon, UK_TZ, "i"));
    const thisMonday = subDays(ukNoon, isoDay - 1);
    start = subDays(thisMonday, 7);
    end = subDays(thisMonday, 1);
  }

  const weekStart = formatInTimeZone(start, UK_TZ, "yyyy-MM-dd");
  const weekEnd = formatInTimeZone(end, UK_TZ, "yyyy-MM-dd");
  const dateRangeLabel = formatWeekRangeLabel(weekStart, weekEnd);
  const revDate = formatDateRev(new Date());

  const userRepo = AppDataSource.getRepository(User);
  const sessionRepo = AppDataSource.getRepository(ClockSession);

  const users = await userRepo.find({
    select: ["id", "fullName", "email", "role"],
    order: { fullName: "ASC" },
  });

  const startIso = `${weekStart}T00:00:00.000Z`;
  const endIso = `${weekEnd}T23:59:59.999Z`;

  const rows: AttendanceEmailRow[] = [];
  let totalEmployees = 0;
  let employeesWithOvertime = 0;
  let employeesWithAbsences = 0;
  let totalOvertimeMinutes = 0;

  for (const user of users) {
    totalEmployees++;
    const fullName = user.fullName || "Employee";

    const sessions = await sessionRepo
      .createQueryBuilder("session")
      .where("session.userId = :userId", { userId: user.id })
      .andWhere("session.clockInAt >= :startIso", { startIso })
      .andWhere("session.clockInAt <= :endIso", { endIso })
      .getMany();

    let workedMinutes = 0;
    for (const s of sessions) {
      if (String((s as any).entryType || "attendance") === "machine_check") continue;
      if (s.clockInAt && s.clockOutAt) {
        const diffMs = new Date(s.clockOutAt).getTime() - new Date(s.clockInAt).getTime();
        workedMinutes += Math.max(0, Math.floor(diffMs / 60000));
      }
    }

    const contractualMinutes = 39 * 60; // Standard 39h
    const overtimeMinutes = Math.max(0, workedMinutes - contractualMinutes);

    if (overtimeMinutes > 0) employeesWithOvertime++;
    if (workedMinutes < contractualMinutes) employeesWithAbsences++;
    totalOvertimeMinutes += overtimeMinutes;

    rows.push({
      name: fullName,
      contractualMinutes,
      totalMinutes: workedMinutes,
      overtimeMinutes,
    });
  }

  const otHours = Math.floor(totalOvertimeMinutes / 60);
  const otMins = Math.floor(totalOvertimeMinutes % 60);
  const totalOvertimeHours = otMins === 0 ? `${otHours}h` : `${otHours}h ${otMins}m`;

  return {
    dateRangeLabel,
    revDate,
    totalEmployees,
    employeesWithOvertime,
    employeesWithAbsences,
    totalOvertimeHours,
    rows,
    weekStart,
    weekEnd,
  };
}

export async function buildReactAttendanceEmail(
  data: AttendanceEmailData,
  recipientEmailOrUnsubscribeUrl: string = "#"
): Promise<{
  html: string;
  attachments: Array<{
    filename: string;
    content: Buffer;
    cid?: string;
    contentDisposition?: "inline" | "attachment";
    contentType?: string;
  }>;
}> {
  const websiteUrl = process.env.COMPANY_WEBSITE_URL || "www.strategic-innovations.co.uk";
  void recipientEmailOrUnsubscribeUrl;

  const assetBase = resolveEmailAssetBase();
  const useHostedAssets = usesHostedEmailAssets();

  // Do NOT include watermarks / header texture here as CID — they become Gmail "Attachments".
  // Header.png is loaded via hosted HTTPS URL for Outlook VML + Gmail CSS background.
  const imageMap: Record<string, string> = {
    "TotalEmployees.png": "TotalEmployees.png",
    "employeeovertime.png": "employeeovertime.png",
    "employeeabsent.png": "employeeabsent.png",
    "totalovertimehours.png": "totalovertimehours.png",
    "employee-breakdown.png": "employee-breakdown.png",
    "mail-outline.png": "mail-outline.png",
    "strategic-watermark.png": "strategic-watermark.png",
    "dotted-watermark.png": "dotted-watermark.png",
    "ampracorelogo.png": "ampracorelogo.png",
    "si-logo.png": "si-logo.png",
    "header-calender.png": "header-calender.png",
    "icon-web.png": "social-web.png",
    "icon-phone.png": "icon-phone.png",
    "icon-pin.png": "icon-pin.png",
  };

  const imageAssets: Record<string, string> = {};
  const attachments: Array<{
    filename: string;
    content: Buffer;
    cid?: string;
    contentDisposition?: "inline" | "attachment";
    contentType?: string;
  }> = [];

  // Always prefer a public URL for the header texture (Outlook VML cannot use cid:)
  if (useHostedAssets) {
    imageAssets["Header.png"] = clockInImagesUrl(assetBase, "Header.png");
  } else {
    // Last resort: CID (Outlook background may still fail — set PUBLIC_APP_URL)
    const cid = "img_Header_png";
    imageAssets["Header.png"] = `cid:${cid}`;
    const headerPath = path.join(IMAGES_DIR, "Header.png");
    if (fs.existsSync(headerPath)) {
      attachments.push({
        filename: "Header.png",
        content: fs.readFileSync(headerPath),
        cid,
        contentDisposition: "inline",
        contentType: "image/png",
      });
    }
  }

  for (const [key, filename] of Object.entries(imageMap)) {
    if (useHostedAssets) {
      imageAssets[key] = clockInImagesUrl(assetBase, filename);
    } else {
      const cid = "img_" + filename.replace(/[^a-z0-9]/gi, "_");
      imageAssets[key] = `cid:${cid}`;
      const filePath = path.join(IMAGES_DIR, filename);
      if (fs.existsSync(filePath)) {
        const ext = filename.split(".").pop()?.toLowerCase();
        attachments.push({
          filename,
          content: fs.readFileSync(filePath),
          cid,
          contentDisposition: "inline",
          contentType: ext === "jpg" || ext === "jpeg" ? "image/jpeg" : "image/png",
        });
      }
    }
  }

  const html = renderAttendanceEmailHtml({
    dateRangeLabel: data.dateRangeLabel,
    revDate: data.revDate,
    totalEmployees: data.totalEmployees,
    employeesWithOvertime: data.employeesWithOvertime,
    employeesWithAbsences: data.employeesWithAbsences,
    totalOvertimeHours: data.totalOvertimeHours,
    rows: data.rows,
    imageAssets,
    websiteUrl,
  });

  return { html, attachments: pruneUnusedCidAttachments(html, attachments) };
}
