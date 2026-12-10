/** Canonical Strategic Innovations company details for PDFs and email footers. */
export const COMPANY_NAME = "Strategic Innovations";
export const COMPANY_WEBSITE = "www.strategic-innovations.co.uk";
export const COMPANY_PHONE = "+44 1234 5567 890";
export const COMPANY_ADDRESS =
  "63 Myrekirk Road, Gourdie Industrial Estate, Dundee DD2 4WB";
export const COMPANY_EMAIL = "accounts@strategic-innovations.co.uk";
export const COMPANY_REGISTRATION_NUMBER = "SC862761";
export const COMPANY_VAT_NUMBER = "503 5990 90";

/** Google Maps query for COMPANY_ADDRESS (footer links). */
export const COMPANY_MAPS_URL =
  "https://maps.google.com/?q=63+Myrekirk+Road,+Gourdie+Industrial+Estate,+Dundee+DD2+4WB";

/** Bank details for SI invoice PDFs (override via env — not fetched from Xero). */
export const COMPANY_BANK_ACCOUNT_NUMBER =
  (process.env.COMPANY_BANK_ACCOUNT_NUMBER || "").trim() || "22414958";
export const COMPANY_BANK_SORT_CODE =
  (process.env.COMPANY_BANK_SORT_CODE || "").trim() || "04-00-06";
export const COMPANY_BANK_IBAN =
  (process.env.COMPANY_BANK_IBAN || "").trim() || "GB26MONZ04000622414958";
export const COMPANY_BANK_BIC =
  (process.env.COMPANY_BANK_BIC || "").trim() || "MONZGB2L";
export const COMPANY_BANK_NAME =
  (process.env.COMPANY_BANK_NAME || "").trim() || "Strategic Innovations Dundee Ltd";
