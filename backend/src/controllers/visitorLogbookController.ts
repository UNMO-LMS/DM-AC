import { Request, Response } from "express";
import { Between, LessThanOrEqual, MoreThanOrEqual } from "typeorm";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { AppDataSource } from "../config/data-source";
import { VisitorLogbookEntry } from "../entity/VisitorLogbookEntry";
import { User } from "../entity/User";

const UK_TZ = "Europe/London";

function getUKDateStr(date: Date = new Date()): string {
  return formatInTimeZone(date, UK_TZ, "yyyy-MM-dd");
}

function parseUKTime(dateStr: string, timeStr: string): Date {
  const t = String(timeStr || "00:00").trim();
  const parts = t.split(":");
  const h = parts[0] ? parseInt(parts[0], 10) : 0;
  const m = parts[1] ? parseInt(parts[1], 10) : 0;
  const s = parts[2] ? parseInt(parts[2], 10) : 0;
  const time = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return fromZonedTime(`${dateStr} ${time}`, UK_TZ);
}

function formatUKTime(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return formatInTimeZone(d, UK_TZ, "HH:mm");
}

function normalizeTimeInput(value: unknown): string | null {
  if (value == null) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  if (raw.includes("T")) {
    const timePart = raw.split("T")[1]?.slice(0, 8) || "";
    return timePart.slice(0, 5) || null;
  }
  return raw.slice(0, 5);
}

function serializeEntry(entry: VisitorLogbookEntry, includeSignature = false) {
  const timeOutDisplay = formatUKTime(entry.timeOut);
  return {
    id: entry.id,
    visitor_name: entry.visitorName,
    company: entry.company,
    reason_for_visit: entry.reasonForVisit,
    time_in: entry.timeIn,
    time_out: entry.timeOut,
    time_in_display: formatUKTime(entry.timeIn),
    time_out_display: timeOutDisplay,
    meeting_with: entry.meetingWith,
    has_signature: Boolean(entry.signatureData),
    signature_data: includeSignature ? entry.signatureData : undefined,
    visit_date: entry.visitDate,
    created_at: entry.createdAt,
  };
}

async function canViewEntryDetails(req: Request, entry: VisitorLogbookEntry): Promise<boolean> {
  const userId = (req as any).userId as number | undefined;
  if (!userId) {
    return entry.visitDate === getUKDateStr();
  }
  const user = await AppDataSource.getRepository(User).findOne({
    where: { id: userId },
    select: ["id", "role"],
  });
  return user?.role === "director" || user?.role === "admin" || entry.visitDate === getUKDateStr();
}

export async function createEntry(req: Request, res: Response) {
  try {
    const {
      visitor_name,
      company,
      reason_for_visit,
      time_in,
      time_out,
      meeting_with,
      signature_data,
    } = req.body as {
      visitor_name?: string;
      company?: string;
      reason_for_visit?: string;
      time_in?: string;
      time_out?: string | null;
      meeting_with?: string;
      signature_data?: string;
    };

    const name = (visitor_name || "").trim();
    if (!name) {
      return res.status(400).json({ ok: false, message: "Name is required." });
    }

    const visitDate =
      (req.body.visit_date as string)?.trim() || getUKDateStr();
    const timeInRaw = normalizeTimeInput(time_in) || formatInTimeZone(new Date(), UK_TZ, "HH:mm");
    const timeIn = parseUKTime(visitDate, timeInRaw);

    let timeOut: Date | null = null;
    const timeOutRaw = normalizeTimeInput(time_out);
    if (timeOutRaw) {
      timeOut = parseUKTime(visitDate, timeOutRaw);
      if (Number.isNaN(timeOut.getTime())) {
        return res.status(400).json({ ok: false, message: "Invalid time out." });
      }
    }

    const repo = AppDataSource.getRepository(VisitorLogbookEntry);
    const entry = repo.create({
      visitorName: name,
      company: (company || "").trim() || null,
      reasonForVisit: (reason_for_visit || "").trim() || null,
      timeIn,
      timeOut,
      meetingWith: (meeting_with || "").trim() || null,
      signatureData: signature_data || null,
      visitDate,
    });
    const saved = await repo.save(entry);

    return res.json({
      ok: true,
      message: "Submitted successfully.",
      entry: serializeEntry(saved),
    });
  } catch (err) {
    console.error("[VisitorLogbook] createEntry error:", err);
    return res.status(500).json({ ok: false, message: "Failed to save logbook entry." });
  }
}

export async function listToday(_req: Request, res: Response) {
  try {
    const visitDate = getUKDateStr();
    const repo = AppDataSource.getRepository(VisitorLogbookEntry);
    const entries = await repo.find({
      where: { visitDate },
      order: { timeIn: "DESC" },
    });
    return res.json({
      ok: true,
      visit_date: visitDate,
      entries: entries.map(entry => serializeEntry(entry)),
    });
  } catch (err) {
    console.error("[VisitorLogbook] listToday error:", err);
    return res.status(500).json({ ok: false, message: "Failed to load today's logbook." });
  }
}

export async function getEntry(req: Request, res: Response) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ ok: false, message: "Invalid entry id." });
    }

    const repo = AppDataSource.getRepository(VisitorLogbookEntry);
    const entry = await repo.findOne({ where: { id } });
    if (!entry) {
      return res.status(404).json({ ok: false, message: "Entry not found." });
    }

    const allowed = await canViewEntryDetails(req, entry);
    if (!allowed) {
      return res.status(403).json({ ok: false, message: "Not available." });
    }

    return res.json({
      ok: true,
      entry: serializeEntry(entry, true),
    });
  } catch (err) {
    console.error("[VisitorLogbook] getEntry error:", err);
    return res.status(500).json({ ok: false, message: "Failed to load entry." });
  }
}

export async function listRecords(req: Request, res: Response) {
  try {
    const from = (req.query.from as string) || undefined;
    const to = (req.query.to as string) || undefined;
    const repo = AppDataSource.getRepository(VisitorLogbookEntry);

    let where: any = {};
    if (from && to) {
      where = { visitDate: Between(from, to) };
    } else if (from) {
      where = { visitDate: MoreThanOrEqual(from) };
    } else if (to) {
      where = { visitDate: LessThanOrEqual(to) };
    }

    const entries = await repo.find({
      where,
      order: { visitDate: "DESC", timeIn: "DESC" },
    });

    return res.json({
      ok: true,
      entries: entries.map(entry => serializeEntry(entry)),
    });
  } catch (err) {
    console.error("[VisitorLogbook] listRecords error:", err);
    return res.status(500).json({ ok: false, message: "Failed to load logbook records." });
  }
}
