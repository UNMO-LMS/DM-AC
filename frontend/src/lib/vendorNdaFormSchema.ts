/** Labels / helpers aligned with backend DEFAULT_VENDOR_NDA_FORM_SCHEMA (v2). */

export type VendorNdaAnswerField = {
  id: string;
  label: string;
  type: string;
};

export const VENDOR_NDA_ANSWER_FIELDS: VendorNdaAnswerField[] = [
  { id: "companyName", type: "text", label: "Company" },
  { id: "companyAddress", type: "textarea", label: "Address" },
  { id: "companyEmail", type: "email", label: "Email" },
  { id: "companyTelephone", type: "text", label: "Telephone" },
  { id: "companyWebsite", type: "text", label: "Website" },
  { id: "salesContactName", type: "text", label: "Sales contact — Name" },
  { id: "salesContactTelephone", type: "text", label: "Sales contact — Telephone" },
  { id: "salesContactEmail", type: "email", label: "Sales contact — Email" },
  { id: "accountsContactName", type: "text", label: "Accounts contact — Name" },
  { id: "accountsContactTelephone", type: "text", label: "Accounts contact — Telephone" },
  { id: "accountsContactEmail", type: "email", label: "Accounts contact — Email" },
  { id: "qualityContactName", type: "text", label: "Quality contact — Name" },
  { id: "qualityContactTelephone", type: "text", label: "Quality contact — Telephone" },
  { id: "qualityContactEmail", type: "email", label: "Quality contact — Email" },
  { id: "q1_1_isoRegistered", type: "yes_no", label: "1.1 ISO 9001 / AS9120 registered?" },
  { id: "q1_1_certificateNo", type: "text", label: "Certificate No" },
  { id: "q1_1_registrationBody", type: "text", label: "Registration Body" },
  { id: "q1_2_qualityPolicy", type: "yes_no", label: "1.2 Written Quality Policy?" },
  { id: "q1_3_traceability", type: "yes_no", label: "1.3 Traceability data maintained?" },
  { id: "q1_4_supplierAssessment", type: "yes_no", label: "1.4 Own supplier assessment system?" },
  { id: "q1_5_stockControl", type: "yes_no", label: "1.5 Stock control & rotation?" },
  { id: "q1_6_onsiteAudit", type: "yes_no", label: "1.6 Permit onsite quality audit?" },
  { id: "hs2_1_policy", type: "yes_no", label: "2.1 Written H&S Policy?" },
  { id: "hs2_2_riddor", type: "number", label: "2.2 RIDDOR incidents (3 years)" },
  { id: "hs2_3_staffCount", type: "number", label: "2.3 Staff employed" },
  { id: "insEmployersInsurer", type: "text", label: "Employers Liability — Insurer" },
  { id: "insEmployersRenewal", type: "date", label: "Employers Liability — Renewal" },
  { id: "insEmployersLimit", type: "text", label: "Employers Liability — Limit" },
  { id: "insPublicInsurer", type: "text", label: "Public Liability — Insurer" },
  { id: "insPublicRenewal", type: "date", label: "Public Liability — Renewal" },
  { id: "insPublicLimit", type: "text", label: "Public Liability — Limit" },
  { id: "insProductInsurer", type: "text", label: "Product Liability — Insurer" },
  { id: "insProductRenewal", type: "date", label: "Product Liability — Renewal" },
  { id: "insProductLimit", type: "text", label: "Product Liability — Limit" },
  { id: "declarationName", type: "text", label: "Declaration — Name" },
  { id: "declarationJobTitle", type: "text", label: "Declaration — Job Title" },
  { id: "declarationDate", type: "date_auto", label: "Declaration — Date" },
  { id: "legalCompanyName", type: "text", label: "Legal company name" },
  { id: "companyNumber", type: "text", label: "Company number" },
  { id: "registeredOffice", type: "textarea", label: "Registered office" },
  { id: "authorisedSignatoryName", type: "text", label: "Authorised signatory name" },
  { id: "signatoryJobTitle", type: "text", label: "Signatory job title" },
  { id: "signatoryEmail", type: "email", label: "Signatory email" },
  {
    id: "readAndAgree",
    type: "checkbox",
    label: "I have read and agree to the terms of this Non-Disclosure Agreement",
  },
  { id: "signature", type: "signature", label: "Signature" },
  { id: "dateSigned", type: "date_auto", label: "Date signed" },
];

export const VENDOR_NDA_ATTACHMENT_KEYS = [
  "attachments_company",
  "attachments_contacts",
  "attachments_quality",
  "attachments_health_safety",
  "attachments_insurance",
  "attachments_declaration",
] as const;

export function formatVendorNdaAnswerValue(
  field: { id: string; type: string; label: string },
  raw: unknown
): string {
  if (field.type === "checkbox") {
    return raw === true || raw === "true" ? "Yes" : "No";
  }
  if (field.type === "yes_no") {
    const s = String(raw || "").toUpperCase();
    return s === "YES" ? "YES" : s === "NO" ? "NO" : "—";
  }
  if (field.type === "signature") {
    if (raw === "present" || (typeof raw === "string" && raw.trim())) return "Provided";
    return "—";
  }
  if ((field.id === "dateSigned" || field.type === "date_auto" || field.type === "date") && raw) {
    const d = new Date(String(raw));
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    }
  }
  if (raw === null || raw === undefined || raw === "") return "—";
  return String(raw);
}
