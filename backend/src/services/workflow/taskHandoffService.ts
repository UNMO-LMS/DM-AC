import { AppDataSource } from "../../config/data-source";
import { EntitySectionTagRule } from "../../entity/EntitySectionTagRule";
import { Notification } from "../../entity/Notification";
import { assignSectionWorkInTag, notifyTagMembers, tagNameOf, resolveActorName } from "./workflowNotify";
import { usesTaskEngine, type WorkflowEntityType } from "./sectionCatalog";
import { loadEntity } from "./completionStrategies";
import { getTagMembersOrdered, isEmployeeUnavailable } from "./workflowAvailability";
import { effectiveTagsForSection, getRulesForEntity, groupSectionRules } from "./sectionTagRules";
import { markWorkflowTasksCompleted } from "./hierarchyEditService";
import { taskScheduleMeta } from "./taskScheduleMeta";
import { isSectionUnlocked } from "./sectionUnlockService";
import { getSectionSequence } from "./sectionSequenceService";
import { isSectionComplete } from "./sectionCompletionService";

export { isSectionComplete } from "./sectionCompletionService";

/**
 * When a prior section is complete, notify the next section's first available tag member.
 */
export async function notifyNextSectionOwners(params: {
  entityType: WorkflowEntityType;
  entityId: number;
  completedSectionKey: string;
  nextSectionKey: string;
}) {
  const { entityType, entityId, completedSectionKey, nextSectionKey } = params;
  const done = await isSectionComplete(entityType, entityId, completedSectionKey);
  if (!done) return { notified: false };

  if (await isSectionComplete(entityType, entityId, nextSectionKey)) {
    await markWorkflowTasksCompleted({ entityType, entityId, sectionKey: nextSectionKey });
    return { notified: false, reason: "section_already_complete" };
  }

  const unlocked = await isSectionUnlocked(entityType, entityId, nextSectionKey);
  if (!unlocked) return { notified: false, reason: "next_section_locked" };

  const rules = await getRulesForEntity(entityType);
  const grouped = groupSectionRules(rules);
  const effective = effectiveTagsForSection(grouped, nextSectionKey);
  const tagIds = effective?.tagIds || [];
  if (!tagIds.length) {
    const legacy = await AppDataSource.getRepository(EntitySectionTagRule).findOne({
      where: { entityType, sectionKey: nextSectionKey },
    });
    if (legacy) tagIds.push(legacy.requiredTagId);
  }
  if (!tagIds.length) return { notified: false };

  const tagId = tagIds[0];
  const tagLabel = await tagNameOf(tagId);

  const entity = await loadEntity(entityType, entityId);
  const label =
    entityType === "quotation" && entity?.quotation_number
      ? `Quotation ${entity.quotation_number}`
      : `${entityType} #${entityId}`;

  const sectionLabel = nextSectionKey.replace(/_/g, " ");
  const taskMessage =
    nextSectionKey === "quotation_items"
      ? `${label}: status changed to Ready. Please add quotation items.`
      : nextSectionKey === "timeline_commercial_terms"
        ? `${label}: please complete Timeline & Commercial Terms.`
        : nextSectionKey === "quotation_information"
          ? `${label}: please complete Quotation Information.`
          : `${label}: please complete ${sectionLabel}.`;

  const existing = await AppDataSource.getRepository(Notification)
    .createQueryBuilder("n")
    .where("n.type = :type", { type: "your_turn" })
    .orderBy("n.createdAt", "DESC")
    .take(50)
    .getMany();
  const already = existing.some((n) => {
    const m = (n.meta || {}) as Record<string, unknown>;
    return (
      String(m.entityType) === entityType &&
      Number(m.entityId) === entityId &&
      String(m.sectionKey) === nextSectionKey &&
      m.taskStatus !== "completed"
    );
  });
  if (already) return { notified: false, reason: "already_notified" };

  const result = await assignSectionWorkInTag({
    tagId,
    entityType,
    entityId,
    sectionKey: nextSectionKey,
    message: taskMessage,
    icon: "task",
    teamMessage: `${taskMessage} (Assigned to priority #1 in ${tagLabel} until they pass it on.)`,
    meta: {
      entityType,
      entityId,
      sectionKey: nextSectionKey,
      fromSection: completedSectionKey,
      tagName: tagLabel,
      tagId,
      quotationNumber: entity?.quotation_number ?? null,
      actionUrl:
        entityType === "quotation"
          ? `/quotations/edit/${entityId}`
          : `/customers/edit/${entityId}`,
    },
  });

  return { notified: !!result && !result.skipped, employeeId: result?.assignedTo ?? null };
}

/** Run sequential handoffs using configured section order. */
export async function processEntityHandoffs(entityType: WorkflowEntityType, entityId: number) {
  const sequence = await getSectionSequence(entityType);
  const results: Record<string, unknown> = {};

  for (let i = 1; i < sequence.length; i++) {
    const prev = sequence[i - 1]!;
    const next = sequence[i]!;
    if (!(await isSectionComplete(entityType, entityId, prev))) break;

    if (await isSectionComplete(entityType, entityId, next)) {
      await markWorkflowTasksCompleted({ entityType, entityId, sectionKey: next });
      results[next] = { skipped: true, reason: "already_complete" };
      continue;
    }

    results[next] = await notifyNextSectionOwners({
      entityType,
      entityId,
      completedSectionKey: prev,
      nextSectionKey: next,
    });
  }

  return results;
}

/** @deprecated use processEntityHandoffs */
export async function processQuotationHandoffs(entityId: number) {
  return processEntityHandoffs("quotation", entityId);
}

