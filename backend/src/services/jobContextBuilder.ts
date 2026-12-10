import { Brackets, In, SelectQueryBuilder } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { getAiCompleteJobLimit, getAiJobContextLimit, getAiUrgentDays } from "../config/aiConfig";
import { getJobsDashboardSummary } from "./jobsAiSummary";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { normalizeJobStatusKey } from "./jobsAiSummary";

export interface JobContextRow {
  jobId: number;
  jobNumber: string | null;
  partName: string | null;
  customerName: string | null;
  salesOrderNumber: string | null;
  status: string;
  rawStatus: string;
  dueDate: string | null;
  priority: string | null;
  producedQty: number;
  orderedQty: number;
  assignedMachines: string[];
  itemCost: number | null;
  operationCount: number;
  completedOperations: number;
}

function applyJobsListFilter(qb: SelectQueryBuilder<SalesOrderItemJob>) {
  return qb.where(
    new Brackets((sub) => {
      sub
        .where("job.job_type != :schedOnly", { schedOnly: "Scheduling" })
        .orWhere("(job.job_notes IS NULL OR job.job_notes NOT LIKE :opLike)", {
          opLike: "%Operation:%",
        });
    })
  );
}

async function loadAssignmentsByJobId(jobIds: number[]): Promise<Map<number, string[]>> {
  const map = new Map<number, string[]>();
  if (!jobIds.length) return map;

  const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const assignments = await assignmentRepo.find({
    where: { job: { id: In(jobIds) } },
    relations: ["machine", "job"],
  });

  for (const a of assignments) {
    if (["completed", "cancelled"].includes(a.schedulingStatus)) continue;
    const jobId = a.job?.id;
    if (!jobId) continue;
    const name = a.machine?.name || a.machine?.code;
    if (!name) continue;
    const list = map.get(jobId) || [];
    if (!list.includes(name)) list.push(name);
    map.set(jobId, list);
  }
  return map;
}

function mapJobToRow(job: SalesOrderItemJob, machines: string[]): JobContextRow {
  const order = job.item?.salesOrder;
  return {
    jobId: job.id,
    jobNumber: job.job_number,
    partName: job.item?.itemTitle ?? null,
    customerName: order?.customer_name ?? order?.customer?.customerName ?? null,
    salesOrderNumber: order?.sales_order_number ?? null,
    status: normalizeJobStatusKey(job.status),
    rawStatus: job.status,
    dueDate: job.due_date || job.item?.production_due_date || null,
    priority: job.priority,
    producedQty: job.produced_qty ?? 0,
    orderedQty: job.ordered_qty ?? 0,
    assignedMachines: machines,
    itemCost: null,
    operationCount: 0,
    completedOperations: 0,
  };
}

function cleanCustomerName(raw: string): string {
  let name = raw.trim();

  const whichIs = name.match(/(?:name\s+)?which\s+is\s+(.+)$/i);
  if (whichIs?.[1]) {
    name = whichIs[1].trim();
  }

  name = name
    .replace(/^(?:i\.e\.?|namely)\s+/i, "")
    .replace(/^(?:customer|client)\s+/i, "")
    .replace(/^(?:name\s+)?(?:which\s+is|is|named)\s+/i, "")
    .replace(/^(?:name\s+)/i, "")
    .replace(/[?.!]+$/, "")
    .trim();

  return name;
}

async function enrichJobRow(job: SalesOrderItemJob, row: JobContextRow): Promise<JobContextRow> {
  const item = job.item;
  let itemCost: number | null = null;
  if (item?.price != null) {
    itemCost = Number(item.price) * Number(item.quantity ?? 1);
  }

  let operationCount = 0;
  let completedOperations = 0;
  if (item?.id) {
    const repo = AppDataSource.getRepository(SalesOrderItemJob);
    const ops = await repo
      .createQueryBuilder("op")
      .select(["op.id", "op.status"])
      .where("op.item = :itemId", { itemId: item.id })
      .andWhere("op.job_type = :sched", { sched: "Scheduling" })
      .getMany();
    operationCount = ops.length;
    completedOperations = ops.filter((o) => normalizeJobStatusKey(o.status) === "completed").length;
  }

  return { ...row, itemCost, operationCount, completedOperations };
}

