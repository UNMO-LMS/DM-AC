import { AppDataSource } from "../../config/data-source";
import { Customer } from "../../entity/Customer";
import { Quotation } from "../../entity/Quotation";
import { Vendor } from "../../entity/Vendor";
import { Contract } from "../../entity/Contract";
import { ContractCommercialReview } from "../../entity/ContractCommercialReview";
import { ContractProductionReview } from "../../entity/ContractProductionReview";
import { ContractQualityReview } from "../../entity/ContractQualityReview";
import { ContractSupplyChainReview } from "../../entity/ContractSupplyChainReview";
import type { WorkflowEntityType } from "./sectionCatalog";

export async function loadWorkflowEntity(
  entityType: WorkflowEntityType,
  entityId: number
): Promise<any | null> {
  if (entityType === "quotation") {
    return AppDataSource.getRepository(Quotation).findOne({ where: { id: entityId } });
  }
  if (entityType === "customer") {
    return AppDataSource.getRepository(Customer).findOne({ where: { id: entityId } });
  }
  if (entityType === "vendor") {
    return AppDataSource.getRepository(Vendor).findOne({ where: { id: entityId } });
  }
  if (entityType === "contract") {
    const contract = await AppDataSource.getRepository(Contract).findOne({ where: { id: entityId } });
    if (!contract) return null;
    const [commercial, production, quality, supplyChain] = await Promise.all([
      AppDataSource.getRepository(ContractCommercialReview).findOne({ where: { contractId: entityId } }),
      AppDataSource.getRepository(ContractProductionReview).findOne({ where: { contractId: entityId } }),
      AppDataSource.getRepository(ContractQualityReview).findOne({ where: { contractId: entityId } }),
      AppDataSource.getRepository(ContractSupplyChainReview).findOne({ where: { contractId: entityId } }),
    ]);
    return {
      ...contract,
      commercial,
      production,
      quality,
      supplyChain,
    };
  }
  return null;
}

export function entityDisplayLabel(
  entityType: WorkflowEntityType,
  entity: Record<string, unknown> | null,
  entityId: number
): string {
  if (!entity) return `${entityType} #${entityId}`;
  if (entityType === "quotation" && entity.quotation_number) {
    return `Quotation ${entity.quotation_number}`;
  }
  if (entityType === "customer" && entity.customerName) {
    return `Customer ${entity.customerName}`;
  }
  if (entityType === "vendor" && entity.vendorName) {
    return `Vendor ${entity.vendorName}`;
  }
  if (entityType === "contract" && entity.contractNo) {
    return `Contract ${entity.contractNo}`;
  }
  return `${entityType} #${entityId}`;
}

export function entityActionUrl(entityType: WorkflowEntityType, entityId: number): string {
  switch (entityType) {
    case "customer":
      return `/customers/edit/${entityId}`;
    case "quotation":
      return `/quotations/edit/${entityId}`;
    case "vendor":
      return `/vendors/edit/${entityId}`;
    case "contract":
      return `/contracts/edit/${entityId}`;
    case "rfq":
      return `/rfqs/edit/${entityId}`;
    default:
      return "/";
  }
}

export function vendorWorkflowFieldSnapshot(v: Record<string, unknown>): Record<string, unknown> {
  return {
    vendorName: v.vendorName ?? null,
    vendorCode: v.vendorCode ?? null,
    phoneNo: v.phoneNo ?? null,
    emailAddress: v.emailAddress ?? null,
    paymentTerms: v.paymentTerms ?? null,
    billingAddress: v.billingAddress ?? null,
    shippingAddress: v.shippingAddress ?? null,
    address: v.address ?? null,
    speciality: v.speciality ?? null,
    lead_time_days: v.lead_time_days ?? null,
    attachments: v.attachments ?? null,
  };
}

export function contractWorkflowFieldSnapshot(c: Record<string, unknown>): Record<string, unknown> {
  return {
    customerName: c.customerName ?? null,
    partNo: c.partNo ?? null,
    orderNo: c.orderNo ?? null,
    date: c.date ?? null,
    supplementaryInfo: c.supplementaryInfo ?? null,
    finalApprovalDate: c.finalApprovalDate ?? null,
    approvedBy: c.approvedBy ?? null,
    cancellation: c.cancellation ?? null,
    attachments: c.attachments ?? null,
    commercial: c.commercial ?? null,
    production: c.production ?? null,
    quality: c.quality ?? null,
    supplyChain: c.supplyChain ?? null,
  };
}
