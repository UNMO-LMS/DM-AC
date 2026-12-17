import { isVendorNdaRequiredEnabled } from "../config/vendorNdaFlags";
import { VENDOR_NDA_STATUS } from "../constants/vendorNdaStatus";

export type VendorNdaInsertFields = {
  ndaGrandfathered: boolean;
  ndaStatus: string | null;
};

/**
 * NDA fields for **manual** vendor creation only (vendorController addVendor + CSV importVendors).
 *
 * Sync/script/Xero/QuickBooks paths do not call this — they rely on DB default
 * `nda_grandfathered = 1` so synced vendors are always grandfathered.
 */
export function vendorNdaFieldsForManualVendorCreate(): VendorNdaInsertFields {
  if (isVendorNdaRequiredEnabled()) {
    return { ndaGrandfathered: false, ndaStatus: VENDOR_NDA_STATUS.DRAFT };
  }
  return { ndaGrandfathered: true, ndaStatus: null };
}