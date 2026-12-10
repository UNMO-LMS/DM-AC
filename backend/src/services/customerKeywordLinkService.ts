import { EntityManager } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { Customer } from "../entity/Customer";
import { Item } from "../entity/Item";
import { ItemCustomer } from "../entity/ItemCustomer";

const MIN_KEYWORD_LEN = 2;

/** Each comma-separated segment is one keyword (phrases may contain spaces). */
export function parseCustomerKeywords(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,;]+/)) {
    const kw = part.trim();
    if (kw.length < MIN_KEYWORD_LEN) continue;
    const key = kw.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(kw);
  }
  out.sort((a, b) => b.length - a.length);
  return out;
}

/** True when the item name or code contains the keyword (case-insensitive). */
export function itemMatchesKeyword(
  itemName: string | null | undefined,
  itemCode: string | null | undefined,
  keyword: string
): boolean {
  const needle = keyword.trim().toLowerCase();
  if (needle.length < MIN_KEYWORD_LEN) return false;
  const name = String(itemName || "").trim().toLowerCase();
  const code = String(itemCode || "").trim().toLowerCase();
  return name.includes(needle) || code.includes(needle);
}

function findMatchedKeyword(
  itemName: string | null | undefined,
  itemCode: string | null | undefined,
  keywords: string[]
): string | null {
  for (const kw of keywords) {
    if (itemMatchesKeyword(itemName, itemCode, kw)) return kw;
  }
  return null;
}

async function upsertAutoLink(
  manager: EntityManager,
  itemId: number,
  customerId: number,
  matchedKeyword: string
): Promise<boolean> {
  const repo = manager.getRepository(ItemCustomer);
  const existing = await repo.findOne({ where: { itemId, customerId } });
  if (existing) {
    if (existing.source === "auto" && existing.matchedKeyword !== matchedKeyword) {
      existing.matchedKeyword = matchedKeyword;
      await repo.save(existing);
    }
    return false;
  }
  await repo.save(
    repo.create({
      itemId,
      customerId,
      matchedKeyword,
      source: "auto",
    })
  );
  return true;
}

/** Link an item to every customer whose keyword appears in the item name or code. */
export async function linkItemToMatchingCustomers(
  item: Pick<Item, "id" | "itemName" | "itemId">,
  manager?: EntityManager
): Promise<{ customerId: number; customerName: string; keyword: string }[]> {
  const em = manager || AppDataSource.manager;
  const customers = await em.getRepository(Customer).find({
    select: ["id", "customerName", "industry"],
  });

  const linked: { customerId: number; customerName: string; keyword: string }[] = [];
  for (const customer of customers) {
    const keywords = parseCustomerKeywords(customer.industry);
    if (!keywords.length) continue;
    const matched = findMatchedKeyword(item.itemName, item.itemId, keywords);
    if (!matched) continue;
    const created = await upsertAutoLink(em, item.id, customer.id, matched);
    if (created) {
      linked.push({
        customerId: customer.id,
        customerName: customer.customerName || `Customer #${customer.id}`,
        keyword: matched,
      });
    }
  }
  return linked;
}

/** When a customer keyword changes, link catalog items whose name or code contains a keyword. */
export async function linkCustomerToMatchingItems(
  customerId: number,
  industry: string | null | undefined,
  manager?: EntityManager
): Promise<number> {
  const em = manager || AppDataSource.manager;
  const keywords = parseCustomerKeywords(industry);
  const linkRepo = em.getRepository(ItemCustomer);
  const items = await em.getRepository(Item).find({
    select: ["id", "itemName", "itemId"],
  });

  const matchedItemIds = new Set<number>();
  let linked = 0;
  for (const item of items) {
    const matched = findMatchedKeyword(item.itemName, item.itemId, keywords);
    if (!matched) continue;
    matchedItemIds.add(item.id);
    const created = await upsertAutoLink(em, item.id, customerId, matched);
    if (created) linked += 1;
  }

  const existing = await linkRepo.find({ where: { customerId } });
  for (const row of existing) {
    if (row.source === "auto" && !matchedItemIds.has(row.itemId)) {
      await linkRepo.delete(row.id);
    }
  }
  return linked;
}

export async function listItemsForCustomer(customerId: number) {
  const rows = await AppDataSource.getRepository(ItemCustomer).find({
    where: { customerId },
    relations: ["item"],
    order: { createdAt: "DESC" },
  });

  return rows
    .filter((r) => r.item)
    .map((r) => ({
      id: r.item.id,
      itemId: r.item.itemId,
      itemName: r.item.itemName,
      itemSubtitle: r.item.itemSubtitle,
      itemImage: r.item.itemImage,
      status: r.item.status,
      item_type: r.item.item_type,
      matchedKeyword: r.matchedKeyword,
      source: r.source,
      linkedAt: r.createdAt,
    }));
}

export async function listCustomersForItem(itemId: number) {
  const rows = await AppDataSource.getRepository(ItemCustomer).find({
    where: { itemId },
    relations: ["customer"],
    order: { createdAt: "DESC" },
  });

  return rows
    .filter((r) => r.customer)
    .map((r) => ({
      id: r.customer.id,
      customerName: r.customer.customerName,
      industry: r.customer.industry,
      company: r.customer.company,
      profilePicture: r.customer.profilePicture,
      status: r.customer.status,
      matchedKeyword: r.matchedKeyword,
      source: r.source,
      linkedAt: r.createdAt,
    }));
}
