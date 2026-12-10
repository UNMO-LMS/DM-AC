import { Brackets } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";

/** Matches jobs-unified.html STATUS_EQUIVALENTS */
const STATUS_EQUIVALENTS: Record<string, string[]> = {
  pending: ["pending", "draft", "saved", ""],
  "in-progress": ["in-progress", "in progress", "active", "processing"],
  "on-hold": ["on-hold", "on hold", "hold", "paused"],
  completed: ["completed", "done", "closed", "fulfilled"],
  cancelled: ["cancelled", "canceled", "declined", "void"],
};

export function normalizeJobStatusKey(status: string | null | undefined): string {
  const normalized = (status || "").toLowerCase().trim();
  for (const [key, values] of Object.entries(STATUS_EQUIVALENTS)) {
    if (values.includes(normalized)) return key;
  }
  return "pending";
}

export interface JobsDashboardSummary {
  total: number;
  pending: number;
  inProgress: number;
  onHold: number;
  completed: number;
  cancelled: number;
}

/**
 * Same job set as GET /api/jobs/all (default): excludes routing operation rows.
 * Status buckets match jobs-unified.html status filter cards.
 */
export async function getJobsDashboardSummary(): Promise<JobsDashboardSummary> {
  const repo = AppDataSource.getRepository(SalesOrderItemJob);
  const jobs = await repo
    .createQueryBuilder("job")
    .select(["job.id", "job.status"])
    .where(
      new Brackets((qb) => {
        qb.where("job.job_type != :schedOnly", { schedOnly: "Scheduling" }).orWhere(
          "(job.job_notes IS NULL OR job.job_notes NOT LIKE :opLike)",
          { opLike: "%Operation:%" }
        );
      })
    )
    .getMany();

  const summary: JobsDashboardSummary = {
    total: jobs.length,
    pending: 0,
    inProgress: 0,
    onHold: 0,
    completed: 0,
    cancelled: 0,
  };

  for (const job of jobs) {
    const key = normalizeJobStatusKey(job.status);
    if (key === "pending") summary.pending++;
    else if (key === "in-progress") summary.inProgress++;
    else if (key === "on-hold") summary.onHold++;
    else if (key === "completed") summary.completed++;
    else if (key === "cancelled") summary.cancelled++;
  }

  return summary;
}
