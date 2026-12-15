import { sanitizeCsvCell } from "./salesOrderJobMonitoringExport.logic";
import {
  JOB_MONITORING_EXPORT_COLUMNS,
  type JobMonitoringExportRow,
} from "./salesOrderJobMonitoringExport.columns";

function escapeCsvField(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function jobMonitoringRowsToCsv(rows: JobMonitoringExportRow[]): string {
  const headerLine = JOB_MONITORING_EXPORT_COLUMNS.map((c) =>
    escapeCsvField(sanitizeCsvCell(c.header))
  ).join(",");

  const bodyLines = rows.map((row) =>
    JOB_MONITORING_EXPORT_COLUMNS.map((col) => {
      const raw = col.getter(row);
      const safe = sanitizeCsvCell(raw);
      return escapeCsvField(safe);
    }).join(",")
  );

  return `\uFEFF${[headerLine, ...bodyLines].join("\n")}`;
}