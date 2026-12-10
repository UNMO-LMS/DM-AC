import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";

/** Must match frontend JOB_LIGHT_PALETTES length (3 Figma kanban colours). */
export const SCHEDULE_COLOR_PALETTE_SIZE = 3;

export function defaultColorIndexForKey(stableKey: number): number {
  return Math.abs(stableKey) % SCHEDULE_COLOR_PALETTE_SIZE;
}

/** Job row that owns the schedule card colour (parent production job when present). */
export function colorOwnerJobId(job: Pick<SalesOrderItemJob, "id" | "parentJobId">): number {
  return job.parentJobId ?? job.id;
}

export async function getOrAssignJobColorIndex(jobId: number): Promise<number> {
  const repo = AppDataSource.getRepository(SalesOrderItemJob);
  const job = await repo.findOne({ where: { id: jobId } });
  if (!job) return defaultColorIndexForKey(jobId);
  const ownerId = colorOwnerJobId(job);
  const owner = ownerId === job.id ? job : await repo.findOne({ where: { id: ownerId } });
  if (!owner) return defaultColorIndexForKey(ownerId);
  if (owner.scheduleColorIndex != null && owner.scheduleColorIndex >= 0) {
    return owner.scheduleColorIndex % SCHEDULE_COLOR_PALETTE_SIZE;
  }
  const idx = defaultColorIndexForKey(ownerId);
  owner.scheduleColorIndex = idx;
  await repo.save(owner);
  return idx;
}

/**
 * After queue reorder, assign colours in a 3-colour cycle.
 * When a card is moved, that job keeps its colour; others get (anchor + queueIndex) % 3
 * where anchor is the moved job's colour at its new position.
 */
export async function resolveQueueColorCollisions(
  machineId: number,
  orderedAssignmentIds: number[],
  movedAssignmentId?: number | null
): Promise<void> {
  void machineId;
  if (!orderedAssignmentIds.length) return;

  const assignRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);

  const assignments = await assignRepo.find({
    where: { id: In(orderedAssignmentIds) },
    relations: ["job"],
  });
  const byId = new Map(assignments.map((a) => [a.id, a]));
  const ordered = orderedAssignmentIds.map((id) => byId.get(id)).filter(Boolean) as JobScheduleAssignment[];

  const ownerIds = ordered.map((a) =>
    a.job ? colorOwnerJobId(a.job) : defaultColorIndexForKey(a.id)
  );
  const uniqueOwnerIds = [...new Set(ownerIds)];
  const owners = uniqueOwnerIds.length
    ? await jobRepo.find({ where: { id: In(uniqueOwnerIds) } })
    : [];
  const ownerMap = new Map(owners.map((j) => [j.id, j]));

  const indices = ownerIds.map((oid) => {
    const o = ownerMap.get(oid);
    if (o?.scheduleColorIndex != null && o.scheduleColorIndex >= 0) {
      return o.scheduleColorIndex % SCHEDULE_COLOR_PALETTE_SIZE;
    }
    return defaultColorIndexForKey(oid);
  });

  const movedIdx = movedAssignmentId
    ? ordered.findIndex((a) => a.id === movedAssignmentId)
    : -1;

  if (movedIdx >= 0) {
    const anchor = indices[movedIdx];
    for (let i = 0; i < indices.length; i++) {
      if (i === movedIdx) continue;
      indices[i] = (anchor + i) % SCHEDULE_COLOR_PALETTE_SIZE;
    }
  } else {
    for (let i = 0; i < indices.length; i++) {
      indices[i] = i % SCHEDULE_COLOR_PALETTE_SIZE;
    }
  }

  for (let i = 0; i < ownerIds.length; i++) {
    const ownerId = ownerIds[i];
    const owner = ownerMap.get(ownerId);
    if (owner) {
      owner.scheduleColorIndex = indices[i];
      ownerMap.set(ownerId, owner);
    }
  }

  const toSave = [...ownerMap.values()].filter((j) => j.scheduleColorIndex != null);
  if (toSave.length) await jobRepo.save(toSave);
}
