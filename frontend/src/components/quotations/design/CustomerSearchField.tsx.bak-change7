import React, { useEffect, useMemo, useRef, useState } from "react";
import { Select } from "antd";
import { Search } from "lucide-react";
import { api } from "../../../lib/api";
import { quotationService } from "../../../api/quotationService";
import type { QuotationCustomerLite } from "../../../types/quotation.types";
import { QFieldShell } from "./QField";
import { AnimatedChevron } from "./AnimatedChevron";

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

/** Customer picker: antd Select with remote search, same look as every other field. */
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

  const options = useMemo(() => {
    const rows = list.map((c) => ({
      value: String(c.id),
      label: c.customerName,
      customer: c,
    }));
    // keep the chosen customer visible even when it is not in the current result list
    if (currentKey && customerName && !rows.some((r) => r.value === currentKey)) {
      rows.unshift({ value: currentKey, label: customerName, customer: undefined as never });
    }
    return rows;
  }, [list, currentKey, customerName]);

  return (
    <QFieldShell
      id="q-details-customer"
      label="Customer"
      className="q-f--lg"
      error={hasError ? "Missing field" : undefined}
    >
      <Select<string>
        id="q-details-customer"
        size="large"
        className="w-full"
        showSearch={{
          filterOption: false,
          searchValue: term,
          onSearch: setTerm,
        }}
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setTerm("");
        }}
        value={currentKey}
        placeholder="Search customer"
        disabled={disabled}
        status={hasError ? "error" : undefined}
        loading={loading}
        prefix={currentKey ? undefined : <Search size={15} strokeWidth={1.75} aria-hidden />}
        suffixIcon={<AnimatedChevron isOpen={open} />}
        popupMatchSelectWidth={false}
        listHeight={320}
        notFoundContent={
          loading
            ? "Loading customers..."
            : failed
              ? "Could not load customers"
              : term.trim()
                ? `No customers found matching "${term.trim()}"`
                : "No customers yet"
        }
        options={options}
        optionRender={(o) => {
          const c = (o.data as { customer?: QuotationCustomerLite }).customer;
          if (!c) return o.label;
          return (
            <div className="q-opt-customer">
              <span className="q-opt-customer__avatar">
                {(c.customerName || "?").charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <div>{c.customerName}</div>
                {c.company || c.emailAddress ? (
                  <div className="q-opt-customer__sub">{c.company || c.emailAddress}</div>
                ) : null}
              </div>
            </div>
          );
        }}
        onSelect={(_, o) => {
          const c = (o as { customer?: QuotationCustomerLite }).customer;
          if (c) onSelect(c);
        }}
      />
    </QFieldShell>
  );
};