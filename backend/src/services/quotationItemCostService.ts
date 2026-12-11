/**
 * Callers of computeQuotationItemCost / liveCalculatorLineAmounts / item-cost:
 *
 * 1. quotationItemCostController — GET|POST /api/quotations/item-cost/:itemId
 *    Gate: query/body `useMaterialFormulaPricing` (default false).
 *    Frontend QuotationForm/Canvas pass true only when quote flag is true (add/edit/recalc).
 *    SalesOrderJobEconomicsPanel + SalesOrderForm when sales_orders.use_material_formula_pricing is true.
 *
 * 2. quotationController.buildQuotationPdfData — PDF calculator lines
 *    Gate: quotation.use_material_formula_pricing. When true → stored price/total only (no recompute).
 *    When false → legacy recompute (formula path off).
 *
 * 3. quotationController GET /api/quotations/:id — liveCalculatorLineAmounts
 *    Gate: draft only + when use_material_formula_pricing → skip live overwrite.
 *
 * 4. liveCalculatorLineAmounts → computeQuotationItemCost
 *    Passes through options.useMaterialFormulaPricing (default false).
 *
 * 5. hydrateQuotationLineCosts (frontend) → getItemCost
 *    When quote flag true → skipPricing (snapshot). Recalc only on explicit add/edit/upgrade.
 */
import { AppDataSource } from "../config/data-source";
import { BOM } from "../entity/BOM";
import { Routing } from "../entity/Routing";
import { ItemVendor } from "../entity/ItemVendor";
import { Machine } from "../entity/Machine";
import { MachineCostVariable } from "../entity/MachineCostVariable";
import { ItemTag } from "../entity/ItemTag";
import { In } from "typeorm";
import { parseFreeIssueComponentIds } from "./jobPurchasableMaterialService";
import {
  alignCalculatorLineAmounts,
  computeCalculatorLineAmounts,
  legacyBomUnitCostPerParent,
  roundMoney2,
} from "../shared/calculatorLineCost";
import {
  computeFormulaLineCostFull,
  explodeBomPiecesForPricing,
  isFormulaConfiguredBom,
} from "./quotationMaterialFormulaBom";
import { computeWholeBomSuggestionForItem } from "./wholeBomSuggestionService";
import { Item } from "../entity/Item";
import { loadCatalogDisplayNamesByIds } from "../utils/catalogItemDisplayNames";
import {
  buildLowestVendorPriceByItem,
  resolveBomLineUnitPrice,
} from "./bomLineUnitPrice";

const ITEM_COST_LOG = process.env.QUOTATION_ITEM_COST_LOG === "1";

export type QuotationItemCostOptions = {
  freeIssueLine?: boolean;
  freeIssueComponentIds?: number[];
  debugCost?: boolean;
  traceId?: string;
  /** When true, price Round/Hollow/Billet formula lines on pieces (multi-level). Default false. */
  useMaterialFormulaPricing?: boolean;
};

/** Live GET /quotations/:id calculator repricing — open quotes only (per-line freeze when won). */
export function shouldLiveRecalculateCalculatorQuotationLines(quotation: {
  status?: string | null;
  use_material_formula_pricing?: boolean | null;
}): boolean {
  if (Boolean(quotation.use_material_formula_pricing)) return false;
  const status = String(quotation.status || "draft").toLowerCase().trim();
  return !["won", "completed", "lost", "rejected"].includes(status);
}

export type QuotationItemCostResult = {
  itemId: number;
  quantity: number;
  setupCost: number;
  firstOffCost: number;
  unitRuntimeCost: number;
  unitBomCost: number;
  totalCost: number;
  bomCost: number;
  routingCost: number;
  bomComponents: { name: string }[];
  routingOperations: {
    id: number;
    name: string;
    displayName: string;
    machineType: string | null;
    machineId: number | null;
    firstOffRequired?: boolean;
    firstOffDurationMinutes?: number;
    firstOffCost?: number;
  }[];
  hasBom: boolean;
  hasRouting: boolean;
  /** Present when debugCost is on — per-line BOM resolution. */
  debugBomLines?: unknown[];
  debugMeta?: Record<string, unknown>;
};

