import type { JobExportStatus, JobListItem, JobStats, JobStatusFilter } from "../types/job.types";

const STATUS_EQUIVALENTS: Record<Exclude<JobStatusFilter, "all">, string[]> = {
  pending: ["pending", "draft", "saved", ""],
  "in-progress": [
    "in-progress",
    "in progress",
    "active",
    "processing",
    "waiting for reserve",
    "waiting for release",
    "waiting for free issue material",
    "subcontracted work",
  ],
  "on-hold": ["on-hold", "on hold", "hold", "paused"],
  completed: ["completed", "done", "closed", "fulfilled"],
  cancelled: ["cancelled", "canceled", "declined", "void"],
};

export const fmtJobCurrency = (value?: number | string | null) => {
  const n = Number(value) || 0;
  const safeN = Math.abs(n) < 0.0001 ? 0 : n;
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(safeN);
};

export const fmtJobDate = (d?: string | null) =>
  d
    ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" })
    : "—";

export const fmtJobDateTime = (d?: string | null) => {
  if (!d) return "—";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const normalizeJobStatus = (status?: string | null) => (status || "").toLowerCase().trim();

export const getJobStatusKey = (status?: string | null): Exclude<JobStatusFilter, "all"> => {
  const normalized = normalizeJobStatus(status);
  for (const [key, values] of Object.entries(STATUS_EQUIVALENTS)) {
    if (values.includes(normalized)) return key as Exclude<JobStatusFilter, "all">;
  }
  return "pending";
};

export const matchesJobStatusFilter = (filter: JobStatusFilter, status?: string | null) => {
  if (filter === "all") return true;
  return getJobStatusKey(status) === filter;
};

export const isOperationJob = (job: JobListItem) =>
  !!job.operation_name ||
  job.is_operation ||
  (job.job_type === "Scheduling" && (job.job_notes || "").includes("Operation:"));

export const isProductionJob = (job: JobListItem) =>
  job.job_type === "Production" && !isOperationJob(job);

export const matchesJobTypeFilter = (job: JobListItem, filter: "all" | "production" | "operations") => {
  if (filter === "all") return true;
  if (filter === "production") return isProductionJob(job);
  if (filter === "operations") return isOperationJob(job);
  return true;
};

export const getExportStatus = (job: JobListItem): JobExportStatus => {
  const s = job.export_job_status;
  if (s === "In Progress" || s === "Completed" || s === "Pending") return s;
  const key = getJobStatusKey(job.status);
  if (key === "completed") return "Completed";
  if (key === "in-progress" || key === "on-hold") return "In Progress";
  return "Pending";
};

export type JobCategoryKey = "operation" | "subcontract" | "calculator" | "manual" | "stock";

/**
 * Job origin / pricing category:
 * Calculator | Manual | Subcontract
 * (plus Operation for routing child jobs)
 */
export function getJobCategory(job: JobListItem): { label: string; key: JobCategoryKey } {
  if (isOperationJob(job)) return { label: "Operation", key: "operation" };

  if (job.is_stock_job || job.job_origin === "stock") {
    return { label: "Stock", key: "stock" };
  }

  // Same type as the sales order line. A file or the quotation header must not relabel it.
  const mode = String(job.pricing_mode || "").toLowerCase().trim();
  if (mode === "manual") return { label: "Manual", key: "manual" };
  if (mode === "subcon" || mode === "subcontract" || mode === "sub-contract") {
    return { label: "Subcontract", key: "subcontract" };
  }
  if (mode === "calculator" || mode === "calculated") {
    return { label: "Calculator", key: "calculator" };
  }

  if (job.is_fully_subcontracted || job.is_item_subcontracted) {
    return { label: "Subcontract", key: "subcontract" };
  }
  if (job.item_has_manual_document) {
    return { label: "Manual", key: "manual" };
  }
  const qt = String(job.quotation_type || "").toLowerCase().trim();
  if (qt === "manual") return { label: "Manual", key: "manual" };

  return { label: "Calculator", key: "calculator" };
}

export const computeJobStats = (
  jobs: JobListItem[],
  typeFilter: "all" | "production" | "operations" = "production"
): JobStats => {
  const scoped =
    typeFilter === "operations"
      ? jobs.filter(isOperationJob)
      : typeFilter === "all"
        ? jobs
        : jobs.filter(isProductionJob);
  const sum = (list: JobListItem[]) => list.reduce((acc, j) => acc + (Number(j.item_cost) || 0), 0);

  const pending = scoped.filter((j) => getExportStatus(j) === "Pending" && getJobStatusKey(j.status) !== "cancelled");
  const inProgress = scoped.filter((j) => getExportStatus(j) === "In Progress" && getJobStatusKey(j.status) !== "cancelled");
  const completed = scoped.filter((j) => getExportStatus(j) === "Completed");
  const cancelled = scoped.filter((j) => getJobStatusKey(j.status) === "cancelled");

  return {
    all: scoped.length,
    allValue: sum(scoped),
    pending: pending.length,
    pendingValue: sum(pending),
    inProgress: inProgress.length,
    inProgressValue: sum(inProgress),
    completed: completed.length,
    completedValue: sum(completed),
    cancelled: cancelled.length,
    cancelledValue: sum(cancelled),
  };
};

export const formatJobTableId = (job: JobListItem, parentJobId?: number | null) => {
  const pid = parentJobId ?? job.parent_job_id;
  if (isOperationJob(job) && pid != null) {
    return formatProductionJobId({ id: pid });
  }
  return formatProductionJobId({ id: job.id, jobNumber: job.job_number });
};

/** Always the production job, e.g. "Job 31" — never operation row ids like job-12 or 31.1 */
export function formatProductionJobId(opts: {
  id?: number | string | null;
  jobNumber?: string | null;
  parentJobId?: number | string | null;
}): string {
  const num = String(opts.jobNumber || "").trim();
  if (num.startsWith("SJ-")) return num;
  const parent = Number(opts.parentJobId);
  if (Number.isFinite(parent) && parent > 0) return `Job ${parent}`;

  const id = Number(opts.id);
  
  // Prefer job_number (which looks like "100" or "100.1") over the internal database row ID.
  const raw = String(opts.jobNumber || "").trim();
  if (raw) {
    const dotted = raw.match(/^#?(\d+(?:\.\d+)*)$/);
    if (dotted && dotted[1].includes(".")) {
      const parts = dotted[1].split(".");
      return `Job ${parts[0]}`;
    }
    const plain = raw.match(/^(?:job[-_\s]*)?#?(\d+)$/i);
    if (plain) return `Job ${plain[1]}`;
    return raw.startsWith("Job ") ? raw : `Job ${raw}`;
  }

  if (Number.isFinite(id) && id > 0) {
    return `Job ${id}`;
  }

  return "—";
}

/** Production job + operation index, e.g. "Job 256.1" (matches scheduling queue cards). */
export function formatAssignmentJobReference(a: {
  parent_job_id?: number | null;
  parentJobId?: number | null;
  job_id?: number | null;
  jobId?: number | null;
  operation_sequence?: number | null;
  operationSequence?: number | null;
  job?: { job_number?: string | null; id?: number } | null;
}): string {
  const parentId = Number(a.parent_job_id ?? a.parentJobId ?? a.job_id ?? a.jobId ?? a.job?.id);
  const seq = Number(a.operation_sequence ?? a.operationSequence);
  if (Number.isFinite(parentId) && parentId > 0 && Number.isFinite(seq) && seq > 0) {
    return `Job ${parentId}.${seq}`;
  }
  const raw = String(a.job?.job_number || "").trim();
  const dotted = raw.match(/^#?(\d+\.\d+)$/);
  if (dotted) return `Job ${dotted[1]}`;
  return formatProductionJobId({
    id: a.job_id ?? a.jobId ?? a.job?.id,
    jobNumber: a.job?.job_number,
    parentJobId: a.parent_job_id ?? a.parentJobId,
  });
}

export function formatOperationCode(
  sequence?: number | string | null,
  jobNumber?: string | null
): string | null {
  const raw = String(jobNumber || "").trim();
  const dotted = raw.match(/^#?\d+\.([\d.]+)$/);
  if (dotted) return `OP${dotted[1]}`;
  const seq = Number(sequence);
  if (Number.isFinite(seq) && seq > 0) return `OP${seq}`;
  return null;
}

export const timeAgo = (dateStr?: string | null) => {
  if (!dateStr) return "";
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  const m = Math.floor(diff / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
};

/** True when production is finished — status closed or required quantity produced. */
export function isProductionJobComplete(job: {
  status?: string | null;
  export_job_status?: string | null;
  produced_qty?: number | null;
  ordered_qty?: number | null;
  required_to_produce?: number | null;
}): boolean {
  const status = String(job.export_job_status || job.status || "")
    .toLowerCase()
    .trim();
  if (["completed", "done", "closed", "fulfilled"].includes(status)) return true;

  const required = Number(job.required_to_produce ?? job.ordered_qty ?? 0);
  const produced = Number(job.produced_qty ?? 0);
  return required > 0 && produced >= required;
}

const STARTED_SHOP_FLOOR_STATUSES = new Set([
  "setup_pending",
  "setup_ready",
  "running",
  "paused",
  "completed",
]);

export function isJobOperationShopFloorStarted(op: {
  scheduling_status?: string | null;
  actual_start_time?: string | null;
  setup_elapsed_seconds?: number;
  runtime_elapsed_seconds?: number;
  shop_floor_started?: boolean;
}): boolean {
  if (op.shop_floor_started) return true;
  const st = String(op.scheduling_status || "").toLowerCase();
  if (STARTED_SHOP_FLOOR_STATUSES.has(st)) return true;
  if (op.actual_start_time) return true;
  if ((op.setup_elapsed_seconds ?? 0) > 0 || (op.runtime_elapsed_seconds ?? 0) > 0) return true;
  return false;
}

export function resolveJobOperationDisplayResource(
  op: {
    display_resource?: string | null;
    machine_name?: string | null;
    machine_type?: string | null;
    machine_work_category_name?: string | null;
    machine_work_category_id?: number | null;
  },
  shopFloorStarted?: boolean
): string {
  if (String(op.display_resource || "").trim()) return String(op.display_resource).trim();
  const started = shopFloorStarted ?? false;
  if (started && String(op.machine_name || "").trim()) return String(op.machine_name).trim();
  if (String(op.machine_type || "").trim()) return String(op.machine_type).trim();
  if (op.machine_work_category_id && op.machine_work_category_name) {
    return `${op.machine_work_category_name} (auto-assign)`;
  }
  if (op.machine_work_category_id) return "Work category (auto-assign)";
  return String(op.machine_name || "").trim();
}

/** Job routing tab: after category work runs, show machine name only (like fixed-machine ops). */
export function resolveJobOperationTitleForDisplay(
  op: {
    operation_name?: string | null;
    machine_name?: string | null;
    machine_work_category_id?: number | null;
  },
  shopFloorStarted: boolean
): string {
  if (
    shopFloorStarted &&
    op.machine_work_category_id != null &&
    Number(op.machine_work_category_id) > 0 &&
    String(op.machine_name || "").trim()
  ) {
    return String(op.machine_name).trim();
  }
  return op.operation_name || "Operation";
}

export function isStockListJob(job: Pick<JobListItem, "is_stock_job" | "job_origin">): boolean {
  return Boolean(job.is_stock_job) || job.job_origin === "stock";
}

/** Jobs / ops list captions — keep table rows compact. */
export function truncateJobListCaption(text: string | null | undefined, maxLen = 30): string {
  const s = String(text ?? "").trim();
  if (!s) return "—";
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen)}...`;
}

/** Jobs list “Customer / Item” column — stock jobs emphasize catalog item name. */
export function getJobListCustomerItemLabels(job: JobListItem): {
  primary: string;
  secondary: string;
  avatarSeed: string;
} {
  if (isStockListJob(job)) {
    const catalog = (job as JobListItem & { catalog_item?: { itemName?: string | null } })
      .catalog_item;
    const itemName =
      String(
        job.item_title ||
          catalog?.itemName ||
          job.item_subtitle ||
          job.item_code ||
          ""
      ).trim() || "—";
    const secondary =
      job.item_subtitle && job.item_subtitle !== job.item_title
        ? String(job.item_subtitle)
        : "Stock job";
    return {
      primary: itemName,
      secondary: truncateJobListCaption(secondary),
      avatarSeed: itemName,
    };
  }
  return {
    primary: job.customer_name || "—",
    secondary: truncateJobListCaption(job.item_title || job.item_subtitle || ""),
    avatarSeed: job.customer_name || job.item_title || "?",
  };
}

export function shouldHideCategoryOnJobOperationDisplay(
  op: { machine_work_category_id?: number | null; machine_name?: string | null },
  shopFloorStarted: boolean
): boolean {
  return (
    shopFloorStarted &&
    op.machine_work_category_id != null &&
    Number(op.machine_work_category_id) > 0 &&
    Boolean(String(op.machine_name || "").trim())
  );
}