async function fetchJobsQuery(
  configure: (qb: SelectQueryBuilder<SalesOrderItemJob>) => void,
  limit?: number
): Promise<JobContextRow[]> {
  const repo = AppDataSource.getRepository(SalesOrderItemJob);
  let qb = repo
    .createQueryBuilder("job")
    .leftJoinAndSelect("job.item", "item")
    .leftJoinAndSelect("item.salesOrder", "order")
    .leftJoinAndSelect("order.customer", "customer");

  qb = applyJobsListFilter(qb);
  configure(qb);
  qb.orderBy("job.updated_at", "DESC").addOrderBy("job.id", "DESC");

  const take = limit ?? getAiJobContextLimit();
  qb.take(take);

  const jobs = await qb.getMany();
  const assignmentMap = await loadAssignmentsByJobId(jobs.map((j) => j.id));
  return jobs.map((j) => mapJobToRow(j, assignmentMap.get(j.id) || []));
}

export async function buildJobContext(limit?: number): Promise<JobContextRow[]> {
  return fetchJobsQuery(() => {}, limit);
}

export interface CompleteJobContext {
  totalJobs: number;
  jobsByStatus: Record<string, number>;
  allJobs: string[];
  allJobsListed: number;
}

/**
 * Full job snapshot for Ollama. Status counts come from getJobsDashboardSummary()
 * (same source as the Jobs dashboard cards). allJobs is a compact one-line-per-job list.
 */
export async function buildCompleteJobContext(): Promise<CompleteJobContext> {
  const limit = getAiCompleteJobLimit();
  const [dashboard, rows] = await Promise.all([
    getJobsDashboardSummary(),
    fetchJobsQuery(() => {}, limit),
  ]);

  rows.sort((a, b) => {
    if (!a.dueDate && !b.dueDate) return 0;
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return a.dueDate.localeCompare(b.dueDate);
  });

  return {
    totalJobs: dashboard.total,
    jobsByStatus: {
      pending: dashboard.pending,
      "in-progress": dashboard.inProgress,
      "on-hold": dashboard.onHold,
      completed: dashboard.completed,
      cancelled: dashboard.cancelled,
    },
    allJobs: rows.map((r) => formatJobLineCompact(r)),
    allJobsListed: rows.length,
  };
}

export function answerUnsupportedJobQuestion(_message: string, _job: JobContextRow): string | null {
  return null;
}

export interface UrgencyBuckets {
  overdue: JobContextRow[];
  dueToday: JobContextRow[];
  dueThisWeek: JobContextRow[];
  dueThisMonth: JobContextRow[];
  summaryText: string;
}

const OPEN_STATUSES = new Set(["pending", "in-progress", "on-hold"]);

/** Production due date: job due_date, falling back to sales order item production_due_date */
const PRODUCTION_DUE_SQL = "COALESCE(job.due_date, item.production_due_date)";

function dateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Current calendar month bounds (e.g. June 1 – June 30 when today is June 9). */
function getCalendarMonthBounds(refDate = new Date()) {
  const start = new Date(refDate.getFullYear(), refDate.getMonth(), 1);
  start.setHours(0, 0, 0, 0);
  const end = new Date(refDate.getFullYear(), refDate.getMonth() + 1, 0);
  end.setHours(0, 0, 0, 0);
  return { start, end, startStr: dateStr(start), endStr: dateStr(end) };
}

function isDueInCurrentMonth(dueDate: string | null, bounds = getCalendarMonthBounds()): boolean {
  if (!dueDate) return false;
  return dueDate >= bounds.startStr && dueDate <= bounds.endStr;
}

