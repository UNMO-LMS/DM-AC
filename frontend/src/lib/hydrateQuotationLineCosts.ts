import { quotationService } from "../api/quotationService";
import {
  calculatorBreakdownFromItemCost,
  lineFieldsFromItemCost,
  refreshPriceTierUnitPrices,
  resolveLineRawTotal,
  roundMoney,
  syncCalculatorLineTotals,
} from "./quotationMath";
import { freeIssueCostOptionsForLine } from "./freeIssueItemCost";
import type { QuotationLineItem } from "../types/quotation.types";
import {
  inferPricingMode,
  lineHasStoredCalculatorBreakdown,
  shouldHydrateLineFromItemCost,
} from "../types/quotation.types";
import { logQuotationLoad } from "./quotationLoadDebug";

export type HydrateLineCostsOptions = {
  /** When true, skip repricing (e.g. SO line with job already created). */
  skipPricing?: (line: QuotationLineItem, index: number) => boolean;
  /**
   * When true (quotation.use_material_formula_pricing), keep stored price/total on reopen.
   * Still loads BOM/routing metadata; does not call formula recompute.
   */
  useMaterialFormulaPricing?: boolean;
};

/** Fetch BOM/routing costs and apply calculator line prices (matches live item-cost API). */
export async function hydrateQuotationLineCosts(
  lineItems: QuotationLineItem[],
  options?: HydrateLineCostsOptions
): Promise<{ lines: QuotationLineItem[]; repriced: boolean }> {
  logQuotationLoad("hydrate:start", {
    lines: lineItems.map((li) => ({
      key: li.key,
      itemId: li.itemId,
      pricingMode: li.pricingMode,
      price: li.price,
      total: resolveLineRawTotal(li),
      hasBreakdown: li.setupCost != null || li.unitBomCost != null,
    })),
  });

  const beforeTotals = new Map(
    lineItems.map((li) => [String(li.key), roundMoney(resolveLineRawTotal(li))])
  );

  const updates = await Promise.all(
    lineItems.map(async (li, index) => {
      const isManualLine = li.pricingMode === "manual" || Boolean(li.isManual);
      if (
        !li.itemId ||
        (!isManualLine &&
          (li.isTemporary ||
            li.pricingMode === "temporary" ||
            String(li.item?.status || "").trim() === "Draft"))
      ) {
        logQuotationLoad("hydrate:skip-temporary-or-no-itemId", {
          key: li.key,
          itemId: li.itemId,
          pricingMode: li.pricingMode,
        });
        return {
          key: li.key,
          costLoaded: false as const,
          hasBom: false,
          hasRouting: false,
        };
      }
      try {
        const skipPrice =
          Boolean(options?.useMaterialFormulaPricing) ||
          (options?.skipPricing?.(li, index) ?? false);
        const hydrateFromCost = shouldHydrateLineFromItemCost(li) && Boolean(li.itemId);
        const willReprice = !skipPrice && hydrateFromCost;
        const cost = await quotationService.getItemCost(li.itemId, li.quantity, {
          ...freeIssueCostOptionsForLine(li),
          ...(options?.useMaterialFormulaPricing
            ? { useMaterialFormulaPricing: true as const }
            : {}),
        });
        const breakdown =
          hydrateFromCost &&
          (!skipPrice || !lineHasStoredCalculatorBreakdown(li))
            ? calculatorBreakdownFromItemCost(cost)
            : null;
        const priced =
          willReprice
            ? lineFieldsFromItemCost(cost, li.quantity, Number(li.manualCostPerUnit) || 0)
            : null;
        logQuotationLoad("hydrate:item-cost", {
          key: li.key,
          itemId: li.itemId,
          skipPrice,
          willReprice,
          apiTotalCost: cost.totalCost,
          bomCost: cost.bomCost,
          routingCost: cost.routingCost,
          hasBom: cost.hasBom,
          freeIssue: Boolean(li.free_issue),
          pricedTotal: priced?.total ?? null,
          pricedPrice: priced?.price ?? null,
        });
        if (cost.hasBom && Number(cost.bomCost) <= 0 && !li.free_issue) {
          console.warn(
            "[ItemCost] BOM rows exist but bomCost=0 — check backend logs or call item-cost with ?debugCost=true",
            { itemId: li.itemId, quantity: li.quantity, traceId: (cost as { traceId?: string }).traceId }
          );
        }
        return {
          key: li.key,
          costLoaded: true as const,
          skipRepriceSync: skipPrice,
          hasBom: cost.hasBom,
          hasRouting: cost.hasRouting,
          bomComponents: cost.bomComponents,
          routingOperations: cost.routingOperations,
          ...(breakdown
            ? {
                setupCost: roundMoney(breakdown.setupCost),
                firstOffCost: roundMoney(breakdown.firstOffCost ?? 0),
                unitRuntimeCost: roundMoney(breakdown.unitRuntimeCost),
                unitBomCost: breakdown.unitBomCost,
              }
            : {}),
          ...(priced || {}),
        };
      } catch (err) {
        logQuotationLoad("hydrate:item-cost-failed", {
          key: li.key,
          itemId: li.itemId,
          message: err instanceof Error ? err.message : String(err),
        });
        return { key: li.key, costLoaded: false as const };
      }
    })
  );

  let repriced = false;
  const lines = lineItems.map((p) => {
    const u = updates.find((row) => row.key === p.key);
    if (!u || !("costLoaded" in u) || !u.costLoaded) return p;
    const { skipRepriceSync, ...linePatch } = u as typeof u & { skipRepriceSync?: boolean };
    const base = { ...p, ...linePatch, key: p.key };
    const merged = refreshPriceTierUnitPrices(
      skipRepriceSync
        ? base
        : syncCalculatorLineTotals(
            base,
            options?.useMaterialFormulaPricing ? { materialFormulaPricing: true } : undefined
          )
    );
    const prevTotal = beforeTotals.get(String(p.key));
    const nextTotal = roundMoney(resolveLineRawTotal(merged));
    if (prevTotal != null && Math.abs(prevTotal - nextTotal) >= 0.005) {
      repriced = true;
    }
    return merged;
  });

  logQuotationLoad("hydrate:done", {
    repriced,
    lines: lines.map((li) => ({
      key: li.key,
      price: li.price,
      total: resolveLineRawTotal(li),
    })),
  });

  return { lines, repriced };
}

