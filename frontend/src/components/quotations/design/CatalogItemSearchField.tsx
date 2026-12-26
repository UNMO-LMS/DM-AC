import React, { useEffect, useMemo, useRef, useState } from "react";

import { quotationService } from "../../../api/quotationService";
import { itemService } from "../../../api/itemService";
import type { CatalogItem } from "../../../types/quotation.types";
import { QFieldShell } from "./QField";
import { AnimatedSelect, type AnimatedSelectOption } from "./AnimatedSelect";
import { CatalogSearchResultContent } from "../CatalogSearchResultRow";
import "./catalog-item-field.css";

type Props = {
  /** Text currently shown as the chosen item (item name). */
  itemName: string;
  selectedId?: number | null;
  disabled?: boolean;
  hasError?: boolean;
  currencyCode?: string;
  quantity?: number;
  useMaterialFormulaPricing?: boolean;
  /** Text when the search finds nothing and the box is empty / has a term. */
  emptyHint?: string;
  /** Optional pre-loaded items list; when provided, filters locally instead of calling quotationService.searchItems. */
  items?: CatalogItem[];
  onSelect: (item: CatalogItem) => void;
  /** change2: cross (X) after select, same as Details > Customer. */
  onClear?: () => void;
};

/** change1: backend search returns [] for an empty term, so on open (no text) we browse the item list instead. */
const BROWSE_LIMIT = 40;
let browseCache: CatalogItem[] | null = null;

async function loadBrowseItems(): Promise<CatalogItem[]> {
  if (browseCache) return browseCache;
  let rows: CatalogItem[] = [];
  try {
    const res = await quotationService.searchItems("", true, false, { browse: true });
    rows = Array.isArray(res) ? res : [];
  } catch {
    rows = [];
  }
  if (!rows.length) {
    const all = (await itemService.getAllWithInventory()) as unknown as CatalogItem[];
    rows = (Array.isArray(all) ? all : [])
      .filter((it) => (it as { is_active?: unknown }).is_active !== false)
      .sort((a, b) => String(a.itemName || "").localeCompare(String(b.itemName || "")));
  }
  const out = rows.slice(0, BROWSE_LIMIT);
  if (out.length) browseCache = out;
  return out;
}

async function loadItems(term: string): Promise<CatalogItem[]> {
  if (!term) return loadBrowseItems();
  const res = await quotationService.searchItems(term, true, false);
  return Array.isArray(res) ? res : [];
}

/**
 * Item Name: same dropdown as Details > Customer. Opens on click with a list of items
 * (photo if the item has one, otherwise a plain missing-image icon).
 */
export const CatalogItemSearchField: React.FC<Props> = ({
  itemName,
  selectedId,
  disabled = false,
  hasError = false,
  currencyCode = "GBP",
  quantity = 1,
  useMaterialFormulaPricing = false,
  emptyHint,
  items,
  onSelect,
  onClear,
}) => {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [list, setList] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    if (!open) return;
    if (items) {
      const q = term.trim().toLowerCase();
      const filtered = q
        ? items.filter((it) => {
            const hay = `${it.itemName || ""} ${it.itemTitle || ""} ${(it as any).itemId || ""} ${(it as any).itemSubtitle || ""} ${(it as any).description || ""}`.toLowerCase();
            return hay.includes(q);
          })
        : items;
      setList(filtered.slice(0, BROWSE_LIMIT));
      setLoading(false);
      setFailed(false);
      return;
    }
    const run = ++seq.current;
    setLoading(true);
    setFailed(false);
    const timer = window.setTimeout(
      () => {
        loadItems(term.trim())
          .then((res) => run === seq.current && setList(res))
          .catch(() => {
            if (run !== seq.current) return;
            setList([]);
            setFailed(true);
          })
          .finally(() => run === seq.current && setLoading(false));
      },
      term.trim() ? 250 : 0,
    );
    return () => window.clearTimeout(timer);
  }, [open, term, items]);

  const currentKey = selectedId != null ? String(selectedId) : itemName || undefined;
  const byId = useMemo(() => new Map(list.map((it) => [String(it.id), it])), [list]);

  const options = useMemo<AnimatedSelectOption[]>(
    () =>
      list.map((it) => ({
        value: String(it.id),
        label: it.itemName || it.itemTitle || String(it.id),
        render: (
          <CatalogSearchResultContent
            item={it}
            currencyCode={currencyCode}
            quantity={quantity}
            useMaterialFormulaPricing={useMaterialFormulaPricing}
          />
        ),
      })),
    [list, currencyCode, quantity, useMaterialFormulaPricing],
  );

  const emptyText = loading
    ? "Searching items..."
    : failed
      ? "Could not load items"
      : term.trim()
        ? emptyHint || `No items found matching "${term.trim()}"`
        : "No items found.";

  return (
    <QFieldShell id="q-manual-item-name" label="Item Name" required className="q-f--item">
      <AnimatedSelect
        ariaLabel="Item Name"
        value={currentKey}
        valueLabel={itemName}
        options={options}
        placeholder="Search item"
        disabled={disabled}
        error={hasError}
        searchable
        filterLocal={false} loading={loading}
        searchValue={term}
        onSearchChange={setTerm}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setTerm("");
        }}
        onClear={disabled || !onClear ? undefined : onClear}
        emptyText={emptyText}
        itemHeight={46}
        minPanelWidth={470}
        onChange={(v) => {
          const it = byId.get(v);
          if (it) onSelect(it);
        }}
      />
    </QFieldShell>
  );
};