function parseDueDate(value: string | null): Date | null {
  if (!value) return null;
  const d = new Date(`${value}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDueDateShort(value: string | null): string {
  if (!value) return "—";
  const parts = value.split("-");
  if (parts.length !== 3) return value;
  return `${parts[2]}/${parts[1]}`;
}

function formatStatusLabel(status: string): string {
  return status
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function formatJobLineCompact(j: JobContextRow): string {
  const numSuffix = j.jobNumber ? ` (${j.jobNumber})` : "";
  const label = `Job #${j.jobId}${numSuffix}`;
  const due = formatDueDateShort(j.dueDate);
  const cust = j.customerName ? `Customer: ${j.customerName} · ` : "";
  return `${label} — ${j.partName || "Part"} — ${cust}Due ${due} — ${formatStatusLabel(j.status)}`;
}

export function formatSingleJobReply(job: JobContextRow): string {
  const lines = [
    `JOB DETAIL:`,
    `• ${formatJobLineCompact(job)}`,
    `• Produced: ${job.producedQty} of ${job.orderedQty} ordered`,
  ];
  if (job.salesOrderNumber) lines.push(`• Sales Order: ${job.salesOrderNumber}`);
  if (job.assignedMachines.length) lines.push(`• Machines: ${job.assignedMachines.join(", ")}`);
  return lines.join("\n");
}

function formatJobLine(j: JobContextRow): string {
  return formatJobLineCompact(j);
}

function formatBucketSection(title: string, rows: JobContextRow[]): string {
  if (!rows.length) return "";
  return `${title}:\n${rows.map((r) => `• ${formatJobLine(r)}`).join("\n")}`;
}

export function formatUrgencyBucketsText(buckets: UrgencyBuckets): string {
  const sections = [
    formatBucketSection("OVERDUE", buckets.overdue),
    formatBucketSection("DUE TODAY", buckets.dueToday),
    formatBucketSection("DUE THIS WEEK", buckets.dueThisWeek),
    formatBucketSection("DUE THIS MONTH", buckets.dueThisMonth),
  ].filter(Boolean);
  if (!sections.length) return "No matching jobs found.";
  return sections.join("\n\n");
}

/**
 * Tiered urgency buckets scoped to the **current calendar month** using production due date.
 * Overdue = due earlier this month; week/month = remaining days in this month.
 */
export async function buildUrgencyBuckets(): Promise<UrgencyBuckets> {
  const urgentDays = getAiUrgentDays();

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayStr = dateStr(today);

  const { end: calendarMonthEnd, startStr: monthStartStr, endStr: monthEndStr } =
    getCalendarMonthBounds(today);

  const weekEnd = new Date(today);
  weekEnd.setDate(weekEnd.getDate() + urgentDays);
  const weekEndCapped = weekEnd > calendarMonthEnd ? calendarMonthEnd : weekEnd;

  const allRows = await fetchJobsQuery((qb) => {
    qb.andWhere(`${PRODUCTION_DUE_SQL} IS NOT NULL`)
      .andWhere(`${PRODUCTION_DUE_SQL} >= :monthStart`, { monthStart: monthStartStr })
      .andWhere(`${PRODUCTION_DUE_SQL} <= :monthEnd`, { monthEnd: monthEndStr });
  }, Math.max(getAiJobContextLimit(), 50));

  const openRows = allRows.filter((r) => OPEN_STATUSES.has(r.status));

  const overdue: JobContextRow[] = [];
  const dueToday: JobContextRow[] = [];
  const dueThisWeek: JobContextRow[] = [];
  const dueThisMonth: JobContextRow[] = [];

  for (const row of openRows) {
    const due = parseDueDate(row.dueDate);
    if (!due || !isDueInCurrentMonth(row.dueDate)) continue;

    if (due < today) {
      overdue.push(row);
    } else if (row.dueDate === todayStr) {
      dueToday.push(row);
    } else if (due <= weekEndCapped) {
      dueThisWeek.push(row);
    } else if (due <= calendarMonthEnd) {
      dueThisMonth.push(row);
    }
  }

  const sortByDue = (a: JobContextRow, b: JobContextRow) =>
    (a.dueDate || "").localeCompare(b.dueDate || "");
  overdue.sort(sortByDue);
  dueToday.sort(sortByDue);
  dueThisWeek.sort(sortByDue);
  dueThisMonth.sort(sortByDue);

  const buckets: UrgencyBuckets = {
    overdue,
    dueToday,
    dueThisWeek,
    dueThisMonth,
    summaryText: "",
  };
  buckets.summaryText = formatUrgencyBucketsText(buckets);
  return buckets;
}

/** @deprecated Use buildUrgencyBuckets — kept for compatibility */
export async function findUrgentJobs(): Promise<JobContextRow[]> {
  const buckets = await buildUrgencyBuckets();
  return [...buckets.overdue, ...buckets.dueToday, ...buckets.dueThisWeek, ...buckets.dueThisMonth];
}

export async function findOverdueJobs(): Promise<JobContextRow[]> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayStr = dateStr(today);
  const { startStr: monthStartStr } = getCalendarMonthBounds(today);

  const rows = await fetchJobsQuery((qb) => {
    qb.andWhere(`${PRODUCTION_DUE_SQL} IS NOT NULL`)
      .andWhere(`${PRODUCTION_DUE_SQL} >= :monthStart`, { monthStart: monthStartStr })
      .andWhere(`${PRODUCTION_DUE_SQL} < :today`, { today: todayStr });
  }, getAiJobContextLimit());

  return rows.filter((r) => r.status !== "completed" && r.status !== "cancelled");
}

