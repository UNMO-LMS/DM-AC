import { isStrictManufacturingJobComplete } from "./jobStatusSyncService";

export type JobLike = {
  id: number;
  job_number?: string | null;
  job_type?: string | null;
  parentJobId?: number | null;
  parent_job_id?: number | null;
  job_notes?: string | null;
  status?: string | null;
  produced_qty?: number | null;
  shipped_qty?: number | null;
  ordered_qty?: number | null;
};

export const MAX_JOB_MONITORING_ORDER_IDS = 5000;

export function isTopLevelProductionJob(job: JobLike): boolean {
  const parent = job.parentJobId ?? job.parent_job_id ?? null;
  if (parent != null && Number(parent) > 0) return false;
  return String(job.job_type || "").toLowerCase() === "production";
}

export function isOperationJob(job: JobLike): boolean {
  if (String(job.job_type || "") !== "Scheduling") return false;
  return String(job.job_notes || "").includes("Operation:");
}

export function extractOperationName(jobNotes: string | null | undefined): string {
  if (!jobNotes) return "";
  const match = jobNotes.match(/Operation:\s*(.+?)\s*\(/);
  return match ? match[1].trim() : "";
}

export function extractOperationSequence(jobNotes: string | null | undefined): number {
  if (!jobNotes) return 0;
  const match = jobNotes.match(/Sequence:\s*(\d+)/);
  return match ? parseInt(match[1], 10) : 0;
}

export function formatJobNumber(job: JobLike): string {
  const num =
    job.job_number != null && String(job.job_number) !== String(job.id)
      ? job.job_number
      : job.id;
  return num != null ? `#${num}` : "";
}

export function rollupBuiltShipped(
  productionJobs: JobLike[],
  lineQuantity: number
): { built: number; shipped: number; remaining: number } {
  const cap = Math.max(0, Number(lineQuantity) || 0);
  let built = 0;
  let shipped = 0;
  for (const j of productionJobs) {
    built += Number(j.produced_qty || 0);
    shipped += Number(j.shipped_qty || 0);
  }
  built = Math.min(cap, built);
  shipped = Math.min(cap, shipped);
  const remaining = Math.max(0, cap - built);
  return { built, shipped, remaining };
}

export function joinDistinctSemi(values: string[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const t = v.trim();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out.join("; ");
}

export function operationsProgressForParent(
  parentId: number,
  allJobs: JobLike[]
): { completed: number; total: number; currentOperation: string } {
  const ops = allJobs
    .filter((j) => Number(j.parentJobId ?? j.parent_job_id) === Number(parentId))
    .filter(isOperationJob)
    .sort(
      (a, b) =>
        extractOperationSequence(a.job_notes) - extractOperationSequence(b.job_notes)
    );

  if (!ops.length) return { completed: 0, total: 0, currentOperation: "" };

  let completed = 0;
  for (const op of ops) {
    if (isStrictManufacturingJobComplete(op.status, op)) completed += 1;
  }

  let currentOperation = "";
  for (const op of ops) {
    if (!isStrictManufacturingJobComplete(op.status, op)) {
      currentOperation = extractOperationName(op.job_notes);
      break;
    }
  }

  return { completed, total: ops.length, currentOperation };
}

export function aggregateOperationsForProductionJobs(
  productionJobs: JobLike[],
  allJobs: JobLike[]
): { opsLabel: string; currentOperation: string } {
  const parts: string[] = [];
  const currents: string[] = [];
  for (const p of productionJobs) {
    const { completed, total, currentOperation } = operationsProgressForParent(p.id, allJobs);
    if (total > 0) parts.push(`${completed}/${total}`);
    if (currentOperation) currents.push(currentOperation);
  }
  return {
    opsLabel: joinDistinctSemi(parts),
    currentOperation: joinDistinctSemi(currents),
  };
}

/** CSV formula injection guard */
export function sanitizeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (!str) return "";
  if (/^[=+\-@]/.test(str)) return `'${str}`;
  return str;
}

export function formatExportDateDdMmYyyy(value: Date | string | null | undefined): string {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
      const [y, m, day] = value.slice(0, 10).split("-");
      return `${day}/${m}/${y}`;
    }
    return "";
  }
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const year = d.getUTCFullYear();
  return `${day}/${month}/${year}`;
}