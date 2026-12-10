import { EntityManager } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import { ItemInventory } from "../entity/ItemInventory";
import { QuotationItem } from "../entity/QuotationItem";
import { Quotation } from "../entity/Quotation";
import { BOM } from "../entity/BOM";
import { Routing } from "../entity/Routing";
import { allocateNextItemId } from "../utils/sequenceGenerator";
import { TEMPORARY_CATALOG_ITEM_DESCRIPTION, stripTemporaryCatalogBoilerplate } from "../shared/temporaryCatalogItemNotes";
import { isLineSubcontracted } from "../utils/subcontractFlags";

const ADDITIONAL_COST_SENTINEL = "__ADDITIONAL_COST__";

function isAdditionalCostLine(row: { item_subtitle?: string | null }) {
  return String(row?.item_subtitle || "") === ADDITIONAL_COST_SENTINEL;
}

export async function findActiveItemByExactName(
  name: string,
  manager?: EntityManager
): Promise<Item | null> {
  const clean = String(name || "").trim();
  if (!clean) return null;
  const em = manager || AppDataSource.manager;
  return em
    .getRepository(Item)
    .createQueryBuilder("item")
    .where("LOWER(TRIM(item.itemName)) = LOWER(:name)", { name: clean })
    .andWhere("(item.status IS NULL OR item.status != :archived)", { archived: "Archived" })
    .getOne();
}

/** Reuse an existing Draft row for the same manual line title (never Active catalog items). */
async function findDraftCatalogItemByExactName(
  name: string,
  manager?: EntityManager
): Promise<Item | null> {
  const clean = String(name || "").trim();
  if (!clean) return null;
  const em = manager || AppDataSource.manager;
  return em
    .getRepository(Item)
    .createQueryBuilder("item")
    .where("LOWER(TRIM(item.itemName)) = LOWER(:name)", { name: clean })
    .andWhere("item.status = :draft", { draft: "Draft" })
    .getOne();
}

/** Catalog row for a manual line (Draft = temporary until BOM/routing are complete). */
export async function createTemporaryCatalogItem(params: {
  itemName: string;
  itemSubtitle?: string | null;
  perUnitPrice: number;
  manager?: EntityManager;
}): Promise<Item> {
  const em = params.manager || AppDataSource.manager;
  const title = String(params.itemName || "").trim();
  if (!title) {
    throw new Error("Item name is required.");
  }

  const existingDraft = await findDraftCatalogItemByExactName(title, em);
  if (existingDraft) {
    return existingDraft;
  }

  const itemRepo = em.getRepository(Item);
  const itemIdSeq = await allocateNextItemId();
  const item = itemRepo.create();
  item.itemId = itemIdSeq;
  item.itemName = title;
  item.itemSubtitle = params.itemSubtitle?.trim() || "";
  item.perUnitPrice = Math.max(0, Number(params.perUnitPrice) || 0);
  item.item_type = "Make Sell";
  item.status = "Draft";
  item.unit_of_measure = "Pieces";
  item.description = TEMPORARY_CATALOG_ITEM_DESCRIPTION;
  await itemRepo.save(item);

  const invRepo = em.getRepository(ItemInventory);
  await invRepo.save(
    invRepo.create({
      itemId: item.id,
      quantityOnHand: 0,
      quantityReserved: 0,
      quantityAvailable: 0,
    })
  );

  return item;
}

/** Won manual lines get a catalog row only when explicitly materialized (not on every quotation save). */
export async function syncWonManualQuotationItemsToCatalog(
  quotationId: number,
  onlyQuotationItemIds?: number[] | null
): Promise<number> {
  const qRepo = AppDataSource.getRepository(Quotation);
  const quotation = await qRepo.findOne({ where: { id: quotationId } });
  if (!quotation) return 0;

  const status = String(quotation.status || "").toLowerCase();
  if (status !== "won" && status !== "partially won") return 0;

  const wanted =
    onlyQuotationItemIds && onlyQuotationItemIds.length > 0
      ? new Set(
          onlyQuotationItemIds
            .map((id) => Number(id))
            .filter((id) => Number.isFinite(id) && id > 0)
        )
      : null;

  if (status === "partially won" && (!wanted || wanted.size === 0)) return 0;

  const qiRepo = AppDataSource.getRepository(QuotationItem);
  const lines = await qiRepo.find({
    where: { quotation: { id: quotationId } },
    relations: ["quotation"],
  });

  let linked = 0;
  for (const line of lines) {
    if (wanted && !wanted.has(Number(line.id))) continue;
    if (isAdditionalCostLine(line)) continue;
    if (String(line.pricing_mode || "").toLowerCase() !== "manual") continue;
    if (line.isWon === false) continue;
    if (status === "partially won" && line.isWon !== true) continue;
    if (line.itemId) continue;

    const title = String(line.item_title || "").trim();
    if (!title) continue;

    await AppDataSource.transaction(async (manager) => {
      const catalog = await createTemporaryCatalogItem({
        itemName: title,
        itemSubtitle: line.item_subtitle,
        perUnitPrice: Number(line.price) || 0,
        manager,
      });
      line.itemId = catalog.id;
      await manager.getRepository(QuotationItem).save(line);
    });
    linked += 1;
  }
  return linked;
}

