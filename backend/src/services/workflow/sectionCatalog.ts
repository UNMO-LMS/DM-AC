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
  | "sales_invoice"
  | "rfq";

/** Assign tags to the entire entity page (all sections). */
export const FULL_PAGE_SECTION_KEY = "_full_page";

export interface SectionFieldDef {
  key: string;
  label: string;
  type?: "text" | "textarea" | "date" | "select" | "number" | "table" | "toggle" | "file";
  /** Snapshot keys that count as this field. Defaults to the key itself. */
  aliases?: string[];
  /** Empty value = outstanding work for the owning tag. */
  tracked?: boolean;
}

export interface SectionDef {
  key: string;
  label: string;
  fields: string[];
  /** Fields that must be non-empty for section "complete" (fields_non_empty strategy) */
  requiredFields?: string[];
  /** Individually taggable fields, in on-screen order. */
  fieldDefs?: SectionFieldDef[];
  /** Where the section sits on the screen, for the setup page. */
  layout?: { tab: string; column: "left" | "right" | "full" };
  /**
   * How the task engine decides the work is finished.
   * "step": the record loader reports it (jobs made, goods received...); see RecordState.steps.
   */
  completion?: "fields" | "sent" | "manual" | "step";
  /** A short line for the setup page saying what finishes this work. */
  finishedWhen?: string;
}

function quotationSection(
  def: Omit<SectionDef, "fields"> & { fieldDefs: SectionFieldDef[]; extraFields?: string[] }
): SectionDef {
  const { extraFields = [], ...rest } = def;
  return {
    completion: "fields",
    requiredFields: [],
    ...rest,
    fields: [...new Set([...def.fieldDefs.flatMap((f) => f.aliases ?? [f.key]), ...extraFields])],
  };
}

