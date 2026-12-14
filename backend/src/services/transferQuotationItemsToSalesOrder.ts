import { EntityManager, IsNull } from "typeorm";
import { Quotation } from "../entity/Quotation";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { ItemInventory } from "../entity/ItemInventory";
import { resolveSubcontractPersistence } from "../utils/subcontractFlags";
import { mergeLineDocuments, parseLineDocuments } from "../utils/lineDocuments";
import { parseLinePriceTiers } from "../utils/linePriceTiers";
import { isQuotationLineWonForSalesOrderTransfer } from "../shared/quotationLineWon";
import { resolvePermanentCatalogItemIdForSalesOrder } from "./manualLineCatalogService";
import {
  qoSoTrace,
  summarizeQuoteLines,
  summarizeSoLines,
} from "../utils/quotationSalesOrderTrace";
import { normalizeShippingCostMode, resolveShippingTotal } from "../utils/shippingCostMode";
import {
  normalizeCertificationCostMode,
  resolveCertificationTotal,
} from "../utils/certificationCostMode";

export type QuotationItemTransferCheck = {
  salesOrderItemId: number;
  itemId: number | null;
  itemTitle: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  quantityAvailable: number;
  stockStatus: "full" | "partial" | "none";
};

export type TransferQuotationItemsResult = {
  addedItems: SalesOrderItem[];
  inventoryChecks: QuotationItemTransferCheck[];
  skippedAlreadyLinked: number;
};

/**
 * Copy quotation lines onto a sales order with exact quote pricing.
 * Skips lines already linked via quotation_item_id.
 */
