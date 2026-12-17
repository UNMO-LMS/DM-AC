import type { Vendor } from "../types/vendor.types";

export const VENDOR_NDA_PO_BLOCK_MESSAGE =
  "This vendor has not completed the Supplier Assessment Form. Send a request from the vendor profile before creating a purchase order.";

export function vendorNdaGrandfathered(
  v: Pick<Vendor, "ndaGrandfathered"> & { nda_grandfathered?: boolean }
): boolean {
  return Boolean(v.ndaGrandfathered ?? v.nda_grandfathered);
}

export function vendorNdaStatus(v: Pick<Vendor, "ndaStatus"> & { nda_status?: string | null }): string {
  return String(v.ndaStatus ?? v.nda_status ?? "").toLowerCase();
}

export function isVendorPoEligible(v: Vendor | null | undefined): boolean {
  if (!v) return true;
  if (vendorNdaGrandfathered(v)) return true;
  return vendorNdaStatus(v) === "approved";
}

export function vendorNdaBadgeLabel(v: Vendor): string | null {
  if (vendorNdaGrandfathered(v)) return "Existing vendor";
  const s = vendorNdaStatus(v);
  const map: Record<string, string> = {
    draft: "Draft",
    nda_sent: "Sent",
    nda_submitted: "Submitted",
    approved: "Approved",
    rejected: "Rejected",
    expired: "Expired",
  };
  return map[s] || (s ? s : null);
}
