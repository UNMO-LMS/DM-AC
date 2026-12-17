import { afterEach, describe, expect, it } from "@jest/globals";
import {
  isVendorNdaRequiredEnabled,
  vendorNdaLinkExpiryDays,
  vendorNdaReminderDays,
} from "../config/vendorNdaFlags";
import { VENDOR_NDA_STATUS } from "../constants/vendorNdaStatus";
import { vendorNdaFieldsForManualVendorCreate } from "../services/vendorNdaInsertDefaults.service";
import {
  isVendorEligibleForPurchase,
  VendorNdaNotApprovedError,
} from "../services/vendorNdaEligibility.service";

describe("vendor NDA flags and manual-create insert defaults", () => {
  const env = { ...process.env };

  afterEach(() => {
    process.env = { ...env };
  });

  it("flag defaults to OFF", () => {
    delete process.env.VENDOR_NDA_REQUIRED;
    expect(isVendorNdaRequiredEnabled()).toBe(false);
  });

  it("parses link expiry and reminder days", () => {
    process.env.VENDOR_NDA_LINK_EXPIRY_DAYS = "14";
    process.env.VENDOR_NDA_REMINDER_DAYS = "7";
    expect(vendorNdaLinkExpiryDays()).toBe(14);
    expect(vendorNdaReminderDays()).toBe(7);
  });

  it("flag OFF => manual UI/import creates grandfathered vendors", () => {
    delete process.env.VENDOR_NDA_REQUIRED;
    expect(vendorNdaFieldsForManualVendorCreate()).toEqual({
      ndaGrandfathered: true,
      ndaStatus: null,
    });
  });

  it("flag ON => manual UI/import only gets draft non-grandfathered", () => {
    process.env.VENDOR_NDA_REQUIRED = "true";
    expect(vendorNdaFieldsForManualVendorCreate()).toEqual({
      ndaGrandfathered: false,
      ndaStatus: VENDOR_NDA_STATUS.DRAFT,
    });
  });
});

describe("isVendorEligibleForPurchase", () => {
  it("grandfathered is always eligible", () => {
    expect(isVendorEligibleForPurchase({ ndaGrandfathered: true, ndaStatus: null })).toBe(true);
    expect(
      isVendorEligibleForPurchase({ ndaGrandfathered: true, ndaStatus: VENDOR_NDA_STATUS.DRAFT })
    ).toBe(true);
  });

  it("non-grandfathered requires approved status", () => {
    expect(
      isVendorEligibleForPurchase({
        ndaGrandfathered: false,
        ndaStatus: VENDOR_NDA_STATUS.APPROVED,
      })
    ).toBe(true);
    expect(
      isVendorEligibleForPurchase({
        ndaGrandfathered: false,
        ndaStatus: VENDOR_NDA_STATUS.DRAFT,
      })
    ).toBe(false);
  });
});

describe("VendorNdaNotApprovedError", () => {
  it("has stable code and 422 status", () => {
    const err = new VendorNdaNotApprovedError();
    expect(err.code).toBe("VENDOR_NDA_NOT_APPROVED");
    expect(err.httpStatus).toBe(422);
  });
});