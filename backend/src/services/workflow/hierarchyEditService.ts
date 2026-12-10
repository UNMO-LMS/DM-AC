import { In } from "typeorm";
import { AppDataSource } from "../../config/data-source";
import { Notification } from "../../entity/Notification";
import {
  effectiveTagsForSection,
  getRulesForEntity,
  groupSectionRules,
} from "./sectionTagRules";
import { getTagMembersOrdered, userHasWorkflowTag } from "./workflowAvailability";
import type { WorkflowEntityType } from "./sectionCatalog";
import { isSectionUnlocked } from "./sectionUnlockService";
import { getSectionSequence, prerequisitesForSection } from "./sectionSequenceService";
import { ENTITY_SECTIONS } from "./sectionCatalog";
import { isSectionComplete } from "./sectionCompletionService";
import { loadEntity } from "./completionStrategies";

const TASK_TYPES = ["your_turn", "handoff", "workflow_task", "status_transition", "section_ready"];

/** Section initial work is done — no hierarchy, no tag warnings, no stale tasks. */
export async function isSectionWorkSettled(
  entityType: WorkflowEntityType,
  entityId: number,
  sectionKey: string
): Promise<boolean> {
  if (entityType === "quotation") {
    if (sectionKey === "quotation_items") {
      return isSectionComplete(entityType, entityId, "quotation_items");
    }
    if (sectionKey === "quotation_send") {
      const entity = await loadEntity(entityType, entityId);
      const status = String(entity?.status || "").toLowerCase();
      return status === "sent" || status === "won" || status === "approved";
    }
  }
  return isSectionComplete(entityType, entityId, sectionKey);
}

function metaMatches(
  meta: Record<string, unknown> | null | undefined,
  entityType: string,
  entityId: number,
  sectionKey: string
) {
  if (!meta) return false;
  return (
    String(meta.entityType || "") === entityType &&
    Number(meta.entityId) === entityId &&
    String(meta.sectionKey || "") === sectionKey
  );
}

/** Latest non-completed assignment notification defines the active assignee for a section. */
const ASSIGNEE_TASK_TYPES = ["your_turn", "handoff"];

export async function resolveActiveSectionAssignee(
  entityType: WorkflowEntityType,
  entityId: number,
  sectionKey: string,
  tagId: number
): Promise<number | null> {
  const rows = await AppDataSource.getRepository(Notification)
    .createQueryBuilder("n")
    .where("n.type IN (:...types)", { types: ASSIGNEE_TASK_TYPES })
    .orderBy("n.createdAt", "DESC")
    .take(100)
    .getMany();

  for (const n of rows) {
    const meta = (n.meta || {}) as Record<string, unknown>;
    if (!metaMatches(meta, entityType, entityId, sectionKey)) continue;
    if (meta.taskStatus === "completed") continue;
    return n.userId;
  }

  const members = await getTagMembersOrdered(tagId);
  return members[0]?.employeeId ?? null;
}

