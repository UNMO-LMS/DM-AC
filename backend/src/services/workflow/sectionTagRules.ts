import { AppDataSource } from "../../config/data-source";
import { WorkflowTagMembership } from "../../entity/WorkflowTagMembership";
import { EntitySectionTagRule } from "../../entity/EntitySectionTagRule";
import { In } from "typeorm";
import {
  ENTITY_SECTIONS,
  FULL_PAGE_SECTION_KEY,
  type WorkflowEntityType,
} from "./sectionCatalog";
import { userHasWorkflowTag } from "./workflowAvailability";

export type SectionTagGroup = {
  sectionKey: string;
  tagIds: number[];
  tagNames: string[];
};

function groupRulesBySection(rules: EntitySectionTagRule[]): Map<string, SectionTagGroup> {
  const map = new Map<string, SectionTagGroup>();
  for (const rule of rules) {
    const existing = map.get(rule.sectionKey) || {
      sectionKey: rule.sectionKey,
      tagIds: [],
      tagNames: [],
    };
    if (!existing.tagIds.includes(rule.requiredTagId)) {
      existing.tagIds.push(rule.requiredTagId);
      existing.tagNames.push(rule.requiredTag?.name || `Tag #${rule.requiredTagId}`);
    }
    map.set(rule.sectionKey, existing);
  }
  return map;
}

export async function getRulesForEntity(entityType: WorkflowEntityType) {
  return AppDataSource.getRepository(EntitySectionTagRule).find({
    where: { entityType },
    relations: ["requiredTag"],
    order: { sectionKey: "ASC", id: "ASC" },
  });
}

/** Tags directly on a section plus full-page tags (OR logic). */
export function effectiveTagsForSection(
  grouped: Map<string, SectionTagGroup>,
  sectionKey: string
): SectionTagGroup | null {
  const direct = grouped.get(sectionKey);
  const fullPage = grouped.get(FULL_PAGE_SECTION_KEY);
  const tagIds = [...new Set([...(direct?.tagIds || []), ...(fullPage?.tagIds || [])])];
  if (!tagIds.length) return null;
  const nameById = new Map<number, string>();
  for (const g of [direct, fullPage]) {
    if (!g) continue;
    g.tagIds.forEach((id, i) => nameById.set(id, g.tagNames[i] || `Tag #${id}`));
  }
  return {
    sectionKey,
    tagIds,
    tagNames: tagIds.map((id) => nameById.get(id) || `Tag #${id}`),
  };
}

export async function userCanEditSection(
  userId: number,
  entityType: WorkflowEntityType,
  sectionKey: string
): Promise<{ allowed: boolean; requiredTagIds: number[]; requiredTagNames: string[] }> {
  const rules = await getRulesForEntity(entityType);
  const grouped = groupRulesBySection(rules);
  const effective = effectiveTagsForSection(grouped, sectionKey);
  if (!effective) {
    return { allowed: true, requiredTagIds: [], requiredTagNames: [] };
  }
  for (const tagId of effective.tagIds) {
    if (await userHasWorkflowTag(userId, tagId)) {
      return { allowed: true, requiredTagIds: effective.tagIds, requiredTagNames: effective.tagNames };
    }
  }
  return { allowed: false, requiredTagIds: effective.tagIds, requiredTagNames: effective.tagNames };
}

export async function getEntityPageTags(entityType: WorkflowEntityType) {
  const rules = await getRulesForEntity(entityType);
  const seen = new Map<number, string>();
  for (const r of rules) {
    if (!seen.has(r.requiredTagId)) {
      seen.set(r.requiredTagId, r.requiredTag?.name || `Tag #${r.requiredTagId}`);
    }
  }
  return [...seen.entries()].map(([id, name]) => ({ id, name }));
}

export type EntityTagWithMembers = {
  id: number;
  name: string;
  scope: "full_page" | "section";
  sectionKeys: string[];
  members: {
    employeeId: number;
    name: string;
    avatarUrl?: string | null;
    avatarPresetId?: string | null;
    priorityOrder: number;
  }[];
};

