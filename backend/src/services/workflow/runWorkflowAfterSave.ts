import { usesTaskEngine, type WorkflowEntityType } from "./sectionCatalog";
import type { EditFinding } from "./tagRuleResolver";
import { reportEdits, syncRecordTasks } from "./workflowTaskEngine";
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
  /** From checkEdit(), taken before the save. Only for screens on the task engine. */
  findings?: EditFinding[];
  recordLabel?: string;
  /** Task engine only: details copied from the customer, and what the user changed themselves. */
  copiedKeys?: string[];
  editedKeys?: string[];
}): Promise<WorkflowAfterSaveResult> {
  if (usesTaskEngine(params.entityType)) return runTaskEngineAfterSave(params);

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

async function runTaskEngineAfterSave(params: {
  entityType: WorkflowEntityType;
  entityId: number;
  userId: number | null;
  findings?: EditFinding[];
  recordLabel?: string;
  copiedKeys?: string[];
  editedKeys?: string[];
}): Promise<WorkflowAfterSaveResult> {
  const { entityType, entityId, userId, findings = [] } = params;
  let violations: string[] = [];
  let transitions: string[] = [];
  try {
    if (userId && findings.length) {
      violations = await reportEdits({
        entityType,
        entityId,
        recordLabel: params.recordLabel || `${entityType} #${entityId}`,
        userId,
        findings,
      });
    }
  } catch (err) {
    console.warn("[Workflow] edit report failed", err);
  }
  try {
    transitions = (await evaluateStatusTransitions(entityType, entityId)).transitions || [];
  } catch (err) {
    console.warn("[Workflow] status transition failed", err);
  }
  try {
    await syncRecordTasks(entityType, entityId, userId, {
      copiedKeys: params.copiedKeys,
      editedKeys: params.editedKeys,
    });
  } catch (err) {
    console.warn("[Workflow] task sync failed", err);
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