function sectionWorkLabel(sectionKey: string): string {
  if (sectionKey === "quotation_send") return "Email quotation";
  if (sectionKey === "quotation_items") return "Add quotation items";
  if (sectionKey === "timeline_commercial_terms") return "Timeline & commercial terms";
  if (sectionKey === "quotation_information") return "Quotation information";
  return sectionKey.replace(/_/g, " ");
}

/** Pass within the same tag hierarchy — never outside the tag. */
export async function handoffWithinTag(params: {
  tagId: number;
  afterEmployeeId: number;
  entityType: string;
  entityId: number;
  sectionKey: string;
}) {
  const members = await getTagMembersOrdered(params.tagId);
  const idx = members.findIndex((m) => m.employeeId === params.afterEmployeeId);
  const candidates = idx >= 0 ? members.slice(idx + 1) : members.slice(1);

  const fromName = (await resolveActorName(params.afterEmployeeId)) || "A team member";
  const tagLabel = await tagNameOf(params.tagId);
  const workLabel = sectionWorkLabel(params.sectionKey);

  let entityLabel = `${params.entityType} #${params.entityId}`;
  let quotationNumber: string | null = null;
  if (params.entityType === "quotation") {
    const entity = await loadEntity("quotation", params.entityId);
    quotationNumber = entity?.quotation_number ?? null;
    entityLabel = quotationLabel(params.entityId, entity);
  }

  await markWorkflowTasksCompleted({
    entityType: params.entityType,
    entityId: params.entityId,
    sectionKey: params.sectionKey,
  });

  const repo = AppDataSource.getRepository(Notification);
  for (const m of candidates) {
    if (await isEmployeeUnavailable(m.employeeId)) continue;

    const nextName = m.employee?.fullName || "next assignee";
    const assigneeMessage = `${workLabel} for ${entityLabel} has been assigned to you by ${fromName}.`;
    const teamMessage = `${workLabel} for ${entityLabel} has been assigned to ${nextName} by ${fromName}.`;

    await repo.save(
      repo.create({
        userId: m.employeeId,
        message: assigneeMessage,
        type: "your_turn",
        icon: "task",
        meta: {
          entityType: params.entityType,
          entityId: params.entityId,
          sectionKey: params.sectionKey,
          fromEmployeeId: params.afterEmployeeId,
          fromEmployeeName: fromName,
          assignedToName: nextName,
          tagId: params.tagId,
          tagName: tagLabel,
          quotationNumber,
          taskStatus: "pending",
          handedOff: true,
          ...taskScheduleMeta(),
          actionUrl:
            params.entityType === "quotation"
              ? `/quotations/edit/${params.entityId}`
              : `/customers/edit/${params.entityId}`,
        },
        isRead: 0,
      })
    );

    await notifyTagMembers(params.tagId, {
      type: "handoff",
      message: teamMessage,
      meta: {
        entityType: params.entityType,
        entityId: params.entityId,
        sectionKey: params.sectionKey,
        fromEmployeeId: params.afterEmployeeId,
        fromEmployeeName: fromName,
        assignedTo: m.employeeId,
        assignedToName: nextName,
        tagName: tagLabel,
        quotationNumber,
        taskStatus: "info",
        actionUrl:
          params.entityType === "quotation"
            ? `/quotations/edit/${params.entityId}`
            : `/customers/edit/${params.entityId}`,
      },
      icon: "alert",
    });

    return { handedOffTo: m.employeeId, handedOffToName: nextName, fromName };
  }
  return { handedOffTo: null };
}

function quotationLabel(entityId: number, entity?: { quotation_number?: string } | null): string {
  return entity?.quotation_number ? `Quotation ${entity.quotation_number}` : `Quotation #${entityId}`;
}

/** After auto status change, assign the next actionable workflow step (not just a status banner). */
export async function notifyWorkAfterStatus(
  entityType: WorkflowEntityType,
  entityId: number,
  toStatus: string,
  entity?: { quotation_number?: string } | null
) {
  if (entityType !== "quotation" || usesTaskEngine(entityType)) return { notified: false };

  const label = quotationLabel(entityId, entity);
  const actionUrl = `/quotations/edit/${entityId}`;

  if (toStatus === "ready") {
    return notifyNextSectionOwners({
      entityType,
      entityId,
      completedSectionKey: "timeline_commercial_terms",
      nextSectionKey: "quotation_items",
    });
  }

  if (toStatus === "pending") {
    const rules = await getRulesForEntity(entityType);
    const grouped = groupSectionRules(rules);
    const effective = effectiveTagsForSection(grouped, "quotation_send");
    let tagIds = effective?.tagIds || [];
    if (!tagIds.length) {
      const itemsEffective = effectiveTagsForSection(grouped, "quotation_items");
      tagIds = itemsEffective?.tagIds || [];
    }
    if (!tagIds.length) return { notified: false, reason: "no_tag" };

    const tagId = tagIds[0]!;
    const tagLabel = await tagNameOf(tagId);
    const message = `${label}: status changed to Pending. Please email the quotation to the customer.`;

    const result = await assignSectionWorkInTag({
      tagId,
      entityType,
      entityId,
      sectionKey: "quotation_send",
      message,
      icon: "task",
      teamMessage: `Email quotation for ${label} is assigned to priority #1 in ${tagLabel} until they pass it on.`,
      meta: {
        entityType,
        entityId,
        sectionKey: "quotation_send",
        tagName: tagLabel,
        tagId,
        quotationNumber: entity?.quotation_number ?? null,
        actionUrl,
        workflowStep: "send_email",
      },
    });

    return { notified: !!result && !result.skipped, employeeId: result?.assignedTo ?? null };
  }

  return { notified: false };
}
