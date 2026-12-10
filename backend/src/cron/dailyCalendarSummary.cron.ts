const cron = require("node-cron");
import { AppDataSource } from "../config/data-source";
import { In, Brackets } from "typeorm";
import { CalendarEvent } from "../entity/CalendarEvent";
import { User } from "../entity/User";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { sendMailSafe } from "../config/mailer";
import { sendSystemNoticeEmail, escapeHtml } from "../services/systemEmailService";
import { getPoLinkedCalendarEventIds } from "../services/calendarEmailHelpers";
import {
  isEmailTypeEnabled,
  resolveListRecipients,
  writeEmailLog,
} from "../services/emailPolicy.service";

type POItemExpected = {
  poId: number;
  poNumber: string;
  itemLabel: string;
};

async function sendEmail(
  to: string,
  subject: string,
  message: string,
  html?: string,
  typeKey: "daily_calendar_summary" | "end_of_day_reminder" = "daily_calendar_summary"
) {
  if (html) {
    await sendMailSafe(
      {
        from: `"Ampracore" <${process.env.SMTP_USER}>`,
        to,
        subject,
        text: message,
        html,
      },
      typeKey
    );
    return;
  }
  await sendMailSafe(
    {
      from: `"Ampracore" <${process.env.SMTP_USER}>`,
      to,
      subject,
      text: message,
    },
    typeKey
  );
}

function buildDailyEmail(
  recipient: User,
  todayLabel: string,
  itemsByPo: Map<string, POItemExpected[]>,
  absentNames: string[],
  todayEvents: CalendarEvent[]
) {
  const lines: string[] = [];
  lines.push(`Hello ${recipient.fullName || "User"},"`, "", `Here is your daily summary for ${todayLabel}.`, "");

  // 1. PO items expected today (grouped by PO)
  if (itemsByPo.size > 0) {
    for (const [poNumber, items] of itemsByPo) {
      const displayPo = poNumber.startsWith("PO") ? poNumber : `PO #${poNumber}`;
      lines.push(`The following items for ${displayPo} are expected today:`, "");
      items.forEach((it) => lines.push(`  • ${it.itemLabel}`));
      lines.push("");
    }
  }

  // 2. Other calendar events today
  if (todayEvents.length > 0) {
    lines.push("Today's calendar events:", "");
    todayEvents.forEach((ev) => {
      const time =
        ev.isFullDay || !ev.startTime
          ? "All day"
          : `${ev.startTime}${ev.endTime ? ` – ${ev.endTime}` : ""}`;
      lines.push(`  • [${ev.type}] ${ev.title} (${time})`);
    });
    lines.push("");
  }

  if (itemsByPo.size === 0 && todayEvents.length === 0) {
    lines.push("No purchase order items or calendar events scheduled for today.", "");
  } else if (itemsByPo.size === 0) {
    lines.push("No purchase order items are expected today.", "");
  }

  // 3. Absent people (only show when someone is absent)
  if (absentNames.length > 0) {
    lines.push("The following people are absent today:", "");
    absentNames.forEach((name) => lines.push(`  • ${name}`));
    lines.push("");
  }
  lines.push("Regards,", "MRP System");

  // HTML
  let poHtml = "";
  if (itemsByPo.size > 0) {
    poHtml = Array.from(itemsByPo.entries())
      .map(([poNumber, items]) => {
        const displayPo = poNumber.startsWith("PO") ? poNumber : `PO #${poNumber}`;
        return `
      <div style="margin-bottom:20px;">
        <h3 style="margin:0 0 8px;color:#111;">The following items for ${escapeHtml(displayPo)} are expected today:</h3>
        <ul style="margin:0;padding-left:20px;color:#333;">
          ${items.map((it) => `<li>${escapeHtml(it.itemLabel)}</li>`).join("")}
        </ul>
      </div>`;
      })
      .join("");
  } else {
    poHtml = `<p style="color:#666;">No purchase order items are expected today.</p>`;
  }

  let eventsHtml = "";
  if (todayEvents.length > 0) {
    eventsHtml = `
      <h3 style="margin:20px 0 8px;color:#111;">Today's Calendar Events</h3>
      <ul style="margin:0;padding-left:20px;color:#333;">
        ${todayEvents
          .map((ev) => {
            const time =
              ev.isFullDay || !ev.startTime
                ? "All day"
                : `${ev.startTime}${ev.endTime ? ` – ${ev.endTime}` : ""}`;
            return `<li><strong>${escapeHtml(ev.type)}</strong>: ${escapeHtml(ev.title)} <span style="color:#666;">(${escapeHtml(time)})</span></li>`;
          })
          .join("")}
      </ul>`;
  }

  const absentSectionHtml =
    absentNames.length > 0
      ? `
      <h3 style="margin:20px 0 8px;color:#111;">People Absent Today</h3>
      <p style="margin:0 0 8px;">The following people are absent today:</p>
      <ul style="margin:0;padding-left:20px;color:#333;">${absentNames.map((n) => `<li>${escapeHtml(n)}</li>`).join("")}</ul>`
      : "";

  const html = `
      <p style="margin:0 0 16px;color:#222;">Hello ${escapeHtml(recipient.fullName || "User")}, here is your summary for today.</p>

      <h3 style="margin:16px 0 8px;color:#111;font-size:15px;">Purchase Order Items Expected Today</h3>
      ${poHtml}
      ${eventsHtml}
      ${absentSectionHtml}

      <p style="margin:18px 0 0;color:#666;font-size:12px;">Regards,<br/>AmpraCore MRP System</p>
  `;

  const hasContent = itemsByPo.size > 0 || todayEvents.length > 0 || absentNames.length > 0;
  return {
    subject: `📅 Daily Event Reminder - ${todayLabel}`,
    body: lines.join("\n"),
    html,
    dateLabel: todayLabel,
    hasContent,
  };
}

