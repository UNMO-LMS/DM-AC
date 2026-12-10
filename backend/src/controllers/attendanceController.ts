import { Request, Response } from "express";
import { AttendanceService } from "../services/attendanceService";
import { fetchWeeklyAttendanceData, buildReactAttendanceEmail } from "../services/attendanceEmailData.service";

export async function getAttendanceOverview(req: Request, res: Response) {
  try {
    const raw = String(req.query.period || "month").toLowerCase();
    const period = raw === "day" || raw === "week" || raw === "month" ? raw : "month";
    const data = await AttendanceService.getOverview({
      period,
      date: typeof req.query.date === "string" ? req.query.date : undefined,
      search: typeof req.query.search === "string" ? req.query.search : undefined,
      department: typeof req.query.department === "string" ? req.query.department : undefined,
      role: typeof req.query.role === "string" ? req.query.role : undefined,
    });
    return res.json({ ok: true, ...data });
  } catch (err: any) {
    console.error("[Attendance] overview error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to load attendance" });
  }
}

export async function getAttendanceEmployeeDetail(req: Request, res: Response) {
  try {
    const userId = Number(req.params.userId);
    if (!userId || Number.isNaN(userId)) {
      return res.status(400).json({ ok: false, message: "Invalid employee id" });
    }
    const raw = String(req.query.period || "month").toLowerCase();
    const period = raw === "day" || raw === "week" || raw === "month" ? raw : "month";
    const data = await AttendanceService.getEmployeeDetail({
      userId,
      period,
      date: typeof req.query.date === "string" ? req.query.date : undefined,
    });
    return res.json({ ok: true, ...data });
  } catch (err: any) {
    const msg = err?.message || "Failed to load attendance detail";
    const status = msg === "Employee not found" ? 404 : 500;
    console.error("[Attendance] employee detail error:", err);
    return res.status(status).json({ ok: false, message: msg });
  }
}

export async function getAttendanceEmailPreview(req: Request, res: Response) {
  try {
    const targetDate = req.query.date ? new Date(String(req.query.date)) : new Date();
    const data = await fetchWeeklyAttendanceData(targetDate);
    const { html } = await buildReactAttendanceEmail(data);
    res.setHeader("Content-Type", "text/html");
    return res.send(html);
  } catch (err: any) {
    console.error("[Attendance] email preview error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to render attendance email" });
  }
}
