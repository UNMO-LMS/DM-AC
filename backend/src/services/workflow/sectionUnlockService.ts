import { isSectionComplete } from "./taskHandoffService";
import { type WorkflowEntityType } from "./sectionCatalog";
import { getSectionSequence, prerequisitesForSection } from "./sectionSequenceService";

export async function getSectionUnlockState(
  entityType: WorkflowEntityType,
  entityId: number
): Promise<Record<string, { unlocked: boolean; missingPrerequisites: string[] }>> {
  const sequence = await getSectionSequence(entityType);
  const result: Record<string, { unlocked: boolean; missingPrerequisites: string[] }> = {};

  for (const sectionKey of sequence) {
    const prereqs = prerequisitesForSection(sequence, sectionKey);
    if (!prereqs.length) continue;

    const missing: string[] = [];
    for (const req of prereqs) {
      if (!(await isSectionComplete(entityType, entityId, req))) {
        missing.push(req);
      }
    }
    result[sectionKey] = { unlocked: missing.length === 0, missingPrerequisites: missing };
  }

  return result;
}

export async function isSectionUnlocked(
  entityType: WorkflowEntityType,
  entityId: number,
  sectionKey: string
): Promise<boolean> {
  const sequence = await getSectionSequence(entityType);
  const prereqs = prerequisitesForSection(sequence, sectionKey);
  if (!prereqs.length) return true;
  for (const req of prereqs) {
    if (!(await isSectionComplete(entityType, entityId, req))) return false;
  }
  return true;
}
