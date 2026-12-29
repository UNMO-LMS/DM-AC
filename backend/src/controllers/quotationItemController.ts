import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { QuotationItem } from "../entity/QuotationItem";
import { SubcontractSyncService } from "../services/subcontractSyncService";
import { Quotation } from "../entity/Quotation";
import { runWorkflowAfterSave } from "../services/workflow/runWorkflowAfterSave";
import { checkEdit, lockMessage } from "../services/workflow/workflowTaskEngine";
import type { EditFinding } from "../services/workflow/tagRuleResolver";
import {
  normalizeQuotationItemRows,
  quotationItemRowsEqual,
  quotationItemRowsEqualExceptNotes,
} from "../services/workflow/quotationWorkflowFields";
import { resolveSubcontractPersistence } from "../utils/subcontractFlags";
import { parseLineDocuments } from "../utils/lineDocuments";
import { parseLinePriceTiers, priceTiersPayloadValidationMessage } from "../utils/linePriceTiers";
import { resolveActorName } from "../services/recordHistoryService";
import {
  diffQuotationItemFields,
  logQuotationItemEditHistory,
  quotationItemAddDiff,
  quotationItemRemoveDiff,
  type QuotationHistoryFieldDiff,
} from "../services/quotationItemEditHistoryService";
import { applyQuotationWonSalesOrderSync } from "../services/quotationWonSalesOrderSync";
import {
  releaseDraftCatalogForPendingQuotationLines,
  releaseDraftCatalogForUnwonQuotationLine,
} from "../services/manualLineCatalogService";
import { assertQuotationReadyForWonStatus } from "../services/quotationWonReadinessService";

const ADDITIONAL_COST_SENTINEL = "__ADDITIONAL_COST__";

function isAdditionalCostItem(row: { item_subtitle?: string | null }) {
  return String(row?.item_subtitle || "") === ADDITIONAL_COST_SENTINEL;
}

