import React, { useEffect, useMemo, useRef, useState } from "react";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import { vendorService } from "../../api/vendorService";
import type { Vendor } from "../../types/vendor.types";
import { QFieldShell } from "../quotations/design/QField";
import { AnimatedSelect, type AnimatedSelectOption } from "../quotations/design/AnimatedSelect";

type Props = {
  vendorName: string;
  selectedId?: number;
  disabled?: boolean;
  hasError?: boolean;
  onSelect: (vendor: Vendor) => void;
  onClear?: () => void;
};

async function loadVendors(term: string): Promise<Vendor[]> {
  if (term) return purchaseOrderService.searchVendors(term);
  // search endpoint khali query par 400 deta hai, is liye poori list
  const res = await vendorService.getAllVendors();
  return res?.vendors ?? [];
}

/** Vendor picker: Quotation ke Customer field jaisa animated dropdown. */
export const VendorSearchField: React.FC<Props> = ({
  vendorName,
  selectedId,
  disabled = false,
  hasError = false,
  onSelect,
  onClear,
}) => {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [list, setList] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    if (!open) return;
    const run = ++seq.current;
    setLoading(true);
    setFailed(false);
    const timer = window.setTimeout(
      () => {
        loadVendors(term.trim())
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

  const currentKey = selectedId != null ? String(selectedId) : vendorName || undefined;

  const byId = useMemo(() => new Map(list.map((v) => [String(v.id), v])), [list]);

  const options = useMemo<AnimatedSelectOption[]>(
    () =>
      list.map((v) => ({
        value: String(v.id),
        label: v.vendorName,
        render: (
          <div className="q-opt-customer">
            <div className="min-w-0">
              <div className="q-opt-customer__name">{v.vendorName}</div>
              {v.speciality || v.emailAddress ? (
                <div className="q-opt-customer__sub">{v.speciality || v.emailAddress}</div>
              ) : null}
            </div>
          </div>
        ),
      })),
    [list],
  );

  const emptyText = loading
    ? "Loading vendors..."
    : failed
      ? "Could not load vendors"
      : term.trim()
        ? `No vendors found matching "${term.trim()}"`
        : "No vendors yet";

  return (
    <QFieldShell
      id="po-details-vendor"
      label="Vendor"
      className="q-f--lg q-f--cust"
      error={hasError ? "Missing field" : undefined}
    >
      <AnimatedSelect
        ariaLabel="Vendor"
        value={currentKey}
        valueLabel={vendorName}
        options={options}
        placeholder="Search vendor"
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
        emptyText={emptyText}
        onClear={disabled ? undefined : onClear}
        itemHeight={46}
        minPanelWidth={0}
        onChange={(value) => {
          const v = byId.get(value);
          if (v) onSelect(v);
        }}
      />
    </QFieldShell>
  );
};
