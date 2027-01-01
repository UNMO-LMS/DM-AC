import { Brackets } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Item } from "../entity/Item";
import { ASSEMBLIES_COMPONENT_CATEGORY, isAssembliesComponent } from "../constants/inventoryCategories";
import { JobSnapshotService } from "./jobSnapshotService";
import { RoutingService } from "./routingService";
import { computeQuotationItemCost } from "./quotationItemCostService";
import { andWhereExcludeGroupParents } from "../utils/itemGroupCatalog";
import { sortBySearchRelevance } from "../utils/searchRelevance";

export type StockAssemblySearchRow = {
  id: number;
  itemId: string | null;
  itemName: string;
  itemTitle: string;
  itemSubtitle: string | null;
  inventory_category: string;
};

/**
 * Stock jobs: only inventory v2 assembly components that already have BOM + routing.
 */
export async function searchStockAssemblyComponents(term: string): Promise<StockAssemblySearchRow[]> {
  const searchTerm = String(term || "").trim();

  const itemRepo = AppDataSource.getRepository(Item);
  const lowerQ = searchTerm.toLowerCase();
  const searchParams = {
    lowerQ,
    startsWith: `${lowerQ}%`,
    wordStarts: `% ${lowerQ}%`,
    search: `%${searchTerm}%`,
    assembliesCategory: ASSEMBLIES_COMPONENT_CATEGORY,
    quotableStatuses: ["Active", "Draft"],
  };

  let listQuery = itemRepo
    .createQueryBuilder("item")
    .where("item.inventory_category = :assembliesCategory")
    .andWhere("COALESCE(item.inventory_v2_listed, 0) = 1");

  if (searchTerm) {
    listQuery = listQuery.andWhere(
      new Brackets((qb) => {
        qb.where("item.itemName LIKE :search")
          .orWhere("item.itemId LIKE :search")
          .orWhere("item.itemSubtitle LIKE :search")
          .orWhere("item.description LIKE :search");
      })
    );
  }

  listQuery = listQuery.setParameters(searchParams);

  listQuery = andWhereExcludeGroupParents(listQuery, "item")
    .andWhere("(item.status IS NULL OR item.status IN (:...quotableStatuses))");

  if (searchTerm) {
    listQuery = listQuery.addOrderBy(
      "CASE WHEN LOWER(item.itemName) = :lowerQ THEN 1 WHEN LOWER(item.itemName) LIKE :startsWith THEN 2 WHEN LOWER(item.itemName) LIKE :wordStarts THEN 3 WHEN LOWER(item.itemId) = :lowerQ THEN 4 WHEN LOWER(item.itemId) LIKE :startsWith THEN 5 WHEN LOWER(COALESCE(item.itemSubtitle, '')) LIKE :startsWith THEN 6 WHEN LOWER(item.itemName) LIKE :search THEN 7 ELSE 8 END",
      "ASC"
    );
  } else {
    listQuery = listQuery.addOrderBy("item.itemName", "ASC");
  }

  const items = await listQuery.addOrderBy("item.id", "DESC").take(50).getMany();

  const rows: StockAssemblySearchRow[] = items.map((item) => ({
    id: item.id,
    itemId: item.itemId ?? null,
    itemName: item.itemName,
    itemTitle: item.itemName,
    itemSubtitle: item.itemSubtitle ?? null,
    inventory_category: item.inventory_category || ASSEMBLIES_COMPONENT_CATEGORY,
  }));

  if (!searchTerm) return rows;

  return sortBySearchRelevance(rows, searchTerm, (it) => [
    { text: it.itemName, weight: 1.0 },
    { text: it.itemId, weight: 0.9 },
    { text: it.itemSubtitle, weight: 0.85 },
  ]).slice(0, 50);
}

export async function stockJobCostPreview(catalogItemId: number, quantity: number) {
  const qty = Math.max(1, Number(quantity) || 1);
  const cost = await computeQuotationItemCost(catalogItemId, qty, {});
  return {
    materialCost: Number(cost.bomCost || 0),
    laborCost: Number(cost.routingCost || 0) + Number(cost.setupCost || 0) + Number(cost.firstOffCost || 0),
    totalCost: Number(cost.totalCost || 0),
    hasBom: cost.hasBom,
    hasRouting: cost.hasRouting,
  };
}

export async function createStockJob(catalogItemId: number, quantity: number): Promise<SalesOrderItemJob> {
  const qty = Math.max(1, Math.floor(Number(quantity) || 1));
  const itemRepo = AppDataSource.getRepository(Item);
  const catalogItem = await itemRepo.findOne({ where: { id: catalogItemId } });
  if (!catalogItem) {
    throw Object.assign(new Error("Assembly component not found."), { status: 404 });
  }
  if (!isAssembliesComponent(catalogItem.inventory_category)) {
    throw Object.assign(
      new Error(`Only Assembly Components can be used for a stock job. "${catalogItem.itemName}" is not an Assembly Component.`),
      { status: 422 }
    );
  }
  if (!catalogItem.inventoryV2Listed) {
    throw Object.assign(
      new Error(
        `"${catalogItem.itemName}" is not listed as an Assembly Component in Inventory. Use Items → Inventory to set up the assembly before creating a stock job.`
      ),
      { status: 422 }
    );
  }

  const validation = await JobSnapshotService.validateBOMAndRoutingForJobCreation(catalogItemId, false, false, false);
  if (!validation.ok) {
    const msg =
      validation.message?.includes("BOM") && validation.message?.includes("Routing")
        ? "BOM and routing is missing."
        : validation.message || "BOM and routing is missing.";
    throw Object.assign(new Error(msg), { status: 422, code: "NEEDS_BOM_ROUTING" });
  }

  return AppDataSource.transaction(async (tx) => {
    const repo = tx.getRepository(SalesOrderItemJob);

    const job = repo.create({
      item: null,
      catalogItemId,
      jobOrigin: "stock",
      status: "Active",
      priority: "Medium",
      due_date: null,
      ordered_qty: qty,
      produced_qty: 0,
      shipped_qty: 0,
      job_notes: "Stock job — internal production without sales order.",
      job_type: "Production",
      job_number: null,
      is_fully_subcontracted: false,
      sourceType: "stock_manufacture",
      resourcesAllocated: false,
    });

    await JobSnapshotService.snapshotJobBOMAndRouting(job, catalogItemId);
    await repo.save(job);
    job.job_number = `SJ-${String(job.id).padStart(5, "0")}`;
    await repo.save(job);

    const hasRouting = await RoutingService.checkRoutingExists(catalogItemId);
    if (hasRouting) {
      await RoutingService.createOperationJobsFromRouting(null, qty, job, {
        manager: tx,
        catalogItemId,
        stockJob: true,
      });
    }

    return job;
  });
}