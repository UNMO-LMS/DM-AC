import React from "react";
import type { Vendor } from "../../types/vendor.types";
import { vendorNdaBadgeLabel, vendorNdaGrandfathered } from "../../lib/vendorNdaUtils";

const STATUS_STYLE: Record<string, string> = {
  Draft: "bg-gray-100 text-gray-700 border-gray-200",
  Sent: "bg-sky-50 text-sky-800 border-sky-200",
  Submitted: "bg-amber-50 text-amber-900 border-amber-200",
  Approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  Rejected: "bg-rose-50 text-rose-800 border-rose-200",
  Expired: "bg-orange-50 text-orange-900 border-orange-200",
  "Existing vendor": "bg-slate-100 text-slate-600 border-slate-200",
};

type Props = {
  vendor: Vendor;
  className?: string;
};

/** Shown only when vendor NDA feature is enabled; grandfathered vendors get a subtle label. */
export const VendorNdaBadge: React.FC<Props> = ({ vendor, className = "" }) => {
  const label = vendorNdaBadgeLabel(vendor);
  if (!label) return null;
  if (vendorNdaGrandfathered(vendor) && label === "Existing vendor") {
    return (
      <span
        className={`inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded border ${STATUS_STYLE[label]} ${className}`}
        title="Grandfathered — Supplier Assessment Form not required"
      >
        {label}
      </span>
    );
  }
  if (vendorNdaGrandfathered(vendor)) return null;
  const style = STATUS_STYLE[label] || STATUS_STYLE.Draft;
  return (
    <span className={`inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded border ${style} ${className}`}>
      SAF · {label}
    </span>
  );
};