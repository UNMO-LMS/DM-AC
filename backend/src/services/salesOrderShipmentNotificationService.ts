import { AppDataSource } from "../config/data-source";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";

function salesOrderEditUrl(
  salesOrderId: number,
  options?: { invoiceId?: number | null; despatchNoteId?: number | null }
): string {
  const base = `/app/sales-orders/edit/${salesOrderId}`;
  if (options?.despatchNoteId != null && options.despatchNoteId > 0) {
    return `${base}?openDespatchNote=${options.despatchNoteId}`;
  }
  if (options?.invoiceId != null && options.invoiceId > 0) {
    return `${base}?openInvoice=${options.invoiceId}`;
  }
  return base;
}

async function resolveActorName(actorId?: number | null): Promise<string> {
  if (!actorId) return "Someone";
  try {
    const userRepo = AppDataSource.getRepository(User);
    const actor = await userRepo.findOne({ where: { id: actorId }, select: ["id", "fullName"] });
    return actor?.fullName?.trim() || "Someone";
  } catch {
    return "Someone";
  }
}

/** Notify all users when a dispatch note is created for a sales order. */
export async function notifyDespatchNoteCreated(params: {
  salesOrderId: number;
  salesOrderNumber: string;
  despatchNoteId: number;
  despatchNumber?: string | null;
  actorId?: number | null;
}): Promise<void> {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const notificationRepo = AppDataSource.getRepository(Notification);
    const users = await userRepo.find({ select: ["id"] });
    if (!users.length) return;

    const soLabel = params.salesOrderNumber?.trim() || `SO-${params.salesOrderId}`;
    const dnNo = params.despatchNumber?.trim();
    const dnPart = dnNo ? ` (${dnNo})` : "";
    const actorName = await resolveActorName(params.actorId);

    const message = `🔔 Dispatch note created for ${soLabel}${dnPart} by ${actorName}. Click to open sales order.`;
    const actionUrl = salesOrderEditUrl(params.salesOrderId, { despatchNoteId: params.despatchNoteId });
    const meta: Record<string, unknown> = {
      salesOrderId: params.salesOrderId,
      salesOrderNumber: soLabel,
      despatchNoteId: params.despatchNoteId,
      despatchNumber: dnNo || null,
      entityType: "sales_order",
      action: "dispatch_note_created",
      actionUrl,
      openDespatchNote: true,
    };

    const payloads = users.map((user) =>
      notificationRepo.create({
        userId: user.id,
        message,
        type: "despatch_note",
        icon: "🔔",
        meta,
      })
    );
    await notificationRepo.save(payloads);
  } catch (err) {
    console.error("[SalesOrderShipment] DN notification error:", err);
  }
}

/** Notify all users when an invoice is raised for a sales order. */
export async function notifyInvoiceRaised(params: {
  salesOrderId: number;
  salesOrderNumber: string;
  invoiceId: number;
  invoiceNumber?: string | null;
  actorId?: number | null;
}): Promise<void> {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const notificationRepo = AppDataSource.getRepository(Notification);
    const users = await userRepo.find({ select: ["id"] });
    if (!users.length) return;

    const soLabel = params.salesOrderNumber?.trim() || `SO-${params.salesOrderId}`;
    const invNo = params.invoiceNumber?.trim();
    const invPart = invNo ? ` (${invNo})` : "";
    const actorName = await resolveActorName(params.actorId);

    const message = `🔔 Invoice raised for ${soLabel}${invPart} by ${actorName}. Click to open sales order.`;
    const actionUrl = salesOrderEditUrl(params.salesOrderId, { invoiceId: params.invoiceId });
    const meta: Record<string, unknown> = {
      salesOrderId: params.salesOrderId,
      salesOrderNumber: soLabel,
      invoiceId: params.invoiceId,
      invoiceNumber: invNo || null,
      entityType: "sales_order",
      action: "invoice_raised",
      actionUrl,
      openInvoice: true,
    };

    const payloads = users.map((user) =>
      notificationRepo.create({
        userId: user.id,
        message,
        type: "sales_invoice",
        icon: "🔔",
        meta,
      })
    );
    await notificationRepo.save(payloads);
  } catch (err) {
    console.error("[SalesOrderShipment] Invoice notification error:", err);
  }
}

/** Notify all users when a dispatch note is recorded and/or an invoice is linked for a sales order. */
export async function notifySalesOrderShipmentInvoiced(params: {
  salesOrderId: number;
  salesOrderNumber: string;
  despatchNoteId?: number | null;
  despatchNumber?: string | null;
  invoiceId?: number | null;
  invoiceNumber?: string | null;
  actorId?: number | null;
}): Promise<void> {
  if (params.despatchNoteId) {
    await notifyDespatchNoteCreated({
      salesOrderId: params.salesOrderId,
      salesOrderNumber: params.salesOrderNumber,
      despatchNoteId: params.despatchNoteId,
      despatchNumber: params.despatchNumber,
      actorId: params.actorId,
    });
  }
  if (params.invoiceId) {
    await notifyInvoiceRaised({
      salesOrderId: params.salesOrderId,
      salesOrderNumber: params.salesOrderNumber,
      invoiceId: params.invoiceId,
      invoiceNumber: params.invoiceNumber,
      actorId: params.actorId,
    });
  }
}

