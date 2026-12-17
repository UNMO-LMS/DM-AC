import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import {
  catalogPreviewForItemId,
  loadCatalogPreviewMap,
} from "../utils/catalogCoverPreview";

export type ContractPartCoverFields = {
  partCoverPath: string | null;
  partCatalogItemId: number | null;
};

type ContractPartCoverInput = {
  partNo?: string | null;
  salesOrderItemId?: number | null;
  salesOrderId?: number | null;
  orderNo?: string | null;
};

function normKey(value?: string | null): string {
  return String(value || "").trim().toLowerCase();
}

function registerCatalogAlias(map: Map<string, number>, alias: string | null | undefined, catalogId: number) {
  const key = normKey(alias);
  if (key && !map.has(key)) map.set(key, catalogId);
}

function catalogIdFromLine(
  line: Pick<SalesOrderItem, "itemId" | "itemTitle">,
  catalogIdByAlias: Map<string, number>
): number | null {
  if (line.itemId != null && Number(line.itemId) > 0) return Number(line.itemId);
  return catalogIdByAlias.get(normKey(line.itemTitle)) ?? null;
}

export async function enrichContractsWithPartCover<T extends ContractPartCoverInput>(
  contracts: T[]
): Promise<Array<T & ContractPartCoverFields>> {
  if (!contracts.length) return [];

  const soItemIds = [
    ...new Set(
      contracts
        .map((c) => c.salesOrderItemId)
        .filter((id): id is number => id != null && Number.isFinite(Number(id)) && Number(id) > 0)
        .map(Number)
    ),
  ];

  const catalogIdBySoItem = new Map<number, number>();
  const lineById = new Map<number, SalesOrderItem>();

  if (soItemIds.length) {
    const lines = await AppDataSource.getRepository(SalesOrderItem).find({
      where: { id: In(soItemIds) },
      select: ["id", "itemId", "itemTitle"],
    });
    for (const line of lines) {
      lineById.set(line.id, line);
      if (line.itemId != null && Number(line.itemId) > 0) {
        catalogIdBySoItem.set(line.id, Number(line.itemId));
      }
    }
  }

  const salesOrderIds = new Set<number>();
  const orderNumbers = new Set<string>();
  const orderNoToSoId = new Map<string, number>();
  for (const c of contracts) {
    if (c.salesOrderId != null && Number(c.salesOrderId) > 0) {
      salesOrderIds.add(Number(c.salesOrderId));
    }
    const on = String(c.orderNo || "").trim();
    if (on) orderNumbers.add(on);
  }

  if (orderNumbers.size) {
    const orders = await AppDataSource.getRepository(SalesOrder).find({
      where: { sales_order_number: In([...orderNumbers]) },
      select: ["id", "sales_order_number"],
    });
    for (const order of orders) {
      salesOrderIds.add(order.id);
      orderNoToSoId.set(normKey(order.sales_order_number), order.id);
    }
  }

  const linesBySalesOrderId = new Map<number, SalesOrderItem[]>();
  if (salesOrderIds.size) {
    const orderLines = await AppDataSource.getRepository(SalesOrderItem)
      .createQueryBuilder("li")
      .select(["li.id", "li.itemId", "li.itemTitle"])
      .addSelect("li.sales_order_id", "salesOrderId")
      .where("li.sales_order_id IN (:...soIds)", { soIds: [...salesOrderIds] })
      .getRawMany();

    for (const raw of orderLines) {
      const soId = Number(raw.salesOrderId);
      if (!Number.isFinite(soId)) continue;
      const line = {
        id: Number(raw.li_id),
        itemId: raw.li_item_id != null ? Number(raw.li_item_id) : null,
        itemTitle: String(raw.li_item_title || ""),
      } as SalesOrderItem;
      const bucket = linesBySalesOrderId.get(soId) ?? [];
      bucket.push(line);
      linesBySalesOrderId.set(soId, bucket);
    }
  }

  const partNoKeys = contracts.map((c) => String(c.partNo || "").trim()).filter(Boolean);
  const soTitleKeys = [
    ...lineById.values(),
    ...[...linesBySalesOrderId.values()].flat(),
  ]
    .map((l) => String(l.itemTitle || "").trim())
    .filter(Boolean);
  const lookupKeys = [...new Set([...partNoKeys, ...soTitleKeys])];

  const catalogIdByAlias = new Map<string, number>();
  const catalogIds = new Set<number>();

  for (const c of contracts) {
    if (c.salesOrderItemId != null) {
      const fromLine = catalogIdBySoItem.get(c.salesOrderItemId);
      if (fromLine) catalogIds.add(fromLine);
    }
  }

  if (lookupKeys.length) {
    const itemRepo = AppDataSource.getRepository(Item);
    const lowerKeys = lookupKeys.map((k) => k.toLowerCase());

    const byCode = await itemRepo
      .createQueryBuilder("i")
      .where("i.itemId IN (:...codes)", { codes: lookupKeys })
      .orWhere("LOWER(TRIM(i.itemId)) IN (:...lowerCodes)", { lowerCodes: lowerKeys })
      .select(["i.id", "i.itemId", "i.itemName"])
      .getMany();

    for (const item of byCode) {
      catalogIds.add(item.id);
      registerCatalogAlias(catalogIdByAlias, item.itemId, item.id);
      registerCatalogAlias(catalogIdByAlias, item.itemName, item.id);
    }

    const unresolved = lookupKeys.filter((k) => !catalogIdByAlias.has(normKey(k)));
    if (unresolved.length) {
      const byName = await itemRepo
        .createQueryBuilder("i")
        .where("LOWER(TRIM(i.itemName)) IN (:...names)", {
          names: unresolved.map((n) => n.toLowerCase()),
        })
        .select(["i.id", "i.itemId", "i.itemName"])
        .getMany();

      for (const item of byName) {
        catalogIds.add(item.id);
        registerCatalogAlias(catalogIdByAlias, item.itemId, item.id);
        registerCatalogAlias(catalogIdByAlias, item.itemName, item.id);
      }
    }
  }

  const previewMap = await loadCatalogPreviewMap([...catalogIds]);

  const resolveCatalogId = (c: T): number | null => {
    if (c.salesOrderItemId != null) {
      const fromLinkedLine = catalogIdBySoItem.get(c.salesOrderItemId);
      if (fromLinkedLine) return fromLinkedLine;
      const line = lineById.get(c.salesOrderItemId);
      if (line) {
        const fromTitle = catalogIdFromLine(line, catalogIdByAlias);
        if (fromTitle) return fromTitle;
      }
    }

    const partKey = normKey(c.partNo);
    if (partKey) {
      const soIdsToScan = new Set<number>();
      if (c.salesOrderId != null && Number(c.salesOrderId) > 0) {
        soIdsToScan.add(Number(c.salesOrderId));
      }
      const fromOrderNo = orderNoToSoId.get(normKey(c.orderNo));
      if (fromOrderNo) soIdsToScan.add(fromOrderNo);
      for (const soId of soIdsToScan) {
        const lines = linesBySalesOrderId.get(soId) ?? [];
        for (const line of lines) {
          if (normKey(line.itemTitle) === partKey) {
            const fromSoLine = catalogIdFromLine(line, catalogIdByAlias);
            if (fromSoLine) return fromSoLine;
          }
        }
      }

      const byPart = catalogIdByAlias.get(partKey);
      if (byPart) return byPart;
    }

    return null;
  };

  return contracts.map((c) => {
    const catId = resolveCatalogId(c);
    const preview = catalogPreviewForItemId(catId, previewMap);
    return {
      ...c,
      partCoverPath: preview.itemImage,
      partCatalogItemId: catId,
    };
  });
}