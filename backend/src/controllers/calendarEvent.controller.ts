import { Request, Response } from "express";
import { In, Not, IsNull } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { CalendarEvent } from "../entity/CalendarEvent";
import { User } from "../entity/User";
import { Notification } from "../entity/Notification";
import { sendMailSafe } from "../config/mailer";
import { sendDailyCalendarSummary } from "../cron/dailyCalendarSummary.cron";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { Quotation } from "../entity/Quotation";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { isPoLinkedCalendarEvent } from "../services/calendarEmailHelpers";
import { MachinistAbsence } from "../entity/MachinistAbsence";
import {
  createLeaveRequest,
  formatAbsenceAsCalendarEvent,
  mapCalendarLeaveToAbsenceType,
} from "../services/leaveRequestService";
import { TeamOpsService } from "../services/teamOpsService";
import { machinistAbsenceController } from "./machinistAbsenceController";

type EventType = "event" | "task" | "appointment" | "absence";
type EventAction = "created" | "deleted";
type StatusOverride = "upcoming" | "ongoing" | "completed" | "finished";

const EVENT_TYPES: EventType[] = ["event", "task", "appointment", "absence"];
const LEAVE_TYPES = ["sickness", "paid_leave", "other"];
const REPEAT_TYPES = ["none", "daily", "weekly", "monthly", "yearly"];

const ICON_BY_TYPE: Record<EventType, string> = {
  event: "📌",
  task: "📝",
  appointment: "📅",
  absence: "🚫",
};

const ICON_BY_ACTION: Record<EventAction, string> = {
  created: "➕",
  deleted: "❌",
};

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

function sanitizeString(value?: string | null) {
  if (typeof value !== "string") return "";
  return value.trim();
}

function escapeHtml(value?: string | null) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseDateValue(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!dateRegex.test(trimmed)) return null;
  const test = new Date(trimmed + "T00:00:00");
  if (Number.isNaN(test.getTime())) return null;
  return trimmed;
}

function parseTimeValue(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!timeRegex.test(trimmed)) return null;
  return trimmed;
}

function parseGuests(value: any): number[] | null {
  if (!value) return null;
  if (Array.isArray(value)) {
    const list = value.map((v) => Number(v)).filter((n) => !Number.isNaN(n));
    return list.length ? list : null;
  }
  if (typeof value === "string") {
    const list = value
      .split(",")
      .map((v) => Number(v.trim()))
      .filter((n) => !Number.isNaN(n));
    return list.length ? list : null;
  }
  return null;
}

function parseBoolean(value: any): boolean | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value === 1;
  if (typeof value === "string") {
    const lower = value.toLowerCase().trim();
    if (["true", "1", "yes", "y"].includes(lower)) return true;
    if (["false", "0", "no", "n"].includes(lower)) return false;
  }
  return null;
}

function parseStatusOverride(value: any): StatusOverride | null {
  if (!value) return null;
  const normalized = String(value).trim().toLowerCase();
  if (normalized === "auto") return null;
  if (["upcoming", "ongoing", "completed", "finished"].includes(normalized)) {
    return normalized as StatusOverride;
  }
  return null;
}
function parseAttachments(value: any): string[] | null {
  if (!value) return null;
  if (Array.isArray(value)) {
    const list = value.map((v) => String(v)).filter(Boolean);
    return list.length ? list : null;
  }
  return null;
}

function mapPriority(priority?: string) {
  if (!priority) return "low";
  const lower = priority.toLowerCase();
  if (lower === "urgent") return "urgent";
  if (lower === "medium") return "medium";
  return "low";
}

function mapRepeat(repeat?: string) {
  if (!repeat) return "none";
  const lower = repeat.toLowerCase();
  if (REPEAT_TYPES.includes(lower)) return lower;
  return "none";
}

function mapLeaveType(type?: string | null) {
  if (!type) return "other";
  const lower = type.toLowerCase();
  if (LEAVE_TYPES.includes(lower)) return lower;
  return "other";
}