export const ENTITY_SECTIONS: Record<WorkflowEntityType, SectionDef[]> = {
  customer: [
    quotationSection({
      key: "customer_information",
      label: "Details",
      layout: { tab: "Details", column: "left" },
      fieldDefs: [
        { key: "customer_name", label: "Customer Name", tracked: true },
        { key: "customer_tier", label: "Customer Tier", type: "select" },
        { key: "phone", label: "Phone Number", tracked: true },
        { key: "email", label: "Email Address", tracked: true },
        { key: "keyword", label: "Keyword" },
        { key: "currency_code", label: "Currency", type: "select" },
        { key: "credit_limit", label: "Credit Limit", type: "number" },
        { key: "payment_terms", label: "Payment Terms", tracked: true },
        { key: "shipping_method", label: "Shipping Method" },
        { key: "status", label: "Status", type: "select" },
        { key: "notes", label: "Notes", type: "textarea" },
      ],
    }),
    quotationSection({
      key: "customer_attachments",
      label: "File Attachments",
      layout: { tab: "Details", column: "left" },
      fieldDefs: [{ key: "attachments", label: "Files", type: "file" }],
    }),
    quotationSection({
      key: "customer_billing_address",
      label: "Billing Address",
      layout: { tab: "Details", column: "right" },
      fieldDefs: [{ key: "billing_address", label: "Billing Address", type: "textarea", aliases: ["billing_address", "addresses"], tracked: true }],
    }),
    quotationSection({
      key: "point_of_contact",
      label: "Point of Contact",
      layout: { tab: "Details", column: "right" },
      fieldDefs: [{ key: "contacts", label: "Contacts", type: "table", tracked: true }],
    }),
    quotationSection({
      key: "customer_shipping_address",
      label: "Shipping Address",
      layout: { tab: "Details", column: "right" },
      fieldDefs: [{ key: "shipping_address", label: "Shipping Address", type: "textarea" }],
    }),
  ],
  quotation: [
    quotationSection({
      key: "quotation_information",
      label: "Details",
      layout: { tab: "Details", column: "left" },
      requiredFields: ["customer_id", "quotation_number"],
      extraFields: ["customer_tier"],
      fieldDefs: [
        { key: "customer_name", label: "Customer", aliases: ["customer_id", "customer_name"], tracked: true },
        { key: "status", label: "Status", type: "select" },
        { key: "customer_phone", label: "Phone Number", tracked: true },
        { key: "sales_person", label: "Sales Owner" },
        { key: "customer_email", label: "Email Address", tracked: true },
        { key: "priority", label: "Priority", type: "select", tracked: true },
        { key: "currency_code", label: "Currency", type: "select", tracked: true },
        { key: "rfq_number", label: "RFQ", tracked: true },
        { key: "customer_contact", label: "Point of Contact", type: "select", tracked: true },
      ],
    }),
    quotationSection({
      key: "quotation_items",
      label: "Summary (line items)",
      layout: { tab: "Details", column: "left" },
      fieldDefs: [
        { key: "items", label: "Line items", type: "table", tracked: true },
        {
          key: "discount",
          label: "Discount",
          type: "number",
          aliases: ["discount_type", "discount_value"],
        },
        {
          key: "certification_charge",
          label: "Certification Charge",
          type: "number",
          aliases: ["certifications_charge", "certifications_charge_mode"],
        },
        {
          key: "shipping_cost",
          label: "Shipping Cost",
          type: "number",
          aliases: ["shipping_cost", "shipping_cost_mode"],
        },
        { key: "include_tax", label: "Tax", type: "toggle" },
      ],
    }),
    quotationSection({
      key: "quotation_billing",
      label: "Billing Info",
      layout: { tab: "Details", column: "right" },
      fieldDefs: [
        { key: "payment_terms", label: "Payment Terms", tracked: true },
        { key: "billing_address", label: "Billing Address", type: "textarea", tracked: true },
        { key: "shipping_method", label: "Shipping Method", type: "select", tracked: true },
      ],
    }),
    quotationSection({
      key: "timeline_commercial_terms",
      label: "Deliverables Timeline",
      layout: { tab: "Details", column: "right" },
      requiredFields: ["expiration_date"],
      fieldDefs: [
        { key: "quoted_date", label: "Issue Date", type: "date", tracked: true },
        { key: "expiration_date", label: "Expiry Date", type: "date", tracked: true },
        { key: "low_priority_date", label: "Low Priority Date", type: "date", tracked: true },
        { key: "moderate_priority_date", label: "Moderate Priority Date", type: "date", tracked: true },
        { key: "high_priority_date", label: "High Priority Date", type: "date", tracked: true },
      ],
    }),
    quotationSection({
      key: "quotation_attachments",
      label: "File Attachments",
      layout: { tab: "Details", column: "right" },
      fieldDefs: [{ key: "attachments", label: "Files", type: "file", tracked: true }],
    }),
    quotationSection({
      key: "quotation_notes",
      label: "Internal Note",
      layout: { tab: "Details", column: "right" },
      fieldDefs: [{ key: "notes", label: "Note", type: "textarea", tracked: true }],
    }),
    quotationSection({
      key: "quotation_bom_routing",
      label: "BOM & Routing",
      layout: { tab: "BOM & Routing", column: "full" },
      completion: "manual",
      fieldDefs: [],
    }),
    quotationSection({
      key: "quotation_send",
      label: "Email to customer",
      layout: { tab: "Email", column: "full" },
      completion: "sent",
      fieldDefs: [],
    }),
  ],
  vendor: [
    quotationSection({
      key: "vendor_information",
      label: "Details",
      layout: { tab: "Details", column: "left" },
      fieldDefs: [
        { key: "vendor_name", label: "Vendor Name", tracked: true },
        { key: "phone", label: "Phone Number", tracked: true },
        { key: "email", label: "Email Address", tracked: true },
        { key: "shipping_method", label: "Shipping Method" },
        { key: "payment_terms", label: "Payment Terms", tracked: true },
        { key: "speciality", label: "Speciality" },
        { key: "lead_time_days", label: "Lead Time (Days)", type: "number" },
        { key: "credit_limit", label: "Credit Limit", type: "number" },
        { key: "vendor_address", label: "Vendor Address", type: "textarea" },
        { key: "status", label: "Status", type: "select" },
        { key: "notes", label: "Notes", type: "textarea" },
      ],
    }),
    quotationSection({
      key: "vendor_nda",
      label: "NDA / Supplier Assessment",
      layout: { tab: "Details", column: "left" },
      completion: "step",
      finishedWhen: "The vendor's NDA (Supplier Assessment Form) is approved. Only when NDAs are required.",
      fieldDefs: [],
      extraFields: ["nda_status"],
    }),
    quotationSection({
      key: "vendor_attachments",
      label: "File Attachments",
      layout: { tab: "Details", column: "left" },
      fieldDefs: [{ key: "attachments", label: "Files", type: "file" }],
    }),
    quotationSection({
      key: "vendor_billing_address",
      label: "Billing Address",
      layout: { tab: "Details", column: "right" },
      fieldDefs: [{ key: "billing_address", label: "Billing Address", type: "textarea", aliases: ["billing_address", "addresses"], tracked: true }],
    }),
    quotationSection({
      key: "vendor_contacts",
      label: "Point of Contact",
      layout: { tab: "Details", column: "right" },
      fieldDefs: [{ key: "contacts", label: "Contacts", type: "table", tracked: true }],
    }),
    quotationSection({
      key: "vendor_shipping_address",
      label: "Shipping Address",
      layout: { tab: "Details", column: "right" },
      fieldDefs: [{ key: "shipping_address", label: "Shipping Address", type: "textarea" }],
    }),
  ],
  contract: [
    quotationSection({
      key: "contract_information",
      label: "Contract Details",
      layout: { tab: "Review", column: "full" },
      fieldDefs: [
        { key: "customerName", label: "Customer Name", tracked: true },
        { key: "orderNo", label: "Quotation / Order", aliases: ["orderNo", "quotationId", "has_customer_po", "customer_rfq"], tracked: true },
        { key: "partNo", label: "Part No", tracked: true },
        { key: "date", label: "Promise Delivery Date", type: "date", tracked: true },
        { key: "supplementaryInfo", label: "Supplementary Information", type: "textarea" },
      ],
    }),
    quotationSection({
      key: "contract_commercial",
      label: "Commercial Review",
      layout: { tab: "Review", column: "full" },
      completion: "step",
      finishedWhen: "Every checklist question is answered and the review is accepted.",
      fieldDefs: [],
      extraFields: ["commercial", "commercial_dynamic_responses"],
    }),
    quotationSection({
      key: "contract_production",
      label: "Production Review",
      layout: { tab: "Review", column: "full" },
      completion: "step",
      finishedWhen: "Every checklist question is answered and the review is accepted.",
      fieldDefs: [],
      extraFields: ["production", "production_dynamic_responses"],
    }),
    quotationSection({
      key: "contract_quality",
      label: "Quality Review",
      layout: { tab: "Review", column: "full" },
      completion: "step",
      finishedWhen: "Every checklist question is answered and the review is accepted.",
      fieldDefs: [],
      extraFields: ["quality", "quality_dynamic_responses"],
    }),
    quotationSection({
      key: "contract_supply_chain",
      label: "Supply Chain Review",
      layout: { tab: "Review", column: "full" },
      completion: "step",
      finishedWhen: "Every checklist question is answered and the review is accepted.",
      fieldDefs: [],
      extraFields: ["supplyChain", "supply_chain_dynamic_responses"],
    }),
    quotationSection({
      key: "contract_attachments",
      label: "Attachments",
      layout: { tab: "Review", column: "full" },
      fieldDefs: [{ key: "attachments", label: "Files", type: "file" }],
    }),
    quotationSection({
      key: "contract_final_approval",
      label: "Final Approval",
      layout: { tab: "Review", column: "full" },
      finishedWhen: "The approval date and approver are set.",
      fieldDefs: [
        { key: "finalApprovalDate", label: "Final Approval Date", type: "date", tracked: true },
        { key: "approvedBy", label: "Approved By", type: "select", tracked: true },
        { key: "status", label: "Status", type: "select" },
        { key: "cancellation", label: "Cancellation", type: "select" },
      ],
    }),
  ],
  sales_order: [
    quotationSection({
      key: "sales_order_information",
      label: "Details",
      layout: { tab: "Details", column: "left" },
      requiredFields: ["customer_id", "sales_order_number"],
      fieldDefs: [
        { key: "customer_name", label: "Customer", aliases: ["customer_id", "customer_name"], tracked: true },
        { key: "status", label: "Status", type: "select" },
        { key: "customer_phone", label: "Phone Number", tracked: true },
        { key: "sales_person", label: "Sales Owner" },
        { key: "customer_email", label: "Email Address", tracked: true },
        { key: "priority", label: "Priority", type: "select" },
        { key: "currency_code", label: "Currency", type: "select", tracked: true },
        { key: "customer_po", label: "Customer PO", tracked: true },
        { key: "customer_contact", label: "Point of Contact", type: "select", tracked: true },
      ],
    }),
    quotationSection({
      key: "sales_order_items",
      label: "Summary (line items)",
      layout: { tab: "Details", column: "left" },
      fieldDefs: [
        { key: "items", label: "Line items", type: "table", tracked: true },
        { key: "discount", label: "Discount", type: "number", aliases: ["discount_type", "discount_value"] },
        {
          key: "certification_charge",
          label: "Certification Charge",
          type: "number",
          aliases: ["certifications_charge", "certifications_charge_mode"],
        },
        { key: "shipping_cost", label: "Shipping Cost", type: "number", aliases: ["shipping_cost", "shipping_cost_mode"] },
        { key: "include_tax", label: "Tax", type: "toggle" },
      ],
    }),
    quotationSection({
      key: "sales_order_jobs",
      label: "Jobs",
      layout: { tab: "Details", column: "left" },
      completion: "step",
      finishedWhen: "Every line has a job, or is fully covered from finished-goods stock.",
      fieldDefs: [],
    }),
    quotationSection({
      key: "sales_order_billing",
      label: "Billing Info",
      layout: { tab: "Details", column: "right" },
      fieldDefs: [
        { key: "payment_terms", label: "Payment Terms", tracked: true },
        { key: "billing_address", label: "Billing Address", type: "textarea", tracked: true },
        { key: "shipping_method", label: "Shipping Method", type: "select" },
      ],
    }),
    quotationSection({
      key: "sales_order_attachments",
      label: "File Attachments",
      layout: { tab: "Details", column: "right" },
      fieldDefs: [{ key: "attachments", label: "Files", type: "file" }],
    }),
    quotationSection({
      key: "sales_order_notes",
      label: "Internal Note",
      layout: { tab: "Details", column: "right" },
      fieldDefs: [{ key: "notes", label: "Note", type: "textarea" }],
    }),
    quotationSection({
      key: "sales_order_despatch",
      label: "Despatch Notes",
      layout: { tab: "Despatch", column: "full" },
      completion: "step",
      finishedWhen: "The whole order has shipped.",
      fieldDefs: [],
    }),
    quotationSection({
      key: "sales_order_coc",
      label: "Certificates of Conformity",
      layout: { tab: "Despatch", column: "full" },
      completion: "step",
      finishedWhen: "Every despatch note has its CoC. Starts once the first despatch note exists.",
      fieldDefs: [],
    }),
  ],
  purchase_order: [
    quotationSection({
      key: "po_information",
      label: "Details",
      layout: { tab: "Details", column: "left" },
      fieldDefs: [
        { key: "vendor_name", label: "Vendor", aliases: ["vendor_id", "customer_id"], tracked: true },
        { key: "vendor_phone", label: "Phone Number", tracked: true },
        { key: "quote_ref", label: "Quote Ref" },
        { key: "currency_code", label: "Currency", type: "select", tracked: true },
        { key: "po_type", label: "PO Type", type: "select" },
        { key: "priority", label: "Priority", type: "select" },
        { key: "point_of_contact", label: "Point of Contact", type: "select" },
        { key: "vendor_specialty", label: "Speciality" },
      ],
    }),
    quotationSection({
      key: "po_status",
      label: "Status",
      layout: { tab: "Details", column: "left" },
      completion: "step",
      finishedWhen: "The PO is placed with the vendor: status moves past Draft / Pending to Ordered or later.",
      fieldDefs: [],
      extraFields: ["status"],
    }),
    quotationSection({
      key: "po_items",
      label: "Summary (line items)",
      layout: { tab: "Details", column: "left" },
      fieldDefs: [
        { key: "items", label: "Line items", type: "table", tracked: true },
        { key: "discount", label: "Discount", type: "number", aliases: ["discount_type", "discount_value"] },
        { key: "certification_charge", label: "Certification Charge", type: "number", aliases: ["certifications_charge"] },
        { key: "shipping_cost", label: "Shipping Cost", type: "number" },
        { key: "include_tax", label: "Tax", type: "toggle" },
      ],
    }),
    quotationSection({
      key: "po_required_docs",
      label: "Required Documentation",
      layout: { tab: "Details", column: "left" },
      fieldDefs: [{ key: "required_documentation", label: "Documents", type: "table" }],
    }),
    quotationSection({
      key: "po_billing",
      label: "Billing Info",
      layout: { tab: "Details", column: "right" },
      fieldDefs: [
        { key: "payment_terms", label: "Payment Terms", tracked: true },
        { key: "shipping_method", label: "Shipping Method", type: "select" },
        { key: "created_date", label: "Created Date", type: "date" },
        { key: "lead_time_days", label: "Lead Time", type: "number" },
        { key: "vendor_address", label: "Vendor Address", type: "textarea" },
        { key: "ship_to", label: "Ship To", type: "textarea", tracked: true },
        { key: "bill_to", label: "Bill To", type: "textarea" },
      ],
    }),
    quotationSection({
      key: "po_receiving",
      label: "Goods Receive (GRN)",
      layout: { tab: "Details", column: "right" },
      completion: "step",
      finishedWhen: "Every line is received. Starts once the PO is Ordered.",
      fieldDefs: [],
    }),
    quotationSection({
      key: "po_attachments",
      label: "File Attachments",
      layout: { tab: "Details", column: "right" },
      fieldDefs: [{ key: "attachments", label: "Files", type: "file" }],
    }),
    quotationSection({
      key: "po_notes",
      label: "Internal Note",
      layout: { tab: "Details", column: "right" },
      fieldDefs: [{ key: "notes", label: "Note", type: "textarea" }],
    }),
  ],
  rfq: [
    quotationSection({
      key: "rfq_details",
      label: "Details",
      layout: { tab: "Details", column: "left" },
      fieldDefs: [
        { key: "rfq_type", label: "RFQ Type", type: "select", tracked: true },
        { key: "due_date", label: "Due Date", type: "date", tracked: true },
        { key: "status", label: "Status", type: "select" },
      ],
    }),
    quotationSection({
      key: "rfq_items",
      label: "Summary (items)",
      layout: { tab: "Details", column: "left" },
      fieldDefs: [{ key: "items", label: "Items", type: "table", tracked: true }],
    }),
    quotationSection({
      key: "rfq_vendors",
      label: "Vendors",
      layout: { tab: "Details", column: "right" },
      fieldDefs: [{ key: "vendors", label: "Vendors", type: "table", tracked: true }],
    }),
    quotationSection({
      key: "rfq_attachments",
      label: "File Attachments",
      layout: { tab: "Details", column: "right" },
      fieldDefs: [{ key: "attachments", label: "Files", type: "file" }],
    }),
    quotationSection({
      key: "rfq_notes",
      label: "Internal Notes",
      layout: { tab: "Details", column: "right" },
      fieldDefs: [{ key: "internal_notes", label: "Note", type: "textarea" }],
    }),
    quotationSection({
      key: "rfq_email",
      label: "Email RFQ",
      layout: { tab: "Details", column: "right" },
      completion: "sent",
      finishedWhen: "The RFQ is emailed to the vendors (status Sent or later).",
      fieldDefs: [
        { key: "subject", label: "Subject" },
        { key: "message", label: "Message", type: "textarea" },
      ],
    }),
  ],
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
  rfq: "RFQ",
};