export async function transferQuotationItemsToSalesOrder(
  manager: EntityManager,
  order: SalesOrder,
  quotation: Quotation,
  quotationItemIds?: number[] | null,
  merge?: boolean
): Promise<TransferQuotationItemsResult> {
  const itemRepo = manager.getRepository(SalesOrderItem);
  const invRepo = manager.getRepository(ItemInventory);

  const existingItems =
    order.items ||
    (await itemRepo.find({ where: { salesOrder: { id: order.id } } }));

  const existingQiIds = new Set(
    existingItems
      .map((it) => (it.quotation_item_id != null ? Number(it.quotation_item_id) : null))
      .filter((x): x is number => x != null)
  );

  let sourceItems = quotation.items || [];
  const quoteStatus = String(quotation.status || "");

  // Filter out any items that are NOT won for this quotation status
  sourceItems = sourceItems.filter((qi: any) =>
    isQuotationLineWonForSalesOrderTransfer(qi, quoteStatus)
  );

  if (quotationItemIds && quotationItemIds.length > 0) {
    const wanted = new Set(quotationItemIds.map(Number));
    sourceItems = sourceItems.filter((qi: any) => wanted.has(Number(qi.id)));
  }

  // Also skip lines already transferred onto ANY sales order (not only this one).
  const candidateQiIds = sourceItems
    .map((qi: any) => (qi.id != null ? Number(qi.id) : null))
    .filter((x): x is number => x != null && !existingQiIds.has(x));
  if (candidateQiIds.length > 0) {
    const linkedElsewhere: Array<{ quotation_item_id: number }> = await manager.query(
      `SELECT DISTINCT quotation_item_id
       FROM sales_order_items
       WHERE quotation_item_id IN (?)`,
      [candidateQiIds]
    );
    for (const row of linkedElsewhere || []) {
      const qiId = Number(row.quotation_item_id);
      if (Number.isFinite(qiId)) existingQiIds.add(qiId);
    }
  }

  const alreadyLinked = sourceItems.filter((qi: any) => existingQiIds.has(Number(qi.id)));
  const toAdd = sourceItems.filter((qi: any) => !existingQiIds.has(Number(qi.id)));

  qoSoTrace("transfer:start", {
    quotationId: quotation.id,
    salesOrderId: order.id,
    salesOrderNumber: order.sales_order_number || null,
    quoteStatus,
    merge: Boolean(merge),
    requestedQiIds: quotationItemIds || null,
    existingSoLines: summarizeSoLines(existingItems as any),
    wonEligible: summarizeQuoteLines(sourceItems as any),
    alreadyLinkedQiIds: alreadyLinked.map((qi: any) => Number(qi.id)),
    toAddQiIds: toAdd.map((qi: any) => Number(qi.id)),
    toAddLines: summarizeQuoteLines(toAdd as any),
  });

  const quoteDefaultMarkup =
    quotation.markup_percent != null && Number(quotation.markup_percent) > 0
      ? Number(quotation.markup_percent)
      : null;

  const resolveTransferredMarkup = (qi: any): number | null => {
    const raw =
      qi.markup_pct != null
        ? qi.markup_pct
        : qi.markup_percent != null
          ? qi.markup_percent
          : null;
    if (raw !== null && raw !== undefined && raw !== "") {
      const line = Number(raw);
      if (Number.isFinite(line) && line >= 0) return line;
    }
    return quoteDefaultMarkup;
  };

  const created: SalesOrderItem[] = [];
  const checks: QuotationItemTransferCheck[] = [];

  for (const qi of toAdd as any[]) {
    const qty = Math.max(1, parseInt(String(qi.quantity), 10) || 1);
    const unitPrice = Number(qi.price) || 0;
    const lineTotal =
      qi.total != null && qi.total !== ""
        ? Number(qi.total) || unitPrice * qty
        : unitPrice * qty;

    const catalogId = qi.itemId ?? qi.item_id ?? null;
    const soCatalogId = await resolvePermanentCatalogItemIdForSalesOrder(catalogId, manager);
    const qiId = qi.id != null ? Number(qi.id) : null;
    const titleNorm = String(qi.item_title || qi.itemTitle || "")
      .toLowerCase()
      .trim();

    // Already on this SO but missing quotation_item_id (common after first Partially Won transfer).
    // Heal the link only — never bump quantity (that duplicated lines on Partially Won → Won).
    const alreadyPresent = existingItems.find((eit) => {
      if (qiId != null && eit.quotation_item_id != null && Number(eit.quotation_item_id) === qiId) {
        return true;
      }
      if (eit.quotation_item_id != null) return false;
      if (soCatalogId && eit.itemId != null && Number(eit.itemId) === Number(soCatalogId)) {
        return String(eit.itemTitle || "").toLowerCase().trim() === titleNorm;
      }
      return Boolean(titleNorm) && String(eit.itemTitle || "").toLowerCase().trim() === titleNorm;
    });

    if (alreadyPresent) {
      const healed =
        alreadyPresent.quotation_item_id == null && qiId != null
          ? true
          : false;
      if (healed) {
        alreadyPresent.quotation_item_id = qiId;
        await itemRepo.save(alreadyPresent);
      }
      qoSoTrace("transfer:skip-already-present", {
        quotationId: quotation.id,
        salesOrderId: order.id,
        qiId,
        matchedSoiId: alreadyPresent.id,
        healedQuotationItemId: healed,
        soQtyKept: Number(alreadyPresent.quantity) || 0,
      });
      continue;
    }

    let existingMatch =
      merge && soCatalogId
        ? existingItems.find(
            (eit) =>
              eit.itemId === soCatalogId &&
              String(eit.itemTitle || "").toLowerCase().trim() === titleNorm &&
              Number(eit.price) === unitPrice
          )
        : null;

    if (existingMatch) {
      const prevQty = Number(existingMatch.quantity || 0);
      existingMatch.quantity = prevQty + qty;
      existingMatch.total = Number(existingMatch.total || 0) + lineTotal;
      qoSoTrace("transfer:merge-qty", {
        quotationId: quotation.id,
        salesOrderId: order.id,
        qiId,
        soiId: existingMatch.id,
        prevQty,
        addedQty: qty,
        nextQty: existingMatch.quantity,
      });
      if (existingMatch.quotation_item_id == null) {
        existingMatch.quotation_item_id = qiId;
      }
      if (qi.lead_time || qi.leadTime) {
        existingMatch.lead_time = qi.lead_time || qi.leadTime;
      }
      if (qi.notes || qi.item_notes) {
        existingMatch.notes = existingMatch.notes
          ? `${existingMatch.notes}\n${qi.notes || qi.item_notes}`
          : (qi.notes || qi.item_notes);
      }
      if (qi.temp_bom) {
        existingMatch.temp_bom = qi.temp_bom;
      }
      const mergedDocs = mergeLineDocuments(existingMatch.documents, qi.documents);
      existingMatch.documents = mergedDocs.length ? mergedDocs : existingMatch.documents;
      if (qi.subcontract_document || qi.subcontractDocument) {
        existingMatch.subcontract_document =
          existingMatch.subcontract_document || qi.subcontract_document || qi.subcontractDocument || null;
      }
      const transferredMarkup = resolveTransferredMarkup(qi);
      if (
        transferredMarkup != null &&
        (existingMatch.markup_pct == null || Number(existingMatch.markup_pct) <= 0)
      ) {
        existingMatch.markup_pct = transferredMarkup;
      }
      await itemRepo.save(existingMatch);
      created.push(existingMatch);
    } else {
      const flags = resolveSubcontractPersistence({
        is_subcontracted: qi.is_subcontracted === true,
        pricing_mode: qi.pricing_mode ?? qi.pricingMode,
      });
      const newItem = itemRepo.create({
        salesOrder: order,
        itemTitle: qi.item_title || qi.itemTitle || "",
        itemSubtitle: qi.item_subtitle || qi.itemSubtitle || "",
        notes: qi.notes || qi.item_notes || null,
        temp_bom: qi.temp_bom || null,
        price: unitPrice,
        quantity: qty,
        total: lineTotal,
        markup_pct: resolveTransferredMarkup(qi),
        itemId: soCatalogId,
        is_subcontracted: flags.is_subcontracted,
        vendor_id: qi.vendor_id ?? null,
        quotation_item_id: qi.id != null ? Number(qi.id) : null,
        free_issue: qi.free_issue ?? false,
        free_issue_eta: qi.free_issue_eta ?? null,
        received_qty: 0,
        grn_number: null,
        fulfillment_mode: null,
        reserve_qty: 0,
        free_issue_components: qi.free_issue_components ?? null,
        subcontract_document: qi.subcontract_document ?? qi.subcontractDocument ?? null,
        documents: parseLineDocuments(qi.documents),
        price_tiers: null,
        pricing_mode: flags.pricing_mode,
        lead_time: qi.lead_time || qi.leadTime || null,
        // Deliverable timelines are set on the sales order per line — do not copy quotation priority dates.
        ordered_date: null,
        production_due_date: null,
        ship_by_date: null,
        delivery_due_date: null,
        estimated_low_priority_date: null,
        estimated_moderate_priority_date: null,
      });
      await itemRepo.save(newItem);
      created.push(newItem);
      qoSoTrace("transfer:created-line", {
        quotationId: quotation.id,
        salesOrderId: order.id,
        qiId,
        soiId: newItem.id,
        title: newItem.itemTitle,
        qty,
        unitPrice,
        catalogId: soCatalogId,
      });
    }

    let quantityAvailable = 0;
    const itemToCheck = existingMatch || created[created.length - 1];
    if (catalogId) {
      const inv = await invRepo.findOne({
        where: { itemId: catalogId, locationId: IsNull() },
      });
      quantityAvailable = inv
        ? Number(inv.quantityAvailable) ??
        Math.max(0, Number(inv.quantityOnHand || 0) - Number(inv.quantityReserved || 0))
        : 0;
    }
    const stockStatus: "full" | "partial" | "none" =
      !catalogId || quantityAvailable <= 0
        ? "none"
        : quantityAvailable >= qty
          ? "full"
          : "partial";

    checks.push({
      salesOrderItemId: itemToCheck.id,
      itemId: catalogId,
      itemTitle: itemToCheck.itemTitle,
      quantity: qty,
      unitPrice,
      lineTotal,
      quantityAvailable,
      stockStatus,
    });
  }

  // Keep quotation ↔ SO linkage; do not wipe an existing primary quotation_id
  quotation.sales_order_id = order.id;
  await manager.getRepository(Quotation).save(quotation);
  if (!order.quotation_id) {
    order.quotation_id = quotation.id;
  }

  // Sync shipping/cert/discount/tax/markup from quotation only when SO fields are unset (null).
  // Do not treat intentional 0 as missing — clearing charges on a QO-linked SO must stick.
  if (order.shipping_cost == null && quotation.shipping_cost != null) {
    order.shipping_cost = Number(quotation.shipping_cost);
  }
  if (!order.shipping_cost_mode && quotation.shipping_cost_mode) {
    order.shipping_cost_mode = quotation.shipping_cost_mode;
  }
  if (order.certifications_charge == null && quotation.certifications_charge != null) {
    order.certifications_charge = Number(quotation.certifications_charge);
  }
  if (!order.certifications_charge_mode && quotation.certifications_charge_mode) {
    order.certifications_charge_mode = quotation.certifications_charge_mode;
  }
  if (!order.certifications_title && quotation.certifications_title) {
    order.certifications_title = quotation.certifications_title;
  }
  if (
    order.discount == null &&
    order.discount_value == null &&
    (quotation.discount != null || quotation.discount_value != null)
  ) {
    order.discount = Number(quotation.discount || 0);
    order.discount_type = quotation.discount_type || order.discount_type;
    order.discount_value = Number(quotation.discount_value ?? order.discount_value ?? 0);
  }
  if (order.tax_amount == null && quotation.tax_amount != null) {
    order.tax_amount = Number(quotation.tax_amount);
  }
  if ((order as any).markup_percent == null && quotation.markup_percent != null) {
    (order as any).markup_percent = Number(quotation.markup_percent);
  }

  const allItems = await itemRepo.find({ where: { salesOrder: { id: order.id } } });
  const subtotal = allItems.reduce((sum, it) => sum + Number(it.total || 0), 0);
  const lineCount = Math.max(1, allItems.length);
  const shipping = resolveShippingTotal(
    Number(order.shipping_cost || 0),
    lineCount,
    normalizeShippingCostMode(order.shipping_cost_mode)
  );
  const cert = resolveCertificationTotal(
    Number(order.certifications_charge || 0),
    lineCount,
    normalizeCertificationCostMode(order.certifications_charge_mode)
  );
  const discount = Math.max(0, Number(order.discount || 0));
  const taxable = Math.max(0, subtotal - discount + shipping + cert);
  const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
  order.subtotal = round2(subtotal);
  order.tax_amount = order.include_tax === false ? 0 : round2(taxable * 0.2);
  order.total_amount = round2(
    subtotal - discount + Number(order.tax_amount || 0) + shipping + cert
  );
  order.items = allItems;
  await manager.getRepository(SalesOrder).save(order);

  qoSoTrace("transfer:done", {
    quotationId: quotation.id,
    salesOrderId: order.id,
    addedCount: created.length,
    skippedAlreadyLinked: alreadyLinked.length,
    finalSoLines: summarizeSoLines(allItems as any),
  });

  return {
    addedItems: created,
    inventoryChecks: checks,
    skippedAlreadyLinked: alreadyLinked.length,
  };
}
