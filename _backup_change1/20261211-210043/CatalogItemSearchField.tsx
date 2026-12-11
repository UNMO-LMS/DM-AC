import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { quotationService } from "../../../api/quotationService";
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
  onSelect: (item: CatalogItem) => void;
};

async function loadItems(term: string): Promise<CatalogItem[]> {
  const res = await quotationService.searchItems(term, true, false, term ? undefined : { browse: true });
  return Array.isArray(res) ? res : [];
}

/**
 * Add Catalogue Item > Item Name: same animated dropdown as Details > Customer
 * (spring open, staggered rows, arrow-to-cross, search icon), rows show the
 * hover-animated gallery icon when the item has no photo.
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
  onSelect,
}) => {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [list, setList] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    if (!open) return;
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
  }, [open, term]);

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
        filterLocal={false}
        searchValue={term}
        onSearchChange={setTerm}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setTerm("");
        }}
        prefix={currentKey ? undefined : <Search size={15} strokeWidth={1.75} aria-hidden />}
        emptyText={emptyText}
        itemHeight={58}
        minPanelWidth={470}
        onChange={(v) => {
          const it = byId.get(v);
          if (it) onSelect(it);
        }}
      />
    </QFieldShell>
  );
};