/** Unwon line: drop Draft catalog link and remove orphan Draft rows from the item list. */
export async function releaseDraftCatalogForUnwonQuotationLine(
  line: QuotationItem,
  manager: EntityManager
): Promise<void> {
  if (line.isWon === true) return;
  const catalogId = line.itemId;
  if (!catalogId) return;

  const itemRepo = manager.getRepository(Item);
  const qiRepo = manager.getRepository(QuotationItem);
  const catalog = await itemRepo.findOne({ where: { id: catalogId } });
  if (!catalog || catalog.status !== "Draft") return;

  line.itemId = null;

  const otherQuoteLines = await qiRepo
    .createQueryBuilder("qi")
    .where("qi.itemId = :catalogId", { catalogId })
    .andWhere("qi.id != :lineId", { lineId: line.id })
    .getCount();

  const soRefRows: Array<{ c: string }> = await manager.query(
    `SELECT COUNT(*) AS c FROM sales_order_items WHERE itemId = ?`,
    [catalogId]
  );
  const otherSoLines = Number(soRefRows?.[0]?.c) || 0;

  if (otherQuoteLines === 0 && otherSoLines === 0) {
    await manager.getRepository(ItemInventory).delete({ itemId: catalogId });
    await itemRepo.delete({ id: catalogId });
  }
}

/** Pending (not won) lines on Partially Won quotes must not keep Draft catalog rows. */
export async function releaseDraftCatalogForPendingQuotationLines(quotationId: number): Promise<void> {
  const qRepo = AppDataSource.getRepository(Quotation);
  const quotation = await qRepo.findOne({ where: { id: quotationId } });
  if (!quotation) return;
  if (String(quotation.status || "").toLowerCase() !== "partially won") return;

  const qiRepo = AppDataSource.getRepository(QuotationItem);
  const lines = await qiRepo.find({ where: { quotation: { id: quotationId } } });

  await AppDataSource.transaction(async (manager) => {
    const repo = manager.getRepository(QuotationItem);
    for (const line of lines) {
      if (line.isWon === true) continue;
      await releaseDraftCatalogForUnwonQuotationLine(line, manager);
      await repo.save(line);
    }
  });
}

/** Sales orders stay temporary until the linked catalog item is Active (not Draft). */
export async function resolvePermanentCatalogItemIdForSalesOrder(
  rawItemId: number | null | undefined,
  manager?: EntityManager
): Promise<number | null> {
  const id = rawItemId != null ? Number(rawItemId) : null;
  if (id == null || !Number.isFinite(id) || id <= 0) return null;
  const em = manager || AppDataSource.manager;
  const catalog = await em.getRepository(Item).findOne({ where: { id } });
  if (!catalog) return null;
  if (String(catalog.status || "").trim() === "Active") return catalog.id;
  return null;
}

async function catalogMissingBomRoutingFlags(
  catalogItemId: number,
  isSubcontracted: boolean,
  isFreeIssue: boolean
): Promise<{ missingBom: boolean; missingRouting: boolean }> {
  const bomRepo = AppDataSource.getRepository(BOM);
  const routingRepo = AppDataSource.getRepository(Routing);
  let missingBom = false;
  let missingRouting = false;

  // Vendor-built parts: no in-house BOM or routing on the catalog item.
  if (!isFreeIssue && !isSubcontracted) {
    const bomCount = await bomRepo.count({ where: { parentItemId: catalogItemId } });
    missingBom = bomCount === 0;
  }

  if (!isSubcontracted) {
    const routingRows = await routingRepo.find({
      where: { itemId: catalogItemId },
      order: { operationSequence: "ASC" },
    });
    if (routingRows.length === 0) {
      missingRouting = true;
    } else {
      const { RoutingService } = await import("./routingService");
      const routingComplete = RoutingService.validateAllInHouseRoutingComplete(routingRows);
      if (!routingComplete.valid) {
        missingRouting = true;
      }
    }
  }

  return { missingBom, missingRouting };
}

