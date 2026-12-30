import { AppDataSource } from "../../config/data-source";
import { PurchaseOrder } from "../../entity/PurchaseOrder";
import { purchaseOrderAfterUpdate, purchaseOrderWorkflowFieldSnapshot } from "./purchaseOrderWorkflowFields";
import { runWorkflowAfterSave } from "./runWorkflowAfterSave";
import { usesTaskEngine } from "./sectionCatalog";
import { changedSnapshotKeys, type EditFinding } from "./tagRuleResolver";
import { checkEdit, lockMessage } from "./workflowTaskEngine";

export type PurchaseOrderTagCheck = { lock: string | null; findings: EditFinding[]; editedKeys: string[] };
const NONE: PurchaseOrderTagCheck = { lock: null, findings: [], editedKeys: [] };

/** Call before a purchase order update is written. A Lock finding means nothing should be saved. */
export async function checkPurchaseOrderSave(
  id: number,
  body: Record<string, any>,
  userId: number | null
): Promise<PurchaseOrderTagCheck> {
  if (!usesTaskEngine("purchase_order")) return NONE;
  const po = await AppDataSource.getRepository(PurchaseOrder).findOne({
    where: { id },
    relations: ["items", "attachments"],
  });
  if (!po) return NONE;
  const editedKeys = changedSnapshotKeys(purchaseOrderWorkflowFieldSnapshot(po), purchaseOrderAfterUpdate(po, body));
  if (!editedKeys.length) return NONE;
  const findings = await checkEdit({ entityType: "purchase_order", entityId: id, changedKeys: editedKeys, userId });
  return { lock: lockMessage("purchase_order", findings), findings, editedKeys };
}

/** Call after the save: tells the tag about out-of-tag edits and brings tasks up to date. */
export async function afterPurchaseOrderSave(params: {
  id: number;
  label: string;
  userId: number | null;
  userRole?: string;
  check?: PurchaseOrderTagCheck;
}): Promise<string[]> {
  try {
    const wf = await runWorkflowAfterSave({
      entityType: "purchase_order",
      entityId: params.id,
      changedFields: [],
      findings: params.check?.findings || [],
      recordLabel: params.label,
      userId: params.userId,
      userRole: params.userRole,
      editedKeys: params.check?.editedKeys,
    });
    return wf.violations;
  } catch (err) {
    console.warn("[Workflow] purchase order after-save failed", err);
    return [];
  }
}