/** Free-issue flags for a persisted quotation / SO line. */
export function quotationLineFreeIssueCostOptions(line: {
  free_issue?: boolean | null;
  free_issue_components?: string | null;
}): Pick<QuotationItemCostOptions, "freeIssueLine" | "freeIssueComponentIds"> {
  if (!line.free_issue) return {};
  if (String(line.free_issue_components || "").trim() === "[]") return {};
  const ids = [...parseFreeIssueComponentIds(line.free_issue_components)];
  if (ids.length > 0) return { freeIssueComponentIds: ids };
  return { freeIssueLine: true };
}

/** BOM/routing unit + line total for calculator quotation/SO rows (matches PDF + item-cost API). */
export async function liveCalculatorLineAmounts(
  line: {
    quantity?: number | null;
    pricing_mode?: string | null;
    pricingMode?: string | null;
    itemId?: number | null;
    item_id?: number | null;
    item?: { id?: number } | null;
    free_issue?: boolean | null;
    free_issue_components?: string | null;
  },
  options: Pick<QuotationItemCostOptions, "useMaterialFormulaPricing"> = {}
): Promise<{
  price: number;
  total: number;
  setupCost: number;
  firstOffCost: number;
  unitRuntimeCost: number;
  unitBomCost: number;
} | null> {
  const pricingMode = String(line.pricing_mode ?? line.pricingMode ?? "").toLowerCase();
  const catalogId = Number(line.itemId ?? line.item_id ?? line.item?.id ?? 0);
  const qty = Math.max(1, Number(line.quantity) || 1);
  if (catalogId <= 0) return null;
  const isSubcon =
    pricingMode === "subcon" ||
    Boolean((line as { is_subcontracted?: boolean }).is_subcontracted);
  const isManual =
    pricingMode === "manual" ||
    Boolean((line as { subcontract_document?: string | null }).subcontract_document);
  const isCalculator =
    pricingMode === "calculator" || (!isSubcon && !isManual && catalogId > 0);
  if (!isCalculator) return null;
  const useFormula = Boolean(options.useMaterialFormulaPricing);
  const cost = await computeQuotationItemCost(catalogId, qty, {
    ...quotationLineFreeIssueCostOptions(line),
    useMaterialFormulaPricing: useFormula,
  });
  const { unitPrice, total } = alignCalculatorLineAmounts(cost.totalCost, qty);
  return {
    price: unitPrice,
    total,
    setupCost: cost.setupCost,
    firstOffCost: cost.firstOffCost,
    unitRuntimeCost: cost.unitRuntimeCost,
    unitBomCost: cost.unitBomCost,
  };
}

