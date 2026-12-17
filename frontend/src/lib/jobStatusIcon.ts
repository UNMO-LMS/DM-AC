import type { ScheduleAssignment } from "../types/scheduling.types";
import { productionJobKey } from "./schedulingBoardFilters";
import { isFoReworkAwaitingSetup } from "./operationTimePlanDisplay";
import { isSetupAwaitingLaborAssignment } from "./schedulingUtils";

import pendingIcon from "../assets/jobs/Jobstatus/pending.svg";
import readyIcon from "../assets/jobs/Jobstatus/Ready.svg";
import runningIcon from "../assets/jobs/Jobstatus/running.svg";
import pauseIcon from "../assets/jobs/Jobstatus/pause.svg";
import completedIcon from "../assets/jobs/Jobstatus/Completed.svg";
import firstOffIcon from "../assets/jobs/Jobstatus/firstoff.svg";

export type JobStatusIconKey = "pending" | "ready" | "running" | "pause" | "completed" | "firstoff";

const ICON_SRC: Record<JobStatusIconKey, string> = {
  pending: pendingIcon,
  ready: readyIcon,
  running: runningIcon,
  pause: pauseIcon,
  completed: completedIcon,
  firstoff: firstOffIcon,
};

const LABEL: Record<JobStatusIconKey, string> = {
  pending: "Pending",
  ready: "Ready",
  running: "Running",
  pause: "Paused",
  completed: "Completed",
  firstoff: "First-off pending",
};

/** Most active status wins when a job has ops in different states (e.g. break-job / multi-op). */
const AGGREGATE_PRIORITY: JobStatusIconKey[] = [
  "pause",
  "running",
  "firstoff",
  "ready",
  "pending",
  "completed",
];

