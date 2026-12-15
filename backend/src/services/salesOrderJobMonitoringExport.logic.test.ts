import {
  aggregateOperationsForProductionJobs,
  formatExportDateDdMmYyyy,
  isTopLevelProductionJob,
  rollupBuiltShipped,
  sanitizeCsvCell,
  type JobLike,
} from "./salesOrderJobMonitoringExport.logic";
import {
  buildJobMonitoringExportRows,
  JOB_MONITORING_EXPORT_COLUMNS,
} from "./salesOrderJobMonitoringExport.columns";
import { jobMonitoringRowsToCsv } from "./salesOrderJobMonitoringCsv";

function columnValue(rowIndex: number, header: string): string {
  const rows = (global as any).__lastExportRows as ReturnType<typeof buildJobMonitoringExportRows>;
  const col = JOB_MONITORING_EXPORT_COLUMNS.find((c) => c.header === header);
  if (!col || !rows?.[rowIndex]) return "";
  return String(col.getter(rows[rowIndex]) ?? "");
}

describe("salesOrderJobMonitoringExport logic", () => {
  const baseOrder = {
    id: 10,
    sales_order_number: "SO-10",
    customer_name: "Acme",
    status: "in progress",
    created_at: "2026-03-15T10:00:00.000Z",
    tax_amount: 0,
    currency_code: "GBP",
  };

  it("caps built and shipped quantities at line quantity for multiple production jobs", () => {
    const jobs: JobLike[] = [
      { id: 1, job_type: "Production", produced_qty: 40, shipped_qty: 30 },
      { id: 2, job_type: "Production", produced_qty: 50, shipped_qty: 20 },
    ];
    expect(rollupBuiltShipped(jobs, 60)).toEqual({ built: 60, shipped: 50, remaining: 0 });
  });

  it("returns zeros and blank job fields when a line has no production jobs", () => {
    const rows = buildJobMonitoringExportRows(
      [
        {
          ...baseOrder,
          items: [{ id: 100, itemTitle: "Widget", quantity: 5, price: 10, total: 50 }],
        },
      ],
      { 100: [] }
    );
    (global as any).__lastExportRows = rows;
    expect(columnValue(0, "Qty Built")).toBe("0");
    expect(columnValue(0, "Qty Shipped")).toBe("0");
    expect(columnValue(0, "Qty Remaining")).toBe("5");
    expect(columnValue(0, "Job Number(s)")).toBe("");
    expect(columnValue(0, "Job Status")).toBe("");
  });

  it("ignores child operation jobs for quantity rollups", () => {
    const jobs: JobLike[] = [
      { id: 1, job_type: "Production", produced_qty: 10, shipped_qty: 4 },
      {
        id: 2,
        job_type: "Scheduling",
        parentJobId: 1,
        job_notes: "Operation: Mill (seq)\nSequence: 1",
        produced_qty: 99,
        shipped_qty: 99,
      },
    ];
    expect(rollupBuiltShipped(jobs.filter(isTopLevelProductionJob), 20)).toEqual({
      built: 10,
      shipped: 4,
      remaining: 10,
    });
  });

  it("exports cancelled orders with status and line data", () => {
    const rows = buildJobMonitoringExportRows(
      [
        {
          ...baseOrder,
          status: "cancelled",
          items: [{ id: 1, itemTitle: "Part", quantity: 1, price: 5, total: 5 }],
        },
      ],
      { 1: [] }
    );
    (global as any).__lastExportRows = rows;
    expect(columnValue(0, "SO Status")).toBe("Cancelled");
    expect(columnValue(0, "Line Title")).toBe("Part");
  });

  it("emits one sparse row when an order has no lines", () => {
    const rows = buildJobMonitoringExportRows([{ ...baseOrder, items: [] }], {});
    expect(rows).toHaveLength(1);
    expect(rows[0].line).toBeNull();
    (global as any).__lastExportRows = rows;
    expect(columnValue(0, "SO Number")).toBe("SO-10");
    expect(columnValue(0, "Line Title")).toBe("");
  });

  it("marks subcontracted lines and still rolls up production job produced_qty", () => {
    const jobs: JobLike[] = [
      { id: 7, job_type: "Production", produced_qty: 3, shipped_qty: 1, status: "Active" },
    ];
    const rows = buildJobMonitoringExportRows(
      [
        {
          ...baseOrder,
          items: [
            {
              id: 50,
              itemTitle: "Sub part",
              quantity: 5,
              price: 2,
              total: 10,
              is_subcontracted: true,
            },
          ],
        },
      ],
      { 50: jobs }
    );
    (global as any).__lastExportRows = rows;
    expect(columnValue(0, "Subcontracted (Y/N)")).toBe("Y");
    expect(columnValue(0, "Qty Built")).toBe("3");
  });

  it("aggregates operations complete and current operation from parent jobs", () => {
    const allJobs: JobLike[] = [
      { id: 1, job_type: "Production", status: "Active" },
      {
        id: 11,
        job_type: "Scheduling",
        parentJobId: 1,
        job_notes: "Operation: Cut (A)\nSequence: 1",
        status: "Completed",
        ordered_qty: 1,
        produced_qty: 1,
      },
      {
        id: 12,
        job_type: "Scheduling",
        parentJobId: 1,
        job_notes: "Operation: Weld (B)\nSequence: 2",
        status: "Active",
      },
    ];
    const agg = aggregateOperationsForProductionJobs([allJobs[0]], allJobs);
    expect(agg.opsLabel).toBe("1/2");
    expect(agg.currentOperation).toBe("Weld");
  });

  it("sanitizes CSV formula injection prefixes", () => {
    expect(sanitizeCsvCell("=1+1")).toBe("'=1+1");
    expect(sanitizeCsvCell("+123")).toBe("'+123");
    expect(sanitizeCsvCell("-5")).toBe("'-5");
    expect(sanitizeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(sanitizeCsvCell("normal")).toBe("normal");
  });

  it("formats dates as dd/mm/yyyy", () => {
    expect(formatExportDateDdMmYyyy("2026-01-09")).toBe("09/01/2026");
    expect(formatExportDateDdMmYyyy(new Date("2026-12-31T00:00:00.000Z"))).toBe("31/12/2026");
  });

  it("writes UTF-8 BOM and guarded cells in CSV output", () => {
    const rows = buildJobMonitoringExportRows(
      [
        {
          ...baseOrder,
          customer_po: "=evil",
          items: [{ id: 1, itemTitle: "Item", quantity: 1, price: 1, total: 1 }],
        },
      ],
      { 1: [] }
    );
    const csv = jobMonitoringRowsToCsv(rows);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("'=evil");
  });

  it("excludes Sales Person, Currency, Order Includes VAT, Operations Complete, and Current Operation columns", () => {
    const headers = JOB_MONITORING_EXPORT_COLUMNS.map((c) => c.header);
    expect(headers).toHaveLength(21);
    expect(headers).not.toContain("Sales Person");
    expect(headers).not.toContain("Currency");
    expect(headers).not.toContain("Order Includes VAT (Y/N)");
    expect(headers).not.toContain("Operations Complete");
    expect(headers).not.toContain("Current Operation");
  });
});