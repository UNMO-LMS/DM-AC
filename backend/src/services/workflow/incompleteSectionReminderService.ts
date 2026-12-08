import { AppDataSource } from "../../config/data-source";
import { Notification } from "../../entity/Notification";
import { ENTITY_SECTIONS, type WorkflowEntityType } from "./sectionCatalog";
import { getSectionSequence } from "./sectionSequenceService";
import { isSectionUnlocked } from "./sectionUnlockService";
import { isSectionComplete } from "./sectionCompletionService";
import {
  effectiveTagsForSection,
  getRulesForEntity,
  groupSectionRules,
} from "./sectionTagRules";
import { assignSectionWorkInTag } from "./workflowNotify";
import { entityDisplayLabel, loadWorkflowEntity } from "./entityWorkflowLoader";
import { taskScheduleMeta } from "./taskScheduleMeta";

function sectionLabel(entityType: WorkflowEntityType, sectionKey: string): string {
  return (
    ENTITY_SECTIONS[entityType]?.find((s) => s.key === sectionKey)?.label ||
    sectionKey.replace(/_/g, " ")
  );
}

/** Build a grouped message listing pending sections in workflow order. */
export async function buildGroupedPendingSectionsMessage(
  entityType: WorkflowEntityType,
  entityId: number
): Promise<{ message: string; pendingKeys: string[]; activeKey: string | null }> {
  const sequence = await getSectionSequence(entityType);
  const entity = await loadWorkflowEntity(entityType, entityId);
  const label = entityDisplayLabel(entityType, entity, entityId);
  const pendingKeys: string[] = [];

  for (const sectionKey of sequence) {
    const unlocked = await isSectionUnlocked(entityType, entityId, sectionKey);
    if (!unlocked) break;
    const complete = await isSectionComplete(entityType, entityId, sectionKey);
    if (!complete) pendingKeys.push(sectionKey);
  }

  if (!pendingKeys.length) {
    return { message: "", pendingKeys: [], activeKey: null };
  }

  const lines = pendingKeys.map((key, i) => `${i + 1}. ${sectionLabel(entityType, key)}`);
  const message = `${label}: complete these sections in order — ${lines.join("; ")}`;
  return { message, pendingKeys, activeKey: pendingKeys[0] || null };
}

/** Refresh grouped message on existing open tasks for this entity. */
export async function refreshGroupedTaskMessages(
  entityType: WorkflowEntityType,
  entityId: number
): Promise<void> {
  const grouped = await buildGroupedPendingSectionsMessage(entityType, entityId);
  if (!grouped.message) return;

  const repo = AppDataSource.getRepository(Notification);
  const rows = await repo
    .createQueryBuilder("n")
    .where("n.type = :type", { type: "your_turn" })
    .orderBy("n.createdAt", "DESC")
    .take(100)
    .getMany();

  for (const n of rows) {
    const meta = (n.meta || {}) as Record<string, unknown>;
    if (String(meta.entityType) !== entityType || Number(meta.entityId) !== entityId) continue;
    if (meta.taskStatus === "completed") continue;
    const isLate = meta.isLate === true;
    n.message = isLate ? `[Late] ${grouped.message}` : grouped.message;
    n.meta = {
      ...meta,
      pendingSectionKeys: grouped.pendingKeys,
      sectionKey: grouped.activeKey,
      groupedMessage: grouped.message,
    };
    await repo.save(n);
  }
}

/**
 * Ensure assignee has a your_turn task when required sections are incomplete.
 * Uses grouped messaging when multiple sections remain in sequence.
 */
export async function syncIncompleteSectionTasks(
  entityType: WorkflowEntityType,
  entityId: number
): Promise<void> {
  const grouped = await buildGroupedPendingSectionsMessage(entityType, entityId);
  if (!grouped.activeKey) return;

  const rules = await getRulesForEntity(entityType);
  const ruleGrouped = groupSectionRules(rules);
  const effective = effectiveTagsForSection(ruleGrouped, grouped.activeKey);
  if (!effective?.tagIds.length) return;

  const entity = await loadWorkflowEntity(entityType, entityId);
  const tagId = effective.tagIds[0]!;
  const message =
    grouped.pendingKeys.length > 1
      ? grouped.message
      : `${entityDisplayLabel(entityType, entity, entityId)}: please complete ${sectionLabel(entityType, grouped.activeKey)}.`;

  await assignSectionWorkInTag({
    tagId,
    entityType,
    entityId,
    sectionKey: grouped.activeKey,
    message,
    icon: "task",
    teamMessage: message,
    meta: {
      entityType,
      entityId,
      sectionKey: grouped.activeKey,
      pendingSectionKeys: grouped.pendingKeys,
      groupedMessage: grouped.message,
      tagName: effective.tagNames[0],
      quotationNumber: entity?.quotation_number ?? null,
      contractNo: entity?.contractNo ?? null,
      actionUrl: entityType === "quotation"
        ? `/quotations/edit/${entityId}`
        : entityType === "customer"
          ? `/customers/edit/${entityId}`
          : entityType === "vendor"
            ? `/vendors/edit/${entityId}`
            : entityType === "contract"
              ? `/contracts/edit/${entityId}`
              : "/",
      ...taskScheduleMeta(),
    },
  });

  await refreshGroupedTaskMessages(entityType, entityId);
}