function incomingQuotationItemId(item: any): number | null {
  const raw = item?.id ?? item?.quotation_item_id;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Keep API response order aligned with the request so clients can merge new line ids safely. */
function orderItemsLikeRequest(items: QuotationItem[], requestItems: any[]): QuotationItem[] {
  if (!items.length) return items;
  const byId = new Map(items.map((row) => [Number(row.id), row]));
  const used = new Set<number>();
  const ordered: QuotationItem[] = [];
  for (const req of requestItems || []) {
    const id = incomingQuotationItemId(req);
    if (id == null || used.has(id) || !byId.has(id)) continue;
    ordered.push(byId.get(id)!);
    used.add(id);
  }
  for (const row of items) {
    const id = Number(row.id);
    if (!used.has(id)) ordered.push(row);
  }
  return ordered;
}

function fillQuotationItem(target: QuotationItem, item: any, quotation: Quotation) {
  const { is_subcontracted: subcontracted, pricing_mode } = resolveSubcontractPersistence({
    is_subcontracted: item.is_subcontracted === true,
    pricing_mode: item.pricing_mode ?? item.pricingMode,
  });
  const qty =
    item.quantity !== undefined && item.quantity !== null && !isNaN(Number(item.quantity))
      ? Number(item.quantity)
      : 0;
  const prc =
    item.price !== undefined && item.price !== null && !isNaN(Number(item.price)) ? Number(item.price) : 0;
  const tot =
    item.total !== undefined && item.total !== null && !isNaN(Number(item.total))
      ? Number(item.total)
      : qty * prc;

  target.quotation = quotation;
  target.item_title = item.item_title;
  target.item_subtitle = item.item_subtitle;
  target.itemId = item.item_id ?? null;
  target.quantity = qty;
  target.price = prc;
  target.total = tot;
  target.markup_pct =
    item.markup_pct != null
      ? Number(item.markup_pct)
      : item.markup_percent != null
        ? Number(item.markup_percent)
        : null;
  target.is_subcontracted = subcontracted;
  target.vendor_id = item.vendor_id ? Number(item.vendor_id) : null;
  target.subcontract_document = item.subcontract_document ?? null;
  target.lead_time = item.lead_time || item.leadTime || null;
  target.pricing_mode = pricing_mode;
  target.free_issue = item.free_issue === true;
  target.free_issue_eta = item.free_issue_eta || null;
  target.free_issue_components = item.free_issue_components ?? null;
  target.temp_bom = item.temp_bom ?? null;
  target.isWon = item.isWon !== false;
  target.notes = item.notes || null;
  target.documents = parseLineDocuments(item.documents);
  target.price_tiers = parseLinePriceTiers(item.price_tiers ?? item.priceTiers);
}

const checkItemsEdit = (quotationId: number, userId: number | null) =>
  checkEdit({ entityType: "quotation", entityId: quotationId, changedKeys: ["items"], userId });

async function runQuotationItemWorkflow(
  quotation: Quotation,
  findings: EditFinding[],
  userId: number | null,
  userRole?: string
) {
  return runWorkflowAfterSave({
    entityType: "quotation",
    entityId: quotation.id,
    changedFields: ["items"],
    findings,
    recordLabel: `Quotation ${quotation.quotation_number}`,
    userId,
    userRole,
  });
}

export const addQuotationItem = async (req: Request, res: Response) => {
  try {
    const {
      quotation_id,
      item_title,
      item_subtitle,
      quantity,
      price,
      item_id,
      is_subcontracted,
      vendor_id,
      free_issue,
      free_issue_eta,
      free_issue_components,
    } = req.body;

    const quotationRepo = AppDataSource.getRepository(Quotation);
    const itemRepo = AppDataSource.getRepository(QuotationItem);

    const quotation = await quotationRepo.findOneBy({ id: quotation_id });
    if (!quotation)
      return res.status(404).json({ message: "Quotation not found" });

    let leadTime = String(req.body.lead_time || req.body.leadTime || "").trim();
    if (!leadTime) {
      leadTime = String(quotation.lead_time || "").trim() || "Standard";
    }

    const tierErr = priceTiersPayloadValidationMessage(
      req.body.price_tiers ?? req.body.priceTiers,
      item_title
    );
    if (tierErr) {
      return res.status(400).json({ message: tierErr });
    }

    const pricingModeRaw = String(req.body.pricing_mode ?? "").toLowerCase();
    const { is_subcontracted: subcontracted, pricing_mode } = resolveSubcontractPersistence({
      is_subcontracted: is_subcontracted === true,
      pricing_mode: pricingModeRaw,
    });

    const itemQty = quantity !== undefined && quantity !== null && !isNaN(Number(quantity)) ? Number(quantity) : 0;
    const itemPrice = price !== undefined && price !== null && !isNaN(Number(price)) ? Number(price) : 0;

    const newItem = itemRepo.create({
      quotation,
      item_title,
      item_subtitle,
      itemId: item_id ?? null,
      quantity: itemQty,
      price: itemPrice,
      total: itemQty * itemPrice,
      markup_pct: req.body.markup_pct != null ? Number(req.body.markup_pct) : null,
      is_subcontracted: subcontracted,
      vendor_id: vendor_id ? Number(vendor_id) : null,
      subcontract_document: req.body.subcontract_document ?? null,
      lead_time: leadTime,
      pricing_mode,
      free_issue: free_issue === true,
      free_issue_eta: free_issue_eta || null,
      free_issue_components: free_issue_components ?? null,
      temp_bom: req.body.temp_bom ?? null,
      isWon: req.body.isWon !== false,
      notes: req.body.notes || null,
      documents: parseLineDocuments(req.body.documents),
      price_tiers: parseLinePriceTiers(req.body.price_tiers ?? req.body.priceTiers),
    });

    const findings = await checkItemsEdit(quotation.id, (req as any).userId || null);
    const locked = lockMessage("quotation", findings);
    if (locked) return res.status(403).json({ code: "TAG_LOCKED", message: locked });

    const savedItem = await itemRepo.save(newItem);

    await SubcontractSyncService.syncFromQuotationItem(
      savedItem.id,
      savedItem.is_subcontracted,
      savedItem.vendor_id
    );

    let workflowViolations: string[] = [];
    let workflowTransitions: string[] = [];
    try {
      const userId = (req as any).userId || null;
      const wf = await runQuotationItemWorkflow(quotation, findings, userId, (req as any).userRole);
      workflowViolations = wf.violations;
      workflowTransitions = wf.transitions || [];
    } catch (wfErr) {
      console.warn("[Workflow] item add failed", wfErr);
    }

    const refreshed = await quotationRepo.findOne({ where: { id: Number(quotation_id) } });

    return res.status(201).json({
      message: "Item added successfully",
      item: savedItem,
      quotation: refreshed,
      workflowViolations,
      workflowTransitions,
    });
  } catch (error: any) {
    console.error("Error adding quotation item:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getQuotationItems = async (req: Request, res: Response) => {
  try {
    const { quotation_id } = req.params;
    const itemRepo = AppDataSource.getRepository(QuotationItem);

    const items = await itemRepo.find({
      where: { quotation: { id: Number(quotation_id) } },
      order: { id: "ASC" },
    });

    return res.status(200).json({
      message: "Items fetched successfully",
      items,
    });
  } catch (error: any) {
    console.error("Error fetching quotation items:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

export const replaceQuotationItems = async (req: Request, res: Response) => {
  try {
    const quotationId = Number(req.params.quotation_id);
    const items = Array.isArray(req.body.items) ? req.body.items : [];

    if (!quotationId) {
      return res.status(400).json({ message: "Invalid quotation id" });
    }

    const quotationRepo = AppDataSource.getRepository(Quotation);
    const itemRepo = AppDataSource.getRepository(QuotationItem);

    const quotation = await quotationRepo.findOneBy({ id: quotationId });
    if (!quotation) {
      return res.status(404).json({ message: "Quotation not found" });
    }

    const previousStatus = String(quotation.status || "").toLowerCase();
    const restrictedStatuses = ["completed", "lost", "rejected"];

    if (previousStatus === "won" || previousStatus === "partially won") {
      const pseudoForVendorCheck = items
        .filter((row: any) => !isAdditionalCostItem(row) && (previousStatus === "won" ? row.isWon !== false : row.isWon === true))
        .map((row: any) => {
          const { is_subcontracted, pricing_mode } = resolveSubcontractPersistence({
            is_subcontracted: row.is_subcontracted === true,
            pricing_mode: row.pricing_mode ?? row.pricingMode,
          });
          return {
            item_title: String(row.item_title || "Item"),
            is_subcontracted,
            pricing_mode,
            vendor_id: row.vendor_id != null ? Number(row.vendor_id) : null,
            isWon: true,
          } as QuotationItem;
        });
      const readiness = assertQuotationReadyForWonStatus(pseudoForVendorCheck, previousStatus);
      if (readiness.ok === false) {
        return res.status(422).json({ message: readiness.message });
      }
    }

    const existing = await itemRepo.find({
      where: { quotation: { id: quotationId } },
      order: { id: "ASC" },
    });
    const existingNormalized = normalizeQuotationItemRows(existing);
    const incomingNormalized = normalizeQuotationItemRows(items);

    const fallbackLeadTime = String(quotation.lead_time || "").trim() || "Standard";
    for (const item of items) {
      if (!isAdditionalCostItem(item) && !String(item?.lead_time || item?.leadTime || "").trim()) {
        item.lead_time = fallbackLeadTime;
      }
    }

    const missingLeadTime = items.filter(
      (item: any) => !isAdditionalCostItem(item) && !String(item?.lead_time || item?.leadTime || "").trim()
    );
    if (missingLeadTime.length > 0 && !restrictedStatuses.includes(previousStatus)) {
      return res.status(400).json({
        message: "Lead time is required for every quotation line item.",
      });
    }

    for (const item of items) {
      const tierErr = priceTiersPayloadValidationMessage(
        item?.price_tiers ?? item?.priceTiers,
        item?.item_title
      );
      if (tierErr) {
        return res.status(400).json({ message: tierErr });
      }
    }

    if (restrictedStatuses.includes(previousStatus)) {
      if (quotationItemRowsEqual(existingNormalized, incomingNormalized)) {
        return res.status(200).json({
          message: "No item changes",
          items: orderItemsLikeRequest(existing, items),
          quotation,
          workflowViolations: [],
          workflowTransitions: [],
          unchanged: true,
        });
      }
      if (!quotationItemRowsEqualExceptNotes(existingNormalized, incomingNormalized)) {
        return res.status(422).json({
          message: `Cannot edit quotation lines for a quotation that is already ${previousStatus}. You can update item notes only.`,
        });
      }
      for (let i = 0; i < existing.length; i++) {
        existing[i].notes = incomingNormalized[i]?.notes ?? null;
      }
      const savedNotes = await itemRepo.save(existing);
      const refreshed = await quotationRepo.findOne({ where: { id: quotationId } });
      return res.status(200).json({
        message: "Item notes updated",
        items: orderItemsLikeRequest(savedNotes, items),
        quotation: refreshed,
        workflowViolations: [],
        workflowTransitions: [],
      });
    }

    if (quotationItemRowsEqual(existingNormalized, incomingNormalized)) {
      return res.status(200).json({
        message: "No item changes",
        items: orderItemsLikeRequest(existing, items),
        quotation,
        workflowViolations: [],
        workflowTransitions: [],
        unchanged: true,
      });
    }

    const findings = await checkItemsEdit(quotationId, (req as any).userId || null);
    const locked = lockMessage("quotation", findings);
    if (locked) return res.status(403).json({ code: "TAG_LOCKED", message: locked });

    const historyDiffs: QuotationHistoryFieldDiff[] = [];
    const byId = new Map(existing.map((row) => [Number(row.id), row]));
    const retainedIds = new Set<number>();
    const saved: QuotationItem[] = [];
    const unusedAdditional = existing.filter((row) => isAdditionalCostItem(row));

    for (const item of items) {
      const incomingId = incomingQuotationItemId(item);
      let existingRow = incomingId != null ? byId.get(incomingId) : undefined;
      if ((!existingRow || retainedIds.has(existingRow.id)) && isAdditionalCostItem(item)) {
        existingRow = unusedAdditional.find((row) => !retainedIds.has(row.id));
      }
      if (existingRow && !retainedIds.has(existingRow.id)) {
        if (!isAdditionalCostItem(existingRow) && !isAdditionalCostItem(item)) {
          historyDiffs.push(...diffQuotationItemFields(existingRow, item));
        }
        fillQuotationItem(existingRow, item, quotation);
        await releaseDraftCatalogForUnwonQuotationLine(existingRow, itemRepo.manager);
        retainedIds.add(existingRow.id);
        saved.push(await itemRepo.save(existingRow));
        continue;
      }

      const created = itemRepo.create();
      fillQuotationItem(created, item, quotation);
      await releaseDraftCatalogForUnwonQuotationLine(created, itemRepo.manager);
      const inserted = await itemRepo.save(created);
      if (!isAdditionalCostItem(inserted)) {
        historyDiffs.push(quotationItemAddDiff(inserted));
      }
      saved.push(inserted);
    }

    const removed = existing.filter((row) => !retainedIds.has(row.id));
    for (const rem of removed) {
      if (!isAdditionalCostItem(rem)) {
        historyDiffs.push(quotationItemRemoveDiff(rem));
      }
    }
    if (removed.length) {
      await itemRepo.remove(removed);
    }

    if (historyDiffs.length) {
      const userId = (req as any).userId || null;
      const actorName = await resolveActorName(userId, quotation.sales_person);
      await logQuotationItemEditHistory({
        quotationId,
        diffs: historyDiffs,
        updatedBy: actorName || quotation.sales_person || null,
        updatedByUserId: userId,
      });
    }

    for (const savedItem of saved) {
      await SubcontractSyncService.syncFromQuotationItem(
        savedItem.id,
        savedItem.is_subcontracted,
        savedItem.vendor_id
      );
    }

    let workflowViolations: string[] = [];
    let workflowTransitions: string[] = [];
    try {
      const userId = (req as any).userId || null;
      const wf = await runQuotationItemWorkflow(quotation, findings, userId, (req as any).userRole);
      workflowViolations = wf.violations;
      workflowTransitions = wf.transitions || [];
    } catch (wfErr) {
      console.warn("[Workflow] item replace failed", wfErr);
    }

    const refreshed = await quotationRepo.findOne({ where: { id: quotationId } });
    const refreshedStatus = String(refreshed?.status || quotation.status || "").toLowerCase();

    try {
      if (refreshedStatus === "partially won") {
        await releaseDraftCatalogForPendingQuotationLines(quotationId);
      }
    } catch (syncErr) {
      console.warn("[Quotation] Pending line catalog cleanup failed:", (syncErr as Error)?.message);
    }

    const itemsAfterSync = await itemRepo.find({
      where: { quotation: { id: quotationId } },
      order: { id: "ASC" },
    });
    // Prefer the in-transaction save order (matches request). Fall back to id order for any extras.
    const responseItems = orderItemsLikeRequest(
      saved.length ? saved.map((row) => itemsAfterSync.find((s) => s.id === row.id) || row) : itemsAfterSync,
      items
    );

    let wonSalesOrderSync: Awaited<ReturnType<typeof applyQuotationWonSalesOrderSync>> | null = null;
    if (refreshedStatus === "partially won" || refreshedStatus === "won") {
      try {
        console.log(
          `[QO→SO] ${new Date().toISOString()} quotation-items:trigger-sync`,
          JSON.stringify({
            quotationId,
            refreshedStatus,
            incomingCount: items.length,
            savedCount: responseItems.length,
            lines: responseItems.map((row: any) => ({
              qiId: row.id,
              title: row.item_title,
              isWon: row.isWon !== false,
              qty: row.quantity,
              price: row.price,
            })),
          })
        );
        wonSalesOrderSync = await applyQuotationWonSalesOrderSync(quotationId);
        console.log(
          `[QO→SO] ${new Date().toISOString()} quotation-items:sync-result`,
          JSON.stringify({ quotationId, wonSalesOrderSync })
        );
      } catch (syncErr) {
        console.error("[Quotation] Item save → sales-order sync failed:", syncErr);
      }
    }

    return res.status(200).json({
      message: "Items replaced successfully",
      items: responseItems,
      wonSalesOrderSync,
      quotation: refreshed,
      workflowViolations,
      workflowTransitions,
    });
  } catch (error: any) {
    console.error("Error replacing quotation items:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};
