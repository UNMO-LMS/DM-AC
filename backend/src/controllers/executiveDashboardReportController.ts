import { Request, Response } from "express";
import {
  executiveDashboardPdfFilename,
  generateExecutiveDashboardPdfBuffer,
} from "../services/executiveDashboardReport.service";

export const getExecutiveDashboardReportPdf = async (req: Request, res: Response) => {
  try {
    const start = String(req.query.start_date || "").trim();
    const end = String(req.query.end_date || "").trim();
    const { validateReportDateRange, startOfCurrentMonthLondon, todayLondonDateString } = await import(
      "../services/salesOrderReportDateRange"
    );
    let startDate = start;
    let endDate = end;
    if (startDate && endDate) {
      const validated = validateReportDateRange(startDate, endDate);
      if ("error" in validated) {
        return res.status(400).json({ ok: false, message: validated.error });
      }
      startDate = validated.startDate;
      endDate = validated.endDate;
    } else {
      startDate = startOfCurrentMonthLondon();
      endDate = todayLondonDateString();
    }

    const pdfBuffer = await generateExecutiveDashboardPdfBuffer(startDate, endDate);
    const filename = executiveDashboardPdfFilename(startDate, endDate);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.send(pdfBuffer);
  } catch (error: any) {
    console.error("Failed to generate executive dashboard PDF:", error);
    return res.status(500).json({ ok: false, message: "Failed to generate dashboard PDF" });
  }
};