export async function getQuotationTemporaryItems(quotationId: number): Promise<{
  ok: boolean;
  hasTemporaryItems: boolean;
  items: Array<{
    lineId: number;
    itemTitle: string;
    itemId: number | null;
    status: string | null;
    isManual: boolean;
  }>;
  itemsMissingBomRouting: Array<{
    lineId: number;
    itemTitle: string;
    itemId: number;
    missingBom: boolean;
    missingRouting: boolean;
  }>;
}> {
  const qiRepo = AppDataSource.getRepository(QuotationItem);
  const itemRepo = AppDataSource.getRepository(Item);

  const lines = await qiRepo.find({
    where: { quotation: { id: quotationId } },
    relations: ["item"],
  });

  const result: Array<{
    lineId: number;
    itemTitle: string;
    itemId: number | null;
    status: string | null;
    isManual: boolean;
  }> = [];

  const itemsMissingBomRouting: Array<{
    lineId: number;
    itemTitle: string;
    itemId: number;
    missingBom: boolean;
    missingRouting: boolean;
  }> = [];

  for (const line of lines) {
    if (isAdditionalCostLine(line)) continue;
    if (line.isWon === false) continue;

    let catalogItem: Item | null = line.item || null;
    if (!catalogItem && line.itemId) {
      catalogItem = await itemRepo.findOne({ where: { id: line.itemId } });
    }

    // If already linked to an Active (permanent) catalog item, skip temporary list.
    if (catalogItem && catalogItem.status === "Active") {
      const catalogId = catalogItem.id;
      const lineSubcon = isLineSubcontracted({
        is_subcontracted: line.is_subcontracted,
        pricing_mode: line.pricing_mode,
        item_type: catalogItem.item_type,
      });
      if (lineSubcon) {
        continue;
      }
      const flags = await catalogMissingBomRoutingFlags(
        catalogId,
        lineSubcon,
        line.free_issue === true
      );
      if (flags.missingBom || flags.missingRouting) {
        itemsMissingBomRouting.push({
          lineId: line.id,
          itemTitle: line.item_title,
          itemId: catalogId,
          missingBom: flags.missingBom,
          missingRouting: flags.missingRouting,
        });
      }
      continue;
    }

    const isManual = String(line.pricing_mode || "").toLowerCase() === "manual";
    const isDraft = catalogItem?.status === "Draft";

    if (isManual || !line.itemId || isDraft) {
      result.push({
        lineId: line.id,
        itemTitle: line.item_title,
        itemId: catalogItem?.id || line.itemId || null,
        status: catalogItem?.status || (isManual ? "Draft" : null),
        isManual,
      });
    }
  }

  return {
    ok: true,
    hasTemporaryItems: result.length > 0,
    items: result,
    itemsMissingBomRouting,
  };
}

export async function materializeQuotationTemporaryItems(
  quotationId: number,
  quotationItemIds?: number[] | null
): Promise<{
  ok: boolean;
  materializedItems: Array<{ id: number; itemName: string; itemPath: string }>;
}> {
  const wanted =
    quotationItemIds && quotationItemIds.length > 0
      ? new Set(quotationItemIds.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0))
      : null;

  if (!wanted || wanted.size === 0) {
    return { ok: true, materializedItems: [] };
  }

  // Create Draft catalog rows only for lines the user chose to materialize (Yes).
  await syncWonManualQuotationItemsToCatalog(quotationId, [...wanted]);

  const qiRepo = AppDataSource.getRepository(QuotationItem);
  const itemRepo = AppDataSource.getRepository(Item);

  const lines = await qiRepo.find({
    where: { quotation: { id: quotationId } },
    relations: ["item"],
  });

  const materialized: Array<{ id: number; itemName: string; itemPath: string }> = [];

  for (const line of lines) {
    if (isAdditionalCostLine(line)) continue;
    if (line.isWon === false) continue;
    if (wanted && !wanted.has(Number(line.id))) continue;

    let catalogItem: Item | null = line.item || null;
    if (!catalogItem && line.itemId) {
      catalogItem = await itemRepo.findOne({ where: { id: line.itemId } });
    }

    if (!catalogItem) continue;

    const isManual = String(line.pricing_mode || "").toLowerCase() === "manual";
    const isDraft = catalogItem.status === "Draft";

    if (!isManual && !isDraft) {
      continue;
    }

    // Permanent = Active catalog only; No on the UI must leave Draft unchanged.
    if (!isDraft) {
      continue;
    }

    catalogItem.status = "Active";
    catalogItem.description = stripTemporaryCatalogBoilerplate(catalogItem.description);
    catalogItem.itemSubtitle = stripTemporaryCatalogBoilerplate(catalogItem.itemSubtitle);
    await itemRepo.save(catalogItem);

    const subcon = isLineSubcontracted({
      is_subcontracted: line.is_subcontracted,
      pricing_mode: line.pricing_mode,
      item_type: catalogItem.item_type,
    });
    const tab = subcon ? "general" : "bom";
    materialized.push({
      id: catalogItem.id,
      itemName: catalogItem.itemName,
      itemPath: `/app/items/view/${catalogItem.id}?tab=${tab}`,
    });
  }

  return { ok: true, materializedItems: materialized };
}
