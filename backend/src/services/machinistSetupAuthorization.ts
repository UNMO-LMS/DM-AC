import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import {
  getActiveOperatorFromNotes,
  isSetupAwaitingLabor,
  isAssignmentOperatorUnclaimed,
  isInActiveLaborPhase,
} from "./schedulingAssignmentMeta";
import { getMachineEligibleMemberIds } from "./workflow/assignmentWorkflowAccess";

export { isAssignmentOperatorUnclaimed };

export type SetupAuthCache = {
  capable: boolean;
  eligibleByMachine: Map<number, number[]>;
};

/** One capability check and one eligible-member lookup per machine, reused for every row. */
export async function loadSetupAuthCache(
  userId: number,
  machineIds: number[]
): Promise<SetupAuthCache> {
  const capable = await userIsMachinistCapable(userId);
  const eligibleByMachine = new Map<number, number[]>();
  const unique = Array.from(new Set(machineIds.filter((id) => id > 0)));
  let cursor = 0;
  const workers = Array.from({ length: Math.min(8, unique.length) }, async () => {
    while (cursor < unique.length) {
      const machineId = unique[cursor++];
      eligibleByMachine.set(machineId, await getMachineEligibleMemberIds(machineId));
    }
  });
  await Promise.all(workers);
  return { capable, eligibleByMachine };
}

async function userIsMachinistCapable(userId: number): Promise<boolean> {
  const user = await AppDataSource.getRepository(User).findOne({
    where: { id: userId },
    select: ["id", "role", "alsoMachinistApprovedAt"],
  });
  if (!user) return false;
  const role = String(user.role || "").toLowerCase();
  return role === "machinist" || role === "director" || role === "admin" || !!user.alsoMachinistApprovedAt;
}

/**
 * True when the user may start or control setup / labor on this assignment.
 * - Machine has no assignees → any machinist
 * - Machine has assignees → only those assignees may start
 * - Once setup or runtime is started, only the active operator may control it
 */
export async function isMachinistAuthorizedForSetup(
  userId: number,
  assignment: JobScheduleAssignment,
  _ownedMachineIds?: Set<number>,
  cache?: SetupAuthCache
): Promise<boolean> {
  const machineId = assignment.machine?.id;
  if (!machineId) return false;

  const capable = cache ? cache.capable : await userIsMachinistCapable(userId);
  if (!capable) return false;

  const status = String(assignment.schedulingStatus || "").toLowerCase();
  const brokenPending = Boolean(assignment.isSetupBroken && status === "pending");
  const setupInProgress =
    !brokenPending &&
    !assignment.actualOperationStartTime &&
    !isSetupAwaitingLabor(assignment) &&
    (status === "setup_ready" || status === "paused");

  if (setupInProgress) {
    const active = getActiveOperatorFromNotes(assignment.notes);
    if (active.id != null && active.id !== userId) {
      return false;
    }
  }

  if (isInActiveLaborPhase(assignment)) {
    const active = getActiveOperatorFromNotes(assignment.notes);
    if (active.id != null && active.id !== userId) {
      return false;
    }
  }

  const eligibleIds = cache?.eligibleByMachine.has(machineId)
    ? cache.eligibleByMachine.get(machineId)!
    : await getMachineEligibleMemberIds(machineId);
  if (eligibleIds.length === 0) {
    return true;
  }

  return eligibleIds.includes(userId);
}

export function setupPendingReasonForAssignee(assigneeName: string | null | undefined): string {
  const name = String(assigneeName || "").trim();
  if (name) {
    return `Setup in progress — ${name} is running setup on this operation`;
  }
  return "Setup in progress — another operator is running setup";
}