export async function getEntityTagsWithMembers(entityType: WorkflowEntityType): Promise<{
  fullPageTags: EntityTagWithMembers[];
  allTags: EntityTagWithMembers[];
}> {
  const rules = await getRulesForEntity(entityType);
  const grouped = groupRulesBySection(rules);
  const tagMeta = new Map<
    number,
    { name: string; scope: "full_page" | "section"; sectionKeys: Set<string> }
  >();

  for (const [sectionKey, group] of grouped.entries()) {
    for (let i = 0; i < group.tagIds.length; i++) {
      const tagId = group.tagIds[i];
      const tagName = group.tagNames[i] || `Tag #${tagId}`;
      const existing = tagMeta.get(tagId) || {
        name: tagName,
        scope: sectionKey === FULL_PAGE_SECTION_KEY ? ("full_page" as const) : ("section" as const),
        sectionKeys: new Set<string>(),
      };
      existing.sectionKeys.add(sectionKey);
      if (sectionKey === FULL_PAGE_SECTION_KEY) existing.scope = "full_page";
      tagMeta.set(tagId, existing);
    }
  }

  const tagIds = [...tagMeta.keys()];
  if (!tagIds.length) return { fullPageTags: [], allTags: [] };

  const memberships = await AppDataSource.getRepository(WorkflowTagMembership).find({
    where: { tagId: In(tagIds) },
    relations: ["employee"],
    order: { priorityOrder: "ASC" },
  });

  const membersByTag = new Map<number, EntityTagWithMembers["members"]>();
  for (const m of memberships) {
    const list = membersByTag.get(m.tagId) || [];
    list.push({
      employeeId: m.employeeId,
      name: m.employee?.fullName || `User #${m.employeeId}`,
      avatarUrl: m.employee?.profileImage || null,
      avatarPresetId: m.employee?.avatarPresetId || null,
      priorityOrder: m.priorityOrder,
    });
    membersByTag.set(m.tagId, list);
  }

  const allTags: EntityTagWithMembers[] = tagIds.map((id) => {
    const meta = tagMeta.get(id)!;
    return {
      id,
      name: meta.name,
      scope: meta.scope,
      sectionKeys: [...meta.sectionKeys],
      members: membersByTag.get(id) || [],
    };
  });

  const fullPageTags = allTags.filter((t) => t.sectionKeys.includes(FULL_PAGE_SECTION_KEY));
  return { fullPageTags, allTags };
}

export async function buildSectionPermissions(
  userId: number,
  entityType: WorkflowEntityType,
  _userRole?: string
) {
  const rules = await getRulesForEntity(entityType);
  const grouped = groupRulesBySection(rules);
  const sections: Record<
    string,
    { hasPermission: boolean; requiredTagIds: number[]; requiredTagNames: string[] }
  > = {};

  for (const def of ENTITY_SECTIONS[entityType] || []) {
    const effective = effectiveTagsForSection(grouped, def.key);
    if (!effective) {
      sections[def.key] = { hasPermission: true, requiredTagIds: [], requiredTagNames: [] };
      continue;
    }
    let hasPermission = false;
    for (const tagId of effective.tagIds) {
      if (await userHasWorkflowTag(userId, tagId)) {
        hasPermission = true;
        break;
      }
    }
    sections[def.key] = {
      hasPermission,
      requiredTagIds: effective.tagIds,
      requiredTagNames: effective.tagNames,
    };
  }

  const fullPage = grouped.get(FULL_PAGE_SECTION_KEY);
  return {
    sections,
    pageTags: fullPage
      ? fullPage.tagIds.map((id, i) => ({ id, name: fullPage.tagNames[i] || `Tag #${id}` }))
      : [],
    allPageTags: await getEntityPageTags(entityType),
  };
}

export function groupSectionRules(rules: EntitySectionTagRule[]) {
  return groupRulesBySection(rules);
}
