import { Request, Response } from "express";
import { validateReportDateRange } from "../services/salesOrderReportDateRange";
import { generateEmployeeReportPdfBuffer, reportPdfFilename } from "../services/employeeReport.service";

export const getEmployeeReportPdf = async (req: Request, res: Response) => {
  try {
    const start = String(req.query.start_date || "").trim();
    const end = String(req.query.end_date || "").trim();
    if (!start || !end) {
      return res.status(400).json({ ok: false, message: "start_date and end_date are required (YYYY-MM-DD)" });
    }
    const validated = validateReportDateRange(start, end);
    if ("error" in validated) {
      return res.status(400).json({ ok: false, message: validated.error });
    }
    const pdfBuffer = await generateEmployeeReportPdfBuffer(validated.startDate, validated.endDate);
    const filename = reportPdfFilename(validated.startDate, validated.endDate);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.send(pdfBuffer);
  } catch (error: any) {
    console.error("Failed to generate employee report PDF:", error);
    return res.status(500).json({ ok: false, message: "Failed to generate report PDF" });
  }
};