/**
 * full     = field-level tags, locks, task queue
 * sections = section tags with a warning on save (older flow)
 * planned  = nothing checks these rules yet
 */
export const ENTITY_TAG_SUPPORT: Record<WorkflowEntityType, "full" | "sections" | "planned"> = {
  quotation: "full",
  customer: "full",
  vendor: "full",
  contract: "full",
  sales_order: "full",
  purchase_order: "full",
  sales_invoice: "planned",
  rfq: "full",
};

export function usesTaskEngine(entityType: string): boolean {
  return ENTITY_TAG_SUPPORT[entityType as WorkflowEntityType] === "full";
}

export function sectionDef(entityType: WorkflowEntityType, sectionKey: string): SectionDef | undefined {
  return ENTITY_SECTIONS[entityType]?.find((s) => s.key === sectionKey);
}

export function targetLabel(entityType: WorkflowEntityType, sectionKey: string, fieldKey = ""): string {
  if (sectionKey === FULL_PAGE_SECTION_KEY) return "Whole page";
  const sec = sectionDef(entityType, sectionKey);
  const secLabel = sec?.label || sectionKey.replace(/_/g, " ");
  if (!fieldKey) return secLabel;
  const field = sec?.fieldDefs?.find((f) => f.key === fieldKey);
  return `${secLabel}: ${field?.label || fieldKey.replace(/_/g, " ")}`;
}
