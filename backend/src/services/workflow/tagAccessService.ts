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
import { canEditSectionWithHierarchy } from "./hierarchyEditService";

function sectionLabel(entityType: WorkflowEntityType, key: string): string {
  return ENTITY_SECTIONS[entityType]?.find((s) => s.key === key)?.label || key.replace(/_/g, " ");
}

/** Check tag + hierarchy access for touched sections. No role bypass — tag rules apply to everyone. */
export async function getTagAccessViolations(params: {
  entityType: WorkflowEntityType;
  entityId: number;
  changedFields: string[];
  userId: number;
  userRole?: string;
  /** New records — check tags only, not hierarchy assignee. */
  skipHierarchy?: boolean;
}): Promise<string[]> {
  const { entityType, entityId, changedFields, userId, userRole, skipHierarchy } = params;
  if (!changedFields.length) return [];

  const rules = await getRulesForEntity(entityType);
  const grouped = groupSectionRules(rules);
  const violations: string[] = [];

  const keysToCheck = [
    ...(ENTITY_SECTIONS[entityType] || []).map((s) => s.key),
    ...grouped.keys(),
  ];
  const uniqueKeys = [...new Set(keysToCheck)];

  for (const sectionKey of uniqueKeys) {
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

    if (!hasTag) {
      violations.push(
        `You need the "${effective.tagNames.join(", ")}" tag to edit ${sectionLabel(entityType, sectionKey)}.`
      );
      continue;
    }

    if (skipHierarchy || !entityId) continue;

    const hierarchy = await canEditSectionWithHierarchy({
      userId,
      entityType,
      entityId,
      sectionKey,
      userRole,
    });
    if (!hierarchy.allowed) {
      violations.push(
        hierarchy.reason ||
          `You cannot edit ${sectionLabel(entityType, sectionKey)} right now. Ask the assigned person to pass the task to you.`
      );
    }
  }

  return violations;
}

export async function assertTagAccessForSave(params: {
  entityType: WorkflowEntityType;
  entityId: number;
  changedFields: string[];
  userId: number | null;
  userRole?: string;
  skipHierarchy?: boolean;
}): Promise<{ allowed: boolean; violations: string[]; message?: string }> {
  if (!params.userId) {
    return { allowed: false, violations: [], message: "Unauthorized" };
  }

  const violations = await getTagAccessViolations({
    entityType: params.entityType,
    entityId: params.entityId,
    changedFields: params.changedFields,
    userId: params.userId,
    userRole: params.userRole,
    skipHierarchy: params.skipHierarchy,
  });

  if (!violations.length) return { allowed: true, violations: [] };
  return { allowed: false, violations, message: violations[0] };
}
