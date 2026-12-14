import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import { itemService } from "../../api/itemService";
import type { CatalogItem } from "../../types/quotation.types";
import { QFieldShell } from "../quotations/design/QField";
import { AnimatedSelect, type AnimatedSelectOption } from "../quotations/design/AnimatedSelect";
import { CatalogSearchResultContent } from "../quotations/CatalogSearchResultRow";
import "../quotations/design/catalog-item-field.css";

type Props = {
  itemNumber: string;
  selectedId?: number | null;
  currencyCode: string;
  onSelect: (item: CatalogItem) => void;
  onClear: () => void;
};

/** Search endpoint khali query par [] deta hai, is liye khulte hi PO wale items ki list. */
async function loadBrowseItems(): Promise<CatalogItem[]> {
  const all = (await itemService.getAllWithInventory()) as any[];
  return (all || [])
    .filter((it) => {
      if (it.is_active === false) return false;
      if (it.status && !["Active", "Draft"].includes(it.status)) return false;
      const type = String(it.item_type ?? it.itemType ?? "");
      const category = String(it.inventory_category ?? it.inventoryCategory ?? "").trim();
      return ["Buy Only", "Buy Sell", "Buy Lot Tracked"].includes(type) || category !== "";
    })
    .sort((a, b) => String(a.itemName || "").localeCompare(String(b.itemName || "")))
    .slice(0, 40) as CatalogItem[];
}

/** Item picker: Quotation jaisa animated dropdown, search PO wali hi. */
export const PoItemSearchField: React.FC<Props> = ({ itemNumber, selectedId, currencyCode, onSelect, onClear }) => {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [list, setList] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);

  // po-change3: layout effect - open par pehle frame se shimmer
  useLayoutEffect(() => {
    const run = ++seq.current;
    setFailed(false);
    if (!open) {
      setList([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const timer = window.setTimeout(() => {
      (term.trim() ? purchaseOrderService.searchItems(term.trim()) : loadBrowseItems())
        .then((res) => run === seq.current && setList((res || []) as CatalogItem[]))
        .catch(() => {
          if (run !== seq.current) return;
          setList([]);
          setFailed(true);
        })
        .finally(() => run === seq.current && setLoading(false));
    }, term.trim() ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [open, term]);

  const byId = useMemo(() => new Map(list.map((it) => [String(it.id), it])), [list]);

  const options = useMemo<AnimatedSelectOption[]>(
    () =>
      list.map((it) => ({
        value: String(it.id),
        label: it.itemName || it.itemTitle || String(it.id),
        render: <CatalogSearchResultContent item={it} currencyCode={currencyCode} />,
      })),
    [list, currencyCode],
  );

  const emptyText = loading
    ? "Searching items..."
    : failed
      ? "Could not search inventory items"
      : term.trim()
        ? "No inventory items found."
        : "No items found.";

  return (
    <QFieldShell id="po-create-item-number" label="Item Number" required className="q-f--item">
      <AnimatedSelect
        ariaLabel="Item Number"
        value={selectedId != null ? String(selectedId) : undefined}
        valueLabel={itemNumber}
        options={options}
        placeholder="Search item"
        searchable
        filterLocal={false}
        searchValue={term}
        onSearchChange={setTerm}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setTerm("");
        }}
        onClear={onClear}
        loading={loading} // po-change3: loading par shimmer rows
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
