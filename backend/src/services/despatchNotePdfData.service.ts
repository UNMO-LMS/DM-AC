import { AppDataSource } from "../config/data-source";
import { SalesOrder } from "../entity/SalesOrder";
import { DespatchNote } from "../entity/DespatchNote";
import type { DespatchNotePdfData } from "../utils/pdfGenerator";
import { getDespatchNoteItemsSnapshot } from "./salesOrderShipmentService";
import { resolveSalesOrderCustomerPo } from "./salesOrderPoResolver";

function formatSoDespatchNumber(soNumber: string | null | undefined): string {
  const n = String(soNumber || "").trim();
  return n || "SO";
}

export async function buildDespatchNotePdfDataForNote(
  salesOrderId: number,
  despatchNoteId: number
): Promise<DespatchNotePdfData | null> {
  const soRepo = AppDataSource.getRepository(SalesOrder);
  const order = await soRepo.findOne({
    where: { id: salesOrderId },
    relations: ["items", "customer", "quotation"],
  });
  if (!order) return null;

  const dnRepo = AppDataSource.getRepository(DespatchNote);
  const activeDn = await dnRepo.findOne({ where: { id: despatchNoteId, salesOrderId } });
  if (!activeDn) return null;

  const snapshotItems = await getDespatchNoteItemsSnapshot(activeDn.id);
  const formattedDate = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });

  const contactName =
    (order.quotation ? order.quotation.customer_contact : null) ||
    (order.customer ? order.customer.pointsOfContact : null) ||
    order.customer_contact ||
    order.customer_name ||
    order.customer?.customerName ||
    "-";
  const customerEmail = order.customer_email || order.customer?.emailAddress || "-";
  const customerPhone = order.customer_phone || order.customer?.phoneNo || "-";
  const billingAddress = order.customer_address || order.customer?.billingAddress || order.customer?.address || "-";
  const paymentTerms = order.payment_terms || order.customer?.paymentTerms || "Net 30";
  const shippingMethod = order.shipping_method || order.customer?.shippingMethod || "-";
  const salesPerson = order.sales_person || "-";
  const customerPo = await resolveSalesOrderCustomerPo(activeDn.customerPo || order.customer_po, order.id);
  const revisionNo =
    (activeDn.revisionNo && String(activeDn.revisionNo).trim()) ||
    String(activeDn.version || 1).padStart(2, "0");
  const revisionLabel = /^\d+$/.test(revisionNo) ? revisionNo.padStart(2, "0") : revisionNo;

  const boxDimensions =
    activeDn.boxDimensionsText ||
    (activeDn.packageLength && activeDn.packageWidth && activeDn.packageHeight
      ? `${activeDn.packageLength} × ${activeDn.packageWidth} × ${activeDn.packageHeight} cm${
          activeDn.packageWeight
            ? ` (weight approx. ${/kg|lb/i.test(String(activeDn.packageWeight)) ? activeDn.packageWeight : `${activeDn.packageWeight} kgs`})`
            : ""
        }`
      : "");

  return {
    despatchNumber: activeDn.despatchNumber || formatSoDespatchNumber(order.sales_order_number),
    docCode: "SI-QC-039",
    revisionNo: revisionLabel,
    revDate: formattedDate,
    customer: activeDn.customerName || order.customer_name || order.customer?.customerName || "",
    contactName,
    customerEmail,
    customerPhone,
    customerPO: customerPo,
    salesOrderNumber: order.sales_order_number || `SO-${order.id}`,
    salesPerson,
    date: formattedDate,
    billingAddress,
    shippingAddress:
      activeDn.shippingAddress ||
      order.customer?.shippingAddress ||
      order.customer_address ||
      order.customer?.billingAddress ||
      order.customer?.address ||
      "",
    paymentTerms,
    shippingMethod,
    items: snapshotItems as DespatchNotePdfData["items"],
    boxDimensions: boxDimensions || undefined,
    notes: activeDn.notes || undefined,
    signatureKind: activeDn.signatureKind ?? null,
    signaturePayload: activeDn.signaturePayload ?? null,
    signatureDisplayName: activeDn.signatureDisplayName ?? null,
  };
}
