import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import { normalizeAiMessage } from "./aiMessageNormalizer";

export type ItemCatalogIntentType = "item_count" | "item_list" | "unknown";

export interface ItemCatalogIntent {
  type: ItemCatalogIntentType;
}

export function detectItemCatalogIntent(userMessage: string): ItemCatalogIntent {
  const msg = normalizeAiMessage(userMessage).toLowerCase().trim();
  if (!/\bitems?\b/.test(msg)) return { type: "unknown" };

  // Don't steal PO/SO line-item questions
  if (/\b(purchase\s+order|sales\s+order|\bpo\b|\bso\b|quotation|quote|job)\b/.test(msg)) {
    return { type: "unknown" };
  }

  if (
    /\b(how\s+many|number\s+of|count\s+of)\b.*\bitems?\b/.test(msg) ||
    /\bitems?\b.*\b(how\s+many|in\s+total|count|present)\b/.test(msg) ||
    /\bcount\b.*\bitems?\b/.test(msg) ||
    /\btotal\s+items?\b/.test(msg)
  ) {
    return { type: "item_count" };
  }

  if (
    /\b(show|list|get|view|give|display|share|pull\s*up|bring\s*up|fetch|retrieve|browse|enumerate|find)\b.*\bitems?\b/.test(msg) ||
    /\bitems?\b.*\b(list|all|catalog)\b/.test(msg) ||
    /\bitem\s+(?:list|catalog)\b/.test(msg) ||
    /\b(show|list)\s+(?:the\s+)?(?:item\s+)?catalog\b/.test(msg)
  ) {
    return { type: "item_list" };
  }

  return { type: "unknown" };
}

export function isItemCatalogQuestion(message: string): boolean {
  return detectItemCatalogIntent(message).type !== "unknown";
}

export async function buildItemCatalogAnswer(intent: ItemCatalogIntent): Promise<string> {
  if (!AppDataSource.isInitialized) {
    return "Item catalog data is unavailable right now.";
  }
  const repo = AppDataSource.getRepository(Item);

  if (intent.type === "item_count") {
    const count = await repo.count();
    return `There are ${count} items in the item list.`;
  }

  if (intent.type === "item_list") {
    const items = await repo
      .createQueryBuilder("i")
      .orderBy("i.itemName", "ASC")
      .take(50)
      .getMany();
    if (!items.length) return "No items found.";
    const lines = items.map((i) => `• ${i.itemId} — ${i.itemName}`);
    return `ITEMS (${items.length}${items.length >= 50 ? "+" : ""}):\n${lines.join("\n")}`;
  }

  return "";
}
