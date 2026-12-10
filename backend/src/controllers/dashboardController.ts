import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { sortBySearchRelevance } from "../utils/searchRelevance";
import { catalogPreviewForItemId, loadCatalogPreviewMap } from "../utils/catalogCoverPreview";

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
    console.warn("[Dashboard] query failed:", (err as any)?.message);
    return [];
  }
}

async function count(sql: string, params: any[] = []): Promise<number> {
  const rows = await safeQuery<{ c: number }>(sql, params);
  return Number(rows?.[0]?.c ?? 0);
}

/** Returns a map of `YYYY-MM` -> numeric value for a grouped query. */
function toMap(rows: Array<{ ym: string; v: any }>): Record<string, number> {
  const map: Record<string, number> = {};
  for (const r of rows) map[r.ym] = Number(r.v) || 0;
  return map;
}

function pctDelta(current: number, previous: number): string {
  if (previous <= 0) return current > 0 ? "+100%" : "—";
  const delta = ((current - previous) / previous) * 100;
  const sign = delta >= 0 ? "+" : "";
  return `${sign}${delta.toFixed(1)}%`;
}

const FEEDBACK_RATING_LABELS = [
  "Poor",
  "Below Average",
  "Average",
  "Above Average",
  "Good",
  "Exceptional",
] as const;

const FEEDBACK_RATING_COLORS = [
  "#d91f26",
  "#f59e0b",
  "#facc15",
  "#2563eb",
  "#10b981",
  "#9b2dba",
];

async function readFeedbackSummary(period: string = "all"): Promise<{
  averageRating: number;
  totalResponses: number;
  positiveRating: number;
  neutralRating: number;
  negativeRating: number;
  totalResponseCount: number;
  totalResponsesDeltaText: string;
  distribution: { label: string; value: number; color: string }[];
}> {
  const path = require("path");
  const storagePath = path.resolve(__dirname, "..", "..", "feedback-submissions.json");

  try {
    const fs = require("fs");
    const raw = await fs.promises.readFile(storagePath, "utf-8");
    const allSubmissions: any[] = JSON.parse(raw || "[]");

    const now = new Date();
    const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);

    let currentMonthCount = 0;
    let lastMonthCount = 0;

    for (const sub of allSubmissions) {
      if (!sub.submittedAt) continue;
      const d = new Date(sub.submittedAt);
      if (isNaN(d.getTime())) continue;
      if (d >= currentMonthStart) currentMonthCount++;
      else if (d >= lastMonthStart && d <= lastMonthEnd) lastMonthCount++;
    }

    let deltaText = "+0.0% vs last month";
    if (lastMonthCount === 0) {
      deltaText = currentMonthCount > 0 ? `+${currentMonthCount * 100}% vs last month` : "+0.0% vs last month";
    } else {
      const deltaPct = ((currentMonthCount - lastMonthCount) / lastMonthCount) * 100;
      const sign = deltaPct >= 0 ? "+" : "";
      deltaText = `${sign}${deltaPct.toFixed(1)}% vs last month`;
    }

    const filteredSubmissions = allSubmissions.filter((entry) => {
      if (!entry.submittedAt || period === "all") return true;
      const d = new Date(entry.submittedAt);
      if (isNaN(d.getTime())) return true;

      if (period === "year") {
        return d.getFullYear() === now.getFullYear();
      } else if (period === "month") {
        return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
      } else if (period === "week") {
        const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        return d >= oneWeekAgo;
      }
      return true;
    });

    const flatRatings: number[] = [];
    for (const entry of Array.isArray(filteredSubmissions) ? filteredSubmissions : []) {
      const ratings = entry?.payload?.ratings || {};
      for (const value of Object.values(ratings)) {
        const n = Number(value);
        if (Number.isFinite(n) && n >= 1 && n <= 6) {
          flatRatings.push(n);
        }
      }
    }

    const totalResponses = filteredSubmissions.length || 0;
    const distribution = FEEDBACK_RATING_LABELS.map((label, index) => ({
      label,
      value: flatRatings.filter((rating) => rating === index + 1).length,
      color: FEEDBACK_RATING_COLORS[index],
    }));

    const totalScore = flatRatings.reduce((sum, value) => sum + value, 0);
    const averageRating = totalResponses > 0 && flatRatings.length > 0 ? Number((totalScore / flatRatings.length).toFixed(2)) : 0;
    const positiveCount = distribution.slice(4).reduce((sum, item) => sum + item.value, 0);
    const neutralCount = distribution[2].value + distribution[3].value;
    const negativeCount = distribution[0].value + distribution[1].value;
    const totalCount = flatRatings.length || 1;

    return {
      averageRating,
      totalResponses,
      positiveRating: Number(((positiveCount / totalCount) * 100).toFixed(0)),
      neutralRating: Number(((neutralCount / totalCount) * 100).toFixed(0)),
      negativeRating: Number(((negativeCount / totalCount) * 100).toFixed(0)),
      totalResponseCount: totalResponses,
      totalResponsesDeltaText: deltaText,
      distribution,
    };
  } catch {
    return {
      averageRating: 0,
      totalResponses: 0,
      positiveRating: 0,
      neutralRating: 0,
      negativeRating: 0,
      totalResponseCount: 0,
      totalResponsesDeltaText: "+0.0% vs last month",
      distribution: FEEDBACK_RATING_LABELS.map((label, index) => ({
        label,
        value: 0,
        color: FEEDBACK_RATING_COLORS[index],
      })),
    };
  }
}

