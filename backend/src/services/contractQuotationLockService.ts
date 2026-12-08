import { AppDataSource } from "../config/data-source";
import { Contract } from "../entity/Contract";
import { Quotation } from "../entity/Quotation";

export type ContractQuotationContext = {
  quotationId: number | null;
  quotationNumber: string | null;
  quotationStatus: string | null;
  isRejected: boolean;
  isReadOnly: boolean;
};

export async function resolveContractQuotationContext(
  contract: Pick<Contract, "quotationId" | "orderNo">
): Promise<ContractQuotationContext> {
  let quotationId = contract.quotationId ?? null;
  const repo = AppDataSource.getRepository(Quotation);

  if (!quotationId && contract.orderNo) {
    const token = String(contract.orderNo).trim();
    const byNum = await repo.findOne({ where: { quotation_number: token } });
    if (byNum) quotationId = byNum.id;
    else if (/^\d+$/.test(token)) {
      const byId = await repo.findOne({ where: { id: Number(token) } });
      if (byId) quotationId = byId.id;
    }
  }

  if (!quotationId) {
    return {
      quotationId: null,
      quotationNumber: null,
      quotationStatus: null,
      isRejected: false,
      isReadOnly: false,
    };
  }

  const quotation = await repo.findOne({ where: { id: quotationId } });
  if (!quotation) {
    return {
      quotationId,
      quotationNumber: null,
      quotationStatus: null,
      isRejected: false,
      isReadOnly: false,
    };
  }

  const quotationStatus = String(quotation.status || "");
  const isRejected = quotationStatus.toLowerCase() === "rejected";

  return {
    quotationId: quotation.id,
    quotationNumber: quotation.quotation_number ?? null,
    quotationStatus,
    isRejected,
    isReadOnly: isRejected,
  };
}

/** When a quotation is rejected, linked contract reviews show as rejected (historical, read-only). */
export async function syncContractsForQuotationRejection(
  quotationId: number,
  quotationStatus: string
): Promise<void> {
  if (String(quotationStatus || "").toLowerCase() !== "rejected") return;
  const repo = AppDataSource.getRepository(Contract);
  const contracts = await repo.find({ where: { quotationId } });
  for (const contract of contracts) {
    contract.status = "Rejected";
    contract.cancellation = "Yes";
    await repo.save(contract);
  }
}

export async function resolveContractDisplayStatus(
  contract: Pick<Contract, "status" | "cancellation" | "quotationId" | "orderNo">
): Promise<string> {
  const ctx = await resolveContractQuotationContext(contract);
  if (ctx.isRejected) return "Rejected";
  return String(contract.status || "Pending");
}

export async function assertContractEditable(contractId: number): Promise<void> {
  const contract = await AppDataSource.getRepository(Contract).findOne({ where: { id: contractId } });
  if (!contract) return;

  const status = String(contract.status || "").toLowerCase();
  if (status === "rejected" || contract.cancellation === "Yes") {
    throw Object.assign(
      new Error(
        "Contract review is locked as a historical record and cannot be edited."
      ),
      { status: 403 }
    );
  }

  if (contract.is_completed && status === "approved") {
    throw Object.assign(
      new Error("This contract review is completed and cannot be edited."),
      { status: 403 }
    );
  }

  const ctx = await resolveContractQuotationContext(contract);
  if (ctx.isReadOnly) {
    throw Object.assign(
      new Error(
        "Contract review is locked because the linked quotation was rejected. Historical data remains visible only."
      ),
      { status: 403 }
    );
  }
}
