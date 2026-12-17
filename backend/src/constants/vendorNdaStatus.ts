export const VENDOR_NDA_STATUS = {
  DRAFT: "draft",
  NDA_SENT: "nda_sent",
  NDA_SUBMITTED: "nda_submitted",
  APPROVED: "approved",
  REJECTED: "rejected",
  EXPIRED: "expired",
} as const;

export type VendorNdaStatus = (typeof VENDOR_NDA_STATUS)[keyof typeof VENDOR_NDA_STATUS];

export const VENDOR_NDA_ERROR_CODE = "VENDOR_NDA_NOT_APPROVED";