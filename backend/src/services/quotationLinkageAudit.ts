import { logRecordHistory, resolveActorName } from "./recordHistoryService";

export const QUOTATION_MANUAL_SO_LINKED = "manual_so_linked";
export const QUOTATION_MANUAL_SO_UNLINKED = "manual_so_unlinked";

/** Silent audit entry on the quotation record (shown on preview / activity history). */
export async function logQuotationManualSalesOrderLink(params: {
  quotationId: number;
  userId?: number | null;
  linked: boolean;
  salesOrderNumber?: string | null;
  salesOrderId?: number | null;
}): Promise<void> {
  const { quotationId, userId, linked, salesOrderNumber, salesOrderId } = params;
  if (!quotationId) return;

  const actor = (await resolveActorName(userId, null)) || "Someone";
  const soLabel =
    (salesOrderNumber && String(salesOrderNumber).trim()) ||
    (salesOrderId ? `Sales Order #${salesOrderId}` : "a sales order");

  const summary = linked
    ? `This quotation was manually linked by ${actor} to ${soLabel}.`
    : `This quotation was unlinked by ${actor}.`;

  await logRecordHistory({
    recordType: "quotation",
    recordId: quotationId,
    action: linked ? QUOTATION_MANUAL_SO_LINKED : QUOTATION_MANUAL_SO_UNLINKED,
    userId,
    summary,
  });
}
