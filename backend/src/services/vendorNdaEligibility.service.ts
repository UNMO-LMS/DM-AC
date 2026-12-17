import { AppDataSource } from "../config/data-source";
import { isVendorNdaRequiredEnabled } from "../config/vendorNdaFlags";
import { VENDOR_NDA_ERROR_CODE, VENDOR_NDA_STATUS } from "../constants/vendorNdaStatus";
import { Vendor } from "../entity/Vendor";

export class VendorNdaNotApprovedError extends Error {
  readonly code = VENDOR_NDA_ERROR_CODE;
  readonly httpStatus = 422;

  constructor(
    message = "This vendor has not completed an approved Supplier Assessment Form and cannot be used on a purchase order."
  ) {
    super(message);
    this.name = "VendorNdaNotApprovedError";
  }
}

export function isVendorEligibleForPurchase(vendor: Pick<Vendor, "ndaGrandfathered" | "ndaStatus">): boolean {
  if (vendor.ndaGrandfathered) return true;
  return String(vendor.ndaStatus || "").toLowerCase() === VENDOR_NDA_STATUS.APPROVED;
}

/**
 * When VENDOR_NDA_REQUIRED is OFF this is a no-op.
 * Otherwise eligible iff nda_grandfathered=1 OR nda_status=approved.
 */
export async function assertVendorEligibleForPurchase(vendorId?: number | null): Promise<void> {
  if (!isVendorNdaRequiredEnabled()) return;
  const id = vendorId != null ? Number(vendorId) : NaN;
  if (!Number.isFinite(id) || id <= 0) return;

  const vendor = await AppDataSource.getRepository(Vendor).findOne({
    where: { id },
    select: ["id", "vendorName", "ndaGrandfathered", "ndaStatus"],
  });
  if (!vendor) {
    throw new VendorNdaNotApprovedError("Vendor not found.");
  }
  if (!isVendorEligibleForPurchase(vendor)) {
    throw new VendorNdaNotApprovedError(
      `Vendor "${vendor.vendorName}" has not completed an approved Supplier Assessment Form and cannot be used on a purchase order.`
    );
  }
}