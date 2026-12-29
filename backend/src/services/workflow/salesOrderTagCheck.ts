import { AppDataSource } from "../../config/data-source";
import { Customer } from "../../entity/Customer";
import { SalesOrder } from "../../entity/SalesOrder";
import { quotationCopiedFromCustomerKeys } from "./quotationWorkflowFields";
import { runWorkflowAfterSave } from "./runWorkflowAfterSave";
import { salesOrderAfterUpdate, salesOrderWorkflowFieldSnapshot } from "./salesOrderWorkflowFields";
import { usesTaskEngine } from "./sectionCatalog";
import { changedSnapshotKeys, type EditFinding } from "./tagRuleResolver";
import { checkEdit, lockMessage } from "./workflowTaskEngine";

export type SalesOrderTagCheck = {
  /** Set when a Lock rule stops the save. Nothing should be written. */
  lock: string | null;
  findings: EditFinding[];
  copiedKeys: string[];
  editedKeys: string[];
};

const NONE: SalesOrderTagCheck = { lock: null, findings: [], copiedKeys: [], editedKeys: [] };

/**
 * Call before a sales order update is written. Details that now match the chosen customer
 * were filled in by picking it, so they pass a lock and the owning tag is asked to check them.
 */
export async function checkSalesOrderSave(
  id: number,
  body: Record<string, any>,
  userId: number | null
): Promise<SalesOrderTagCheck> {
  if (!usesTaskEngine("sales_order")) return NONE;
  const order = await AppDataSource.getRepository(SalesOrder).findOne({
    where: { id },
    relations: ["items", "customer"],
  });
  if (!order) return NONE;
  const before = salesOrderWorkflowFieldSnapshot(order);
  const after = salesOrderAfterUpdate(order, body);
  const changed = changedSnapshotKeys(before, after);
  if (!changed.length) return NONE;

  const customerId = Number(body?.customer_id) || order.customer?.id || null;
  const customer =
    customerId && customerId !== order.customer?.id
      ? await AppDataSource.getRepository(Customer).findOne({ where: { id: customerId } })
      : order.customer;
  const copied = new Set(quotationCopiedFromCustomerKeys(after, customer as any));
  const copiedKeys = changed.filter((k) => copied.has(k));
  const editedKeys = changed.filter((k) => !copied.has(k));
  const findings = await checkEdit({ entityType: "sales_order", entityId: id, changedKeys: editedKeys, userId });
  return { lock: lockMessage("sales_order", findings), findings, copiedKeys, editedKeys };
}

/** Call after the save: tells the tag about out-of-tag edits and brings tasks up to date. */
export async function afterSalesOrderSave(params: {
  id: number;
  label: string;
  userId: number | null;
  userRole?: string;
  check?: SalesOrderTagCheck;
}): Promise<string[]> {
  try {
    const wf = await runWorkflowAfterSave({
      entityType: "sales_order",
      entityId: params.id,
      changedFields: [],
      findings: params.check?.findings || [],
      recordLabel: params.label,
      userId: params.userId,
      userRole: params.userRole,
      copiedKeys: params.check?.copiedKeys,
      editedKeys: params.check?.editedKeys,
    });
    return wf.violations;
  } catch (err) {
    console.warn("[Workflow] sales order after-save failed", err);
    return [];
  }
}
