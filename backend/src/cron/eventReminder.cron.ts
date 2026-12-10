const cron = require("node-cron");
import { AppDataSource } from "../config/data-source";
import { CalendarEvent } from "../entity/CalendarEvent";
import { User } from "../entity/User";
import { sendMailSafe } from "../config/mailer";
import { getPoLinkedCalendarEventIds } from "../services/calendarEmailHelpers";

// ✉ All reminders go through ENV SMTP via sendMailSafe (EMAILS_ENABLED / SEND_CALENDAR_EVENT_EMAILS)
async function sendEmail(to: string, subject: string, message: string) {
  await sendMailSafe(
    {
      from: process.env.SMTP_FROM || (process.env.SMTP_USER as string),
      to,
      subject,
      text: message,
    },
    "calendar_event"
  );
}

function resolveEventStart(event: CalendarEvent): Date | null {
  let date: Date | null = null;
  if (event.type === "task" && event.deadline) {
    date = new Date(event.deadline);
  } else if ((event.type === "event" || event.type === "appointment") && event.date) {
    const time = event.startTime || "00:00";
    date = new Date(`${event.date}T${time}:00`);
  } else if (event.type === "absence" && event.startDate) {
    date = new Date(`${event.startDate}T00:00:00`);
  }

  if (date && !isNaN(date.getTime())) {
    return date;
  }
  return null;
}

function buildReminderMessage(event: CalendarEvent, userName: string, start: Date) {
  const subjectBase =
    event.type === "task"
      ? "Task Reminder"
      : event.type === "appointment"
        ? "Appointment Reminder"
        : event.type === "absence"
          ? "Leave Reminder"
          : "Event Reminder";

  const subject =
    (event.priority === "urgent" ? "⚠️ " : "🔔 ") + subjectBase + `: ${event.title}`;

  const lines = [
    `Hello ${userName},`,
    "",
    `This is your reminder for the upcoming ${event.type}.`,
    "",
    `Title: ${event.title}`,
  ];

  if (event.description) lines.push(`Description: ${event.description}`);
  if (event.type === "task" && event.deadline) {
    lines.push(`Deadline: ${new Date(event.deadline).toLocaleString()}`);
  } else if (event.type === "absence" && event.startDate) {
    lines.push(`Dates: ${event.startDate} – ${event.endDate || event.startDate}`);
  } else {
    lines.push(`Date: ${start.toLocaleString()}`);
  }
  lines.push(`Priority: ${event.priority.toUpperCase()}`);
  lines.push("", "Regards,", "MRP System");

  return { subject, message: lines.join("\n") };
}

export function startEventReminderCron() {
  // Run every minute for tighter testing; adjust as needed
  cron.schedule("* * * * *", async () => {
    console.log("⏳ Cron: Checking calendar events for reminders...");

    try {
      const eventRepo = AppDataSource.getRepository(CalendarEvent);
      const userRepo = AppDataSource.getRepository(User);
      const poLinkedIds = await getPoLinkedCalendarEventIds();

      const now = new Date();

      const events = await eventRepo.find({ where: { notificationSent: 0 } });

      for (const event of events) {
        if (poLinkedIds.has(event.id)) {
          event.notificationSent = 1;
          await eventRepo.save(event);
          continue;
        }
        const eventStart = resolveEventStart(event);
        if (!eventStart) continue;
        const notifyMins = Number(event.notifyBeforeMinutes) || 0;
        const notifyTime = new Date(eventStart.getTime() - notifyMins * 60000);

        if (isNaN(notifyTime.getTime())) {
          console.warn(`⚠️ Skipped invalid time for Event#${event.id}`);
          continue;
        }

        console.log(
          `🧪 Event#${event.id} "${event.title}" ` +
          `start=${eventStart.toISOString()}, notify=${notifyTime.toISOString()}, now=${now.toISOString()}`
        );

        if (now >= notifyTime && now <= eventStart) {
          let recipientId = Number(event.assignedTo);
          if (!recipientId && event.createdBy) recipientId = Number(event.createdBy);
          if (!recipientId) continue;

          const user = await userRepo.findOne({
            where: { id: recipientId },
          });

          if (user && user.email) {
            const { subject, message } = buildReminderMessage(event, user.fullName, eventStart);
            await sendEmail(user.email, subject, message);
            console.log(`📨 Dispatched reminder for event #${event.id} to ${user.email}`);
          }

          // Update event as "notified"
          event.notificationSent = 1;
          await eventRepo.save(event);
          console.log(`🟢 Marked event #${event.id} as notified`);
        } else {
          console.log(`⏭ Skipping event #${event.id} (not time yet or past start)`);
        }
      }
    } catch (error) {
      console.error("❌ Cron Error:", error);
    }
  });

  console.log("✔ Calendar Event Cron Job Started");
}
