import { AppDataSource } from "../config/data-source";
import { Contract } from "../entity/Contract";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { QuotationItem } from "../entity/QuotationItem";
import { Quotation } from "../entity/Quotation";
import { SalesOrder } from "../entity/SalesOrder";

export function normalizePartKey(part: string | null | undefined): string {
  return String(part || "").trim().toLowerCase();
}

export async function resolvePartNoForSalesOrderItem(item: SalesOrderItem): Promise<string> {
  if (item.quotation_item_id) {
    const qi = await AppDataSource.getRepository(QuotationItem).findOne({
      where: { id: Number(item.quotation_item_id) },
    });
    if (qi) {
      const label = (qi.item_subtitle || qi.item_title || "").trim();
      if (label) return label;
    }
  }
  const sub = String(item.itemSubtitle || (item as any).item_subtitle || "").trim();
  const title = String(item.itemTitle || (item as any).item_title || "").trim();
  return sub || title;
}

export function isContractRejected(contract: Pick<Contract, "status" | "cancellation">): boolean {
  const st = String(contract.status || "").toLowerCase();
  return st === "rejected" || contract.cancellation === "Yes";
}

export function isContractApproved(contract: Pick<Contract, "status" | "cancellation" | "is_completed">): boolean {
  if (isContractRejected(contract)) return false;
  const st = String(contract.status || "").toLowerCase();
  return st === "approved" || contract.is_completed === true;
}

export async function findContractForQuotationPart(
  quotationId: number,
  partNo: string
): Promise<Contract | null> {
  const key = normalizePartKey(partNo);
  if (!key) return null;

  const quotation = await AppDataSource.getRepository(Quotation).findOne({
    where: { id: Number(quotationId) },
  });

  const qb = AppDataSource.getRepository(Contract)
    .createQueryBuilder("c")
    .where("c.quotation_id = :qid", { qid: Number(quotationId) });

  if (quotation?.quotation_number) {
    qb.orWhere("(c.quotation_id IS NULL AND c.orderNo = :qNum)", {
      qNum: quotation.quotation_number,
    });
  }

  qb.orderBy("c.id", "DESC");
  const contracts = await qb.getMany();

  const matching = contracts.filter((c) => normalizePartKey(c.partNo) === key);
  if (matching.length === 0) return null;

  // Prioritize active (not rejected) contract over rejected ones
  const active = matching.find((c) => !isContractRejected(c));
  return active || matching[0];
}

export type JobCreationGate = {
  allowed: boolean;
  reason?: string;
  contractId?: number;
  contractNo?: string;
  status?: string;
  state?: "missing" | "pending" | "rejected" | "approved";
  /** False once a job exists — contract review can no longer be started for this line. */
  canCreateContractReview?: boolean;
};

export async function salesOrderItemHasJob(itemId: number): Promise<boolean> {
  const count = await AppDataSource.getRepository(SalesOrderItemJob).count({
    where: { item: { id: Number(itemId) } },
  });
  return count > 0;
}

export async function findContractForSalesOrderItem(item: SalesOrderItem): Promise<Contract | null> {
  if (item.id) {
    const byItem = await AppDataSource.getRepository(Contract).find({
      where: { salesOrderItemId: Number(item.id) },
      order: { id: "DESC" },
    });
    if (byItem.length > 0) {
      const active = byItem.find((c) => !isContractRejected(c));
      return active || byItem[0];
    }
    // Persisted SO line — do not fall back to quotation/part matching (duplicate catalog lines share part labels).
    return null;
  }

  let quotationId: number | null = null;
  if (item.salesOrder?.quotation_id != null) {
    quotationId = Number(item.salesOrder.quotation_id);
  } else if (item.salesOrder?.id) {
    const order = await AppDataSource.getRepository(SalesOrder).findOne({
      where: { id: item.salesOrder.id },
    });
    quotationId = order?.quotation_id != null ? Number(order.quotation_id) : null;
  }

  if (!quotationId) return null;
  const partLabel = await resolvePartNoForSalesOrderItem(item);
  if (!partLabel) return null;
  return findContractForQuotationPart(quotationId, partLabel);
}

export async function assertCanCreateContractReviewForSalesOrderItem(itemId: number): Promise<void> {
  const item = await AppDataSource.getRepository(SalesOrderItem).findOne({
    where: { id: Number(itemId) },
    relations: ["salesOrder"],
  });
  if (!item) {
    throw Object.assign(new Error("Sales order line not found."), { status: 404 });
  }
  if (await salesOrderItemHasJob(itemId)) {
    throw Object.assign(
      new Error("A job already exists for this line — contract review is no longer available."),
      { status: 422 }
    );
  }
  const existing = await findContractForSalesOrderItem(item);
  if (existing && !isContractRejected(existing)) {
    throw Object.assign(
      new Error(
        `An active contract review already exists for this line (${existing.contractNo}).`
      ),
      { status: 409, contractId: existing.id }
    );
  }
}

