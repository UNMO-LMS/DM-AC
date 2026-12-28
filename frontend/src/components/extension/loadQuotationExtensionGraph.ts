import { quotationService } from "../../api/quotationService";

export async function loadQuotationExtensionLink(quotationId: number): Promise<{
  quotationId: number;
  salesOrderId: number;
}> {
  const quotation = await quotationService.getById(quotationId);
  const salesOrderId = Number(quotation.sales_order_id || 0);
  if (!salesOrderId) {
    throw new Error("This quotation has no linked sales order.");
  }
  return { quotationId: quotation.id, salesOrderId };
}

export async function readExtensionRecordRevisions(
  quotationId: number,
  salesOrderId: number
): Promise<{ quotation: string; salesOrder: string }> {
  const { salesOrderService } = await import("../../api/salesOrderService");
  const [quotation, salesOrder] = await Promise.all([
    quotationService.getById(quotationId),
    salesOrderService.getById(salesOrderId),
  ]);
  const quotationStamp =
    quotation.updatedAt ||
    (quotation as { updated_at?: string | null }).updated_at ||
    "";
  const salesOrderStamp =
    salesOrder.updated_at ||
    (salesOrder as { updatedAt?: string | Date | null }).updatedAt ||
    "";
  return {
    quotation: String(quotationStamp || ""),
    salesOrder: String(salesOrderStamp || ""),
  };
}

export type ExtensionRecordInfo = { number: string; status: string };

export async function readExtensionRecordInfo(
  quotationId: number,
  salesOrderId: number
): Promise<{ quotation: ExtensionRecordInfo; salesOrder: ExtensionRecordInfo }> {
  const { salesOrderService } = await import("../../api/salesOrderService");
  const [quotation, salesOrder] = await Promise.all([
    quotationService.getById(quotationId),
    salesOrderService.getById(salesOrderId),
  ]);
  return {
    quotation: { number: quotation.quotation_number || "", status: quotation.status || "" },
    salesOrder: { number: salesOrder.sales_order_number || "", status: salesOrder.status || "" },
  };
}