export async function findJobsByCustomerName(name: string, limit?: number): Promise<JobContextRow[]> {
  const term = name.trim();
  if (!term) return [];
  return fetchJobsQuery((qb) => {
    qb.andWhere(
      "(order.customer_name LIKE :pat OR customer.customerName LIKE :pat)",
      { pat: `%${term}%` }
    );
  }, limit ?? getAiCompleteJobLimit());
}

export function parseJobReference(message: string): string | null {
  const patterns = [
    /job\s*(?:of\s+)?(?:id|number|no\.?|#)\s*[:.]?\s*(\d+(?:\.\d+)?)/i,
    /(?:do we have|is there|any)\s+(?:a\s+)?job\s+(?:of\s+)?(?:id|number)\s*(\d+(?:\.\d+)?)/i,
    /(?:about|for)\s+job\s*#?\s*(\d+(?:\.\d+)?)/i,
    /job\s*#?\s*(\d+(?:\.\d+)?)/i,
    /#(\d+)\b/,
  ];
  for (const p of patterns) {
    const m = message.match(p);
    if (m?.[1]) return m[1].trim();
  }
  return null;
}

const MONTH_NAMES: Record<string, number> = {
  january: 1, jan: 1,
  february: 2, feb: 2,
  march: 3, mar: 3,
  april: 4, apr: 4, apirl: 4,
  may: 5,
  june: 6, jun: 6,
  july: 7, jul: 7,
  august: 8, aug: 8,
  september: 9, sep: 9, sept: 9,
  october: 10, oct: 10,
  november: 11, nov: 11,
  december: 12, dec: 12,
};

export function parseMonthYearFromMessage(message: string): { year: number; month: number; label: string } | null {
  const q = message.toLowerCase().trim();

  for (const [name, month] of Object.entries(MONTH_NAMES)) {
    if (new RegExp(`\\b${name}\\b`).test(q)) {
      const yearMatch = q.match(/\b(20\d{2})\b/) || q.match(/\b(\d{2})\b/);
      let year = new Date().getFullYear();
      if (yearMatch) {
        const y = yearMatch[1];
        year = y.length === 2 ? 2000 + parseInt(y, 10) : parseInt(y, 10);
      }
      const displayName = name === "apirl" ? "April" : name.charAt(0).toUpperCase() + name.slice(1);
      const label = `${displayName} ${year}`;
      return { year, month, label };
    }
  }

  if (/\blast month\b/.test(q)) {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    const month = d.getMonth() + 1;
    const year = d.getFullYear();
    const label = d.toLocaleString("en-GB", { month: "long", year: "numeric" });
    return { year, month, label };
  }

  if (/\bthis month\b/.test(q)) {
    const d = new Date();
    const month = d.getMonth() + 1;
    const year = d.getFullYear();
    const label = d.toLocaleString("en-GB", { month: "long", year: "numeric" });
    return { year, month, label };
  }

  return null;
}

export async function findJobsByDueMonth(year: number, month: number): Promise<JobContextRow[]> {
  const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const monthEnd = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

  return fetchJobsQuery((qb) => {
    qb.andWhere(`${PRODUCTION_DUE_SQL} IS NOT NULL`)
      .andWhere(`${PRODUCTION_DUE_SQL} >= :monthStart`, { monthStart })
      .andWhere(`${PRODUCTION_DUE_SQL} <= :monthEnd`, { monthEnd });
  }, Math.max(getAiJobContextLimit(), 50));
}

const JOB_CUSTOMER_NAME_STOP =
  /^(s|list|all|any|the|our|me|us|current|active|pending|which|are|is|in|this|system|there|total|csv|download|button|for|of|how|many|customers?|clients?|wooden|chair|table|door|frame|part|item)$/i;

export function parseCustomerNameFromMessage(message: string): string | null {
  if (/\b(sales\s+order|quotation|quote)\b/i.test(message)) {
    return null;
  }
  // Count / list / export of the customer entity — not a named customer job filter
  if (
    /\b(how\s+many|number\s+of|count\s+of)\b.*\bcustomers?\b/i.test(message) ||
    /\bcustomers?\b.*\b(how\s+many|in\s+total|list|csv|download)\b/i.test(message) ||
    /\b(list|share|show|view|get|display)\b.*\bcustomers?\b/i.test(message)
  ) {
    return null;
  }

  const patterns = [
    /(?:client|customer)\s+name\s+(?:which\s+is|is)\s+(.+?)(?:\?|$)/i,
    /(?:running|in progress|in-progress|active)\s+for\s+(?:client|customer)?\s*(?:name\s+(?:which\s+is|is)\s+)?(.+?)(?:\?|$)/i,
    /(?:for|with)\s+(?:client|customer)\s+(?:name\s+(?:which\s+is|is)|i\.e\.?|namely)\s+(.+?)(?:\?|$)/i,
    // Require a word boundary after customer/client so "customers …" is not "customer" + "s …"
    /(?:customer|client)(?!s\b)\s+(?:i\.e\.?|namely\s+)?([a-z][\w\s.'-]{1,50})/i,
    /(?:status of|orders for|jobs for)\s+([a-z][\w\s.'-]{1,50})/i,
  ];
  for (const p of patterns) {
    const m = message.match(p);
    if (m?.[1]) {
      const name = cleanCustomerName(m[1]);
      const firstToken = name.split(/\s+/)[0] || name;
      if (
        name.length >= 2 &&
        !JOB_CUSTOMER_NAME_STOP.test(name) &&
        !JOB_CUSTOMER_NAME_STOP.test(firstToken)
      ) {
        return name;
      }
    }
  }
  return null;
}

export function parsePartNameFromMessage(message: string): string | null {
  if (/(customer|client)\s*(?:i\.e\.?|namely)?/i.test(message)) return null;

  const patterns = [
    /(?:working on|work on|doing work on)\s+(?:the\s+)?(.+?)(?:\?|$)/i,
    /jobs?\s+(?:for|on|involving)\s+(?:the\s+)?(.+?)(?:\?|$)/i,
    /(?:part|item)\s+(?:named\s+)?(.+?)(?:\?|$)/i,
  ];
  for (const p of patterns) {
    const m = message.match(p);
    if (m?.[1]) {
      const term = m[1].trim().replace(/[?.!]+$/, "").trim();
      if (term.length >= 2 && !/^customer\b/i.test(term)) return term;
    }
  }
  return null;
}

export type JobAttributeQuestion =
  | "sales_order"
  | "produced"
  | "item_cost"
  | "operations"
  | "customer"
  | "status"
  | "due_date"
  | "part";

export function detectJobAttributeQuestion(message: string): JobAttributeQuestion | null {
  if (!parseJobReference(message)) return null;
  const q = message.toLowerCase().trim();

  if (/(only|just|tell me|what is|which).*(sales order|so number|\bso\b)/.test(q) || /\bsales order\b/.test(q)) {
    return "sales_order";
  }
  if (/(how many|number of|count).*(units?|produced)/.test(q) || /units?\s+produced/.test(q)) {
    return "produced";
  }
  if (/item\s*cost|cost\s+(?:for|of)/.test(q)) return "item_cost";
  if (/operations?\s*(ran|run|completed|count)?/.test(q) || /how many\s+operations?/.test(q)) {
    return "operations";
  }
  if (/(only|just|what is).*(customer|client)/.test(q)) return "customer";
  if (/(only|just|what is).*(status)/.test(q)) return "status";
  if (/(only|just|what is).*(due date|due)/.test(q)) return "due_date";
  if (/(only|just|what is).*(part|item name|item)/.test(q)) return "part";
  return null;
}

export function answerJobAttributeQuestion(message: string, job: JobContextRow): string | null {
  const attr = detectJobAttributeQuestion(message);
  if (!attr) return null;

  const label = `Job #${job.jobId}`;
  switch (attr) {
    case "sales_order":
      return job.salesOrderNumber
        ? `The sales order linked with ${label} is ${job.salesOrderNumber}.`
        : `No sales order is linked with ${label}.`;
    case "produced":
      return `${job.producedQty} unit${job.producedQty === 1 ? "" : "s"} produced on ${label} (${job.producedQty} of ${job.orderedQty} ordered).`;
    case "item_cost":
      return job.itemCost != null
        ? `The item cost for ${label} (${job.partName || "Part"}) is £${job.itemCost.toFixed(2)}.`
        : `Item cost is not available for ${label}.`;
    case "operations": {
      const ran = job.completedOperations;
      const total = job.operationCount;
      if (/how many\s+operations?/.test(message.toLowerCase())) {
        return `Yes, ${label} (${job.partName || "Part"}) has ${total} operation${total === 1 ? "" : "s"}.`;
      }
      return `For ${label}, ${ran} of ${total} operation${total === 1 ? "" : "s"} ${ran === 1 ? "has" : "have"} been completed.`;
    }
    case "customer":
      return job.customerName
        ? `The customer for ${label} is ${job.customerName}.`
        : `No customer is linked with ${label}.`;
    case "status":
      return `The status of ${label} is ${formatStatusLabel(job.status)}.`;
    case "due_date":
      return job.dueDate
        ? `The production due date for ${label} is ${formatDueDateShort(job.dueDate)}.`
        : `No due date is set for ${label}.`;
    case "part":
      return `The item for ${label} is ${job.partName || "unknown"}.`;
    default:
      return null;
  }
}

export async function findJobsByPartName(term: string): Promise<JobContextRow[]> {
  const t = term.trim();
  if (!t) return [];
  return fetchJobsQuery((qb) => {
    qb.andWhere("(item.itemTitle LIKE :pat OR item.itemSubtitle LIKE :pat)", {
      pat: `%${t}%`,
    });
  }, 15);
}

export async function findJobByIdOrNumber(ref: string): Promise<JobContextRow[]> {
  const num = ref.trim();
  if (!num) return [];

  const repo = AppDataSource.getRepository(SalesOrderItemJob);
  let qb = repo
    .createQueryBuilder("job")
    .leftJoinAndSelect("job.item", "item")
    .leftJoinAndSelect("item.salesOrder", "order")
    .leftJoinAndSelect("order.customer", "customer");

  const idNum = parseInt(num, 10);
  if (!isNaN(idNum) && String(idNum) === num.replace(/\.\d+$/, "")) {
    qb.andWhere("(job.id = :id OR job.job_number = :ref)", { id: idNum, ref: num });
  } else {
    qb.andWhere("job.job_number = :ref", { ref: num });
  }
  qb.take(5);

  const jobs = await qb.getMany();
  const assignmentMap = await loadAssignmentsByJobId(jobs.map((j) => j.id));
  return Promise.all(
    jobs.map((j) => enrichJobRow(j, mapJobToRow(j, assignmentMap.get(j.id) || [])))
  );
}

export function formatJobsAsBulletList(rows: JobContextRow[], title: string): string {
  if (!rows.length) {
    return "No matching jobs found.";
  }
  const lines = rows.map((j) => `• ${formatJobLineCompact(j)}`);
  return `${title}:\n${lines.join("\n")}`;
}

export interface CustomerJobBreakdownRow {
  customerName: string;
  total: number;
  running: number;
  fullySubcontracted: number;
  partiallySubcontracted: number;
  inHouse: number;
}

export function isCustomerBreakdownQuestion(message: string): boolean {
  const q = message.toLowerCase().trim();
  // Master-data customer list/count/export — not a jobs-per-customer breakdown
  if (
    (/\b(how\s+many|number\s+of|count\s+of|list|show|share|view|get|download|csv|export)\b/.test(q) ||
      /\bcustomers?\s+list\b/.test(q)) &&
    /\bcustomers?\b/.test(q) &&
    !/\bjobs?\b/.test(q)
  ) {
    return false;
  }
  if (parseCustomerNameFromMessage(message) && !/(each|every|per|by)\s+customer/.test(q)) {
    return false;
  }
  return (
    /(for each|per|by|every)\s+customer/.test(q) ||
    (/(each customer|all customers|every customer)/.test(q) && /\bjobs?\b/.test(q)) ||
    (/list\s+all.*\d*\s*jobs?/.test(q) && /customer/.test(q)) ||
    (/how many.*jobs?.*running/.test(q) && /customer/.test(q) && /(each|per|by|every)/.test(q))
  );
}

export async function buildCustomerJobsBreakdown(): Promise<{
  totalJobs: number;
  customers: CustomerJobBreakdownRow[];
}> {
  if (!AppDataSource.isInitialized) {
    return { totalJobs: 0, customers: [] };
  }

  const repo = AppDataSource.getRepository(SalesOrderItemJob);
  let qb = repo
    .createQueryBuilder("job")
    .leftJoinAndSelect("job.item", "item")
    .leftJoinAndSelect("item.salesOrder", "order")
    .leftJoinAndSelect("order.customer", "customer");

  qb = applyJobsListFilter(qb);
  const jobs = await qb.getMany();

  const byCustomer = new Map<string, CustomerJobBreakdownRow>();

  for (const job of jobs) {
    const customerName =
      job.item?.salesOrder?.customer_name ??
      job.item?.salesOrder?.customer?.customerName ??
      "Unknown Customer";

    const stats =
      byCustomer.get(customerName) ||
      ({
        customerName,
        total: 0,
        running: 0,
        fullySubcontracted: 0,
        partiallySubcontracted: 0,
        inHouse: 0,
      } satisfies CustomerJobBreakdownRow);

    stats.total += 1;
    const statusKey = normalizeJobStatusKey(job.status);
    if (OPEN_STATUSES.has(statusKey)) {
      stats.running += 1;
    }
    if (job.is_fully_subcontracted) {
      stats.fullySubcontracted += 1;
    } else if (job.item?.is_subcontracted) {
      stats.partiallySubcontracted += 1;
    } else {
      stats.inHouse += 1;
    }

    byCustomer.set(customerName, stats);
  }

  const customers = Array.from(byCustomer.values()).sort((a, b) => b.total - a.total);
  return { totalJobs: jobs.length, customers };
}

export function formatCustomerBreakdownReply(
  data: { totalJobs: number; customers: CustomerJobBreakdownRow[] },
  dashboardTotal?: number
): string {
  if (!data.customers.length) {
    return "I couldn't find any production jobs grouped by customer.";
  }

  const totalNote =
    dashboardTotal != null && dashboardTotal !== data.totalJobs
      ? ` (${dashboardTotal} on dashboard)`
      : "";
  const lines = [
    `Here is the breakdown across ${data.customers.length} customers (${data.totalJobs} production jobs${totalNote}):`,
    "",
  ];

  for (const c of data.customers) {
    lines.push(
      `• ${c.customerName} — ${c.total} jobs — ${c.running} running — ${c.fullySubcontracted} fully subcontracted — ${c.partiallySubcontracted} partially subcontracted — ${c.inHouse} in-house`
    );
  }

  const sumRunning = data.customers.reduce((n, c) => n + c.running, 0);
  const sumFull = data.customers.reduce((n, c) => n + c.fullySubcontracted, 0);
  const sumPartial = data.customers.reduce((n, c) => n + c.partiallySubcontracted, 0);
  lines.push("");
  lines.push(
    `Totals: ${sumRunning} running, ${sumFull} fully subcontracted, ${sumPartial} partially subcontracted.`
  );

  return lines.join("\n");
}

export function formatCustomerRunningCountReply(
  customerName: string,
  rows: JobContextRow[],
  wantsRunningOnly: boolean
): string {
  const running = rows.filter((r) => OPEN_STATUSES.has(r.status));
  const count = wantsRunningOnly ? running.length : rows.length;

  if (!count) {
    return wantsRunningOnly
      ? `For customer ${customerName}, there are no jobs currently running.`
      : `I couldn't find any jobs for customer ${customerName}.`;
  }

  if (wantsRunningOnly) {
    return `For customer ${customerName}, ${count} job${count === 1 ? "" : "s"} ${count === 1 ? "is" : "are"} currently running.`;
  }

  return `For customer ${customerName}, there ${count === 1 ? "is" : "are"} ${count} job${count === 1 ? "" : "s"} in total (${running.length} running).`;
}
