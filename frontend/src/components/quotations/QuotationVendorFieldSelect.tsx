import React, { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { QFieldShell } from "./design/QField";
import { AnimatedSelect, type AnimatedSelectOption } from "./design/AnimatedSelect";
import {
  getVendorDisplayName,
  type VendorOption,
} from "../shared/SearchableVendorSelect";

type Props = {
  vendors: VendorOption[];
  value: number | null;
  onChange: (vendorId: number | null, vendor?: VendorOption | null) => void;
  required?: boolean;
  disabled?: boolean;
};

/** Vendor pick: same animated dropdown as Customer (AnimatedSelect), local search by name / company / email. */
export const QuotationVendorFieldSelect: React.FC<Props> = ({
  vendors,
  value,
  onChange,
  required,
  disabled,
}) => {
  const [term, setTerm] = useState("");

  const selected = useMemo(
    () => vendors.find((v) => Number(v.id) === Number(value)) ?? null,
    [vendors, value]
  );
  const displayLabel = selected ? getVendorDisplayName(selected) : "";

  const filtered = useMemo(() => {
    const q = term.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter((v) => {
      const name = getVendorDisplayName(v).toLowerCase();
      const company = (v.companyName || v.company || "").toLowerCase();
      const email = (v.emailAddress || v.email || "").toLowerCase();
      return name.includes(q) || company.includes(q) || email.includes(q);
    });
  }, [vendors, term]);

  const byId = useMemo(() => new Map(vendors.map((v) => [String(v.id), v])), [vendors]);

  const options = useMemo<AnimatedSelectOption[]>(
    () =>
      filtered.map((v) => {
        const sub = v.emailAddress || v.email || v.companyName || v.company || "";
        return {
          value: String(v.id),
          label: getVendorDisplayName(v),
          render: (
            <div className="q-opt-customer">
              <div className="min-w-0">
                <div className="q-opt-customer__name">{getVendorDisplayName(v)}</div>
                {sub ? <div className="q-opt-customer__sub">{sub}</div> : null}
              </div>
            </div>
          ),
        };
      }),
    [filtered]
  );

  const currentKey = value != null ? String(value) : undefined;

  const emptyText =
    vendors.length === 0
      ? "Loading vendors..."
      : term.trim()
        ? `No vendors found matching "${term.trim()}"`
        : "No vendors found";

  return (
    <QFieldShell id="q-vendor-field" label="Vendor" required={required} className="q-f--lg">
      <AnimatedSelect
        ariaLabel="Vendor"
        value={currentKey}
        valueLabel={displayLabel}
        options={options}
        placeholder="Search vendor"
        disabled={disabled}
        searchable
        filterLocal={false}
        searchValue={term}
        onSearchChange={setTerm}
        onOpenChange={(o) => {
          if (!o) setTerm("");
        }}
        prefix={currentKey ? undefined : <Search size={15} strokeWidth={1.75} aria-hidden />}
        emptyText={emptyText}
        itemHeight={46}
        minPanelWidth={0}
        onChange={(v) => {
          const vendor = byId.get(v);
          if (vendor) onChange(Number(vendor.id) || null, vendor);
        }}
      />
    </QFieldShell>
  );
};