function parseAssignmentNotes(notes?: string | null): Record<string, unknown> {
  if (!notes?.trim()) return {};
  try {
    const parsed = JSON.parse(notes);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function isToolBlockedAssignment(a: ScheduleAssignment): boolean {
  const meta = parseAssignmentNotes(a.notes);
  const block =
    a.active_tool_breakage_block ||
    (a as { activeToolBreakageBlock?: { isBlocked?: boolean } }).activeToolBreakageBlock ||
    meta._toolBreakageBlock ||
    (Array.isArray(meta._toolBreakageBlocks)
      ? (meta._toolBreakageBlocks as { isBlocked?: boolean }[]).find((b) => b?.isBlocked)
      : null) ||
    (meta._toolBreakageAlert &&
    typeof meta._toolBreakageAlert === "object" &&
    (meta._toolBreakageAlert as { continuedRunning?: boolean }).continuedRunning === false
      ? { isBlocked: true }
      : null);
  return Boolean(
    (block as { isBlocked?: boolean } | null)?.isBlocked ||
      (a as { is_tool_blocked?: boolean }).is_tool_blocked ||
      String(a.display_status || "").toLowerCase().includes("halted · tool") ||
      String(a.display_status || "").toLowerCase().includes("tool breakage") ||
      (a as { pause_reason?: string }).pause_reason === "tool_breakage"
  );
}

function isSetupDoneForFirstOff(a: ScheduleAssignment): boolean {
  const displayStatusStr = String(a.display_status || "").toLowerCase();
  return Boolean(
    a.setup_completed ||
      displayStatusStr === "setup complete" ||
      displayStatusStr.includes("setup complete") ||
      isSetupAwaitingLaborAssignment(a) ||
      ["setup_ready", "running", "paused", "completed"].includes(
        String(a.scheduling_status || "").toLowerCase()
      )
  );
}

function isFirstOffPendingOnOp(a: ScheduleAssignment): boolean {
  if (!a.first_off_required) return false;
  const fo = String(a.first_off_status || "pending").toLowerCase();
  if (fo === "approved" || fo === "not_required") return false;
  if (isFoReworkAwaitingSetup({
    fo_run_piece_rule_enabled: Boolean(a.fo_run_piece_rule_enabled),
    fo_attempt_count: a.fo_attempt_count,
    scheduling_status: a.scheduling_status,
    first_off_required: a.first_off_required,
  })) {
    return false;
  }
  return isSetupDoneForFirstOff(a);
}

/** Map one operation to a job status icon bucket. */
export function classifyOpJobStatusIcon(a: ScheduleAssignment): JobStatusIconKey | null {
  const status = String(a.scheduling_status || "").toLowerCase();
  if (status === "cancelled") return null;

  if (isToolBlockedAssignment(a) || status === "paused") return "pause";
  if (status === "running") return "running";
  if (isFirstOffPendingOnOp(a)) return "firstoff";
  if (status === "setup_ready") return "ready";
  if (status === "completed") return "completed";
  if (["pending", "scheduled", "setup_pending"].includes(status)) return "pending";

  const ds = String(a.display_status || "").toLowerCase();
  if (ds.includes("paused") || ds.includes("halt")) return "pause";
  if (ds.includes("running")) return "running";
  if (ds.includes("complete") && status === "completed") return "completed";
  if (ds.includes("ready") || ds.includes("setup")) return "ready";
  if (ds.includes("pending")) return "pending";

  return "pending";
}

export interface JobStatusIconResolved {
  key: JobStatusIconKey;
  src: string;
  label: string;
}

export function jobStatusIconFromKey(key: JobStatusIconKey): JobStatusIconResolved {
  return { key, src: ICON_SRC[key], label: LABEL[key] };
}

/** Row highlight on Associated Jobs table (legacy 3-tone CSS). */
export function associatedJobsRowToneFromIconKey(
  key: JobStatusIconKey
): "running" | "paused" | "completed" {
  if (key === "completed") return "completed";
  if (key === "running" || key === "ready") return "running";
  return "paused";
}

/** Matches backend `isStrictManufacturingJobComplete` (not "Partially Completed"). */
export function isStrictManufacturingJobCompleteForIcon(job: {
  status?: string | null;
  ordered_qty?: number | null;
  produced_qty?: number | null;
  display_ordered_qty?: number | null;
  total_order?: number | null;
}): boolean {
  const st = String(job.status || "")
    .toLowerCase()
    .trim()
    .replace(/_/g, " ");
  if (!st || st === "partially completed" || st.includes("reserve") || st.includes("waiting")) {
    return false;
  }
  if (!(st === "completed" || st === "done" || st === "closed" || st === "fulfilled")) {
    return false;
  }
  const ordered = Number(job.ordered_qty ?? job.display_ordered_qty ?? job.total_order ?? 0);
  const produced = Number(job.produced_qty ?? 0);
  if (ordered > 0 && produced < ordered) return false;
  return true;
}

export function resolveSalesOrderJobStatusIcon(job: {
  status?: string | null;
  shop_floor_tone?: "running" | "paused" | "completed" | null;
  job_status_icon?: JobStatusIconKey | null;
  ordered_qty?: number | null;
  produced_qty?: number | null;
  display_ordered_qty?: number | null;
  total_order?: number | null;
}): JobStatusIconResolved {
  const fromApi = job.job_status_icon;
  if (fromApi && fromApi in ICON_SRC) {
    return jobStatusIconFromKey(fromApi);
  }
  if (isStrictManufacturingJobCompleteForIcon(job)) {
    return jobStatusIconFromKey("completed");
  }
  const tone = job.shop_floor_tone;
  if (tone === "running") return jobStatusIconFromKey("running");
  if (tone === "completed") return jobStatusIconFromKey("completed");
  const s = String(job.status || "").toLowerCase();
  if (s.includes("run")) return jobStatusIconFromKey("running");
  return jobStatusIconFromKey("pending");
}

/**
 * Pick one icon for the production job: if any op matches a status, the highest-priority
 * active status across all ops is used (break-job / parallel ops may differ — any op counts).
 */
export function resolveJobStatusIcon(
  allAssignments: ScheduleAssignment[],
  anchor: ScheduleAssignment
): JobStatusIconResolved {
  const key = productionJobKey(anchor);
  const ops = allAssignments.filter((a) => productionJobKey(a) === key);
  const pool = ops.length > 0 ? ops : [anchor];

  const present = new Set<JobStatusIconKey>();
  for (const op of pool) {
    const k = classifyOpJobStatusIcon(op);
    if (k) present.add(k);
  }

  if (present.size === 0) {
    return { key: "pending", src: ICON_SRC.pending, label: LABEL.pending };
  }

  if (present.size === 1 && present.has("completed") && pool.every((o) => classifyOpJobStatusIcon(o) === "completed")) {
    return { key: "completed", src: ICON_SRC.completed, label: LABEL.completed };
  }

  for (const p of AGGREGATE_PRIORITY) {
    if (present.has(p)) {
      return { key: p, src: ICON_SRC[p], label: LABEL[p] };
    }
  }

  return { key: "pending", src: ICON_SRC.pending, label: LABEL.pending };
}