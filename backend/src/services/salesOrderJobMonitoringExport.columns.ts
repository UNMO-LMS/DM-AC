import {
  formatExportDateDdMmYyyy,
  formatJobNumber,
  isTopLevelProductionJob,
  joinDistinctSemi,
  rollupBuiltShipped,
  type JobLike,
} from "./salesOrderJobMonitoringExport.logic";

export type JobMonitoringOrderSlice = {
  id: number;
  sales_order_number?: string | null;
  customer_po?: string | null;
  status?: string | null;
  created_at?: Date | string | null;
  sales_person?: string | null;
  currency_code?: string | null;
  tax_amount?: number | string | null;
  customer?: { customerName?: string } | null;
  customer_name?: string | null;
};

export type JobMonitoringLineSlice = {
  id: number;
  itemTitle?: string | null;
  itemSubtitle?: string | null;
  quantity?: number | null;
  price?: number | string | null;
  total?: number | string | null;
  ordered_date?: string | null;
  production_due_date?: string | null;
  ship_by_date?: string | null;
  delivery_due_date?: string | null;
  is_subcontracted?: boolean | null;
};

export type JobMonitoringExportRow = {
  order: JobMonitoringOrderSlice;
  line: JobMonitoringLineSlice | null;
  lineNo: number | null;
  productionJobs: JobLike[];
  allItemJobs: JobLike[];
};

function formatStatusLabel(raw?: string | null): string {
  if (!raw) return "";
  return String(raw)
    .replace(/_/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function customerName(order: JobMonitoringOrderSlice): string {
  return order.customer?.customerName || order.customer_name || "";
}

function plainMoney(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  return n.toFixed(2);
}

function plainQty(value: number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  return String(Math.round(n));
}

export type JobMonitoringColumnDef = {
  key: string;
  header: string;
  getter: (row: JobMonitoringExportRow) => string | number | null | undefined;
};

export const JOB_MONITORING_EXPORT_COLUMNS: JobMonitoringColumnDef[] = [
  {
    key: "soNumber",
    header: "SO Number",
    getter: (r) => r.order.sales_order_number || `SO-${r.order.id}`,
  },
  {
    key: "customer",
    header: "Customer",
    getter: (r) => customerName(r.order),
  },
  {
    key: "customerPo",
    header: "Customer PO",
    getter: (r) => r.order.customer_po || "",
  },
  {
    key: "soStatus",
    header: "SO Status",
    getter: (r) => formatStatusLabel(r.order.status),
  },
  {
    key: "soCreatedDate",
    header: "SO Created Date",
    getter: (r) => formatExportDateDdMmYyyy(r.order.created_at),
  },
  {
    key: "lineNo",
    header: "Line No.",
    getter: (r) => (r.lineNo != null ? String(r.lineNo) : ""),
  },
  {
    key: "lineTitle",
    header: "Line Title",
    getter: (r) => r.line?.itemTitle || "",
  },
  {
    key: "lineDescription",
    header: "Line Description",
    getter: (r) => r.line?.itemSubtitle || "",
  },
  {
    key: "qtyOrdered",
    header: "Qty Ordered",
    getter: (r) => plainQty(r.line?.quantity ?? null),
  },
  {
    key: "qtyBuilt",
    header: "Qty Built",
    getter: (r) => {
      if (!r.line) return "";
      const { built } = rollupBuiltShipped(r.productionJobs, Number(r.line.quantity || 0));
      return plainQty(built);
    },
  },
  {
    key: "qtyRemaining",
    header: "Qty Remaining",
    getter: (r) => {
      if (!r.line) return "";
      const { remaining } = rollupBuiltShipped(r.productionJobs, Number(r.line.quantity || 0));
      return plainQty(remaining);
    },
  },
  {
    key: "qtyShipped",
    header: "Qty Shipped",
    getter: (r) => {
      if (!r.line) return "";
      const { shipped } = rollupBuiltShipped(r.productionJobs, Number(r.line.quantity || 0));
      return plainQty(shipped);
    },
  },
  {
    key: "unitPrice",
    header: "Unit Price (ex VAT)",
    getter: (r) => plainMoney(r.line?.price ?? null),
  },
  {
    key: "lineValue",
    header: "Line Value (ex VAT)",
    getter: (r) => plainMoney(r.line?.total ?? null),
  },
  {
    key: "lineOrderedDate",
    header: "Line Ordered Date",
    getter: (r) => formatExportDateDdMmYyyy(r.line?.ordered_date),
  },
  {
    key: "productionDueDate",
    header: "Production Due Date",
    getter: (r) => formatExportDateDdMmYyyy(r.line?.production_due_date),
  },
  {
    key: "shipByDate",
    header: "Ship By Date",
    getter: (r) => formatExportDateDdMmYyyy(r.line?.ship_by_date),
  },
  {
    key: "deliveryDueDate",
    header: "Delivery Due Date",
    getter: (r) => formatExportDateDdMmYyyy(r.line?.delivery_due_date),
  },
  {
    key: "jobNumbers",
    header: "Job Number(s)",
    getter: (r) => joinDistinctSemi(r.productionJobs.map(formatJobNumber)),
  },
  {
    key: "jobStatus",
    header: "Job Status",
    getter: (r) =>
      joinDistinctSemi(r.productionJobs.map((j) => String(j.status || "").trim()).filter(Boolean)),
  },
  {
    key: "subcontracted",
    header: "Subcontracted (Y/N)",
    getter: (r) => (r.line?.is_subcontracted ? "Y" : r.line ? "N" : ""),
  },
];

export function buildJobMonitoringExportRows(
  orders: Array<JobMonitoringOrderSlice & { items?: JobMonitoringLineSlice[] }>,
  jobsByItemId: Record<number, JobLike[]>
): JobMonitoringExportRow[] {
  const rows: JobMonitoringExportRow[] = [];
  for (const order of orders) {
    const items = order.items?.length ? order.items : [null];
    let lineIndex = 0;
    for (const line of items) {
      lineIndex += 1;
      const allItemJobs = line ? jobsByItemId[line.id] || [] : [];
      const productionJobs = allItemJobs.filter(isTopLevelProductionJob);
      rows.push({
        order,
        line,
        lineNo: line ? lineIndex : null,
        productionJobs,
        allItemJobs,
      });
    }
  }
  return rows;
}