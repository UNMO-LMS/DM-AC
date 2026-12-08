import type { WorkflowEntityType } from "./sectionCatalog";
import { checkAndLogTagViolations } from "./tagViolationService";
import { evaluateStatusTransitions } from "./statusTransitionService";
import { processEntityHandoffs } from "./taskHandoffService";
import { reconcileEntityWorkflowTasks } from "./hierarchyEditService";
import {
  refreshGroupedTaskMessages,
  syncIncompleteSectionTasks,
} from "./incompleteSectionReminderService";

export type WorkflowAfterSaveResult = { violations: string[]; transitions?: string[] };

/**
 * Call after every entity save. Soft violations + status transitions + section handoffs.
 */
export async function runWorkflowAfterSave(params: {
  entityType: WorkflowEntityType;
  entityId: number;
  changedFields: string[];
  userId: number | null;
  userRole?: string;
}): Promise<WorkflowAfterSaveResult> {
  let violations: string[] = [];
  try {
    const result = await checkAndLogTagViolations({
      entityType: params.entityType,
      entityId: params.entityId,
      changedFields: params.changedFields,
      userId: params.userId,
      userRole: params.userRole,
    });
    violations = result.violations;
  } catch (err) {
    console.warn("[Workflow] violation check failed", err);
  }

  let transitions: string[] = [];
  try {
    const tr = await evaluateStatusTransitions(params.entityType, params.entityId);
    transitions = tr.transitions || [];
  } catch (err) {
    console.warn("[Workflow] status transition failed", err);
  }

  try {
    await processEntityHandoffs(params.entityType, params.entityId);
  } catch (err) {
    console.warn("[Workflow] section handoff failed", err);
  }

  try {
    await reconcileEntityWorkflowTasks(params.entityType, params.entityId);
  } catch (err) {
    console.warn("[Workflow] task reconcile failed", err);
  }

  try {
    await syncIncompleteSectionTasks(params.entityType, params.entityId);
    await refreshGroupedTaskMessages(params.entityType, params.entityId);
  } catch (err) {
    console.warn("[Workflow] incomplete section reminder failed", err);
  }

  return { violations, transitions };
}

/** Diff object keys that actually changed between before/after snapshots. */
export function changedKeys(before: Record<string, any> | null | undefined, after: Record<string, any>): string[] {
  const keys = Object.keys(after);
  if (!before) return keys;
  return keys.filter((k) => {
    const a = before[k];
    const b = after[k];
    return JSON.stringify(a) !== JSON.stringify(b);
  });
}