export async function computeQuotationItemCost(
  itemId: number,
  quantity: number,
  options: QuotationItemCostOptions = {}
): Promise<QuotationItemCostResult> {
  const qty = Math.max(0, Number(quantity) || 1);
  const freeIssueLine = Boolean(options.freeIssueLine);
  const freeIssueComponentIds = options.freeIssueComponentIds ?? [];
  const debugCost = Boolean(options.debugCost);
  const useMaterialFormulaPricing = Boolean(options.useMaterialFormulaPricing);
  const traceId = options.traceId ?? `QC-${Date.now()}-${itemId}`;

  const bomRepo = AppDataSource.getRepository(BOM);
  const routingRepo = AppDataSource.getRepository(Routing);
  const itemVendorRepo = AppDataSource.getRepository(ItemVendor);
  const tagRepo = AppDataSource.getRepository(ItemTag);

  const [bomEntries, routings] = await Promise.all([
    bomRepo.find({
      where: { parentItemId: itemId },
      relations: ["componentItem", "componentItem.vendor"],
      order: { createdAt: "ASC" },
    }),
    routingRepo.find({
      where: { itemId },
      order: { operationSequence: "ASC" },
    }),
  ]);

  const componentIds = bomEntries.map((b) => b.componentItemId);
  const [primaryVendors, allComponentVendors] = await Promise.all([
    componentIds.length > 0
      ? itemVendorRepo.find({
          where: { itemId: In(componentIds), isPrimary: true },
          relations: ["vendor"],
        })
      : Promise.resolve([]),
    componentIds.length > 0
      ? itemVendorRepo.find({
          where: { itemId: In(componentIds) },
          relations: ["vendor"],
        })
      : Promise.resolve([]),
  ]);
  const primaryVendorMap = new Map(primaryVendors.map((pv) => [pv.itemId, pv]));
  const lowestVendorPriceByItem = buildLowestVendorPriceByItem(allComponentVendors);
  const logCost = debugCost || ITEM_COST_LOG;
  const componentTags =
    componentIds.length > 0 ? await tagRepo.find({ where: { itemId: In(componentIds) } }) : [];
  const tagsByItemId = new Map<number, string[]>();
  componentTags.forEach((tag) => {
    const existing = tagsByItemId.get(tag.itemId) || [];
    existing.push(tag.tagName);
    tagsByItemId.set(tag.itemId, existing);
  });

  let setupCost = 0;
  let firstOffCost = 0;
  let unitRuntimeCost = 0;
  /** BOM £ for this line quantity (total-first; not round(per-unit)×qty). */
  let bomVariableTotal = 0;

  const bomComponents: { name: string }[] = [];
  const bomDebugLines: unknown[] = [];

  const itemRepo = AppDataSource.getRepository(Item);
  const bomDisplayNames =
    componentIds.length > 0
      ? await loadCatalogDisplayNamesByIds(itemRepo, componentIds)
      : new Map<number, string>();

  /** Full-precision job BOM £ when formula pricing is on (round only at final total). */
  let formulaJobBomCost = 0;

  bomEntries.forEach((bom) => {
    const comp = bom.componentItem;
    if (!comp) return;
    bomComponents.push({
      name: bomDisplayNames.get(comp.id) || comp.itemName || "Unknown",
    });
  });

  const useWholeBomSuggestion =
    useMaterialFormulaPricing && !freeIssueLine && freeIssueComponentIds.length === 0;

  const accumulateLegacyBom = (pathLabel: string) => {
    let added = 0;
    bomEntries.forEach((bom) => {
      const comp = bom.componentItem;
      if (!comp) {
        bomDebugLines.push({ bomId: bom.id, path: pathLabel, skipped: "missing componentItem" });
        return;
      }
      if (useMaterialFormulaPricing && isFormulaConfiguredBom(bom, comp)) {
        bomDebugLines.push({
          bomId: bom.id,
          componentItemId: comp.id,
          path: pathLabel,
          skipped: "formula-line (handled in formula pass)",
        });
        return;
      }

      let effectivePrice = resolveBomLineUnitPrice(
        bom,
        comp,
        primaryVendorMap,
        lowestVendorPriceByItem
      );
      const isCompFreeIssue =
        freeIssueComponentIds.length > 0
          ? freeIssueComponentIds.includes(comp.id)
          : freeIssueLine;
      if (isCompFreeIssue) {
        effectivePrice = 0;
      }
      const includeCost = bom.includeCostInBom !== false;
      const qtyPerUnit = Number(bom.quantityPerUnit) || 0;
      // TODO(reusable-costing): user decision pending — keep current includeCost / free-issue rules.
      const compUnitCostPerParent = legacyBomUnitCostPerParent(
        effectivePrice,
        qtyPerUnit,
        includeCost
      );
      const lineBomCost = compUnitCostPerParent * qty;
      bomVariableTotal += lineBomCost;
      added += lineBomCost;
      bomDebugLines.push({
        bomId: bom.id,
        componentItemId: comp.id,
        componentName: comp.itemName,
        effectivePrice,
        qtyPerUnit,
        includeCost,
        lineBomCost,
        path: pathLabel,
      });
    });
    return added;
  };

  if (useWholeBomSuggestion) {
    const suggestion = await computeWholeBomSuggestionForItem(itemId, qty);
    bomVariableTotal = Number(suggestion.requested.totalCost) || 0;
    for (const ev of suggestion.requested.lineEvals) {
      if (!ev.includedInTotals) continue;
      bomDebugLines.push({
        lineKey: ev.lineKey,
        label: ev.label,
        role: ev.role,
        pieces: ev.pieces,
        lineCost: ev.lineCost,
        path: "whole-bom-suggestion",
      });
    }
    if (bomVariableTotal <= 0 && bomEntries.length > 0) {
      bomDebugLines.push({
        path: "whole-bom-fallback",
        reason: "whole-bom-suggestion total was 0 but catalog BOM rows exist — using legacy BOM sum",
        pricingLineCount: suggestion.requested.lineEvals?.length ?? 0,
      });
      accumulateLegacyBom("legacy-fallback");
    }
  } else {
    accumulateLegacyBom("legacy");
  }

  if (logCost) {
    console.log(
      `[QuotationCost:${traceId}] itemId=${itemId} qty=${qty} freeIssueLine=${freeIssueLine} formula=${useMaterialFormulaPricing} wholeBom=${useWholeBomSuggestion} bomRows=${bomEntries.length} routingOps=${routings.length}`
    );
  }

  if (useMaterialFormulaPricing && !useWholeBomSuggestion) {
    const pieceLines = await explodeBomPiecesForPricing(itemId, qty);
    const formulaCompIds = [
      ...new Set(
        pieceLines
          .filter((l) => isFormulaConfiguredBom(l.bom, l.component))
          .map((l) => l.component.id)
      ),
    ];
    const missingVendorIds = formulaCompIds.filter((id) => !primaryVendorMap.has(id));
    if (missingVendorIds.length > 0) {
      const extraVendors = await itemVendorRepo.find({
        where: { itemId: In(missingVendorIds), isPrimary: true },
        relations: ["vendor"],
      });
      extraVendors.forEach((pv) => primaryVendorMap.set(pv.itemId, pv));
    }

    for (const line of pieceLines) {
      if (!isFormulaConfiguredBom(line.bom, line.component)) continue;
      const isFormulaCompFreeIssue =
        freeIssueComponentIds.length > 0
          ? freeIssueComponentIds.includes(line.component.id)
          : freeIssueLine;
      if (isFormulaCompFreeIssue) {
        bomDebugLines.push({
          componentItemId: line.component.id,
          piecesNeeded: line.piecesNeeded,
          lineCost: 0,
          path: "formula-free-issue",
        });
        continue;
      }
      if (line.bom.includeCostInBom === false) continue;

      const formulaTotal = computeFormulaLineCostFull(line.bom, line.component, line.piecesNeeded);
      if (formulaTotal != null) {
        formulaJobBomCost += formulaTotal;
        bomDebugLines.push({
          componentItemId: line.component.id,
          piecesNeeded: line.piecesNeeded,
          lineCost: formulaTotal,
          path: "formula-pieces",
        });
      } else {
        // Fallback: stored unit price × pieces (still pieces, not bars).
        const unitPrice = resolveBomLineUnitPrice(
          line.bom,
          line.component,
          primaryVendorMap,
          lowestVendorPriceByItem
        );
        const fallback = unitPrice * line.piecesNeeded;
        formulaJobBomCost += fallback;
        bomDebugLines.push({
          componentItemId: line.component.id,
          piecesNeeded: line.piecesNeeded,
          lineCost: fallback,
          path: "formula-fallback-unitPrice",
        });
      }
    }
    bomVariableTotal += formulaJobBomCost;
  }

  let routingCost = 0;
  const machineRepo = AppDataSource.getRepository(Machine);
  const costVarRepo = AppDataSource.getRepository(MachineCostVariable);
  const machineTypes = [...new Set(routings.map((r) => r.machineType).filter(Boolean))] as string[];
  const machineCostByType: Record<string, number> = {};
  const machineIdByType = new Map<string, number>();
  for (const mt of machineTypes) {
    const machine = await machineRepo.findOne({ where: [{ name: mt }, { code: mt }] });
    if (machine) {
      machineIdByType.set(mt, machine.id);
      const vars = await costVarRepo.find({ where: { machineId: machine.id } });
      const total = vars.reduce((s, v) => s + Number(v.price || 0), 0);
      machineCostByType[mt] = Math.round(total * 100) / 100;
    }
  }

  const routingOperations: QuotationItemCostResult["routingOperations"] = [];
  const routingDebugLines: unknown[] = [];

  /** Match Items → Routing tab: use the rate on the routing row when set, else live machine calculator. */
  const resolveRoutingHourlyCost = (r: Routing): number => {
    if (r.isSubcontracted) return Number(r.hourlyCostPerHour) || 0;
    const fromRouting = Number(r.hourlyCostPerHour) || 0;
    if (fromRouting > 0) return fromRouting;
    if (r.machineType && machineCostByType[r.machineType] != null) {
      return machineCostByType[r.machineType];
    }
    return 0;
  };

  routings.forEach((r) => {
    const hourlyCost = resolveRoutingHourlyCost(r);
    const setupMin = Number(r.setupTimeMinutes) || 0;
    const runtimePerUnit = Number(r.runtimePerUnitMinutes) || 0;
    const isFoReq = Boolean(r.firstOffRequired);
    const foCostDirect = Number(r.firstOffCost || 0);
    const foDurationMins = Number(r.firstOffDurationMinutes || 0);
    const foCalculatedCost = (foDurationMins / 60) * hourlyCost;
    const opFirstOffCost = isFoReq ? (foCostDirect > 0 ? foCostDirect : foCalculatedCost) : 0;
    const opSetupCost = (setupMin / 60) * hourlyCost;
    const opUnitRuntimeCost = (runtimePerUnit / 60) * hourlyCost;
    setupCost += opSetupCost;
    firstOffCost += opFirstOffCost;
    unitRuntimeCost += opUnitRuntimeCost;
    const opTotalCost = opSetupCost + opFirstOffCost + opUnitRuntimeCost * qty;
    routingCost += opTotalCost;
    const machineId = r.machineType ? machineIdByType.get(r.machineType) ?? null : null;
    const displayName = (r.machineType || r.operationName || "Operation").trim();
    routingOperations.push({
      id: r.id,
      name: r.operationName || "Operation",
      displayName,
      machineType: r.machineType,
      machineId: machineId ?? null,
      firstOffRequired: isFoReq,
      firstOffDurationMinutes: foDurationMins,
      firstOffCost: opFirstOffCost,
    });
    routingDebugLines.push({ routingId: r.id, lineCost: opTotalCost });
  });

  const roundedSetup = roundMoney2(setupCost);
  const roundedFirstOff = roundMoney2(firstOffCost);
  const roundedUnitRuntime = roundMoney2(unitRuntimeCost);
  const unitBomCost = qty > 0 ? bomVariableTotal / qty : 0;

  const lineAmounts = computeCalculatorLineAmounts(qty, {
    setupCost: roundedSetup,
    firstOffCost: roundedFirstOff,
    unitRuntimeCost: roundedUnitRuntime,
    bomCostTotal: bomVariableTotal,
    bomCostPerUnit: 0,
  });
  const roundedTotal = lineAmounts.total;
  const roundedBomCost = roundMoney2(bomVariableTotal);
  const roundedRoutingCost = roundMoney2(
    roundedSetup + roundedFirstOff + roundedUnitRuntime * qty
  );

  if (logCost) {
    console.log(`[QuotationCost:${traceId}] BOM detail`, bomDebugLines);
    console.log(`[QuotationCost:${traceId}] Routing lines=${routingDebugLines.length}`, routingDebugLines);
    console.log(
      `[QuotationCost:${traceId}] bomVariableTotal=${bomVariableTotal} bomCost=${roundedBomCost} routingCost=${roundedRoutingCost} totalCost=${roundedTotal}`
    );
  }

  return {
    itemId,
    quantity: qty,
    setupCost: roundedSetup,
    firstOffCost: roundedFirstOff,
    unitRuntimeCost: roundedUnitRuntime,
    unitBomCost,
    totalCost: roundedTotal,
    bomCost: roundedBomCost,
    routingCost: roundedRoutingCost,
    bomComponents,
    routingOperations,
    hasBom: bomEntries.length > 0,
    hasRouting: routings.length > 0,
    ...(debugCost
      ? {
          debugBomLines: bomDebugLines,
          debugMeta: {
            traceId,
            bomRowCount: bomEntries.length,
            useWholeBomSuggestion,
            useMaterialFormulaPricing,
            freeIssueLine,
            freeIssueComponentIds,
          },
        }
      : {}),
  };
}
