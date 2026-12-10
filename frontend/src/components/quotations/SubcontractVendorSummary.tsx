import React, { useMemo } from "react";
import {
  getVendorDisplayName,
  type VendorOption,
} from "../shared/SearchableVendorSelect";
import { QuotationVendorFieldSelect } from "./QuotationVendorFieldSelect";

type Props = {
  vendor: VendorOption | null | undefined;
  vendors?: VendorOption[];
  vendorId?: number | null;
  onVendorChange?: (vendorId: number | null, vendor?: VendorOption | null) => void;
  /** Locked after line is on a sales order (read-only summary). */
  locked?: boolean;
};

function VendorDetailTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="q-field-box q-field-box--readonly q-field-box--filled relative min-h-0 h-auto">
      <span className="q-field-label">{label}</span>
      <span className="q-field-input block truncate" title={value !== "—" ? value : undefined}>
        {value}
      </span>
    </div>
  );
}

export const SubcontractVendorSummary: React.FC<Props> = ({
  vendor,
  vendors = [],
  vendorId = null,
  onVendorChange,
  locked = false,
}) => {
  const displayVendor = useMemo(() => {
    if (vendor) return vendor;
    if (vendorId == null) return null;
    return vendors.find((v) => Number(v.id) === Number(vendorId)) ?? null;
  }, [vendor, vendorId, vendors]);

  const showPicker = !locked && Boolean(onVendorChange);
  const showDetails = Boolean(displayVendor) && (locked || !showPicker);

  if (!showPicker && !displayVendor && !showDetails) return null;

  const name = displayVendor ? getVendorDisplayName(displayVendor) : "—";
  const company =
    displayVendor?.companyName ||
    displayVendor?.company ||
    displayVendor?.vendorName ||
    displayVendor?.name ||
    "—";
  const contact = displayVendor?.contactName || "—";
  const email = displayVendor?.emailAddress || displayVendor?.email || "—";
  const speciality = displayVendor?.speciality || "—";

  return (
    <section
      className="q-insp-section q-insp-section--border q-subcon-vendor-section"
      data-q-keep-item-selection
    >
      <h4 className="q-insp-section__title">Subcontractor</h4>

      {showPicker ? (
        <div className="mb-[9px]">
          <QuotationVendorFieldSelect
            vendors={vendors}
            value={vendorId}
            onChange={(id, v) => onVendorChange?.(id, v)}
            required
          />
        </div>
      ) : null}

      {displayVendor && (locked || showPicker) ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px]">
          <VendorDetailTile label="Vendor name" value={name} />
          <VendorDetailTile label="Company" value={String(company)} />
          <VendorDetailTile label="Contact" value={contact} />
          <VendorDetailTile label="Email" value={email} />
          {speciality !== "—" ? (
            <div className="sm:col-span-2">
              <VendorDetailTile label="Speciality" value={speciality} />
            </div>
          ) : null}
        </div>
      ) : showPicker ? (
        <p className="q-field-input q-field-input--muted m-0">Select a vendor to see contact details.</p>
      ) : null}
    </section>
  );
};