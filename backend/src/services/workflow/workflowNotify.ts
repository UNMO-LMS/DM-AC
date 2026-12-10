import { AppDataSource } from "../../config/data-source";
import { Notification } from "../../entity/Notification";
import { WorkflowTag } from "../../entity/WorkflowTag";
import { getTagMembersOrdered, firstAvailableInTag, isEmployeeUnavailable } from "./workflowAvailability";
import { resolveActorName } from "../recordHistoryService";
import { taskScheduleMeta } from "./taskScheduleMeta";

const ASSIGNMENT_TYPES = ["your_turn", "handoff"];

export async function notifyTagMembers(
  tagId: number,
  payload: {
    type: string;
    message: string;
    meta?: Record<string, any>;
    icon?: string;
  }
) {
  const members = await getTagMembersOrdered(tagId);
  if (!members.length) return;
  const repo = AppDataSource.getRepository(Notification);
  for (const m of members) {
    await repo.save(
      repo.create({
        userId: m.employeeId,
        message: payload.message,
        type: payload.type,
        icon: payload.icon || "alert",
        meta: { ...(payload.meta || {}), tagId },
        isRead: 0,
      })
    );
  }
}

export async function notifyFirstAvailableInTag(
  tagId: number,
  payload: {
    type: string;
    message: string;
    meta?: Record<string, any>;
    icon?: string;
  }
) {
  const first = await firstAvailableInTag(tagId);
  if (!first) return null;
  const repo = AppDataSource.getRepository(Notification);
  await repo.save(
    repo.create({
      userId: first.employeeId,
      message: payload.message,
      type: payload.type,
      icon: payload.icon || "task",
      meta: { ...(payload.meta || {}), tagId, membershipId: first.id },
      isRead: 0,
    })
  );
  return first;
}

/** Find pending your_turn / handoff for a specific entity section. */
export async function findPendingSectionAssignment(params: {
  entityType: string;
  entityId: number;
  sectionKey: string;
}): Promise<{ userId: number; notificationId: number } | null> {
  const repo = AppDataSource.getRepository(Notification);
  const rows = await repo
    .createQueryBuilder("n")
    .where("n.type IN (:...types)", { types: ASSIGNMENT_TYPES })
    .orderBy("n.createdAt", "DESC")
    .take(80)
    .getMany();

  for (const n of rows) {
    const meta = (n.meta || {}) as Record<string, unknown>;
    if (String(meta.entityType || "") !== params.entityType) continue;
    if (Number(meta.entityId) !== params.entityId) continue;
    if (String(meta.sectionKey || "") !== params.sectionKey) continue;
    if (meta.taskStatus === "completed") continue;
    return { userId: n.userId, notificationId: n.id };
  }
  return null;
}

/**
 * Assign section work to the highest-priority available tag member (#1 first).
 * Skips if someone already has a pending assignment for this section.
 */
export async function assignSectionWorkInTag(params: {
  tagId: number;
  entityType: string;
  entityId: number;
  sectionKey: string;
  message: string;
  meta?: Record<string, unknown>;
  icon?: string;
  teamMessage?: string;
}) {
  const pending = await findPendingSectionAssignment({
    entityType: params.entityType,
    entityId: params.entityId,
    sectionKey: params.sectionKey,
  });
  if (pending) {
    return { assignedTo: pending.userId, skipped: true as const };
  }

  const members = await getTagMembersOrdered(params.tagId);
  let assignee: (typeof members)[0] | null = null;
  for (const m of members) {
    if (!(await isEmployeeUnavailable(m.employeeId))) {
      assignee = m;
      break;
    }
  }
  if (!assignee) return null;

  const assigneeName = assignee.employee?.fullName || `User #${assignee.employeeId}`;
  const repo = AppDataSource.getRepository(Notification);
  await repo.save(
    repo.create({
      userId: assignee.employeeId,
      message: params.message,
      type: "your_turn",
      icon: params.icon || "task",
      meta: {
        ...(params.meta || {}),
        tagId: params.tagId,
        membershipId: assignee.id,
        assignedPriority: assignee.priorityOrder,
        assignedToName: assigneeName,
        taskStatus: "pending",
        ...taskScheduleMeta(),
      },
      isRead: 0,
    })
  );

  const teamMsg =
    params.teamMessage ||
    `${params.message} (Assigned to ${assigneeName}, priority #${assignee.priorityOrder} in tag.)`;

  await notifyTagMembers(params.tagId, {
    type: "section_ready",
    message: teamMsg,
    meta: {
      ...(params.meta || {}),
      tagId: params.tagId,
      assignedTo: assignee.employeeId,
      assignedToName: assigneeName,
      taskStatus: "info",
    },
    icon: "alert",
  });

  return { assignedTo: assignee.employeeId, assignedToName: assigneeName, membershipId: assignee.id };
}

export async function getEmailsForTagIds(tagIds: number[]): Promise<string[]> {
  const emails = new Set<string>();
  for (const tagId of tagIds) {
    const members = await getTagMembersOrdered(tagId);
    for (const m of members) {
      const email = m.employee?.email;
      if (email) emails.add(email);
    }
  }
  return [...emails];
}

export async function tagNameOf(tagId: number): Promise<string> {
  const tag = await AppDataSource.getRepository(WorkflowTag).findOne({ where: { id: tagId } });
  return tag?.name || `Tag #${tagId}`;
}

export { resolveActorName };
