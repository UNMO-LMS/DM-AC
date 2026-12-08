/**
 * Catalog of entity sections + which payload fields belong to each.
 * Rules point at sectionKey; field maps drive violation detection + field completeness.
 */

export type WorkflowEntityType =
  | "customer"
  | "quotation"
  | "vendor"
  | "contract"
  | "sales_order"
  | "purchase_order"
  | "sales_invoice";

/** Assign tags to the entire entity page (all sections). */
export const FULL_PAGE_SECTION_KEY = "_full_page";

export interface SectionDef {
  key: string;
  label: string;
  fields: string[];
  /** Fields that must be non-empty for section "complete" (fields_non_empty strategy) */
  requiredFields?: string[];
}

export const ENTITY_SECTIONS: Record<WorkflowEntityType, SectionDef[]> = {
  customer: [
    {
      key: "customer_information",
      label: "Customer Information",
      fields: [
        "customerName",
        "phoneNo",
        "emailAddress",
        "shippingMethod",
        "billingAddress",
        "shippingAddress",
        "paymentTerms",
        "notes",
        "industry",
        "currencyCode",
        "customerTier",
      ],
      requiredFields: ["customerName", "emailAddress"],
    },
    {
      key: "billing_compliance_details",
      label: "Billing & Compliance",
      fields: ["paymentTerms", "billingAddress", "currencyCode", "customerTier"],
      requiredFields: ["paymentTerms", "billingAddress"],
    },
    {
      key: "point_of_contact",
      label: "Point of Contact",
      fields: ["contacts", "pointOfContacts"],
      requiredFields: [],
    },
  ],
  quotation: [
    {
      key: "quotation_information",
      label: "Quotation Information",
      fields: [
        "customer_id",
        "customer_name",
        "customer_phone",
        "customer_email",
        "customer_contact",
        "quotation_number",
        "sales_person",
        "status",
        "priority",
        "currency_code",
        "customer_tier",
        "payment_terms",
        "billing_address",
        "notes",
      ],
      requiredFields: ["customer_id", "quotation_number"],
    },
    {
      key: "timeline_commercial_terms",
      label: "Timeline & Commercial Terms",
      fields: [
        "quoted_date",
        "expiration_date",
        "rfq_number",
        "lead_time_days",
        "shipping_method",
        "low_priority_date",
        "moderate_priority_date",
        "high_priority_date",
      ],
      requiredFields: ["expiration_date"],
    },
    {
      key: "quotation_items",
      label: "Quotation Items",
      fields: ["items"],
      requiredFields: [],
    },
    {
      key: "quotation_send",
      label: "Send Quotation",
      fields: [],
      requiredFields: [],
    },
  ],
  vendor: [
    {
      key: "vendor_information",
      label: "Vendor Information",
      fields: [
        "vendorName",
        "vendorCode",
        "pointOfContact",
        "pointsOfContact",
        "phoneNo",
        "emailAddress",
        "shippingMethod",
        "address",
        "shippingAddress",
        "billingAddress",
        "paymentTerms",
        "speciality",
        "lead_time_days",
        "attachments",
      ],
      requiredFields: ["vendorName", "phoneNo", "emailAddress", "paymentTerms", "billingAddress"],
    },
  ],
  contract: [
    {
      key: "contract_information",
      label: "Contract Information",
      fields: ["customerName", "partNo", "orderNo", "date", "supplementaryInfo", "contractNo"],
      requiredFields: ["customerName", "date"],
    },
    {
      key: "contract_commercial",
      label: "Commercial Review",
      fields: ["commercial"],
      requiredFields: [],
    },
    {
      key: "contract_production",
      label: "Production Review",
      fields: ["production"],
      requiredFields: [],
    },
    {
      key: "contract_quality",
      label: "Quality Review",
      fields: ["quality"],
      requiredFields: [],
    },
    {
      key: "contract_supply_chain",
      label: "Supply Chain Review",
      fields: ["supplyChain"],
      requiredFields: [],
    },
    {
      key: "contract_attachments",
      label: "Attachments",
      fields: ["attachments"],
      requiredFields: [],
    },
    {
      key: "contract_final_approval",
      label: "Final Approval",
      fields: ["finalApprovalDate", "approvedBy", "cancellation"],
      requiredFields: ["finalApprovalDate", "approvedBy"],
    },
  ],
  sales_order: [
    {
      key: "sales_order_information",
      label: "Sales Order Information",
      fields: [
        "customer_id",
        "sales_order_number",
        "status",
        "payment_status",
        "currency_code",
        "notes",
      ],
      requiredFields: ["customer_id", "sales_order_number"],
    },
    {
      key: "sales_order_items",
      label: "Sales Order Items",
      fields: ["items"],
      requiredFields: ["items"],
    },
  ],
  purchase_order: [],
  sales_invoice: [
    {
      key: "invoice_information",
      label: "Invoice Information",
      fields: ["invoice_number", "status", "customer_id", "sales_order_id", "notes"],
      requiredFields: ["invoice_number"],
    },
    {
      key: "invoice_lines",
      label: "Invoice Lines",
      fields: ["items", "line_items"],
      requiredFields: [],
    },
  ],
};

export function fieldsForSection(entityType: WorkflowEntityType, sectionKey: string): string[] {
  const sec = ENTITY_SECTIONS[entityType]?.find((s) => s.key === sectionKey);
  return sec?.fields ?? [];
}

export function requiredFieldsForSection(entityType: WorkflowEntityType, sectionKey: string): string[] {
  const sec = ENTITY_SECTIONS[entityType]?.find((s) => s.key === sectionKey);
  return sec?.requiredFields ?? [];
}

export function sectionTouchedByChanges(
  entityType: WorkflowEntityType,
  sectionKey: string,
  changedFields: string[]
): boolean {
  if (sectionKey === FULL_PAGE_SECTION_KEY) {
    const allFields = (ENTITY_SECTIONS[entityType] || []).flatMap((s) => s.fields);
    if (!allFields.length) return changedFields.length > 0;
    const set = new Set(changedFields.map((f) => f.toLowerCase()));
    return allFields.some((f) => set.has(f.toLowerCase()));
  }
  const fields = fieldsForSection(entityType, sectionKey);
  if (!fields.length) return false;
  const set = new Set(changedFields.map((f) => f.toLowerCase()));
  return fields.some((f) => set.has(f.toLowerCase()));
}

export function fullPageSectionDef(entityType: WorkflowEntityType): SectionDef {
  const sections = ENTITY_SECTIONS[entityType] || [];
  const fields = [...new Set(sections.flatMap((s) => s.fields))];
  return {
    key: FULL_PAGE_SECTION_KEY,
    label: "Full Page (All Sections)",
    fields,
    requiredFields: [],
  };
}

export function sectionsForEntity(entityType: WorkflowEntityType): SectionDef[] {
  const base = ENTITY_SECTIONS[entityType] || [];
  if (!base.length) return base;
  return [fullPageSectionDef(entityType), ...base];
}

export const ENTITY_CATEGORY_LABELS: Record<WorkflowEntityType, string> = {
  customer: "Customer",
  quotation: "Quotation",
  vendor: "Vendor",
  contract: "Contract Review",
  sales_order: "Sale Order",
  purchase_order: "Purchase Order",
  sales_invoice: "Sales Invoice",
};