function toDeadline(body: any, current?: CalendarEvent): Date | null {
  const raw =
    body.deadline ||
    (body.taskDate
      ? `${body.taskDate}${body.taskTime ? `T${body.taskTime}` : "T00:00"}`
      : null) ||
    current?.deadline ||
    null;
  if (!raw) return null;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

function initialsFromName(name?: string) {
  if (!name) return "U";
  const parts = name.trim().split(" ");
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatUserBrief(user?: Pick<User, "id" | "fullName" | "email" | "profileImage" | "lastSeenAt" | "avatarPresetId">) {
  if (!user) return null;
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    profileImage: user.profileImage,
    avatarPresetId: user.avatarPresetId,
    lastSeenAt: user.lastSeenAt ? user.lastSeenAt.toISOString() : null,
    initials: initialsFromName(user.fullName),
  };
}

function formatEventResponse(
  ev: CalendarEvent,
  assignedUser?: Pick<User, "id" | "fullName" | "email" | "profileImage" | "lastSeenAt" | "avatarPresetId">,
  createdByUser?: Pick<User, "id" | "fullName" | "email" | "profileImage" | "lastSeenAt" | "avatarPresetId">
) {
  return {
    id: ev.id,
    type: ev.type,
    title: ev.title,
    description: ev.description,
    date: ev.date,
    startTime: ev.startTime,
    endTime: ev.endTime,
    isFullDay: ev.isFullDay === 1,
    fullDay: ev.isFullDay === 1,
    deadline: ev.deadline ? ev.deadline.toISOString() : null,
    startDate: ev.startDate,
    endDate: ev.endDate,
    leaveType: ev.leaveType,
    repeat: ev.repeat,
    guests: ev.guests || [],
    location: ev.location,
    videoLink: ev.videoLink,
    attachments: ev.attachments || [],
    priority: ev.priority,
    notifyBeforeMinutes: ev.notifyBeforeMinutes,
    reminderMinutes: ev.notifyBeforeMinutes,
    assignedUser: formatUserBrief(assignedUser),
    notificationSent: ev.notificationSent === 1,
    isCompleted: ev.isCompleted === 1,
    completedAt: ev.completedAt ? ev.completedAt.toISOString() : null,
    statusOverride: ev.statusOverride || null,
    createdBy: ev.createdBy,
    createdByUser: formatUserBrief(createdByUser),
    createdAt: ev.createdAt,
    updatedAt: ev.updatedAt,
  };
}

function getEventRangeLabel(event: CalendarEvent) {
  if (event.type === "absence" && event.startDate) {
    const end = event.endDate || event.startDate;
    return `${event.startDate} – ${end}`;
  }
  if (event.type === "task" && event.deadline) {
    return new Date(event.deadline).toLocaleString();
  }
  if (event.date) {
    return event.startTime
      ? `${event.date} ${event.startTime}${event.endTime ? ` – ${event.endTime}` : ""}`
      : event.date;
  }
  return "";
}

async function normalizeEventPayload(body: any, current?: CalendarEvent) {
  const errors: string[] = [];
  const data: any = {};

  const typeInput = (body.type || current?.type || "event").toString().toLowerCase();
  if (!EVENT_TYPES.includes(typeInput)) {
    errors.push("Invalid event type");
  }
  const type = (EVENT_TYPES.includes(typeInput) ? typeInput : "event") as EventType;
  data.type = type;

  data.title = sanitizeString(body.title || current?.title);
  if (!data.title) errors.push("Title is required");

  data.description = body.description ?? current?.description ?? "";
  data.priority = mapPriority(body.priority ?? current?.priority);
  data.repeat = mapRepeat(body.repeat ?? current?.repeat);
  data.location = body.location ?? current?.location ?? null;
  data.videoLink = body.videoLink ?? current?.videoLink ?? null;
  data.guests = parseGuests(body.guests ?? current?.guests);
  data.attachments = parseAttachments(body.attachments ?? current?.attachments);

  const notify = Number(
    body.notifyBeforeMinutes ??
    body.reminderMinutes ??
    current?.notifyBeforeMinutes ??
    0
  );
  data.notifyBeforeMinutes = Number.isFinite(notify)
    ? Math.max(0, Math.round(notify))
    : 0;

  const completedInput = parseBoolean(body.isCompleted ?? body.completed);
  if (completedInput !== null) {
    data.isCompleted = completedInput ? 1 : 0;
    data.completedAt = completedInput ? new Date() : null;
  }

  if (Object.prototype.hasOwnProperty.call(body, "statusOverride")) {
    const statusOverride = parseStatusOverride(body.statusOverride);
    data.statusOverride = statusOverride;
    if (statusOverride === "finished") {
      data.isCompleted = 1;
      data.completedAt = new Date();
    }
  }

  const assignedCandidate =
    body.assignedTo ?? body.assignedToId ?? current?.assignedTo ?? null;
  if (assignedCandidate) {
    const id = Number(assignedCandidate);
    const userRepo = AppDataSource.getRepository(User);
    const userExists = await userRepo.findOne({
      where: { id },
      select: ["id"],
    });
    if (!userExists) {
      errors.push("Assigned user not found");
    } else {
      data.assignedTo = id;
    }
  } else {
    data.assignedTo = null;
  }

  // Reset type-specific fields
  data.date = null;
  data.startTime = null;
  data.endTime = null;
  data.deadline = null;
  data.startDate = null;
  data.endDate = null;
  data.leaveType = null;
  data.isFullDay = 0;

  if (type === "event" || type === "appointment") {
    const date = parseDateValue(body.date ?? current?.date);
    if (!date) errors.push("Date is required");
    data.date = date;

    const fullDayInput = body.fullDay ?? body.isFullDay ?? current?.isFullDay === 1;
    let startTime = parseTimeValue(body.startTime ?? current?.startTime);
    let endTime = parseTimeValue(body.endTime ?? current?.endTime);

    if (fullDayInput || (!startTime && !endTime)) {
      data.isFullDay = 1;
      startTime = null;
      endTime = null;
    } else {
      if (!startTime || !endTime) {
        errors.push("Start and end time are required");
      } else {
        const [sh, sm] = startTime.split(":").map(Number);
        const [eh, em] = endTime.split(":").map(Number);
        if (eh * 60 + em <= sh * 60 + sm) {
          errors.push("End time must be after start time");
        }
      }
      data.isFullDay = 0;
    }

    if (type === "appointment" && data.isFullDay) {
      errors.push("Appointments require a start and end time");
    }

    data.startTime = startTime;
    data.endTime = endTime;
  } else if (type === "task") {
    const deadline = toDeadline(body, current);
    if (!deadline) errors.push("Deadline is required for tasks");
    data.deadline = deadline || null;
  } else if (type === "absence") {
    const startDate = parseDateValue(body.startDate ?? current?.startDate);
    const endDate = parseDateValue(body.endDate ?? current?.endDate ?? startDate);
    if (!startDate) errors.push("Start date is required for absence");
    if (!endDate) errors.push("End date is required for absence");
    if (startDate && endDate) {
      if (new Date(startDate) > new Date(endDate)) {
        errors.push("End date cannot be before start date");
      }
    }
    data.startDate = startDate;
    data.endDate = endDate;
    data.leaveType = mapLeaveType(body.leaveType ?? current?.leaveType);
    data.isFullDay = 1;
  }

  return { errors, data };
}

async function broadcastEventNotification(
  event: CalendarEvent,
  action: EventAction,
  actorId?: number
) {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const notificationRepo = AppDataSource.getRepository(Notification);
    const users = await userRepo.find({ select: ["id", "fullName", "email"] });
    if (!users.length) return;

    const actor = users.find((u) => u.id === actorId);
    const actorName = actor?.fullName || "Someone";

    let assignedUserName: string | null = null;
    if (event.assignedTo) {
      const assignedUser = users.find((u) => u.id === event.assignedTo);
      assignedUserName = assignedUser?.fullName || null;
    }

    const baseMessage =
      action === "deleted"
        ? `${ICON_BY_ACTION.deleted} Event deleted by ${actorName}: ${event.title}`
        : buildCreationMessage(event, actorName);

    const payloads = users.map((user) => {
      let message = baseMessage;
      if (
        action === "created" &&
        event.type === "task" &&
        event.assignedTo &&
        user.id === event.assignedTo
      ) {
        message = `📝 New task assigned to you: ${event.title}`;
      }
      return notificationRepo.create({
        userId: user.id,
        message,
        type: event.type,
        icon:
          action === "deleted"
            ? ICON_BY_ACTION.deleted
            : ICON_BY_TYPE[event.type as EventType] || "🔔",
        meta: { eventId: event.id, action },
      });
    });

    await notificationRepo.save(payloads);

    const guestNames =
      event.guests && event.guests.length
        ? users
          .filter((u) => event.guests?.includes(u.id))
          .map((u) => u.fullName)
        : [];

    const skipImmediateEmail = await isPoLinkedCalendarEvent(event.id);

    // send immediate email notification to all users with email
    if (!skipImmediateEmail) {
      await Promise.all(
        users
          .filter((u) => u.email)
          .map(async (u) => {
            const { subject, body, html } = buildEmailForEvent(
              event,
              action,
              u.fullName || "User",
              actorName,
              assignedUserName,
              guestNames
            );
            /*
              await sendMailSafe({
                from: process.env.SMTP_FROM || (process.env.SMTP_USER as string),
                to: u.email,
                subject,
                text: body,
                html,
              }, "calendar_event");
              */
          })
      );
    }
  } catch (err) {
    console.error("Notification error:", err);
  }
}