export async function canEditSectionWithHierarchy(params: {
  userId: number;
  entityType: WorkflowEntityType;
  entityId: number;
  sectionKey: string;
  userRole?: string;
}): Promise<{
  allowed: boolean;
  reason?: string;
  activeAssigneeId?: number | null;
  canHandoff?: boolean;
  tagId?: number | null;
  settled?: boolean;
}> {
  const { userId, entityType, entityId, sectionKey, userRole } = params;

  const settled = await isSectionWorkSettled(entityType, entityId, sectionKey);
  if (settled) {
    const rules = await getRulesForEntity(entityType);
    const grouped = groupSectionRules(rules);
    const effective = effectiveTagsForSection(grouped, sectionKey);
    return {
      allowed: true,
      canHandoff: false,
      tagId: effective?.tagIds[0] ?? null,
      settled: true,
    };
  }

  const rules = await getRulesForEntity(entityType);
  const grouped = groupSectionRules(rules);
  const effective = effectiveTagsForSection(grouped, sectionKey);
  const primaryTagId = effective?.tagIds[0] ?? null;

  const handoffForTag = async (tagId: number | null): Promise<boolean> => {
    if (!tagId) return false;
    if (await isSectionWorkSettled(entityType, entityId, sectionKey)) return false;
    const members = await getTagMembersOrdered(tagId);
    const idx = members.findIndex((m) => m.employeeId === userId);
    return idx >= 0 && idx < members.length - 1;
  };

  if (userRole === "admin" || userRole === "director") {
    return {
      allowed: true,
      canHandoff: await handoffForTag(primaryTagId),
      tagId: primaryTagId,
      settled: false,
    };
  }

  const unlocked = await isSectionUnlocked(entityType, entityId, sectionKey);
  if (!unlocked) {
    const sequence = await getSectionSequence(entityType);
    const missingLabels: string[] = [];
    for (const k of prerequisitesForSection(sequence, sectionKey)) {
      if (!(await isSectionComplete(entityType, entityId, k))) {
        missingLabels.push(ENTITY_SECTIONS[entityType]?.find((s) => s.key === k)?.label || k);
      }
    }
    return {
      allowed: false,
      reason: `Complete ${missingLabels.join(" and ")} before working on this section.`,
      settled: false,
    };
  }

  if (!effective?.tagIds.length) return { allowed: true, canHandoff: false, settled: false };

  let hasAnyTag = false;
  for (const tagId of effective.tagIds) {
    if (await userHasWorkflowTag(userId, tagId)) {
      hasAnyTag = true;
      break;
    }
  }
  if (!hasAnyTag) {
    return {
      allowed: false,
      reason: `Requires tag: ${effective.tagNames.join(", ")}`,
      tagId: effective.tagIds[0] ?? null,
      canHandoff: false,
      settled: false,
    };
  }

  const members = await getTagMembersOrdered(primaryTagId!);
  const activeAssigneeId = await resolveActiveSectionAssignee(
    entityType,
    entityId,
    sectionKey,
    primaryTagId
  );

  if (activeAssigneeId === userId) {
    const idx = members.findIndex((m) => m.employeeId === userId);
    return {
      allowed: true,
      activeAssigneeId,
      tagId: primaryTagId,
      canHandoff: idx >= 0 && idx < members.length - 1,
      settled: false,
    };
  }

  const userMember = members.find((m) => m.employeeId === userId);
  const activeMember = members.find((m) => m.employeeId === activeAssigneeId);
  const userRank = userMember?.priorityOrder ?? 999;
  const activeRank = activeMember?.priorityOrder ?? members[0]?.priorityOrder ?? 1;

  if (userRank < activeRank && !activeAssigneeId) {
    const idx = members.findIndex((m) => m.employeeId === userId);
    return {
      allowed: true,
      activeAssigneeId: userId,
      tagId: primaryTagId,
      canHandoff: idx >= 0 && idx < members.length - 1,
      settled: false,
    };
  }

  const activeName = activeMember?.employee?.fullName || "the assigned person";
  return {
    allowed: false,
    activeAssigneeId,
    tagId: primaryTagId,
    canHandoff: false,
    settled: false,
    reason: `You are #${userRank} in the tag hierarchy. This section is assigned to ${activeName} until they hand it off to you.`,
  };
}

/** Auto-complete workflow tasks for sections that are already done. */
export async function reconcileEntityWorkflowTasks(
  entityType: WorkflowEntityType,
  entityId: number
) {
  const keys = [
    ...(ENTITY_SECTIONS[entityType] || []).map((s) => s.key),
    ...(entityType === "quotation" ? ["quotation_send"] : []),
  ];
  for (const sectionKey of keys) {
    if (await isSectionWorkSettled(entityType, entityId, sectionKey)) {
      await markWorkflowTasksCompleted({ entityType, entityId, sectionKey });
    }
  }
}

export async function markWorkflowTasksCompleted(params: {
  entityType: string;
  entityId: number;
  sectionKey?: string;
  userId?: number;
}) {
  const repo = AppDataSource.getRepository(Notification);
  const rows = await repo.find({
    where: { type: In(TASK_TYPES), ...(params.userId ? { userId: params.userId } : {}) },
    order: { createdAt: "DESC" },
    take: 200,
  });

  for (const n of rows) {
    const meta = (n.meta || {}) as Record<string, unknown>;
    if (String(meta.entityType) !== params.entityType) continue;
    if (Number(meta.entityId) !== params.entityId) continue;
    if (params.sectionKey && String(meta.sectionKey) !== params.sectionKey) continue;
    if (meta.taskStatus === "completed") continue;
    n.meta = { ...meta, taskStatus: "completed", completedAt: new Date().toISOString() };
    await repo.save(n);
  }
}
