import { contractAfterUpdate, contractTagSnapshot } from "./contractWorkflowFields";
import { loadWorkflowEntity } from "./entityWorkflowLoader";
import { runWorkflowAfterSave } from "./runWorkflowAfterSave";
import { usesTaskEngine } from "./sectionCatalog";
import { changedSnapshotKeys, type EditFinding } from "./tagRuleResolver";
import { checkEdit, lockMessage } from "./workflowTaskEngine";

type Obj = Record<string, any>;

export type ContractTagCheck = { lock: string | null; findings: EditFinding[]; editedKeys: string[] };
const NONE: ContractTagCheck = { lock: null, findings: [], editedKeys: [] };

/** Call before a contract update is written. A Lock finding means nothing should be saved. */
export async function checkContractSave(id: number, body: Obj, userId: number | null): Promise<ContractTagCheck> {
  if (!usesTaskEngine("contract")) return NONE;
  const c = await loadWorkflowEntity("contract", id);
  if (!c) return NONE;
  const editedKeys = changedSnapshotKeys(contractTagSnapshot(c), contractAfterUpdate(c, body || {}));
  if (!editedKeys.length) return NONE;
  const findings = await checkEdit({ entityType: "contract", entityId: id, changedKeys: editedKeys, userId });
  return { lock: lockMessage("contract", findings), findings, editedKeys };
}

/** Call after the save: tells the tag about out-of-tag edits and brings tasks up to date. */
export async function afterContractSave(params: {
  id: number;
  label: string;
  userId: number | null;
  userRole?: string;
  check?: ContractTagCheck;
}): Promise<{ violations: string[]; transitions: string[] }> {
  try {
    const wf = await runWorkflowAfterSave({
      entityType: "contract",
      entityId: params.id,
      changedFields: [],
      findings: params.check?.findings || [],
      recordLabel: params.label,
      userId: params.userId,
      userRole: params.userRole,
      editedKeys: params.check?.editedKeys,
    });
    return { violations: wf.violations, transitions: wf.transitions || [] };
  } catch (err) {
    console.warn("[Workflow] contract after-save failed", err);
    return { violations: [], transitions: [] };
  }
}