function buildCreationMessage(event: CalendarEvent, actorName: string) {
  const range = getEventRangeLabel(event);
  switch (event.type) {
    case "event":
      return `📌 New event created by ${actorName}: ${event.title}${range ? ` on ${range}` : ""}`;
    case "task":
      return `📝 New task created by ${actorName}: ${event.title}`;
    case "appointment":
      return `📅 New appointment added by ${actorName}: ${event.title}${range ? ` (${range})` : ""}`;
    case "absence":
      return `🚫 Leave applied by ${actorName}: ${range || event.title}`;
    default:
      return `🔔 Update by ${actorName}: ${event.title}`;
  }
}

function buildEmailForEvent(
  event: CalendarEvent,
  action: EventAction,
  recipientName: string,
  actorName: string,
  assignedUserName?: string | null,
  guestNames?: string[]
) {
  const range = getEventRangeLabel(event);
  let subjectPrefix = "🔔 Calendar";
  let line = "";

  if (action === "deleted") {
    subjectPrefix = "❌ Calendar";
    line = `The event \"${event.title}\" was deleted by ${actorName}.`;
  } else {
    switch (event.type) {
      case "event":
        subjectPrefix = "📌 New event";
        line = `New event created by ${actorName}: ${event.title}${range ? ` (${range})` : ""}.`;
        break;
      case "task":
        subjectPrefix = "📝 New task";
        line = `New task created by ${actorName}: ${event.title}${range ? ` (Due ${range})` : ""}.`;
        break;
      case "appointment":
        subjectPrefix = "📅 New appointment";
        line = `New appointment added by ${actorName}: ${event.title}${range ? ` (${range})` : ""}.`;
        break;
      case "absence":
        subjectPrefix = "🚫 New absence";
        line = `Leave applied by ${actorName}: ${range || event.title}.`;
        break;
      default:
        line = `Calendar updated by ${actorName}: ${event.title}.`;
    }
  }

  const subject = `${subjectPrefix}: ${event.title}`;
  const details = [
    `Title: ${event.title}`,
    `Type: ${event.type}`,
    `When: ${range || "n/a"}`,
    `Created By: ${actorName}`,
  ];
  if (event.type === "absence" && event.leaveType) {
    details.push(`Leave Type: ${event.leaveType}`);
  }
  if (assignedUserName) {
    details.push(`Assigned To: ${assignedUserName}`);
  }
  if (guestNames && guestNames.length) {
    details.push(`Guests: ${guestNames.join(", ")}`);
  }
  if (event.location) {
    details.push(`Location: ${event.location}`);
  }
  if (event.videoLink) {
    details.push(`Video Link: ${event.videoLink}`);
  }
  if (event.description) {
    details.push(`Details: ${event.description}`);
  }

  const body = `Hello ${recipientName},

${line}

${details.join("\n")}

Regards,
MRP System`;

  const detailRows = details
    .map((row) => {
      const [label, ...rest] = row.split(":");
      const value = rest.join(":").trim();
      return `
        <tr>
          <td class="table-td-label" style="width:30%;padding:8px;border-bottom:1px solid #f0f0f0;font-weight:600;vertical-align:top;color:#444;">${escapeHtml(
        label
      )}</td>
          <td class="table-td table-td-value" style="width:70%;padding:8px;border-bottom:1px solid #f0f0f0;vertical-align:top;color:#222;word-break:break-word;">${escapeHtml(
        value
      )}</td>
        </tr>
      `;
    })
    .join("");

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subjectPrefix)}</title>
  <style>
    body { margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f6f7fb; -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    .container { max-width: 640px; margin: 0 auto; background: #ffffff; border-radius: 12px; padding: 20px; box-sizing: border-box; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; table-layout: fixed; }
    .table-td { word-break: break-word; overflow-wrap: break-word; }
    @media screen and (max-width: 480px) {
      .container { padding: 15px !important; border-radius: 0 !important; width: 100% !important; }
      .table-td-label, .table-td-value { display: block !important; width: 100% !important; box-sizing: border-box; }
      .table-td-label { padding: 8px 0 2px 0 !important; border-bottom: none !important; }
      .table-td-value { padding: 0 0 12px 0 !important; }
    }
  </style>
</head>
<body>
  <div style="background:#f6f7fb; padding:20px 0;">
    <div class="container">
      <h2 style="margin:0 0 6px;color:#111;">${escapeHtml(subjectPrefix)}</h2>
      <p style="margin:0 0 16px;color:#555;">${escapeHtml(event.title)}</p>
      <p style="margin:0 0 16px;color:#222;">Hello ${escapeHtml(recipientName)},</p>
      <p style="margin:0 0 16px;color:#222;">${escapeHtml(line)}</p>
      <table>
        <tbody>${detailRows}</tbody>
      </table>
      <p style="margin:18px 0 0;color:#666;font-size:12px;">Regards,<br/>MRP System</p>
    </div>
  </div>
</body>
</html>
  `;

  return { subject, body, html };
}

export const CalendarEventController = {
  async create(req: Request, res: Response) {
    try {
      const userId = (req as any).userId || null;
      const { errors, data } = await normalizeEventPayload(req.body);
      if (errors.length) {
        return res.status(400).json({ ok: false, message: errors[0], errors });
      }

      // Leave / absence: always for the logged-in user (self-serve). Managers
      // approve others' requests; they do not create leave on someone else's behalf here.
      if (data.type === "absence") {
        if (!userId) {
          return res.status(401).json({ ok: false, message: "Unauthorized" });
        }
        const actor = await AppDataSource.getRepository(User).findOne({
          where: { id: Number(userId) },
          select: ["id", "role", "fullName"],
        });
        if (!actor) {
          return res.status(401).json({ ok: false, message: "Unauthorized" });
        }
        const startDate = data.startDate;
        const endDate = data.endDate || data.startDate;
        if (!startDate) {
          return res.status(400).json({ ok: false, message: "Start date is required for leave" });
        }

        const result = await createLeaveRequest({
          actorId: Number(userId),
          actorRole: actor.role,
          subjectUserId: Number(userId),
          startDate,
          endDate,
          absenceType: mapCalendarLeaveToAbsenceType(data.leaveType),
          notes: typeof data.description === "string" ? data.description : null,
          title: typeof data.title === "string" ? data.title : null,
        });

        return res.json({
          ok: true,
          pending: result.pending,
          message: result.message,
          event: result.event,
          absenceId: result.absence.id,
          approvalStatus: result.absence.approvalStatus,
        });
      }

      const repo = AppDataSource.getRepository(CalendarEvent) as any;
      const event = repo.create({
        ...data,
        createdBy: userId,
      });
      await repo.save(event);

      const userRepo = AppDataSource.getRepository(User);
      let assignedUser:
        | Pick<User, "id" | "fullName" | "email" | "profileImage" | "lastSeenAt" | "avatarPresetId">
        | undefined;
      let creatorUser:
        | Pick<User, "id" | "fullName" | "email" | "profileImage" | "lastSeenAt" | "avatarPresetId">
        | undefined;
      if (event.assignedTo) {
        const user = await userRepo.findOne({
          where: { id: Number(event.assignedTo) },
          select: ["id", "fullName", "email", "profileImage", "lastSeenAt", "avatarPresetId"],
        });
        if (user) assignedUser = user;
      }
      if (userId) {
        const creator = await userRepo.findOne({
          where: { id: Number(userId) },
          select: ["id", "fullName", "email", "profileImage", "lastSeenAt", "avatarPresetId"],
        });
        if (creator) creatorUser = creator;
      }

      await broadcastEventNotification(event, "created", userId);

      return res.json({
        ok: true,
        message: "Event created successfully",
        event: formatEventResponse(event, assignedUser, creatorUser),
      });
    } catch (err: any) {
      console.error(err);
      const status = err?.status || 500;
      return res.status(status).json({ ok: false, message: err.message });
    }
  },

  async getAll(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(CalendarEvent);
      // Legacy calendar absences are no longer shown — leave lives in machinist_absences
      // and only approved leave is merged below.
      const events = (await repo.find({ order: { date: "ASC", createdAt: "DESC" } })).filter(
        (e) => e.type !== "absence"
      );

      const assignedIds = events.map((e) => e.assignedTo).filter(Boolean) as number[];
      const createdByIds = events.map((e) => e.createdBy).filter(Boolean) as number[];
      const allUserIds = Array.from(new Set([...assignedIds, ...createdByIds]));

      const userRepo = AppDataSource.getRepository(User);
      const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
      const soItemRepo = AppDataSource.getRepository(SalesOrderItem);
      const quoteRepo = AppDataSource.getRepository(Quotation);
      const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
      const userId = (req as any).userId as number;

      const [
        users,
        poItemsWithEvent,
        soItems,
        quotations,
        jobs,
        currentUser,
        approvedAbsences,
        poItemsWithDate,
      ] = await Promise.all([
        userRepo.find({
          select: ["id", "fullName", "email", "profileImage", "lastSeenAt", "avatarPresetId"],
        }),
        poItemRepo.find({
          relations: ["purchaseOrder"],
          where: { calendarEventId: Not(IsNull()) },
        }),
        soItemRepo.find({
          relations: ["salesOrder"],
          where: [
            { delivery_due_date: Not(IsNull()) },
            { production_due_date: Not(IsNull()) },
            { ship_by_date: Not(IsNull()) },
          ],
        }),
        quoteRepo.find({
          where: { expiration_date: Not(IsNull()) },
        }),
        jobRepo.find({
          relations: ["item", "item.salesOrder"],
          where: { due_date: Not(IsNull()) },
        }),
        userId
          ? userRepo.findOne({
              where: { id: userId },
              select: ["id", "role"],
            })
          : Promise.resolve(null),
        AppDataSource.getRepository(MachinistAbsence).find({
          where: { approvalStatus: "approved" },
          order: { startDate: "ASC" },
        }),
        poItemRepo.find({
          relations: ["purchaseOrder"],
          where: { expectedReceiveDate: Not(IsNull()) },
        }),
      ]);

      const usersById: Record<
        number,
        Pick<User, "id" | "fullName" | "email" | "profileImage" | "lastSeenAt" | "avatarPresetId">
      > = {};
      const usersByName: Record<
        string,
        Pick<User, "id" | "fullName" | "email" | "profileImage" | "lastSeenAt" | "avatarPresetId">
      > = {};
      users.forEach((user) => {
        usersById[user.id] = user;
        if (user.fullName) {
          usersByName[user.fullName.trim().toLowerCase()] = user;
        }
      });
      const poDetailsByEventId: Record<number, { poId: number; status: string; qty: number }> = {};
      poItemsWithEvent.forEach(item => {
        if (item.calendarEventId) {
          poDetailsByEventId[item.calendarEventId] = {
            poId: item.poId,
            status: item.purchaseOrder?.status || "Pending",
            qty: item.orderQuantity,
          };
        }
      });

      const payload: any[] = events.map((ev) => {
        const resp: any = formatEventResponse(
          ev,
          ev.assignedTo ? usersById[ev.assignedTo] : undefined,
          ev.createdBy ? usersById[ev.createdBy] : undefined
        );
        if (poDetailsByEventId[ev.id]) {
          resp.linkedEntityType = "purchase_order";
          resp.linkedEntityId = poDetailsByEventId[ev.id].poId;
          resp.quantity = poDetailsByEventId[ev.id].qty;
          // PO expected-receive dates are reminders (no Draft/Pending chips)
          resp.type = "reminder";
          resp.statusOverride = null;
          resp.priority = null;
        }
        return resp;
      });

      // Map Sales Order Items to virtual events
      for (const item of soItems) {
        if (item.delivery_due_date) {
          payload.push({
            id: -(item.id * 10) - 1,
            type: "reminder",
            title: `SO: ${item.salesOrder?.sales_order_number || "N/A"} — Delivery`,
            description: `Delivery due for item: ${item.itemTitle}\nQty: ${item.quantity}\nCustomer: ${item.salesOrder?.customer_name || "N/A"}`,
            date: item.delivery_due_date,
            startTime: null,
            endTime: null,
            isFullDay: true,
            fullDay: true,
            priority: null,
            assignedUser: null,
            createdByUser: null,
            isCompleted: item.salesOrder?.status?.toLowerCase() === "completed",
            createdAt: item.salesOrder?.created_at || new Date(),
            updatedAt: item.salesOrder?.updated_at || new Date(),
            linkedEntityType: "sales_order",
            linkedEntityId: item.salesOrder?.id || null,
            statusOverride: null,
            quantity: item.quantity,
            customerName: item.salesOrder?.customer_name || null,
          });
        }
        if (item.ship_by_date) {
          payload.push({
            id: -(item.id * 10) - 5,
            type: "reminder",
            title: `SO: ${item.salesOrder?.sales_order_number || "N/A"} — Ship By`,
            description: `Ship-by date for item: ${item.itemTitle}\nQty: ${item.quantity}\nCustomer: ${item.salesOrder?.customer_name || "N/A"}`,
            date: item.ship_by_date,
            startTime: null,
            endTime: null,
            isFullDay: true,
            fullDay: true,
            priority: null,
            assignedUser: null,
            createdByUser: null,
            isCompleted: item.salesOrder?.status?.toLowerCase() === "completed",
            createdAt: item.salesOrder?.created_at || new Date(),
            updatedAt: item.salesOrder?.updated_at || new Date(),
            linkedEntityType: "sales_order",
            linkedEntityId: item.salesOrder?.id || null,
            statusOverride: null,
            quantity: item.quantity,
            customerName: item.salesOrder?.customer_name || null,
          });
        }
        if (item.production_due_date) {
          const spName = item.salesOrder?.sales_person?.trim();
          const spUser = spName ? usersByName[spName.toLowerCase()] : undefined;

          payload.push({
            id: -(item.id * 10) - 2,
            type: "task",
            title: `Production SO: ${item.salesOrder?.sales_order_number || "N/A"}`,
            description: `Production due for item: ${item.itemTitle}\nQty: ${item.quantity}`,
            date: item.production_due_date,
            startTime: null,
            endTime: null,
            isFullDay: true,
            fullDay: true,
            priority: "high",
            assignedUser: spUser ? formatUserBrief(spUser) : (spName ? { id: 0, fullName: spName } : null),
            assignedTo: spUser ? spUser.id : null,
            createdByUser: null,
            isCompleted: item.salesOrder?.status?.toLowerCase() === "completed",
            createdAt: item.salesOrder?.created_at || new Date(),
            updatedAt: item.salesOrder?.updated_at || new Date(),
            linkedEntityType: "sales_order",
            linkedEntityId: item.salesOrder?.id || null,
            statusOverride: item.salesOrder?.status || "Pending",
            quantity: item.quantity,
            customerName: item.salesOrder?.customer_name || null,
          });
        }
      }

      // Map Quotations to virtual events
      for (const q of quotations) {
        if (q.expiration_date) {
          payload.push({
            id: -(q.id * 10) - 3,
            type: "reminder",
            title: `Quote Expire: ${q.quotation_number}`,
            description: `Quotation validity expiry for Customer: ${q.customer_name || "N/A"}`,
            date: q.expiration_date,
            startTime: null,
            endTime: null,
            isFullDay: true,
            fullDay: true,
            priority: null,
            assignedUser: null,
            createdByUser: null,
            isCompleted: q.status?.toLowerCase() === "approved" || q.status?.toLowerCase() === "expired",
            createdAt: q.createdAt || new Date(),
            updatedAt: q.updatedAt || new Date(),
            linkedEntityType: "quotation",
            linkedEntityId: q.id,
            statusOverride: null,
            customerName: q.customer_name || null,
          });
        }
      }

      // Map Jobs to virtual events
      for (const job of jobs) {
        if (job.due_date) {
          let assignedUser: any = null;
          let assignedTo: number | null = null;

          let routing: any[] = [];
          const snap = (job as any).routing_snapshot ?? job.routingSnapshot;
          if (Array.isArray(snap)) {
            routing = snap;
          } else if (typeof snap === "string") {
            try { routing = JSON.parse(snap); } catch {}
          }

          const machinistIds: number[] = [];
          for (const op of routing) {
            const mId = op.assignedMachinistId ? Number(op.assignedMachinistId) : null;
            if (mId) {
              machinistIds.push(mId);
            } else if (op.assignedMachinistName?.trim()) {
              const matched = usersByName[op.assignedMachinistName.trim().toLowerCase()];
              if (matched) machinistIds.push(matched.id);
            }
          }

          if (machinistIds.length > 0) {
            assignedTo = machinistIds[0];
            const u = usersById[assignedTo];
            assignedUser = u ? formatUserBrief(u) : { id: assignedTo, fullName: "Machinist" };
          } else {
            const spName = job.item?.salesOrder?.sales_person?.trim();
            if (spName) {
              const spUser = usersByName[spName.toLowerCase()];
              if (spUser) {
                assignedTo = spUser.id;
                assignedUser = formatUserBrief(spUser);
              } else {
                assignedUser = { id: 0, fullName: spName };
              }
            }
          }

          payload.push({
            id: -(job.id * 10) - 4,
            type: "task",
            title: `Job ${job.job_number || `#${job.id}`}: Due`,
            description: `Job due for item: ${job.item?.itemTitle || "N/A"}\nStatus: ${job.status}\nNotes: ${job.job_notes || ""}`,
            date: job.due_date,
            startTime: null,
            endTime: null,
            isFullDay: true,
            fullDay: true,
            priority: job.priority?.toLowerCase() === "high" ? "high" : "medium",
            assignedUser,
            assignedTo,
            createdByUser: null,
            isCompleted: job.status?.toLowerCase() === "completed" || job.status?.toLowerCase() === "finished",
            createdAt: new Date(),
            updatedAt: new Date(),
            linkedEntityType: "job",
            linkedEntityId: job.id,
            statusOverride: job.status || "Pending",
            quantity: job.item?.quantity || null,
            customerName: job.item?.salesOrder?.customer_name || null,
          });
        }
      }

      // Approved leave (from calendar Absence requests) — only after line-manager approval
      const isAdminRole = currentUser?.role === "admin" || currentUser?.role === "director";
      let visibleMachinistIds: number[] = [];

      if (isAdminRole) {
        // Admins/directors see all approved absences
        visibleMachinistIds = [];
      } else {
        // Non-admins see only their own and their direct reports' absences
        const reportIds = await TeamOpsService.getHierarchyReportIds(userId);
        visibleMachinistIds = [userId, ...reportIds];
      }

      // Filter absences based on user permissions
      const filteredAbsences = isAdminRole
        ? approvedAbsences
        : approvedAbsences.filter(a => visibleMachinistIds.includes(a.machinistId));

      // Additionally, fetch ALL approved holidays from all machinists so machinists can see others' holidays
      const allApprovedHolidays = approvedAbsences.filter(a => a.absenceType === "holiday");

      // Combine: user's hierarchy absences + all holidays from everyone
      const combinedAbsences = isAdminRole
        ? approvedAbsences
        : [...new Map(
          [...filteredAbsences, ...allApprovedHolidays].map(a => [a.id, a])
        ).values()];

      const reviewerIds = [
        ...new Set(
          combinedAbsences.map((a) => a.reviewedBy).filter((id): id is number => !!id)
        ),
      ];
      const reviewersById: Record<number, string> = {};
      if (reviewerIds.length) {
        const reviewers = await userRepo.find({
          where: { id: In(reviewerIds) },
          select: ["id", "fullName"],
        });
        reviewers.forEach((u) => {
          reviewersById[u.id] = u.fullName || "Manager";
        });
      }

      const machinistIds = [
        ...new Set(
          combinedAbsences.map((a) => a.machinistId).filter((id): id is number => !!id)
        ),
      ];
      const machinistById = new Map<
        number,
        Pick<User, "id" | "fullName" | "email" | "profileImage" | "lastSeenAt" | "avatarPresetId">
      >();
      if (machinistIds.length) {
        const machinists = await userRepo.find({
          where: { id: In(machinistIds) },
          select: ["id", "fullName", "email", "profileImage", "lastSeenAt", "avatarPresetId"],
        });
        machinists.forEach((u) => machinistById.set(u.id, u));
      }

      const absenceEvents = await Promise.all(
        combinedAbsences.map((absence) => {
          const approvedByName = absence.reviewedBy
            ? reviewersById[absence.reviewedBy] || null
            : null;
          return formatAbsenceAsCalendarEvent(
            absence,
            approvedByName,
            machinistById.get(absence.machinistId) || null
          );
        })
      );
      payload.push(...absenceEvents);

      // PO expected receive dates — show even when no calendar_event_id was stored yet
      const eventIdsInPayload = new Set(
        payload.map((ev) => Number(ev.id)).filter((id) => Number.isFinite(id) && id > 0)
      );
      for (const item of poItemsWithDate) {
        const dateStr = item.expectedReceiveDate
          ? String(item.expectedReceiveDate).slice(0, 10)
          : "";
        if (!dateStr) continue;
        if (item.calendarEventId && eventIdsInPayload.has(Number(item.calendarEventId))) continue;

        const po = item.purchaseOrder;
        const recv = String(po?.receivingStatus || po?.status || "").toLowerCase();
        const isDone = recv === "received" || recv.includes("cancel");
        payload.push({
          id: -(2_000_000 + item.id),
          type: "reminder",
          title: `PO ${po?.poNumber || `#${item.poId}`}: ${item.itemDescription || item.itemNumber || "Item"}`,
          description: `Expected receive — ${item.itemDescription || item.itemNumber || "Item"}\nQty: ${item.orderQuantity || 0}\nPO: ${po?.poNumber || item.poId}`,
          date: dateStr,
          startTime: null,
          endTime: null,
          isFullDay: true,
          fullDay: true,
          priority: null,
          assignedUser: null,
          createdByUser: null,
          isCompleted: isDone,
          createdAt: new Date(),
          updatedAt: new Date(),
          linkedEntityType: "purchase_order",
          linkedEntityId: item.poId,
          statusOverride: null,
          quantity: item.orderQuantity || null,
        });
      }

      return res.json({ ok: true, events: payload });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async getOne(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(CalendarEvent);
      const event = await repo.findOne({ where: { id: Number(req.params.id) } });
      if (!event) {
        return res.status(404).json({ ok: false, message: "Event not found" });
      }
      const actorId = (req as any).userId;
      if (event.createdBy && Number(event.createdBy) !== Number(actorId)) {
        return res.status(403).json({ ok: false, message: "Only the creator can edit this event" });
      }

      const userRepo = AppDataSource.getRepository(User);
      let assignedUser:
        | Pick<User, "id" | "fullName" | "email" | "profileImage" | "lastSeenAt" | "avatarPresetId">
        | undefined;
      let creatorUser:
        | Pick<User, "id" | "fullName" | "email" | "profileImage" | "lastSeenAt" | "avatarPresetId">
        | undefined;
      if (event.assignedTo) {
        const u = await userRepo.findOne({
          where: { id: Number(event.assignedTo) },
          select: ["id", "fullName", "email", "profileImage", "lastSeenAt", "avatarPresetId"],
        });
        if (u) assignedUser = u;
      }
      if (event.createdBy) {
        const c = await userRepo.findOne({
          where: { id: Number(event.createdBy) },
          select: ["id", "fullName", "email", "profileImage", "lastSeenAt", "avatarPresetId"],
        });
        if (c) creatorUser = c;
      }

      return res.json({ ok: true, event: formatEventResponse(event, assignedUser, creatorUser) });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async update(req: Request, res: Response) {
    try {
      const rawId = Number(req.params.id);
      if (rawId < 0) {
        const absenceId = Math.abs(rawId) - 4_000_000;
        if (absenceId > 0) {
          req.params.id = String(absenceId);
          return machinistAbsenceController.update(req, res);
        }
      }
      const repo = AppDataSource.getRepository(CalendarEvent);
      const event = await repo.findOne({ where: { id: rawId } });
      if (!event) {
        return res.status(404).json({ ok: false, message: "Event not found" });
      }
      const actorId = (req as any).userId;
      const userRole = (req as any).userRole as string | undefined;
      const isCompletionOnly =
        (typeof req.body?.isCompleted === "boolean" || typeof req.body?.completed === "boolean") &&
        Object.keys(req.body).every((k) => k === "isCompleted" || k === "completed" || k === "statusOverride");
      const canComplete =
        Number(event.createdBy) === Number(actorId) ||
        Number(event.assignedTo) === Number(actorId) ||
        userRole === "director" ||
        userRole === "admin";

      if (isCompletionOnly && canComplete) {
        if (!event.isCompleted && (event.type === "event" || event.type === "appointment")) {
          const eventStart = event.date && event.startTime ? new Date(`${event.date}T${event.startTime}:00`) : null;
          if (eventStart && eventStart > new Date()) {
            return res.status(400).json({ ok: false, message: "Cannot mark this event complete before it starts" });
          }
        }

        const completedInput = parseBoolean(req.body.isCompleted ?? req.body.completed);
        if (completedInput !== null) {
          event.isCompleted = completedInput ? 1 : 0;
          event.completedAt = completedInput ? new Date() : undefined as any;
        }
        if (Object.prototype.hasOwnProperty.call(req.body, "statusOverride")) {
          const statusOverride = parseStatusOverride(req.body.statusOverride);
          if (statusOverride !== null) {
            event.statusOverride = statusOverride;
          }
          if (statusOverride === "finished") {
            event.isCompleted = 1;
            event.completedAt = new Date();
          }
        }
        await repo.save(event);
      } else {
        if (event.isCompleted === 1) {
          return res.status(403).json({ ok: false, message: "Completed events cannot be edited" });
        }
        if (event.createdBy && Number(event.createdBy) !== Number(actorId)) {
          return res.status(403).json({ ok: false, message: "Only the creator can edit this event" });
        }

        const { errors, data } = await normalizeEventPayload({ ...event, ...req.body }, event);
        if (errors.length) {
          return res.status(400).json({ ok: false, message: errors[0], errors });
        }

        repo.merge(event, data);
        await repo.save(event);
      }

      const userRepo = AppDataSource.getRepository(User);
      let assignedUser:
        | Pick<User, "id" | "fullName" | "email" | "profileImage" | "lastSeenAt" | "avatarPresetId">
        | undefined;
      let creatorUser:
        | Pick<User, "id" | "fullName" | "email" | "profileImage" | "lastSeenAt" | "avatarPresetId">
        | undefined;
      if (event.assignedTo) {
        const u = await userRepo.findOne({
          where: { id: Number(event.assignedTo) },
          select: ["id", "fullName", "email", "profileImage", "lastSeenAt", "avatarPresetId"],
        });
        if (u) assignedUser = u;
      }
      if (event.createdBy) {
        const c = await userRepo.findOne({
          where: { id: Number(event.createdBy) },
          select: ["id", "fullName", "email", "profileImage", "lastSeenAt", "avatarPresetId"],
        });
        if (c) creatorUser = c;
      }

      return res.json({
        ok: true,
        message: "Event updated successfully",
        event: formatEventResponse(event, assignedUser, creatorUser),
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async delete(req: Request, res: Response) {
    try {
      const rawId = Number(req.params.id);
      if (rawId < 0) {
        const absenceId = Math.abs(rawId) - 4_000_000;
        if (absenceId > 0) {
          req.params.id = String(absenceId);
          return machinistAbsenceController.remove(req, res);
        }
      }
      const repo = AppDataSource.getRepository(CalendarEvent);
      const event = await repo.findOne({ where: { id: rawId } });
      if (!event) {
        return res.status(404).json({ ok: false, message: "Event not found" });
      }
      const actorId = (req as any).userId;
      if (event.createdBy && Number(event.createdBy) !== Number(actorId)) {
        return res.status(403).json({ ok: false, message: "Only the creator can delete this event" });
      }
      await repo.remove(event);
      await broadcastEventNotification(event, "deleted", actorId);
      return res.json({ ok: true, message: "Event deleted successfully" });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async search(req: Request, res: Response) {
    try {
      const q = String(req.query.q || "").trim().toLowerCase();
      const repo = AppDataSource.getRepository(CalendarEvent);
      const events = await repo.find({ order: { date: "DESC", createdAt: "DESC" } });

      const assignedIds = events.map((e) => e.assignedTo).filter(Boolean) as number[];
      const createdByIds = events.map((e) => e.createdBy).filter(Boolean) as number[];
      const allUserIds = Array.from(new Set([...assignedIds, ...createdByIds]));
      const usersById: Record<
        number,
        Pick<User, "id" | "fullName" | "email" | "profileImage" | "lastSeenAt" | "avatarPresetId">
      > = {};
      if (allUserIds.length) {
        const userRepo = AppDataSource.getRepository(User);
        const users = await userRepo.find({
          where: { id: In(allUserIds) },
          select: ["id", "fullName", "email", "profileImage", "lastSeenAt", "avatarPresetId"],
        });
        users.forEach((u) => (usersById[u.id] = u));
      }

      const formatted = events.map((ev) =>
        formatEventResponse(
          ev,
          ev.assignedTo ? usersById[ev.assignedTo] : undefined,
          ev.createdBy ? usersById[ev.createdBy] : undefined
        )
      );

      const filtered = q
        ? formatted.filter((ev) => {
          const haystack = [
            ev.title,
            ev.description,
            ev.location,
            ev.assignedUser?.fullName,
            ev.type,
          ]
            .join(" ")
            .toLowerCase();
          return haystack.includes(q);
        })
        : formatted;

      return res.json({ ok: true, events: filtered });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async testEmail(req: Request, res: Response) {
    try {
      const {
        to,
        title = "Test Task",
        date = new Date().toISOString().slice(0, 10),
        time = "09:00",
        reminder = 5,
        user = "Tester",
      } = req.body || {};
      if (!to) return res.status(400).json({ ok: false, message: "Missing 'to' email" });

      const subject = `Test Reminder: ${title} `;
      const text = `Hello ${user},

This is a test email from the MRP Calendar.

  Task: ${title}
Date: ${date}
Time: ${time}
Reminder: ${reminder} minutes before`;

      const ok = await sendMailSafe({
        from: process.env.SMTP_FROM || (process.env.SMTP_USER as string),
        to,
        subject,
        text,
      }, "calendar_event");
      if (!ok) {
        return res.status(500).json({ ok: false, message: "SMTP not configured or send failed" });
      }

      return res.json({ ok: true, message: `Test email sent to ${to} ` });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async sendDailySummary(req: Request, res: Response) {
    try {
      const testTo = (req.body?.to || req.query?.to) as string | undefined;
      await sendDailyCalendarSummary(new Date(), testTo);
      return res.json({
        ok: true,
        message: testTo
          ? `Daily summary test email sent to ${testTo}`
          : "Daily summary sent to all users",
      });
    } catch (err: any) {
      console.error("Daily summary send failed:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },
};


