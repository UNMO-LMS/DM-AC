import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { Machine } from "../entity/Machine";
import { resolveAssignmentFirstOff } from "./assignmentFirstOffResolver";
import { TaskTimerService } from "./taskTimerService";

export type ShopFloorCardStatus = "running" | "waiting" | "pending" | "available" | "down";

export type ShopFloorStatusHint = "first_off" | "paused" | "setup" | "queued" | null;

const WIP_STATUSES = new Set(["running", "paused", "setup_ready", "setup_pending", "scheduled", "pending"]);

const STATUS_PRIORITY: Record<string, number> = {
  running: 0,
  paused: 1,
  setup_ready: 2,
  setup_pending: 3,
  scheduled: 4,
  pending: 5,
};

const CARD_STATUS_SORT: Record<ShopFloorCardStatus, number> = {
  running: 0,
  waiting: 1,
  pending: 2,
  available: 3,
  down: 4,
};

/** Representative in-flight assignment for a machine (matches scheduling board intent). */
export function pickPrimaryShopFloorAssignment(
  list: JobScheduleAssignment[]
): JobScheduleAssignment | null {
  if (!list.length) return null;
  return [...list]
    .filter((a) => WIP_STATUSES.has(String(a.schedulingStatus)))
    .sort((a, b) => {
      const pa = STATUS_PRIORITY[String(a.schedulingStatus)] ?? 9;
      const pb = STATUS_PRIORITY[String(b.schedulingStatus)] ?? 9;
      if (pa !== pb) return pa - pb;
      const qa = a.queuePosition ?? 999_999;
      const qb = b.queuePosition ?? 999_999;
      if (qa !== qb) return qa - qb;
      const sa = a.scheduledStartTime?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const sb = b.scheduledStartTime?.getTime() ?? Number.MAX_SAFE_INTEGER;
      if (sa !== sb) return sa - sb;
      return a.id - b.id;
    })[0];
}

export function resolveShopFloorCardStatus(
  machine: Machine,
  primary: JobScheduleAssignment | null
): { status: ShopFloorCardStatus; statusHint: ShopFloorStatusHint } {
  if (
    String(machine.status || "").toLowerCase() === "maintenance" ||
    String(machine.status || "").toLowerCase() === "inactive"
  ) {
    return { status: "down", statusHint: null };
  }
  if (!primary) {
    return { status: "available", statusHint: null };
  }

  const fo = resolveAssignmentFirstOff({
    firstOffRequired: primary.firstOffRequired,
    firstOffDurationMinutes: primary.firstOffDurationMinutes,
    firstOffCost: primary.firstOffCost,
    firstOffStatus: primary.firstOffStatus,
    schedulingStatus: primary.schedulingStatus,
    job: primary.job as any,
  });

  const st = String(primary.schedulingStatus);
  const needsFirstOff =
    fo.required &&
    fo.status === "pending" &&
    (st === "running" || st === "paused");

  if (needsFirstOff) {
    return { status: "waiting", statusHint: "first_off" };
  }
  if (st === "running") {
    return { status: "running", statusHint: null };
  }
  if (st === "paused") {
    return { status: "waiting", statusHint: "paused" };
  }
  if (st === "setup_ready" || st === "setup_pending") {
    return { status: "pending", statusHint: "setup" };
  }
  if (st === "scheduled" || st === "pending") {
    return { status: "pending", statusHint: "queued" };
  }
  return { status: "available", statusHint: null };
}

function producedPercent(primary: JobScheduleAssignment): number | null {
  const produced = Number((primary.job as any)?.produced_qty ?? 0);
  const assigned = Number(primary.assignedQuantity ?? (primary.job as any)?.ordered_qty ?? 0);
  if (assigned > 0) {
    return Math.max(0, Math.min(100, Math.round((produced / assigned) * 100)));
  }
  return null;
}

export async function buildShopFloorProgress(
  primary: JobScheduleAssignment | null,
  status: ShopFloorCardStatus
): Promise<{ percent: number | null; barPercent: number }> {
  if (!primary) {
    return { percent: null, barPercent: 0 };
  }

  const producedPct = producedPercent(primary);
  let percent = producedPct;
  let barPercent = producedPct ?? 0;

  const st = String(primary.schedulingStatus);
  if (st === "running" || st === "paused" || st === "setup_ready" || st === "setup_pending") {
    try {
      const timer = await TaskTimerService.getTaskTimerInfo(primary.id);
      const rawTimer = Math.max(
        timer.operationProgress ?? 0,
        timer.setupProgress ?? 0,
        timer.progress ?? 0
      );
      const timerPct = Math.round(Math.min(100, Math.max(0, rawTimer)));
      if (timerPct > 0) {
        // When qty is still zero, cap time-based fill so overrun/demo data does not show 100%.
        const timeBar =
          producedPct != null && producedPct > 0 ? timerPct : Math.min(timerPct, 90);
        barPercent = Math.max(barPercent, timeBar);
        if (percent == null || percent === 0) {
          percent = producedPct != null && producedPct > 0 ? producedPct : timeBar;
        }
      }
    } catch {
      /* ignore timer errors on public board */
    }
  }

  if (status !== "available" && status !== "down" && barPercent === 0) {
    barPercent = status === "pending" ? 6 : 10;
  }

  return { percent, barPercent };
}

export function sortShopFloorCards<T extends { status: ShopFloorCardStatus; name: string }>(cards: T[]): T[] {
  return [...cards].sort((a, b) => {
    const sa = CARD_STATUS_SORT[a.status] ?? 9;
    const sb = CARD_STATUS_SORT[b.status] ?? 9;
    if (sa !== sb) return sa - sb;
    return a.name.localeCompare(b.name);
  });
}