/** Prefer persisted pricing_mode from API so calculator lines are not inferred as manual. */
export function pricingModeFromLoadedItem(it: {
  itemId?: number | string | null;
  item_id?: number | string | null;
  pricing_mode?: string | null;
  pricingMode?: string | null;
  is_subcontracted?: boolean;
  subcontract_document?: string | null;
  price?: number | null;
  quantity?: number | null;
  total?: number | null;
  item?: { status?: string | null } | null;
}) {
  const catalogId = Number(it.itemId ?? it.item_id ?? 0);
  const catalogStatus = String(it.item?.status || "").trim();
  const raw = String(it.pricing_mode ?? it.pricingMode ?? "").toLowerCase();
  // Do not keep Temporary badge after the catalog row is Active.
  if (raw === "temporary" && catalogId > 0 && catalogStatus === "Active") {
    if (it.is_subcontracted) return "subcon";
    return "calculator";
  }
  if (raw === "calculator" || raw === "manual" || raw === "subcon" || raw === "temporary") {
    return raw as "calculator" | "manual" | "subcon" | "temporary";
  }
  if (catalogId > 0) {
    if (it.is_subcontracted) return "subcon";
    if (it.subcontract_document) return "manual";
    return "calculator";
  }
  return inferPricingMode({
    is_subcontracted: Boolean(it.is_subcontracted),
    subcontract_document: it.subcontract_document ?? null,
    pricing_mode: it.pricing_mode ?? it.pricingMode ?? null,
    price: Number(it.price) || 0,
    quantity: Number(it.quantity) || 1,
    total: Number(it.total) || 0,
  });
}
