import { AppDataSource } from "../../config/data-source";
import { RecordEditHistory } from "../../entity/RecordEditHistory";
import {
  sectionTouchedByChanges,
  ENTITY_SECTIONS,
  type WorkflowEntityType,
} from "./sectionCatalog";
import {
  effectiveTagsForSection,
  getRulesForEntity,
  groupSectionRules,
} from "./sectionTagRules";
import { userHasWorkflowTag } from "./workflowAvailability";
import { notifyTagMembers, resolveActorName } from "./workflowNotify";
import { getTagAccessViolations } from "./tagAccessService";

/**
 * Soft-permission check: never blocks the save.
 * When a gated section was touched by someone without any required tag → log + notify tag members.
 */
export async function checkAndLogTagViolations(params: {
  entityType: WorkflowEntityType;
  entityId: number;
  changedFields: string[];
  userId: number | null;
  userRole?: string;
}) {
  const { entityType, entityId, changedFields, userId, userRole } = params;
  if (!userId || !changedFields.length) return { violations: [] as string[] };

  const violations = await getTagAccessViolations({
    entityType,
    entityId,
    changedFields,
    userId,
    userRole,
  });

  if (!violations.length) return { violations: [] as string[] };

  const rules = await getRulesForEntity(entityType);
  const grouped = groupSectionRules(rules);
  const historyRepo = AppDataSource.getRepository(RecordEditHistory);
  const actorName = (await resolveActorName(userId)) || "Someone";
  const notifiedTagSets = new Set<string>();

  for (const sectionKey of [...new Set([...(ENTITY_SECTIONS[entityType] || []).map((s) => s.key), ...grouped.keys()])]) {
    if (!sectionTouchedByChanges(entityType, sectionKey, changedFields)) continue;
    const effective = effectiveTagsForSection(grouped, sectionKey);
    if (!effective?.tagIds.length) continue;

    let hasTag = false;
    for (const tagId of effective.tagIds) {
      if (await userHasWorkflowTag(userId, tagId)) {
        hasTag = true;
        break;
      }
    }
    if (hasTag) continue;

    const tagLabel = effective.tagNames.join(", ");
    const tagSetKey = effective.tagIds.slice().sort((a, b) => a - b).join(",");
    const summary = `Edited "${sectionKey}" without required tag(s): ${tagLabel}`;

    await historyRepo.save(
      historyRepo.create({
        recordType: entityType,
        recordId: entityId,
        action: "updated",
        updatedBy: actorName,
        updatedByUserId: userId,
        sectionKey,
        requiredTagId: effective.tagIds[0] ?? null,
        wasTagViolation: true,
        summary,
      })
    );

    if (!notifiedTagSets.has(tagSetKey)) {
      notifiedTagSets.add(tagSetKey);
      for (const tagId of effective.tagIds) {
        await notifyTagMembers(tagId, {
          type: "tag_violation",
          message: `${actorName} edited ${entityType} #${entityId} without the "${tagLabel}" tag assignment`,
          meta: {
            entityType,
            entityId,
            sectionKey,
            actorUserId: userId,
            actionUrl: entityUrl(entityType, entityId),
          },
          icon: "warning",
        });
      }
    }
  }

  return { violations };
}

function entityUrl(entityType: string, entityId: number): string {
  switch (entityType) {
    case "customer":
      return `/customers/edit/${entityId}`;
    case "quotation":
      return `/quotations/edit/${entityId}`;
    case "vendor":
      return `/vendors/edit/${entityId}`;
    case "contract":
      return `/contracts/edit/${entityId}`;
    case "sales_order":
      return `/sales-orders/edit/${entityId}`;
    case "purchase_order":
      return `/purchase-orders/edit/${entityId}`;
    case "rfq":
      return `/rfqs/edit/${entityId}`;
    default:
      return "/";
  }
}