export const dashboardController = {
  async getOverview(req: Request, res: Response) {
    const months = lastMonths(12);
    const since = windowStart(12);

    /* ------------------------------- KPIs ------------------------------- */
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

    const [
      custLastMonth,
      quoteLastMonth,
      soLastMonth,
      poLastMonth,
      jobLastMonth,
    ] = await Promise.all([
      count("SELECT COUNT(*) c FROM customers WHERE createdAt <= ?", [endOfLastMonthStr]),
      count("SELECT COUNT(*) c FROM quotations WHERE createdAt <= ?", [endOfLastMonthStr]),
      count("SELECT COUNT(*) c FROM sales_orders WHERE created_at <= ?", [endOfLastMonthStr]),
      count("SELECT COUNT(*) c FROM purchase_orders WHERE created_at <= ?", [endOfLastMonthStr]),
      count("SELECT COUNT(*) c FROM sales_order_item_jobs WHERE created_at <= ? AND LOWER(COALESCE(status,'')) NOT IN ('completed','cancelled','closed','done') AND (job_type = 'Production' OR job_type IS NULL) AND (job_notes IS NULL OR job_notes NOT LIKE '%Operation:%')", [endOfLastMonthStr]),
    ]);

    const calcCumPercent = (current: number, previous: number) => {
      if (previous <= 0) return current > 0 ? "+100.0%" : "0.0%";
      const diff = ((current - previous) / previous) * 100;
      return `${diff >= 0 ? '+' : ''}${diff.toFixed(1)}%`;
    };

    const invRows = await safeQuery<{ v: any }>(
      `SELECT SUM(inv.quantity_on_hand * COALESCE(NULLIF(it.default_unit_price, 0), it.perUnitPrice, 0)) v
         FROM item_inventory inv
         LEFT JOIN items it ON it.id = inv.item_id
        WHERE COALESCE(it.is_group, 0) = 0`
    );
    const inventoryValue = Math.round(Number(invRows?.[0]?.v ?? 0));

    /* ---------------------- monthly counts (sparks) --------------------- */
    const monthlyCount = (table: string, dateCol: string, whereExtra: string = "") =>
      safeQuery<{ ym: string; v: any }>(
        `SELECT DATE_FORMAT(${dateCol}, '%Y-%m') ym, COUNT(*) v
           FROM ${table} WHERE ${dateCol} >= ? ${whereExtra} GROUP BY ym`,
        [since]
      ).then(toMap);

    const [custC, quoteC, soC, poC, jobC] = await Promise.all([
      monthlyCount("customers", "createdAt"),
      monthlyCount("quotations", "createdAt"),
      monthlyCount("sales_orders", "created_at"),
      monthlyCount("purchase_orders", "created_at"),
      monthlyCount("sales_order_item_jobs", "created_at", "AND (job_notes IS NULL OR job_notes NOT LIKE '%Operation:%')"),
    ]);

    const seriesOf = (map: Record<string, number>) => months.map((m) => map[m.ym] || 0);
    const spark = (map: Record<string, number>) =>
      seriesOf(map).slice(-8).map((value) => ({ value }));

    const thisYm = months[months.length - 1].ym;
    const lastYm = months[months.length - 2]?.ym ?? thisYm;

    /* -------------------------- monthly sums ---------------------------- */
    const monthlySum = (table: string, dateCol: string, valCol: string) =>
      safeQuery<{ ym: string; v: any }>(
        `SELECT DATE_FORMAT(${dateCol}, '%Y-%m') ym, SUM(${valCol}) v
           FROM ${table} WHERE ${dateCol} >= ? GROUP BY ym`,
        [since]
      ).then(toMap);

    const [soSum, quoteSum] = await Promise.all([
      monthlySum("sales_orders", "created_at", "total_amount"),
      monthlySum("quotations", "createdAt", "total_amount"),
    ]);

    const poSumRows = await safeQuery<{ ym: string; v: any }>(
      `SELECT DATE_FORMAT(po.created_at, '%Y-%m') ym, SUM(poi.subtotal) v
         FROM purchase_orders po
         JOIN purchase_order_items poi ON poi.po_id = po.id
        WHERE po.created_at >= ? GROUP BY ym`,
      [since]
    );
    const poSum = toMap(poSumRows);

    const monthly = months.map((m) => ({
      name: m.name,
      ym: m.ym,
      sales: Math.round(soSum[m.ym] || 0),
      quoted: Math.round(quoteSum[m.ym] || 0),
      purchase: Math.round(poSum[m.ym] || 0),
    }));

    /* --------------------------- PO review ------------------------------ */
    function buildPoStatusBuckets(statusRows: { status: string; c: number }[]) {
      const buckets: Record<string, number> = {
        Draft: 0,
        Pending: 0,
        Ordered: 0,
        "Partially Received": 0,
        Received: 0,
        Cancelled: 0,
      };
      for (const r of statusRows) {
        const raw = String(r.status || "").trim();
        const s = raw.toLowerCase();
        const c = Number(r.c) || 0;
        if (s.includes("cancel")) {
          buckets.Cancelled += c;
        } else if (s === "partially received" || s === "partially_received" || s.includes("partial")) {
          buckets["Partially Received"] += c;
        } else if (s === "received" || s === "completed" || s === "done" || s === "closed" || s.includes("receiv")) {
          buckets.Received += c;
        } else if (s === "ordered" || s.includes("order") || s === "sent") {
          buckets.Ordered += c;
        } else if (s === "pending" || s === "open" || s.includes("pend") || s.includes("approv")) {
          buckets.Pending += c;
        } else {
          buckets.Draft += c;
        }
      }
      return [
        { label: "Draft", value: buckets.Draft },
        { label: "Pending", value: buckets.Pending },
        { label: "Ordered", value: buckets.Ordered },
        { label: "Partially Received", value: buckets["Partially Received"] },
        { label: "Received", value: buckets.Received },
        { label: "Cancelled", value: buckets.Cancelled },
      ];
    }

    const poStatusRows = await safeQuery<{ status: string; c: number }>(
      "SELECT COALESCE(status,'Unknown') status, COUNT(*) c FROM purchase_orders GROUP BY status"
    );
    const poTotalValueRows = await safeQuery<{ v: any }>(
      "SELECT SUM(subtotal) v FROM purchase_order_items"
    );
    const poReview = {
      rows: buildPoStatusBuckets(poStatusRows),
      totalCount: totalPurchaseOrders,
      totalValue: Math.round(Number(poTotalValueRows?.[0]?.v ?? 0)),
    };

    async function poReviewWindow(days: number) {
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const sinceParam = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, "0")}-${String(since.getDate()).padStart(2, "0")} 00:00:00`;
      const statusRows = await safeQuery<{ status: string; c: number }>(
        "SELECT COALESCE(status,'Unknown') status, COUNT(*) c FROM purchase_orders WHERE created_at >= ? GROUP BY status",
        [sinceParam]
      );
      const totalValueRows = await safeQuery<{ v: any }>(
        `SELECT SUM(poi.subtotal) v
           FROM purchase_order_items poi
           JOIN purchase_orders po ON po.id = poi.po_id
          WHERE po.created_at >= ?`,
        [sinceParam]
      );
      return {
        rows: buildPoStatusBuckets(statusRows),
        totalCount: statusRows.reduce((sum, row) => sum + Number(row.c || 0), 0),
        totalValue: Math.round(Number(totalValueRows?.[0]?.v ?? 0)),
      };
    }

    const poReviewByRange = {
      week: await poReviewWindow(7),
      month: await poReviewWindow(30),
      year: await poReviewWindow(365),
    };

    /* ------------------------- machine status --------------------------- */
    const allMachines = await safeQuery<{ id: number; status: string }>(
      "SELECT id, LOWER(COALESCE(status, 'active')) AS status FROM machines"
    );
    const machineTotal = allMachines.length;

    let runningMachineIds = new Set<number>();
    let assignedPendingMachineIds = new Set<number>();
    try {
      const activeAssignments = await safeQuery<{ machine_id: number; status: string }>(
        "SELECT machine_id, LOWER(COALESCE(scheduling_status, 'pending')) AS status FROM job_schedule_assignments WHERE LOWER(COALESCE(scheduling_status, '')) NOT IN ('completed', 'cancelled')"
      );
      for (const a of activeAssignments) {
        const mId = Number(a.machine_id);
        if (a.status === "in_progress" || a.status === "running" || a.status === "paused") {
          runningMachineIds.add(mId);
        } else if (
          a.status === "scheduled" ||
          a.status === "pending" ||
          a.status === "queued" ||
          a.status === "assigned" ||
          a.status === "setup_pending" ||
          a.status === "setup_ready"
        ) {
          assignedPendingMachineIds.add(mId);
        }
      }
    } catch {
      // Table job_schedule_assignments may not have records yet
    }

    let runningCount = 0;
    let idleCount = 0; // Job assigned but not currently started
    let stoppedCount = 0; // No job assigned at all

    for (const m of allMachines) {
      if (runningMachineIds.has(m.id)) {
        runningCount++; // 🔴 Actually running
      } else if (assignedPendingMachineIds.has(m.id)) {
        idleCount++; // ⚪ Job assigned but not currently started
      } else {
        stoppedCount++; // 🔵 No job assigned at all (or inactive)
      }
    }

    const machineStatus = {
      rows: [
        { name: "Running", value: runningCount, color: "#A00000" },
        { name: "Stopped", value: stoppedCount, color: "#1E3A8A" },
        { name: "Idle", value: idleCount, color: "#94A3B8" },
        { name: "Total", value: machineTotal, color: "#475569" },
      ],
      total: machineTotal,
      runningCount,
      stoppedCount,
      idleCount,
    };

    /* ------------------------- arriving items --------------------------- */
    const arrivingItems = await safeQuery(
      `SELECT poi.item_id AS itemId, po.id AS poId, COALESCE(po.vendor_id, v.id) AS vendorId,
              COALESCE(NULLIF(poi.item_description, ''), NULLIF(poi.item_number, ''), 'Item') item,
              COALESCE(NULLIF(v.vendorName, ''), '—') vendor,
              po.po_number po,
              DATE_FORMAT(COALESCE(poi.expected_receive_date, po.created_date, po.created_at), '%d/%m/%y') date,
              poi.order_quantity qty,
              COALESCE(po.status, 'Pending') status
         FROM purchase_order_items poi
         JOIN purchase_orders po ON po.id = poi.po_id
         LEFT JOIN vendors v ON v.id = po.vendor_id
        WHERE LOWER(COALESCE(po.status, '')) NOT IN ('cancelled', 'completed', 'received', 'fully_received', 'fully received', 'closed')
        ORDER BY CASE WHEN poi.expected_receive_date IS NOT NULL AND poi.expected_receive_date >= CURDATE() THEN 0 ELSE 1 END,
                 COALESCE(poi.expected_receive_date, po.created_date, po.created_at) DESC
        LIMIT 6`
    );

    /* ----------------------- recent sales orders ------------------------ */
    const recentSalesOrders = await safeQuery(
      `SELECT so.id, COALESCE(so.customer_id, c.id) AS customerId, so.sales_order_number po, COALESCE(so.customer_name, c.customerName) customer,
              DATE_FORMAT(so.created_at, '%d/%m/%y') date,
              so.total_amount amount, so.status
         FROM sales_orders so
         LEFT JOIN customers c ON (c.id = so.customer_id OR LOWER(c.customerName) = LOWER(so.customer_name))
        WHERE LOWER(COALESCE(so.status, '')) NOT IN ('draft', 'cancelled', 'pending')
        ORDER BY so.created_at DESC LIMIT 6`
    );

    /* --------------------------- today tasks ---------------------------- */
    const todayTasksEvents = await safeQuery(
      `SELECT id, title, DATE_FORMAT(startTime, '%h:%i %p') time,
              IF(isCompleted = 1, 'Completed', 'Pending') AS status,
              isCompleted, type, leaveType, description,
              NULL AS linkedEntityType, NULL AS linkedEntityId
         FROM calendar_events
        WHERE (DATE(startDate) = CURDATE() OR DATE(date) = CURDATE() OR (startDate <= CURDATE() AND (endDate >= CURDATE() OR endDate IS NULL)) OR startDate >= CURDATE() OR date >= CURDATE())
        ORDER BY CASE WHEN DATE(COALESCE(startDate, date)) = CURDATE() THEN 0 ELSE 1 END, COALESCE(startDate, date) ASC, startTime ASC LIMIT 10`
    );

    const quotesExpiringToday = await safeQuery(
      `SELECT id, quotation_number, customer_name, expiration_date
         FROM quotations
        WHERE DATE(expiration_date) = CURDATE()
          AND LOWER(COALESCE(status,'')) NOT IN ('won', 'lost', 'rejected', 'cancelled', 'expired')`
    );

    const sysQuoteTasks = quotesExpiringToday.map((q: any) => ({
      id: -(q.id * 10) - 3,
      title: `Quote Expire: ${q.quotation_number}`,
      time: null,
      status: "Pending",
      isCompleted: 0,
      type: "quotation",
      leaveType: null,
      linkedEntityType: "quotation",
      linkedEntityId: q.id,
      description: `Quotation validity expiry for ${q.customer_name || 'Customer'}`
    }));

    const todayTasks = [...sysQuoteTasks, ...todayTasksEvents].slice(0, 8);

    /* -------------------------- recent activity ------------------------- */
    // Prefer shared record_edit_history (written by customer/vendor/quotation/SO/PO creates)
    const rawHistoryRows = await safeQuery<{
      record_type: string;
      record_id: number;
      action: string;
      updated_by: string | null;
      updated_at: Date;
    }>(
      `SELECT record_type, record_id, action, updated_by, updated_at
         FROM record_edit_history
        WHERE LOWER(action) IN ('created', 'updated')
        ORDER BY updated_at DESC
        LIMIT 35`
    );

    const creationTimes = new Map<string, number>();
    for (const r of rawHistoryRows) {
      if (String(r.action).toLowerCase() === "created") {
        const key = `${r.record_type}:${r.record_id}`;
        const time = new Date(r.updated_at).getTime();
        creationTimes.set(key, time);
      }
    }

    const historyRows = rawHistoryRows.filter((r) => {
      const action = String(r.action).toLowerCase();
      if (action === "updated") {
        const key = `${r.record_type}:${r.record_id}`;
        const createTime = creationTimes.get(key);
        if (createTime) {
          const updateTime = new Date(r.updated_at).getTime();
          if (Math.abs(updateTime - createTime) <= 15 * 60 * 1000) {
            return false;
          }
        }
      }
      return true;
    }).slice(0, 12);

    const TYPE_LABEL: Record<string, string> = {
      customer: "Customer",
      vendor: "Vendor",
      quotation: "Quotation",
      "sales-order": "Sales Order",
      sales_order: "Sales Order",
      "purchase-order": "Purchase Order",
      purchase_order: "Purchase Order",
      job: "Job",
      item: "Item",
    };

    const activityHref = (recordType: string, recordId: number): string | null => {
      if (!recordId) return null;
      switch (String(recordType || "").toLowerCase()) {
        case "customer":
          return `/customers/edit/${recordId}`;
        case "vendor":
          return `/vendors/edit/${recordId}`;
        case "quotation":
          return `/quotations/edit/${recordId}`;
        case "sales-order":
        case "sales_order":
          return `/sales-orders/edit/${recordId}`;
        case "purchase-order":
        case "purchase_order":
          return `/purchase-orders/edit/${recordId}`;
        case "job":
          return `/jobs/edit/${recordId}`;
        case "item":
          return `/items/view/${recordId}`;
        default:
          return null;
      }
    };

    const activities =
      historyRows.length > 0
        ? historyRows.map((row) => {
          const typeLabel = TYPE_LABEL[row.record_type] || row.record_type;
          const action = (row.action || "updated").toLowerCase();
          const verb =
            action === "created" ? "created" : action === "updated" ? "updated" : action;
          const who = row.updated_by ? ` by ${row.updated_by}` : "";
          return {
            title: `${typeLabel} ${verb}`,
            detail: `${typeLabel} #${row.record_id}${who}`,
            time: row.updated_at,
            recordType: row.record_type,
            recordId: row.record_id,
            href: activityHref(row.record_type, row.record_id),
          };
        })
        : (
          await safeQuery<{ id: number; name: string; createdAt: Date }>(
            "SELECT id, customerName name, createdAt FROM customers ORDER BY createdAt DESC LIMIT 5"
          )
        ).map((c) => ({
          title: "New customer added",
          detail: `${c.name} was onboarded`,
          time: c.createdAt,
          recordType: "customer",
          recordId: c.id,
          href: `/customers/edit/${c.id}`,
        }));

    /* ----------------------------- pending ------------------------------ */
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

    const feedbackPeriod = String(req.query.feedbackPeriod || "all");
    const feedbackSummary = await readFeedbackSummary(feedbackPeriod);

    /* ---------------- inventory sparkline (gentle build) ---------------- */
    const invSpark = Array.from({ length: 8 }, (_, i) => ({
      value: Math.round((inventoryValue / 8) * (i + 1)),
    }));

    return res.json({
      ok: true,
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
        sparks: {
          customers: spark(custC),
          quotations: spark(quoteC),
          salesOrders: spark(soC),
          purchaseOrders: spark(poC),
          jobs: spark(jobC),
          inventory: invSpark,
        },
      },
      monthly,
      poReview,
      poReviewByRange,
      machineStatus,
      arrivingItems,
      recentSalesOrders,
      todayTasks,
      activities,
      pending: {
        quotations: pendingQuotations,
        rfqs: pendingRfqs,
        pos: pendingPos,
        so: pendingSo,
        lowStock,
        overdueJobs,
      },
      feedbackSummary,
    });
  },

  async getFeedbackSubmissions(_req: Request, res: Response) {
    const path = require("path");
    const storagePath = path.resolve(__dirname, "..", "..", "feedback-submissions.json");
    try {
      const fs = require("fs");
      const raw = await fs.promises.readFile(storagePath, "utf-8");
      const submissions = JSON.parse(raw || "[]");
      return res.json({ ok: true, submissions });
    } catch {
      return res.json({ ok: true, submissions: [] });
    }
  },

  async search(req: Request, res: Response) {
    const q = String(req.query.q || "").trim();
    if (q.length < 1) {
      return res.json({ ok: true, groups: [] });
    }

    const cleanQ = q.replace(/[%_]/g, "").trim();
    const like = `%${cleanQ}%`;
    const lowerQ = cleanQ.toLowerCase();
    const startsWith = `${lowerQ}%`;
    const wordStarts = `% ${lowerQ}%`;
    const fetchLimit = 25;
    const returnLimit = 6;

    const [
      salesOrders,
      quotations,
      purchaseOrders,
      items,
      inventory,
      customers,
      vendors,
      jobs,
    ] = await Promise.all([
      safeQuery<{ id: number; title: string; subtitle: string; status: string }>(
        `SELECT so.id,
                so.sales_order_number AS title,
                COALESCE(so.customer_name, c.customerName, '—') AS subtitle,
                COALESCE(so.status, '') AS status
           FROM sales_orders so
           LEFT JOIN customers c ON c.id = so.customer_id
          WHERE so.sales_order_number LIKE ?
             OR so.customer_name LIKE ?
             OR so.customer_po LIKE ?
             OR c.customerName LIKE ?
          ORDER BY
            CASE
              WHEN LOWER(so.sales_order_number) = ? THEN 1
              WHEN LOWER(so.sales_order_number) LIKE ? THEN 2
              WHEN LOWER(COALESCE(so.customer_name, '')) = ? THEN 3
              WHEN LOWER(COALESCE(so.customer_name, '')) LIKE ? THEN 4
              WHEN LOWER(COALESCE(so.customer_name, '')) LIKE ? THEN 5
              ELSE 6
            END ASC,
            so.id DESC
          LIMIT ${fetchLimit}`,
        [like, like, like, like, lowerQ, startsWith, lowerQ, startsWith, wordStarts]
      ),
      safeQuery<{ id: number; title: string; subtitle: string; status: string }>(
        `SELECT q.id,
                q.quotation_number AS title,
                COALESCE(q.customer_name, c.customerName, '—') AS subtitle,
                COALESCE(q.status, '') AS status
           FROM quotations q
           LEFT JOIN customers c ON c.id = q.customer_id
          WHERE q.quotation_number LIKE ?
             OR q.customer_name LIKE ?
             OR q.customer_po LIKE ?
             OR c.customerName LIKE ?
          ORDER BY
            CASE
              WHEN LOWER(q.quotation_number) = ? THEN 1
              WHEN LOWER(q.quotation_number) LIKE ? THEN 2
              WHEN LOWER(COALESCE(q.customer_name, '')) = ? THEN 3
              WHEN LOWER(COALESCE(q.customer_name, '')) LIKE ? THEN 4
              WHEN LOWER(COALESCE(q.customer_name, '')) LIKE ? THEN 5
              ELSE 6
            END ASC,
            q.id DESC
          LIMIT ${fetchLimit}`,
        [like, like, like, like, lowerQ, startsWith, lowerQ, startsWith, wordStarts]
      ),
      safeQuery<{ id: number; title: string; subtitle: string; status: string }>(
        `SELECT po.id,
                po.po_number AS title,
                COALESCE(v.vendorName, '—') AS subtitle,
                COALESCE(po.status, '') AS status
           FROM purchase_orders po
           LEFT JOIN vendors v ON v.id = po.vendor_id
          WHERE po.po_number LIKE ?
             OR v.vendorName LIKE ?
          ORDER BY
            CASE
              WHEN LOWER(po.po_number) = ? THEN 1
              WHEN LOWER(po.po_number) LIKE ? THEN 2
              WHEN LOWER(COALESCE(v.vendorName, '')) = ? THEN 3
              WHEN LOWER(COALESCE(v.vendorName, '')) LIKE ? THEN 4
              WHEN LOWER(COALESCE(v.vendorName, '')) LIKE ? THEN 5
              ELSE 6
            END ASC,
            po.id DESC
          LIMIT ${fetchLimit}`,
        [like, like, lowerQ, startsWith, lowerQ, startsWith, wordStarts]
      ),
      safeQuery<{ id: number; title: string; subtitle: string; status: string }>(
        `SELECT i.id,
                COALESCE(NULLIF(i.itemName, ''), i.itemId, CONCAT('Item #', i.id)) AS title,
                COALESCE(i.item_type, i.itemId, '—') AS subtitle,
                COALESCE(i.status, '') AS status
           FROM items i
          WHERE COALESCE(i.is_group, 0) = 0
            AND (i.item_type IN ('Make Sell', 'Make Only', 'Buy Sell') OR i.item_type IS NULL)
            AND (i.itemName LIKE ? OR i.itemId LIKE ? OR i.itemSubtitle LIKE ?)
          ORDER BY
            CASE
              WHEN LOWER(i.itemName) = ? THEN 1
              WHEN LOWER(i.itemName) LIKE ? THEN 2
              WHEN LOWER(i.itemName) LIKE ? THEN 3
              WHEN LOWER(i.itemId) = ? THEN 4
              WHEN LOWER(i.itemId) LIKE ? THEN 5
              ELSE 6
            END ASC,
            i.id DESC
          LIMIT ${fetchLimit}`,
        [like, like, like, lowerQ, startsWith, wordStarts, lowerQ, startsWith]
      ),
      safeQuery<{ id: number; title: string; subtitle: string; status: string }>(
        `SELECT i.id,
                COALESCE(NULLIF(i.itemName, ''), i.itemId, CONCAT('Item #', i.id)) AS title,
                CONCAT(COALESCE(inv.quantity_on_hand, 0), ' on hand · ', COALESCE(i.item_type, 'Inventory')) AS subtitle,
                COALESCE(i.status, '') AS status
           FROM items i
           LEFT JOIN item_inventory inv ON inv.item_id = i.id
          WHERE COALESCE(i.is_group, 0) = 0
            AND i.item_type IN ('Buy Only', 'Buy Lot Tracked')
            AND (i.itemName LIKE ? OR i.itemId LIKE ? OR i.vendorName LIKE ?)
          ORDER BY
            CASE
              WHEN LOWER(i.itemName) = ? THEN 1
              WHEN LOWER(i.itemName) LIKE ? THEN 2
              WHEN LOWER(i.itemName) LIKE ? THEN 3
              WHEN LOWER(i.itemId) = ? THEN 4
              WHEN LOWER(i.itemId) LIKE ? THEN 5
              ELSE 6
            END ASC,
            i.id DESC
          LIMIT ${fetchLimit}`,
        [like, like, like, lowerQ, startsWith, wordStarts, lowerQ, startsWith]
      ),
      safeQuery<{ id: number; title: string; subtitle: string; status: string }>(
        `SELECT c.id,
                c.customerName AS title,
                COALESCE(c.company, c.customerCode, c.emailAddress, '—') AS subtitle,
                COALESCE(c.status, '') AS status
           FROM customers c
          WHERE c.customerName LIKE ?
             OR c.customerCode LIKE ?
             OR c.company LIKE ?
             OR c.emailAddress LIKE ?
             OR c.phoneNo LIKE ?
          ORDER BY
            CASE
              WHEN LOWER(c.customerName) = ? THEN 1
              WHEN LOWER(c.customerName) LIKE ? THEN 2
              WHEN LOWER(c.customerName) LIKE ? THEN 3
              WHEN LOWER(COALESCE(c.company, '')) LIKE ? THEN 4
              WHEN LOWER(COALESCE(c.customerCode, '')) LIKE ? THEN 5
              ELSE 6
            END ASC,
            c.id DESC
          LIMIT ${fetchLimit}`,
        [like, like, like, like, like, lowerQ, startsWith, wordStarts, startsWith, startsWith]
      ),
      safeQuery<{ id: number; title: string; subtitle: string; status: string }>(
        `SELECT v.id,
                v.vendorName AS title,
                COALESCE(v.speciality, v.vendorCode, v.emailAddress, '—') AS subtitle,
                COALESCE(v.status, '') AS status
           FROM vendors v
          WHERE v.vendorName LIKE ?
             OR v.vendorCode LIKE ?
             OR v.speciality LIKE ?
             OR v.emailAddress LIKE ?
          ORDER BY
            CASE
              WHEN LOWER(v.vendorName) = ? THEN 1
              WHEN LOWER(v.vendorName) LIKE ? THEN 2
              WHEN LOWER(v.vendorName) LIKE ? THEN 3
              WHEN LOWER(COALESCE(v.vendorCode, '')) LIKE ? THEN 4
              ELSE 5
            END ASC,
            v.id DESC
          LIMIT ${fetchLimit}`,
        [like, like, like, like, lowerQ, startsWith, wordStarts, startsWith]
      ),
      safeQuery<{ id: number; title: string; subtitle: string; status: string }>(
        `SELECT j.id,
                COALESCE(j.job_number, CONCAT('JOB-', j.id)) AS title,
                COALESCE(j.job_type, j.status, '—') AS subtitle,
                COALESCE(j.status, '') AS status
           FROM sales_order_item_jobs j
          WHERE j.job_number LIKE ?
             OR j.status LIKE ?
             OR CAST(j.id AS CHAR) LIKE ?
          ORDER BY
            CASE
              WHEN LOWER(COALESCE(j.job_number, '')) = ? THEN 1
              WHEN LOWER(COALESCE(j.job_number, '')) LIKE ? THEN 2
              ELSE 3
            END ASC,
            j.id DESC
          LIMIT ${fetchLimit}`,
        [like, like, like, lowerQ, startsWith]
      ),
    ]);

    const catalogSearchIds = [
      ...items.map((r) => r.id),
      ...inventory.map((r) => r.id),
    ];
    const catalogSearchMap = await loadCatalogPreviewMap(catalogSearchIds);

    const withCatalogCover = <T extends { id: number }>(row: T) => {
      const preview = catalogPreviewForItemId(row.id, catalogSearchMap);
      return {
        ...row,
        itemImage: preview.itemImage,
        item: preview.item,
      };
    };

    const rankAndLimit = (list: Array<{ id: number; title: string; subtitle: string; status: string }>) => {
      const sorted = sortBySearchRelevance(list, cleanQ, (r) => [
        { text: r.title, weight: 1.0 },
        { text: r.subtitle, weight: 0.7 },
      ]);
      return sorted.slice(0, returnLimit);
    };

    const groups = [
      { type: "sales_order", label: "Sales Orders", hrefBase: "/sales-orders/edit", results: rankAndLimit(salesOrders) },
      { type: "quotation", label: "Quotations", hrefBase: "/quotations/edit", results: rankAndLimit(quotations) },
      { type: "purchase_order", label: "Purchase Orders", hrefBase: "/purchase-orders/edit", results: rankAndLimit(purchaseOrders) },
      { type: "item", label: "Items", hrefBase: "/items/view", results: rankAndLimit(items.map(withCatalogCover)) },
      { type: "inventory", label: "Inventory", hrefBase: "/items/view", hrefQuery: "from=inventory", results: rankAndLimit(inventory.map(withCatalogCover)) },
      { type: "customer", label: "Customers", hrefBase: "/customers/edit", results: rankAndLimit(customers) },
      { type: "vendor", label: "Vendors", hrefBase: "/vendors/edit", results: rankAndLimit(vendors) },
      { type: "job", label: "Jobs", hrefBase: "/jobs/edit", results: rankAndLimit(jobs) },
    ]
      .map((g) => ({
        ...g,
        results: (g.results || []).map((r: any) => ({
          id: Number(r.id),
          title: String(r.title || "—"),
          subtitle: String(r.subtitle || ""),
          status: String(r.status || ""),
          href: `${g.hrefBase}/${r.id}${g.hrefQuery ? `?${g.hrefQuery}` : ""}`,
          ...(r.itemImage != null ? { itemImage: r.itemImage } : {}),
          ...(r.item ? { item: r.item } : {}),
        })),
      }))
      .filter((g) => g.results.length > 0);

    return res.json({ ok: true, query: q, groups });
  },
};
