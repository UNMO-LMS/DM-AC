import { Request, Response } from "express";
import { MAX_JOB_MONITORING_ORDER_IDS } from "../services/salesOrderJobMonitoringExport.logic";
import { buildSalesOrderJobMonitoringCsv } from "../services/salesOrderJobMonitoringExport.service";

function exportFilenameStamp(date = new Date()): string {
  const datePart = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
  const timePart = [
    String(date.getHours()).padStart(2, "0"),
    String(date.getMinutes()).padStart(2, "0"),
  ].join("-");
  return `${datePart}_${timePart}`;
}

export async function exportSalesOrderJobMonitoringCsvHandler(req: Request, res: Response) {
  try {
    const raw = req.body?.orderIds;
    if (!Array.isArray(raw) || raw.length === 0) {
      return res.status(400).json({ ok: false, message: "orderIds array is required" });
    }

    const orderIds = [
      ...new Set(
        raw
          .map((id: unknown) => Number(id))
          .filter((id) => Number.isFinite(id) && id > 0)
      ),
    ];

    if (!orderIds.length) {
      return res.status(400).json({ ok: false, message: "No valid order IDs" });
    }

    if (orderIds.length > MAX_JOB_MONITORING_ORDER_IDS) {
      return res.status(400).json({
        ok: false,
        message: `Export is limited to ${MAX_JOB_MONITORING_ORDER_IDS} sales orders per request`,
      });
    }

    const started = Date.now();
    const { csv, rowCount } = await buildSalesOrderJobMonitoringCsv(orderIds);
    const elapsedMs = Date.now() - started;

    console.log(
      `[sales-order job-monitoring export] orders=${orderIds.length} rows=${rowCount} ms=${elapsedMs}`
    );

    const filename = `Sales_Orders_Export_${exportFilenameStamp()}.csv`;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("X-Export-Row-Count", String(rowCount));
    res.setHeader("X-Export-Elapsed-Ms", String(elapsedMs));
    return res.send(csv);
  } catch (err) {
    console.error("[sales-order job-monitoring export]", err);
    return res.status(500).json({ ok: false, message: "Failed to generate export" });
  }
}