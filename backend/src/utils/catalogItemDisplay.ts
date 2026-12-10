import {
  resolveCustomerFacingCatalogDescription,
  shouldOmitTemporaryCatalogBoilerplate,
} from "../shared/temporaryCatalogItemNotes";

/**
 * Resolve the display description for a catalog / line item.
 *
 * Item form mapping (catalog):
 * - Item Subtitle     → itemSubtitle
 * - Supplementary Info → often sent as itemTitle (not always persisted on items)
 * - Internal Notes    → description
 *
 * Preferred order for the secondary line / PDF description:
 * 1) itemSubtitle
 * 2) supplementary (itemTitle when it differs from the name)
 * 3) description (never the temporary-item boilerplate on Active items)
 * 4) empty → caller shows name only
 */
export type CatalogLike = {
  itemName?: string | null;
  itemTitle?: string | null;
  itemSubtitle?: string | null;
  description?: string | null;
  itemId?: string | null;
  status?: string | null;
};

export function resolveItemSecondaryDescription(item: CatalogLike | null | undefined): string {
  if (!item) return "";
  const name = String(item.itemName || "").trim().toLowerCase();
  const status = item.status;
  const subtitle = String(item.itemSubtitle || "").trim();
  if (subtitle && subtitle.toLowerCase() !== name && !shouldOmitTemporaryCatalogBoilerplate(status, subtitle)) {
    return subtitle;
  }

  const title = String(item.itemTitle || "").trim();
  if (title && title.toLowerCase() !== name) return title;

  const notes = resolveCustomerFacingCatalogDescription({
    itemSubtitle: null,
    description: item.description,
    catalogStatus: status,
  });
  if (notes && notes.toLowerCase() !== name) return notes;

  return "";
}

export function resolveItemPrimaryName(item: CatalogLike | null | undefined): string {
  if (!item) return "";
  return String(item.itemName || item.itemTitle || "").trim();
}

/** "Name — description" for flattened PO item_description storage, or name only. */
export function formatCatalogPoItemDescription(item: CatalogLike | null | undefined): string {
  const name = resolveItemPrimaryName(item) || "Item";
  const desc = resolveItemSecondaryDescription(item);
  return desc ? `${name} — ${desc}` : name;
}

export function splitPoItemDescription(raw: unknown): { name: string; description: string } {
  const text = String(raw || "").trim();
  if (!text) return { name: "", description: "" };
  const separator = text.includes(" — ") ? " — " : text.includes(" - ") ? " - " : null;
  if (!separator) return { name: text, description: "" };
  const [name, ...rest] = text.split(separator);
  return {
    name: name.trim(),
    description: rest.join(separator).trim(),
  };
}
