import { AppDataSource } from "../config/data-source";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

interface MonthSlot {
  ym: string;
  name: string;
}

function lastMonths(count: number): MonthSlot[] {
  const slots: MonthSlot[] = [];
  const now = new Date();
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    slots.push({ ym, name: MONTH_NAMES[d.getMonth()] });
  }
  return slots;
}

function windowStart(count: number): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - (count - 1), 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01 00:00:00`;
}

async function safeQuery<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  try {
    return await AppDataSource.query(sql, params);
  } catch (err) {
    console.warn("[DashboardReport] query failed:", (err as any)?.message);
    return [];
  }
}

async function count(sql: string, params: any[] = []): Promise<number> {
  const rows = await safeQuery<{ c: number }>(sql, params);
  return Number(rows?.[0]?.c ?? 0);
}

function toMap(rows: Array<{ ym: string; v: any }>): Record<string, number> {
  const map: Record<string, number> = {};
  for (const r of rows) map[r.ym] = Number(r.v) || 0;
  return map;
}

export type DashboardMonthlyPoint = {
  name: string;
  ym: string;
  sales: number;
  quoted: number;
  purchase: number;
  production: number;
  itemsCreated: number;
};

export type DashboardReportSnapshot = {
  kpis: {
    totalCustomers: number;
    totalQuotations: number;
    totalSalesOrders: number;
    totalPurchaseOrders: number;
    activeJobs: number;
    inventoryValue: number;
    deltas: {
      customers: string;
      quotations: string;
      salesOrders: string;
      purchaseOrders: string;
      jobs: string;
      inventory: string;
    };
  };
  monthly: DashboardMonthlyPoint[];
  pending: {
    quotations: number;
    rfqs: number;
    pos: number;
    so: number;
    lowStock: number;
    overdueJobs: number;
  };
  poReviewRows: Array<{ label: string; value: number }>;
  productionReviewRows: Array<{ label: string; value: number }>;
};

export async function loadDashboardReportSnapshot(): Promise<DashboardReportSnapshot> {
  const months = lastMonths(12);
  const since = windowStart(12);

  const [
    totalCustomers,
    totalQuotations,
    totalSalesOrders,
    totalPurchaseOrders,
    activeJobs,
  ] = await Promise.all([
    count("SELECT COUNT(*) c FROM customers"),
    count("SELECT COUNT(*) c FROM quotations"),
    count("SELECT COUNT(*) c FROM sales_orders"),
    count("SELECT COUNT(*) c FROM purchase_orders"),
    count(
      "SELECT COUNT(*) c FROM sales_order_item_jobs WHERE LOWER(COALESCE(status,'')) NOT IN ('completed','cancelled','closed','done') AND (job_type = 'Production' OR job_type IS NULL) AND (job_notes IS NULL OR job_notes NOT LIKE '%Operation:%')"
    ),
  ]);

  const now = new Date();
  const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
  const endOfLastMonthStr = `${endOfLastMonth.getFullYear()}-${String(endOfLastMonth.getMonth() + 1).padStart(2, "0")}-${String(endOfLastMonth.getDate()).padStart(2, "0")} 23:59:59`;

  const [custLastMonth, quoteLastMonth, soLastMonth, poLastMonth, jobLastMonth] = await Promise.all([
    count("SELECT COUNT(*) c FROM customers WHERE createdAt <= ?", [endOfLastMonthStr]),
    count("SELECT COUNT(*) c FROM quotations WHERE createdAt <= ?", [endOfLastMonthStr]),
    count("SELECT COUNT(*) c FROM sales_orders WHERE created_at <= ?", [endOfLastMonthStr]),
    count("SELECT COUNT(*) c FROM purchase_orders WHERE created_at <= ?", [endOfLastMonthStr]),
    count(
      "SELECT COUNT(*) c FROM sales_order_item_jobs WHERE created_at <= ? AND LOWER(COALESCE(status,'')) NOT IN ('completed','cancelled','closed','done') AND (job_type = 'Production' OR job_type IS NULL) AND (job_notes IS NULL OR job_notes NOT LIKE '%Operation:%')",
      [endOfLastMonthStr]
    ),
  ]);

  const calcCumPercent = (current: number, previous: number) => {
    if (previous <= 0) return current > 0 ? "+100.0%" : "0.0%";
    const diff = ((current - previous) / previous) * 100;
    return `${diff >= 0 ? "+" : ""}${diff.toFixed(1)}%`;
  };

  const invRows = await safeQuery<{ v: any }>(
    `SELECT SUM(inv.quantity_on_hand * COALESCE(NULLIF(it.default_unit_price, 0), it.perUnitPrice, 0)) v
       FROM item_inventory inv
       LEFT JOIN items it ON it.id = inv.item_id
      WHERE COALESCE(it.is_group, 0) = 0`
  );
  const inventoryValue = Math.round(Number(invRows?.[0]?.v ?? 0));

  const monthlyCount = (table: string, dateCol: string, whereExtra: string = "") =>
    safeQuery<{ ym: string; v: any }>(
      `SELECT DATE_FORMAT(${dateCol}, '%Y-%m') ym, COUNT(*) v
         FROM ${table} WHERE ${dateCol} >= ? ${whereExtra} GROUP BY ym`,
      [since]
    ).then(toMap);

  const monthlySum = (table: string, dateCol: string, valCol: string) =>
    safeQuery<{ ym: string; v: any }>(
      `SELECT DATE_FORMAT(${dateCol}, '%Y-%m') ym, SUM(${valCol}) v
         FROM ${table} WHERE ${dateCol} >= ? GROUP BY ym`,
      [since]
    ).then(toMap);

  const [soSum, quoteSum, itemC] = await Promise.all([
    monthlySum("sales_orders", "created_at", "total_amount"),
    monthlySum("quotations", "createdAt", "total_amount"),
    monthlyCount("items", "createdAt", "AND COALESCE(is_group, 0) = 0"),
  ]);

  const poSumRows = await safeQuery<{ ym: string; v: any }>(
    `SELECT DATE_FORMAT(po.created_at, '%Y-%m') ym, SUM(poi.subtotal) v
       FROM purchase_orders po
       JOIN purchase_order_items poi ON poi.po_id = po.id
      WHERE po.created_at >= ? GROUP BY ym`,
    [since]
  );
  const poSum = toMap(poSumRows);

  const jobSumRows = await safeQuery<{ ym: string; v: any }>(
    `SELECT DATE_FORMAT(j.created_at, '%Y-%m') ym, SUM(COALESCE(soi.quantity, 0) * COALESCE(soi.price, 0)) v
       FROM sales_order_item_jobs j
       LEFT JOIN sales_order_items soi ON soi.id = j.sales_order_item_id
      WHERE j.created_at >= ?
        AND (j.job_type = 'Production' OR j.job_type IS NULL)
        AND (j.job_notes IS NULL OR j.job_notes NOT LIKE '%Operation:%')
      GROUP BY ym`,
    [since]
  );
  const jobSum = toMap(jobSumRows);

  const monthly: DashboardMonthlyPoint[] = months.map((m) => ({
    name: m.name,
    ym: m.ym,
    sales: Math.round(soSum[m.ym] || 0),
    quoted: Math.round(quoteSum[m.ym] || 0),
    purchase: Math.round(poSum[m.ym] || 0),
    production: Math.round(jobSum[m.ym] || 0),
    itemsCreated: itemC[m.ym] || 0,
  }));

  const poStatusRows = await safeQuery<{ status: string; c: number }>(
    "SELECT COALESCE(status,'Unknown') status, COUNT(*) c FROM purchase_orders GROUP BY status"
  );
  const poBuckets: Record<string, number> = {
    Draft: 0,
    Pending: 0,
    Ordered: 0,
    "Partially Received": 0,
    Received: 0,
    Cancelled: 0,
  };
  for (const r of poStatusRows) {
    const s = String(r.status || "").trim().toLowerCase();
    const c = Number(r.c) || 0;
    if (s.includes("cancel")) poBuckets.Cancelled += c;
    else if (s === "partially received" || s.includes("partial")) poBuckets["Partially Received"] += c;
    else if (s === "received" || s === "completed" || s.includes("receiv")) poBuckets.Received += c;
    else if (s === "ordered" || s.includes("order") || s === "sent") poBuckets.Ordered += c;
    else if (s === "pending" || s.includes("pend") || s.includes("approv")) poBuckets.Pending += c;
    else poBuckets.Draft += c;
  }
  const poReviewRows = Object.entries(poBuckets).map(([label, value]) => ({ label, value }));

  const jobStatusRows = await safeQuery<{ status: string; c: number }>(
    `SELECT COALESCE(status,'Unknown') status, COUNT(*) c
       FROM sales_order_item_jobs
      WHERE (job_type = 'Production' OR job_type IS NULL)
        AND (job_notes IS NULL OR job_notes NOT LIKE '%Operation:%')
      GROUP BY status`
  );
  const jobBuckets: Record<string, number> = {
    "In Progress": 0,
    Completed: 0,
    Pending: 0,
    "On Hold": 0,
    Cancelled: 0,
  };
  for (const r of jobStatusRows) {
    const s = String(r.status || "").trim().toLowerCase();
    const c = Number(r.c) || 0;
    if (s.includes("cancel")) jobBuckets.Cancelled += c;
    else if (s === "completed" || s === "done" || s === "closed" || s === "fulfilled") jobBuckets.Completed += c;
    else if (s === "in-progress" || s === "in progress" || s === "active" || s === "processing") jobBuckets["In Progress"] += c;
    else if (s === "on-hold" || s === "on hold" || s === "paused" || s === "hold") jobBuckets["On Hold"] += c;
    else jobBuckets.Pending += c;
  }
  const productionReviewRows = Object.entries(jobBuckets).map(([label, value]) => ({ label, value }));

  const [pendingQuotations, pendingRfqs, pendingPos, pendingSo, lowStock, overdueJobs] =
    await Promise.all([
      count(
        "SELECT COUNT(*) c FROM quotations WHERE LOWER(COALESCE(status,'')) NOT IN ('draft','saved','sent','submitted','approved','accepted','won','completed','closed','lost','declined','rejected','')"
      ),
      count(
        "SELECT COUNT(*) c FROM rfqs WHERE LOWER(COALESCE(status,'')) NOT IN ('closed','cancelled','converted','fulfilled')"
      ),
      count(
        "SELECT COUNT(*) c FROM purchase_orders WHERE LOWER(COALESCE(status,'')) IN ('pending','ordered','open','awaiting_approval','submitted')"
      ),
      count(
        "SELECT COUNT(*) c FROM sales_orders WHERE LOWER(COALESCE(status,'')) IN ('pending','awaiting_confirmation','awaiting confirmation')"
      ),
      count(
        `SELECT COUNT(DISTINCT i.id) c
           FROM items i
           LEFT JOIN item_inventory inv ON inv.item_id = i.id
          WHERE COALESCE(i.is_group, 0) = 0
            AND LOWER(COALESCE(i.status, '')) NOT IN ('archived', 'deleted', 'inactive')
            AND (
              (i.minimum_stock_level IS NOT NULL AND i.minimum_stock_level > 0 AND COALESCE(inv.quantity_on_hand, 0) < i.minimum_stock_level)
              OR (COALESCE(i.minimum_stock_level, 0) = 0 AND COALESCE(inv.quantity_available, 0) <= 5)
            )`
      ),
      count(
        "SELECT COUNT(*) c FROM sales_order_item_jobs WHERE due_date IS NOT NULL AND due_date < CURDATE() AND LOWER(COALESCE(status,'')) NOT IN ('completed','cancelled','closed','done') AND (job_type = 'Production' OR job_type IS NULL) AND (job_notes IS NULL OR job_notes NOT LIKE '%Operation:%')"
      ),
    ]);

  return {
    kpis: {
      totalCustomers,
      totalQuotations,
      totalSalesOrders,
      totalPurchaseOrders,
      activeJobs,
      inventoryValue,
      deltas: {
        customers: calcCumPercent(totalCustomers, custLastMonth),
        quotations: calcCumPercent(totalQuotations, quoteLastMonth),
        salesOrders: calcCumPercent(totalSalesOrders, soLastMonth),
        purchaseOrders: calcCumPercent(totalPurchaseOrders, poLastMonth),
        jobs: calcCumPercent(activeJobs, jobLastMonth),
        inventory: inventoryValue > 0 ? "+100.0%" : "+0.0%",
      },
    },
    monthly,
    pending: {
      quotations: pendingQuotations,
      rfqs: pendingRfqs,
      pos: pendingPos,
      so: pendingSo,
      lowStock,
      overdueJobs,
    },
    poReviewRows,
    productionReviewRows,
  };
}