export async function resolveJobCreationGateForSalesOrderItem(
  item: SalesOrderItem
): Promise<JobCreationGate> {
  const hasJob = item.id ? await salesOrderItemHasJob(item.id) : false;
  const canCreateContractReview = !hasJob;

  const contract = await findContractForSalesOrderItem(item);
  if (!contract) {
    return {
      allowed: true,
      state: "missing",
      canCreateContractReview,
    };
  }

  if (isContractRejected(contract)) {
    return {
      allowed: false,
      reason: "Contract review for this item was rejected — jobs cannot be created for this line.",
      contractId: contract.id,
      contractNo: contract.contractNo,
      status: contract.status,
      state: "rejected",
      canCreateContractReview: false,
    };
  }

  if (!isContractApproved(contract)) {
    return {
      allowed: false,
      reason: "Contract review for this item is pending approval — jobs cannot be created until it is approved.",
      contractId: contract.id,
      contractNo: contract.contractNo,
      status: contract.status,
      state: "pending",
      canCreateContractReview,
    };
  }

  return {
    allowed: true,
    contractId: contract.id,
    contractNo: contract.contractNo,
    status: contract.status,
    state: "approved",
    canCreateContractReview: false,
  };
}

export async function assertSalesOrderItemJobCreationAllowed(itemId: number): Promise<void> {
  const item = await AppDataSource.getRepository(SalesOrderItem).findOne({
    where: { id: itemId },
    relations: ["salesOrder"],
  });
  if (!item?.salesOrder) return;

  const gate = await resolveJobCreationGateForSalesOrderItem(item);
  if (!gate.allowed) {
    throw Object.assign(new Error(gate.reason || "Job creation is not allowed for this line."), {
      status: 422,
    });
  }
}

export async function assertSalesOrderItemTimelineEditAllowed(itemId: number): Promise<void> {
  const item = await AppDataSource.getRepository(SalesOrderItem).findOne({
    where: { id: itemId },
    relations: ["salesOrder"],
  });
  if (!item?.salesOrder) return;

  const { getSalesOrderItemIdsWithCompletedJobs } = await import("./salesOrderItemLockService");
  const completed = await getSalesOrderItemIdsWithCompletedJobs([itemId]);
  if (completed.has(itemId)) {
    throw Object.assign(
      new Error("This line's job is completed, so the deliverable timeline can no longer be edited."),
      { status: 422 }
    );
  }

  const gate = await resolveJobCreationGateForSalesOrderItem(item);
  if (!gate.allowed) {
    const message =
      gate.state === "rejected"
        ? "Contract review for this line was rejected — deliverable timeline cannot be edited."
        : gate.reason || "Deliverable timeline cannot be edited for this line.";
    throw Object.assign(new Error(message), { status: 422 });
  }
}

export type SalesOrderContractReviewPolicy = {
  applies: boolean;
  soEditable: boolean;
  lockReason: string;
  allLinesRejected: boolean;
  anyLineApproved: boolean;
};

export async function resolveSalesOrderContractReviewPolicy(
  salesOrderId: number
): Promise<SalesOrderContractReviewPolicy & { gates: Record<number, JobCreationGate> }> {
  const order = await AppDataSource.getRepository(SalesOrder).findOne({
    where: { id: salesOrderId },
    relations: ["items"],
  });

  const gates: Record<number, JobCreationGate> = {};
  if (!order) {
    return {
      applies: false,
      soEditable: true,
      lockReason: "",
      allLinesRejected: false,
      anyLineApproved: false,
      gates,
    };
  }

  const items = (order.items || []).filter((it) => it.id);

  for (const item of items) {
    if (!item.salesOrder) item.salesOrder = order;
    gates[item.id] = await resolveJobCreationGateForSalesOrderItem(item);
  }

  if (items.length === 0) {
    return {
      applies: true,
      soEditable: true,
      lockReason: "",
      allLinesRejected: false,
      anyLineApproved: false,
      gates,
    };
  }

  let anyLineApproved = false;
  let allLinesRejected = true;
  let anyLineRejected = false;

  for (const item of items) {
    const gate = gates[item.id];
    if (gate.state === "approved") {
      anyLineApproved = true;
    }
    if (gate.state === "rejected") {
      anyLineRejected = true;
    } else {
      allLinesRejected = false;
    }
  }

  // SO stays editable unless every line has a rejected contract review.
  const soEditable = !allLinesRejected;
  let lockReason = "";

  if (allLinesRejected) {
    lockReason =
      "Contract review was rejected for all line items. This sales order cannot be edited and jobs cannot be created.";
  } else if (anyLineRejected) {
    lockReason =
      "One or more lines have a rejected contract review. Those lines cannot have jobs; other lines are unaffected.";
  }

  return {
    applies: true,
    soEditable,
    lockReason,
    allLinesRejected,
    anyLineApproved,
    gates,
  };
}

export async function resolveJobCreationGatesForSalesOrder(
  salesOrderId: number
): Promise<Record<number, JobCreationGate>> {
  const result = await resolveSalesOrderContractReviewPolicy(salesOrderId);
  return result.gates;
}

export async function assertSalesOrderEditableByContractReview(salesOrderId: number): Promise<void> {
  const policy = await resolveSalesOrderContractReviewPolicy(salesOrderId);
  if (!policy.applies || policy.soEditable) return;
  throw Object.assign(new Error(policy.lockReason || "Contract Review is not approved yet."), {
    status: 422,
  });
}
