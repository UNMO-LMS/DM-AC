import { Request, Response } from "express";
import { computeQuotationItemCost } from "../services/quotationItemCostService";

function parseFreeIssueComponentIdsFromRequest(req: Request): number[] {
  const fromBody = req.body?.freeIssueComponents;
  if (Array.isArray(fromBody)) {
    return fromBody.map(Number).filter(Boolean);
  }
  const freeIssueComponentsRaw = req.query.freeIssueComponents as string;
  return freeIssueComponentsRaw
    ? freeIssueComponentsRaw.split(",").map(Number).filter(Boolean)
    : [];
}

/**
 * GET /api/quotations/item-cost/:itemId
 * POST /api/quotations/item-cost/:itemId
 *   (body/query: quantity, freeIssue?, freeIssueComponents?, useMaterialFormulaPricing?)
 *
 * useMaterialFormulaPricing defaults false — Sales Order callers must not pass true.
 * Quotation calculator add/edit/recalc pass true only when the quote flag is set.
 */
export async function getItemCostForQuotation(req: Request, res: Response) {
  try {
    const itemId = Number(req.params.itemId);
    const quantity = Math.max(0, Number(req.body?.quantity ?? req.query.quantity) || 1);
    const debugCost = req.query.debugCost === "true" || req.query.debug === "true";
    const freeIssueLine =
      req.query.freeIssue === "true" ||
      req.body?.freeIssue === true ||
      req.body?.freeIssue === "true";
    const useMaterialFormulaPricing =
      req.query.useMaterialFormulaPricing === "true" ||
      req.body?.useMaterialFormulaPricing === true ||
      req.body?.useMaterialFormulaPricing === "true";
    const freeIssueComponentIds = parseFreeIssueComponentIdsFromRequest(req);
    const traceId = `QC-${Date.now()}-${itemId}`;
    if (Number.isNaN(itemId)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }

    const result = await computeQuotationItemCost(itemId, quantity, {
      freeIssueLine,
      freeIssueComponentIds,
      debugCost,
      traceId,
      useMaterialFormulaPricing,
    });

    const qtyOut = Math.max(1, Number(result.quantity) || 1);
    const lineTotal = Number(result.totalCost) || 0;
    console.log(
      `[ItemCost] ${traceId} itemId=${itemId} qty=${quantity} freeIssue=${freeIssueLine} formula=${useMaterialFormulaPricing} hasBom=${result.hasBom} bomCost=${result.bomCost} routingCost=${result.routingCost} total=${lineTotal}`
    );
    res.json({
      ok: true,
      traceId,
      ...result,
      price: qtyOut > 0 ? lineTotal / qtyOut : 0,
      costBreakdown: {
        setupCost: result.setupCost,
        firstOffCost: result.firstOffCost,
        unitRuntimeCost: result.unitRuntimeCost,
        unitBomCost: result.unitBomCost,
        totalCost: result.totalCost,
      },
      ...(debugCost
        ? {
            debug: {
              traceId,
              bomLines: result.debugBomLines,
              meta: result.debugMeta,
            },
          }
        : {}),
    });
  } catch (err) {
    console.error("Error calculating item cost:", err);
    res.status(500).json({ ok: false, message: "Failed to calculate item cost" });
  }
}