export async function sendDailyCalendarSummary(targetDate = new Date(), testToEmail?: string) {
  {
    const gate = await isEmailTypeEnabled("daily_calendar_summary");
    if (!gate.enabled) {
      console.log(`ℹ Daily calendar summary skipped (${gate.reason}).`);
      return;
    }
  }
  if (!(process.env.RESEND_API_KEY || "").trim() && (!process.env.SMTP_HOST || !process.env.SMTP_USER)) {
    console.log("ℹ Daily calendar summary emails disabled: SMTP not configured in env.");
    return;
  }
  const eventRepo = AppDataSource.getRepository(CalendarEvent);
  const userRepo = AppDataSource.getRepository(User);
  const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
  const today = new Date(targetDate);
  const todayStr = today.toISOString().slice(0, 10);

  const dayStart = new Date(today);
  dayStart.setHours(0, 0, 0, 0);

  // 1. Get PO items expected today (with purchaseOrder for poNumber)
  const poItems = await poItemRepo
    .createQueryBuilder("item")
    .leftJoinAndSelect("item.purchaseOrder", "po")
    .where("item.expected_receive_date = :today", { today: todayStr })
    .getMany();

  const itemsByPo = new Map<string, POItemExpected[]>();
  for (const item of poItems) {
    const poNumber = item.purchaseOrder?.poNumber || `PO#${item.poId}`;
    const itemLabel = item.itemDescription?.trim() || item.itemNumber?.trim() || "Item";
    if (!itemsByPo.has(poNumber)) itemsByPo.set(poNumber, []);
    itemsByPo.get(poNumber)!.push({
      poId: item.poId,
      poNumber,
      itemLabel,
    });
  }

  // 2. Get absence events for today
  const absenceEvents = await eventRepo
    .createQueryBuilder("ev")
    .where("ev.type = :absenceType", { absenceType: "absence" })
    .andWhere("ev.startDate <= :today", { today: todayStr })
    .andWhere("(ev.endDate IS NULL OR ev.endDate >= :today)", { today: todayStr })
    .getMany();

  const absenceUserIds = Array.from(
    new Set([
      ...absenceEvents.map((e) => e.assignedTo).filter(Boolean),
      ...absenceEvents.map((e) => e.createdBy).filter(Boolean),
    ])
  ) as number[];

  const usersById: Record<number, User> = {};
  if (absenceUserIds.length) {
    const users = await userRepo.find({
      where: { id: In(absenceUserIds) },
      select: ["id", "fullName", "email"],
    });
    users.forEach((u) => (usersById[u.id] = u));
  }

  const absentNames: string[] = [];
  for (const ev of absenceEvents) {
    const name = ev.assignedTo
      ? usersById[ev.assignedTo]?.fullName
      : ev.createdBy
        ? usersById[ev.createdBy]?.fullName
        : ev.title;
    if (name && !absentNames.includes(name)) absentNames.push(name);
  }

  const poLinkedIds = await getPoLinkedCalendarEventIds();
  const todayEvents = await eventRepo
    .createQueryBuilder("ev")
    .where("ev.type IN (:...types)", { types: ["event", "task", "appointment"] })
    .andWhere("(ev.isCompleted = 0 OR ev.isCompleted IS NULL)")
    .andWhere(
      `(ev.type = 'task' AND DATE(ev.deadline) = :today)
       OR (ev.type IN ('event', 'appointment') AND ev.date = :today)`,
      { today: todayStr }
    )
    .orderBy("ev.date", "ASC")
    .addOrderBy("ev.startTime", "ASC")
    .getMany();
  const digestEvents = todayEvents.filter((ev) => !poLinkedIds.has(ev.id));

  const todayLabel = today.toLocaleDateString("en-GB", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const recipients: { fullName?: string; email: string }[] = [];
  if (testToEmail) {
    recipients.push({ fullName: "Test User", email: testToEmail });
  } else {
    const resolved = await resolveListRecipients("daily_calendar_summary");
    for (const email of resolved.to) {
      recipients.push({ email });
    }
  }

  const hasAnything =
    itemsByPo.size > 0 || digestEvents.length > 0 || absentNames.length > 0;
  if (!hasAnything) {
    console.log("ℹ Daily calendar summary skipped: no events for today.");
    return;
  }

  if (recipients.length === 0) {
    console.log("ℹ Daily calendar summary skipped: no_recipients.");
    await writeEmailLog({
      typeKey: "daily_calendar_summary",
      to: [],
      status: "skipped",
      skipReason: "no_recipients",
      subject: `Daily Event Reminder - ${todayLabel}`,
    });
    return;
  }

  for (const recipient of recipients) {
    const { subject, body, html, dateLabel } = buildDailyEmail(
      recipient as User,
      todayLabel,
      itemsByPo,
      absentNames,
      digestEvents
    );
    await sendSystemNoticeEmail({
      to: recipient.email,
      subject,
      title: "Daily Calendar Summary",
      mainTitle: "DAILY SCHEDULE",
      greeting: `Hello ${recipient.fullName || "User"},`,
      subtitle: "Your scheduled tasks and calendar events for today.",
      bodyHtml: html,
      typeKey: "daily_calendar_summary",
      dateLabel,
    });
  }
}

export function startDailyCalendarSummaryCron() {
  const schedule = (process.env.DAILY_CALENDAR_SUMMARY_CRON || "0 6 * * *").trim();
  cron.schedule(
    schedule,
    async () => {
      try {
        const gate = await isEmailTypeEnabled("daily_calendar_summary");
        if (!gate.enabled) {
          console.log(`ℹ Daily Calendar Summary skipped (${gate.reason})`);
          return;
        }
        await sendDailyCalendarSummary();
      } catch (error) {
        console.error("Daily calendar summary cron error:", error);
      }
    },
    { timezone: "Europe/London" }
  );
  console.log("✔ Daily Calendar Summary Cron Job Started (env-gated)");
}

/** Tasks that have passed their deadline and are not marked completed */
export async function sendEndOfDayReminder(targetDate = new Date()) {
  {
    const gate = await isEmailTypeEnabled("end_of_day_reminder");
    if (!gate.enabled) {
      console.log(`ℹ End-of-day reminder skipped (${gate.reason}).`);
      return;
    }
  }
  if (!(process.env.RESEND_API_KEY || "").trim() && (!process.env.SMTP_HOST || !process.env.SMTP_USER)) {
    console.log("ℹ End-of-day reminder emails disabled: SMTP not configured in env.");
    return;
  }
  const eventRepo = AppDataSource.getRepository(CalendarEvent);
  const userRepo = AppDataSource.getRepository(User);
  const today = new Date(targetDate);
  const todayStr = today.toISOString().slice(0, 10);
  const dayEnd = new Date(today);
  dayEnd.setHours(23, 59, 59, 999);

  const incompleteTasks = await eventRepo
    .createQueryBuilder("ev")
    .where("(ev.assignedTo IS NOT NULL OR ev.createdBy IS NOT NULL)")
    .andWhere("(ev.statusOverride IS NULL OR ev.statusOverride != :finished)", { finished: "finished" })
    .andWhere("(ev.isCompleted = 0 OR ev.isCompleted IS NULL)")
    .andWhere(
      new Brackets((qb) => {
        qb.where("(ev.type = 'task' AND ev.deadline <= :end)", { end: dayEnd })
          .orWhere("(ev.type IN ('event', 'appointment') AND ev.date <= :todayStr)", { todayStr });
      })
    )
    // PO delivery calendar events are covered by the morning Daily Admin Brief — skip them here.
    .andWhere(
      `ev.id NOT IN (
        SELECT poi.calendar_event_id FROM purchase_order_items poi
        WHERE poi.calendar_event_id IS NOT NULL
      )`
    )
    .orderBy("ev.deadline", "ASC")
    .getMany();

  if (incompleteTasks.length === 0) return;

  const userIds = Array.from(
    new Set([
      ...incompleteTasks.map((e) => e.assignedTo).filter(Boolean),
      ...incompleteTasks.map((e) => e.createdBy).filter(Boolean),
    ])
  ) as number[];
  const usersById: Record<number, User> = {};
  if (userIds.length) {
    const users = await userRepo.find({
      where: { id: In(userIds) },
      select: ["id", "fullName", "email"],
    });
    users.forEach((u) => (usersById[u.id] = u));
  }

  const tasksByUser: Record<number, CalendarEvent[]> = {};
  for (const task of incompleteTasks) {
    const userId = task.assignedTo || task.createdBy;
    if (userId && usersById[userId]?.email) {
      if (!tasksByUser[userId]) tasksByUser[userId] = [];
      tasksByUser[userId].push(task);
    }
  }

  for (const [userId, tasks] of Object.entries(tasksByUser)) {
    const user = usersById[Number(userId)];
    if (!user?.email || tasks.length === 0) continue;

    const taskList = tasks
      .map((t) => `  • ${t.title} (deadline: ${t.deadline ? new Date(t.deadline).toLocaleString() : "n/a"})`)
      .join("\n");
    const htmlRows = tasks
      .map(
        (t) =>
          `<tr><td style="padding:8px 10px;border-bottom:1px solid #f0f0f0;">${escapeHtml(t.title)}</td><td style="padding:8px 10px;border-bottom:1px solid #f0f0f0;">${t.deadline ? escapeHtml(new Date(t.deadline).toLocaleString()) : "—"}</td></tr>`
      )
      .join("");

    const subject = `⏰ Reminder: ${tasks.length} incomplete commitment${tasks.length > 1 ? "s" : ""} - ${todayStr}`;
    const body = `Hello ${user.fullName || "User"},\n\nYou have the following commitment(s) that have not been marked as finished:\n\n${taskList}\n\nPlease update their status in the MRP System.\n\nRegards,\nMRP System`;
    const bodyHtml = `
      <p style="margin:0 0 16px;color:#222;">Hello ${escapeHtml(user.fullName || "User")}, the following commitment(s) have not been marked as finished:</p>
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <thead>
          <tr>
            <th style="text-align:left;padding:8px 10px;border-bottom:2px solid #f0f0f0;">Commitment</th>
            <th style="text-align:left;padding:8px 10px;border-bottom:2px solid #f0f0f0;">Deadline</th>
          </tr>
        </thead>
        <tbody>${htmlRows}</tbody>
      </table>
      <p style="margin:18px 0 0;color:#666;font-size:12px;">Please update their status in the MRP System.</p>
      <p style="margin:18px 0 0;color:#666;font-size:12px;">Regards,<br/>AmpraCore MRP System</p>
    `;

    await sendSystemNoticeEmail({
      to: user.email,
      subject,
      title: "End-of-Day Reminder",
      mainTitle: "DAILY REMINDER",
      greeting: `Hello ${user.fullName || "User"},`,
      subtitle: "Pending tasks and activities requiring end-of-day update.",
      bodyHtml,
      typeKey: "end_of_day_reminder",
      dateLabel: todayStr,
    });
  }
}

export function startEndOfDayReminderCron() {
  const schedule = (process.env.END_OF_DAY_REMINDER_CRON || "0 17 * * *").trim();
  cron.schedule(
    schedule,
    async () => {
      try {
        const gate = await isEmailTypeEnabled("end_of_day_reminder");
        if (!gate.enabled) {
          console.log(`ℹ End-of-Day Reminder skipped (${gate.reason})`);
          return;
        }
        await sendEndOfDayReminder();
      } catch (error) {
        console.error("End-of-day reminder cron error:", error);
      }
    },
    { timezone: "Europe/London" }
  );
  console.log("✔ End-of-Day Reminder Cron Job Started (env-gated)");
}
