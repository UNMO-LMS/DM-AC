import React, { useEffect, useRef, useState } from "react";
import { AnimatedSelect, type AnimatedSelectOption } from "../quotations/design/AnimatedSelect";
import { QFieldShell } from "../quotations/design/QField";
import { FieldHelpHover } from "../ui/FieldHelpHover";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import { api } from "../../lib/api";

type Props = {
  value: string;
  help?: string;
  /** name is null when the person keeps their own typed text. */
  onPick: (code: string, name: string | null) => void;
};

const codeOf = (item: any) => String(item.itemId || item.itemNumber || item.id);
const nameOf = (item: any) => String(item.itemName || item.itemTitle || "");

/** Item picker that opens on click, like the Customer field on Create Quotation. */
export const QcItemPicker: React.FC<Props> = ({ value, help, onPick }) => {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const run = useRef(0);

  useEffect(() => {
    if (!open) return;
    const current = ++run.current;
    const query = term.trim();
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        let list: any[];
        if (query) {
          list = await purchaseOrderService.searchItems(query);
        } else {
          // The search endpoint returns nothing for an empty query.
          const res = await api.get("/api/items");
          list = Array.isArray(res.data) ? res.data : (res.data?.items ?? []);
        }
        if (current === run.current) setItems(list.slice(0, 50));
      } catch {
        if (current === run.current) setItems([]);
      } finally {
        if (current === run.current) setLoading(false);
      }
    }, query ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [open, term]);

  const typed = term.trim();
  const options: AnimatedSelectOption[] = items.map((item) => ({
    value: codeOf(item),
    label: codeOf(item),
    render: (
      <div className="q-opt-customer">
        <div className="min-w-0">
          <div className="q-opt-customer__name">{nameOf(item) || codeOf(item)}</div>
          <div className="q-opt-customer__sub">{codeOf(item)}</div>
        </div>
      </div>
    ),
  }));
  if (typed && !loading && !options.some((o) => o.value === typed)) {
    options.push({ value: typed, label: `Use "${typed}"` });
  }

  return (
    <QFieldShell
      label={
        <>
          <span>Item Number</span>
          {help ? <FieldHelpHover text={help} label="Item Number" /> : null}
        </>
      }
    >
      <AnimatedSelect
        ariaLabel="Item Number"
        value={value || undefined}
        valueLabel={value}
        options={options}
        placeholder="Search item"
        searchable
        filterLocal={false}
        searchValue={term}
        onSearchChange={setTerm}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setTerm("");
        }}
        loading={loading}
        emptyText="No items found"
        onClear={value ? () => onPick("", null) : undefined}
        itemHeight={46}
        minPanelWidth={0}
        onChange={(code) => {
          const item = items.find((i) => codeOf(i) === code);
          onPick(code, item ? nameOf(item) : null);
        }}
      />
    </QFieldShell>
  );
};