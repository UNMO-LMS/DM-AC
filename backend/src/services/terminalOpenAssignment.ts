import { TaskQueueService } from "./taskQueueService";
import {
  computeQueueAccessForAssignment,
  findAssignmentBlockingQueueStart,
  isAssignmentTerminal,
  orderedMachineQueue,
  queueJobLabel,
  resolveRoutingLockedAssignmentIds,
} from "./machinistQueueAccessService";
import { isMachineOccupyingAssignment } from "./schedulingAssignmentMeta";

/**
 * Assignment the shop-floor terminal should open after PIN login on a machine.
 * Prefer live WIP on the spindle, else the first job Terry can actually start
 * (queue head + routing unlocked) — not a stale setup_pending row in the back of the queue.
 */
export async function resolveTerminalOpenAssignmentId(machineId: number): Promise<number | null> {
  const queue = await TaskQueueService.buildMachineQueue(machineId);
  if (!queue.length) return null;

  const ordered = orderedMachineQueue(queue);
  const routingLockedIds = await resolveRoutingLockedAssignmentIds(queue);

  const occupying = ordered.find(
    (a) => isMachineOccupyingAssignment(a) && !routingLockedIds.has(a.id)
  );
  if (occupying) return occupying.id;

  for (const a of ordered) {
    if (isAssignmentTerminal(a)) continue;
    if (routingLockedIds.has(a.id)) continue;
    const access = computeQueueAccessForAssignment(
      a,
      queue,
      false,
      routingLockedIds
    );
    if (access.can_start) return a.id;
  }

  const head = findAssignmentBlockingQueueStart(ordered, routingLockedIds);
  return head?.id ?? ordered[0]?.id ?? null;
}

export async function resolveTerminalOpenAssignmentSummary(
  machineId: number
): Promise<{ assignmentId: number | null; jobLabel: string | null }> {
  const queue = await TaskQueueService.buildMachineQueue(machineId);
  const id = await resolveTerminalOpenAssignmentId(machineId);
  if (!id) return { assignmentId: null, jobLabel: null };
  const row = queue.find((a) => a.id === id);
  return { assignmentId: id, jobLabel: row ? queueJobLabel(row) : null };
}