import { EntityManager } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { QuotationItem } from "../entity/QuotationItem";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Vendor } from "../entity/Vendor";
import { isLineSubcontracted } from "./subcontractFlags";

export type ResolvedSubcontractVendor = {
  vendorId: number | null;
  vendorName: string | null;
  /** Vendor from linked quotation line (original selection). */
  quotationVendorId: number | null;
  quotationVendorName: string | null;
  /** Vendor on the sales order line. */
  salesOrderVendorId: number | null;
  salesOrderVendorName: string | null;
};

async function loadVendorName(vendorId: number | null | undefined): Promise<string | null> {
  if (vendorId == null || !Number.isFinite(Number(vendorId)) || Number(vendorId) <= 0) {
    return null;
  }
  const vendor = await AppDataSource.getRepository(Vendor).findOne({
    where: { id: Number(vendorId) },
    select: ["id", "vendorName"],
  });
  return vendor?.vendorName ?? null;
}

/**
 * Resolve subcontract vendor from SO line and linked quotation item.
 * Optionally persists vendor_id onto the SO line and job when found on the quotation.
 */
export async function resolveSubcontractVendor(
  item: SalesOrderItem | null | undefined,
  job?: SalesOrderItemJob | null,
  opts?: { persist?: boolean; manager?: EntityManager }
): Promise<ResolvedSubcontractVendor> {
  const empty: ResolvedSubcontractVendor = {
    vendorId: null,
    vendorName: null,
    quotationVendorId: null,
    quotationVendorName: null,
    salesOrderVendorId: null,
    salesOrderVendorName: null,
  };
  if (!item) return empty;

  const subcontracted = isLineSubcontracted({
    is_subcontracted: !!item.is_subcontracted,
    pricing_mode: (item as any).pricing_mode,
  });
  if (!subcontracted && !job?.is_fully_subcontracted) return empty;

  const qiRepo = (opts?.manager || AppDataSource.manager).getRepository(QuotationItem);
  let quotationVendorId: number | null = null;
  let quotationVendorName: string | null = null;

  if (item.quotation_item_id) {
    const qi = await qiRepo.findOne({
      where: { id: Number(item.quotation_item_id) },
      relations: ["vendor"],
    });
    if (qi?.vendor_id) {
      quotationVendorId = Number(qi.vendor_id);
      quotationVendorName = qi.vendor?.vendorName ?? (await loadVendorName(quotationVendorId));
    }
  }

  let salesOrderVendorId =
    item.vendor_id != null && Number(item.vendor_id) > 0 ? Number(item.vendor_id) : null;
  let salesOrderVendorName =
    (item as any).vendor?.vendorName ?? (await loadVendorName(salesOrderVendorId));

  let vendorId = salesOrderVendorId ?? quotationVendorId ?? (job?.vendor_id ? Number(job.vendor_id) : null);
  let vendorName = salesOrderVendorName ?? quotationVendorName ?? (await loadVendorName(vendorId));

  if (opts?.persist && vendorId) {
    const soiRepo = (opts.manager || AppDataSource.manager).getRepository(SalesOrderItem);
    const jobRepo = (opts.manager || AppDataSource.manager).getRepository(SalesOrderItemJob);
    let soiDirty = false;
    if (!item.vendor_id || Number(item.vendor_id) !== vendorId) {
      item.vendor_id = vendorId;
      soiDirty = true;
    }
    if (!item.is_subcontracted) {
      item.is_subcontracted = true;
      soiDirty = true;
    }
    if ((item as any).pricing_mode !== "subcon") {
      (item as any).pricing_mode = "subcon";
      soiDirty = true;
    }
    if (soiDirty) {
      await soiRepo.save(item);
      salesOrderVendorId = vendorId;
      salesOrderVendorName = vendorName;
    }
    if (job && (!job.vendor_id || Number(job.vendor_id) !== vendorId)) {
      job.vendor_id = vendorId;
      await jobRepo.save(job);
    }
  }

  return {
    vendorId,
    vendorName,
    quotationVendorId,
    quotationVendorName,
    salesOrderVendorId,
    salesOrderVendorName,
  };
}

export function buildPoVendorChangeNote(params: {
  quotationVendorName?: string | null;
  salesOrderVendorName?: string | null;
  purchaseOrderVendorName: string;
}): string | null {
  const sourceName =
    (params.quotationVendorName && params.quotationVendorName.trim()) ||
    (params.salesOrderVendorName && params.salesOrderVendorName.trim()) ||
    null;
  const poName = (params.purchaseOrderVendorName || "").trim();
  if (!sourceName || !poName || sourceName.toLowerCase() === poName.toLowerCase()) {
    return null;
  }
  const parts: string[] = [];
  if (params.quotationVendorName?.trim()) {
    parts.push(`Quotation vendor: ${params.quotationVendorName.trim()}`);
  }
  if (
    params.salesOrderVendorName?.trim() &&
    params.salesOrderVendorName.trim().toLowerCase() !==
      (params.quotationVendorName || "").trim().toLowerCase()
  ) {
    parts.push(`Sales Order vendor: ${params.salesOrderVendorName.trim()}`);
  }
  parts.push(`Purchase Order vendor: ${poName}`);
  return parts.join(". ") + ".";
}
