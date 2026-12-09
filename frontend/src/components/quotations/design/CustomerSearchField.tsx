import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { api } from "../../../lib/api";
import { quotationService } from "../../../api/quotationService";
import type { QuotationCustomerLite } from "../../../types/quotation.types";
import { QFieldShell } from "./QField";
import { AnimatedSelect, type AnimatedSelectOption } from "./AnimatedSelect";

type Props = {
  customerName: string;
  selectedId?: number;
  disabled?: boolean;
  hasError?: boolean;
  onSelect: (customer: QuotationCustomerLite) => void;
};

async function loadCustomers(term: string): Promise<QuotationCustomerLite[]> {
  if (term) return quotationService.searchCustomers(term);
  const res = await api.get("/api/customers/search?q=&recent=1");
  return Array.isArray(res.data) ? res.data : [];
}

/** Customer picker: animated dropdown with remote search. */
export const CustomerSearchField: React.FC<Props> = ({
  customerName,
  selectedId,
  disabled = false,
  hasError = false,
  onSelect,
}) => {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [list, setList] = useState<QuotationCustomerLite[]>([]);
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
        loadCustomers(term.trim())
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

  const currentKey = selectedId != null ? String(selectedId) : customerName || undefined;

  const byId = useMemo(() => new Map(list.map((c) => [String(c.id), c])), [list]);

  const options = useMemo<AnimatedSelectOption[]>(
    () =>
      list.map((c) => ({
        value: String(c.id),
        label: c.customerName,
        render: (
          <div className="q-opt-customer">
            <div className="min-w-0">
              <div className="q-opt-customer__name">{c.customerName}</div>
              {c.company || c.emailAddress ? (
                <div className="q-opt-customer__sub">{c.company || c.emailAddress}</div>
              ) : null}
            </div>
          </div>
        ),
      })),
    [list],
  );

  const emptyText = loading
    ? "Loading customers..."
    : failed
      ? "Could not load customers"
      : term.trim()
        ? `No customers found matching "${term.trim()}"`
        : "No customers yet";

  return (
    <QFieldShell
      id="q-details-customer"
      label="Customer"
      className="q-f--lg"
      error={hasError ? "Missing field" : undefined}
    >
      <AnimatedSelect
        ariaLabel="Customer"
        value={currentKey}
        valueLabel={customerName}
        options={options}
        placeholder="Search customer"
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
        itemHeight={56}
        minPanelWidth={300}
        onChange={(v) => {
          const c = byId.get(v);
          if (c) onSelect(c);
        }}
      />
    </QFieldShell>
  );
};
