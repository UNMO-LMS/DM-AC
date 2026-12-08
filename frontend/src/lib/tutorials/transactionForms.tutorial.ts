import type { TutorialConfig } from "./entityForm.tutorial";

type FieldDef = { id: string; title: string; content: string };

function tutorial(screenId: string, fields: FieldDef[]): TutorialConfig {
  return {
    screenId,
    steps: fields.map((f) => ({
      target: `[data-tutorial="${f.id}"]`,
      title: f.title,
      content: f.content,
    })),
  };
}

// ─── Quotation ───────────────────────────────────────────────────────────────

export const quotationFormTutorial = tutorial("add-quotation", [
  {
    id: "qsec-info",
    title: "Quotation information",
    content:
      "Header section for the customer account, contact details, commercial settings, and quote workflow status. Most contact fields auto-fill when you pick a customer from the Customers module.",
  },
  {
    id: "q-field-customer",
    title: "Customer name",
    content:
      "Search existing customers via the Customers API. Selecting a match sets customer_id and pulls phone, email, billing address, payment terms, currency, tier, and points of contact. Locked on edit to preserve quote linkage.",
  },
  {
    id: "q-field-phone",
    title: "Phone number",
    content:
      "Comes from the selected customer's phoneNo record, or from the chosen Point of Contact. Stored on the quotation as customer_phone and copied to sales orders on conversion.",
  },
  {
    id: "q-field-email",
    title: "Email address",
    content:
      "Pulled from the customer profile or POC. Used for quote emails and PDF delivery. Stored as customer_email on the quotation.",
  },
  {
    id: "q-field-quotation-id",
    title: "Quotation ID",
    content:
      "Auto-generated on create (e.g. Q-00001) from the backend sequence. Shown as 'Draft' until the number is assigned. This is the unique reference across quotations, sales orders, and activity links.",
  },
  {
    id: "q-field-sales-owner",
    title: "Sales owner",
    content:
      "Automatically set to the logged-in user who creates this quotation. Read-only — cannot be changed. Stored as sales_person.",
  },
  {
    id: "q-field-status",
    title: "Quotation status",
    content:
      "Workflow stage: Draft → Sent → Approved, etc. Only Approved quotes can be converted to a Sales Order. Stored in quotations.status.",
  },
  {
    id: "q-field-billing-address",
    title: "Billing address",
    content:
      "Auto-filled from the customer's billingAddress when a customer is selected. Appears on the quotation PDF. Stored as billing_address.",
  },
  {
    id: "q-field-notes",
    title: "Notes",
    content:
      "Free-text instructions for production or the customer. Stored as notes on the quotation and shown on preview/PDF.",
  },
  {
    id: "q-field-payment-terms",
    title: "Payment terms",
    content:
      "Defaults from the customer record's paymentTerms (e.g. Net 30). Defines when payment is due. Stored as payment_terms.",
  },
  {
    id: "q-field-priority",
    title: "Priority",
    content:
      "Low / Medium / High — drives target dates in the Timeline section below. Stored as priority on the quotation.",
  },
  {
    id: "q-field-quotation-type",
    title: "Quotation type",
    content:
      "calculator = CNC pricing from BOM/routing; manual = hand-entered lines; subcon = subcontracted work with vendor docs. Controls how the Items canvas prices lines. Stored as quotation_type.",
  },
  {
    id: "q-field-currency",
    title: "Currency code",
    content:
      "Defaults from customer.currencyCode (GBP, USD, AED). All line totals and PDF amounts use this currency. Stored as currency_code.",
  },
  {
    id: "q-field-tier",
    title: "Customer tier",
    content:
      "Defaults from customer.customerTier (Gold/Silver/Bronze). Used for reporting and can influence pricing rules. Stored as customer_tier.",
  },
  {
    id: "q-field-poc",
    title: "Point of contact",
    content:
      "List comes from the customer's pointsOfContact JSON array. Selecting a contact updates phone and email fields from that POC entry.",
  },
  {
    id: "qsec-timeline",
    title: "Timeline & commercial terms",
    content:
      "Validity dates, lead time, shipping, and priority-based target dates. Issue/expiry dates control when the quote is valid.",
  },
  {
    id: "q-field-issue-date",
    title: "Issue date",
    content:
      "Date the quotation is issued to the customer. Defaults to today on new quotes. Stored as quoted_date.",
  },
  {
    id: "q-field-expiry-date",
    title: "Expiry date",
    content:
      "Last date the quoted prices are valid. Required for customer acceptance tracking. Stored as expiration_date.",
  },
  {
    id: "q-field-rfq",
    title: "RFQ reference",
    content:
      "Customer's request-for-quote number if they sent one. Stored as customer_po on the quotation (RFQ field).",
  },
  {
    id: "q-field-lead-time",
    title: "Lead time",
    content:
      "Expected production/delivery window (e.g. '4–6 weeks after PO'). Shown on the quote PDF. Stored as lead_time.",
  },
  {
    id: "q-field-shipping-method",
    title: "Shipping method",
    content:
      "How goods will be delivered (FedEx, UPS, customer collect, etc.). Can default from customer.shippingMethod. Stored as shipping_method.",
  },
  {
    id: "q-field-low-priority-date",
    title: "Low priority date",
    content:
      "Target completion date when priority is Low. Used for internal scheduling hints. Stored as low_priority_date.",
  },
  {
    id: "q-field-moderate-priority-date",
    title: "Moderate priority date",
    content:
      "Target date for Medium priority jobs. Stored as moderate_priority_date.",
  },
  {
    id: "q-field-high-priority-date",
    title: "High priority date",
    content:
      "Target date for High priority / urgent quotes. Stored as high_priority_date.",
  },
  {
    id: "qsec-items",
    title: "Quotation line items",
    content:
      "Add lines from the Items catalog (search pulls /api/items). Calculator type uses BOM + routing costs; manual lines use entered price; subcon lines link to vendors. Totals feed subtotal, tax, and grand total on save.",
  },
  {
    id: "q-field-search-item",
    title: "Search item",
    content:
      "Searches sellable catalog items via quotationService.searchItems → GET /api/items. Picking a row fills subtitle and default unit price from the item record (default_unit_price / perUnitPrice).",
  },
  {
    id: "q-field-item-subtitle",
    title: "Item subtitle",
    content:
      "Line specification or variant text. Pre-filled from item.itemSubtitle on select; editable per line. Saved as item_subtitle on quotation_items.",
  },
  {
    id: "q-field-item-quantity",
    title: "Quantity",
    content:
      "Units for this line. Multiplied by unit price to compute line total. Saved as quantity on quotation_items.",
  },
  {
    id: "q-field-item-subcontract",
    title: "Subcontract",
    content:
      "When On, this line is outsourced to a vendor. Enables cost entry and vendor matching by item tags. Saved as is_subcontract on the line; subcon quotation type forces all lines subcontracted.",
  },
  {
    id: "q-field-item-cost",
    title: "Subcontract cost",
    content:
      "Buy price from the vendor for subcontracted lines. Used instead of catalog sell price when subcontract is On. Saved as price on quotation_items.",
  },
  {
    id: "q-field-line-price",
    title: "Line unit price",
    content:
      "Sell price per unit for this line (editable in the row). From catalog default or manual entry. quantity × price = line total saved on quotation_items.",
  },
  {
    id: "q-field-markup",
    title: "Mark up (%)",
    content:
      "Percentage added on top of item subtotal + additional costs before tax. Saved as markup_pct on quotations. Hidden on sales orders.",
  },
  {
    id: "q-field-additional-costs",
    title: "Additional costs",
    content:
      "One-off fees (freight, tooling, etc.) added before markup. Saved as additional_costs JSON array on the quotation.",
  },
  {
    id: "q-field-include-tax",
    title: "Include tax",
    content:
      "Toggles 20% VAT on the quoted total. Saved as include_tax on quotations and sales orders.",
  },
  {
    id: "qsec-item-notes",
    title: "Item notes",
    content:
      "Per-line notes for the selected quotation item. Shown on the PDF when present. Select a row in the items canvas to edit.",
  },
  {
    id: "qsec-docs",
    title: "Documents & files",
    content:
      "Upload drawings, specs, or contracts. Files are stored in /uploads and saved as a JSON attachments array on the quotation.",
  },
  {
    id: "q-save",
    title: "Save quotation",
    content:
      "Validates customer + quotation ID, then POST/PUT to /api/quotations. On approval, use 'Convert to Sales Order' to create a linked sales order with the same lines.",
  },
]);

// ─── Sales Order ─────────────────────────────────────────────────────────────

export const salesOrderFormTutorial = tutorial("add-sales-order", [
  {
    id: "sosec-info",
    title: "Sales order information",
    content:
      "Customer, contact, order workflow status, payment/shipping tracking, and commercial terms. Data often originates from a converted quotation or a selected customer record.",
  },
  {
    id: "so-field-customer",
    title: "Customer name",
    content:
      "Required. Search Customers via salesOrderService.searchCustomers. Sets customer_id on save. On edit the customer is locked — linkage to jobs, POs, and QuickBooks depends on this ID. Can also come from quotation conversion.",
  },
  {
    id: "so-field-poc",
    title: "Point of contact",
    content:
      "Populated from the customer's pointsOfContact JSON when a customer is selected. Picking a POC updates phone and email from that contact entry.",
  },
  {
    id: "so-field-phone",
    title: "Phone number",
    content:
      "From customer.phoneNo or selected POC. Required field. Saved as customer_phone on the sales_orders table.",
  },
  {
    id: "so-field-email",
    title: "Email address",
    content:
      "From customer.emailAddress or POC. Used for order emails and PDF. Saved as customer_email.",
  },
  {
    id: "so-field-number",
    title: "Sales order number",
    content:
      "Auto-generated on create via salesOrderService.getNextNumber(). Unique identifier shown in the activity bar, jobs, and purchase order links. Saved as sales_order_number.",
  },
  {
    id: "so-field-sales-owner",
    title: "Sales owner",
    content:
      "Automatically set to the logged-in user who creates this sales order. Read-only — cannot be changed. Stored as sales_person.",
  },
  {
    id: "so-field-status",
    title: "Order status",
    content:
      "Production/fulfilment stage (Draft, Pending, In Progress, Completed, etc.). Drives job creation and scheduling. In Progress is locked until every line has a delivery due date in Deliverable Timeline. Changing to In Progress saves automatically and runs stock/job checks. Saved as status. Synced to QuickBooks when integrated.",
  },
  {
    id: "so-field-payment-status",
    title: "Payment status",
    content:
      "Tracks whether the customer has paid (Unpaid, Partial, Paid). System-derived: updated from dispatch notes, invoices, and Xero sync. Saved as payment_status.",
  },
  {
    id: "so-field-shipped-status",
    title: "Shipped status",
    content:
      "Delivery tracking: Not Shipped, Partial, Shipped. Partial and Shipped stay unavailable until finished goods are ready (complete a job or finish units through the final operation and reserve stock). Shipped stays unavailable until every job on this sales order is completed. Updated as fulfilment progresses. Saved as shipped_status.",
  },
  {
    id: "so-field-billing-address",
    title: "Billing address",
    content:
      "From customer.billingAddress on select. Shown on SO PDF and invoices. Saved as customer_address.",
  },
  {
    id: "so-field-notes",
    title: "Notes",
    content:
      "Internal or customer-facing notes for production/shipping. Saved as customer_notes.",
  },
  {
    id: "so-field-payment-terms",
    title: "Payment terms",
    content:
      "Defaults from customer.paymentTerms (Net 7/15/30/60/90). Defines invoice due dates. Saved as payment_terms.",
  },
  {
    id: "so-field-priority",
    title: "Priority",
    content:
      "Low / Medium / High — influences scheduling urgency for linked jobs. Saved as priority.",
  },
  {
    id: "so-field-currency",
    title: "Currency",
    content:
      "From customer.currencyCode on select (GBP, USD, EUR, AED, CAD). Line totals and PDF use this. Saved as currency_code.",
  },
  {
    id: "so-field-tier",
    title: "Customer tier",
    content:
      "From customer.customerTier (Bronze/Silver/Gold/Platinum). Used for reporting. Saved as customer_tier.",
  },
  {
    id: "so-field-customer-po",
    title: "Customer PO",
    content:
      "The customer's purchase order reference number for this order. Saved as customer_po — important for invoicing and traceability.",
  },
  {
    id: "sosec-items",
    title: "Order line items",
    content:
      "Lines from the Items catalog or copied from a quotation. Each line creates a sales_order_items row. Click a row (edit mode) to open its deliverable timeline. Subcontracted lines link to vendors. Totals compute subtotal, tax, and grand total on save.",
  },
  {
    id: "so-field-search-item",
    title: "Search item",
    content:
      "Searches catalog via quotationService.searchItems (shared with quotations). Selecting fills subtitle and price from the item record. Creates a sales_order_items row on save.",
  },
  {
    id: "so-field-item-subtitle",
    title: "Item subtitle",
    content:
      "Line specification from item.itemSubtitle or manual entry. Saved as item_subtitle on sales_order_items.",
  },
  {
    id: "so-field-item-quantity",
    title: "Quantity",
    content:
      "Order quantity for this line. Drives job creation quantities and timeline scheduling. Saved as quantity on sales_order_items.",
  },
  {
    id: "so-field-item-subcontract",
    title: "Subcontract",
    content:
      "Marks the line as outsourced. Links to vendor and may auto-create purchase orders. Saved as is_subcontract on sales_order_items.",
  },
  {
    id: "so-field-item-cost",
    title: "Subcontract cost",
    content:
      "Vendor buy price when subcontract is On. Saved as price on the line item.",
  },
  {
    id: "so-field-line-price",
    title: "Line unit price",
    content:
      "Sell price per unit (editable in row). From quotation conversion, catalog default, or manual entry. Saved as price on sales_order_items.",
  },
  {
    id: "so-field-include-tax",
    title: "Include tax",
    content:
      "Toggles 20% VAT on order total. Saved as include_tax on sales_orders.",
  },
  {
    id: "sosec-timeline",
    title: "Item deliverable timeline",
    content:
      "Edit mode only. Per-line production and delivery dates from the scheduling module. Dates are saved automatically with the sales order. Production due and delivery due are required before you can create jobs for that line. Select a line item in Sales Order Items to view its timeline.",
  },
  {
    id: "sosec-contract-review",
    title: "Contract review",
    content:
      "Optional per line item. Once started, approval controls job creation for that line. Rejected or pending review blocks dispatch and invoicing for that line until resolved.",
  },
  {
    id: "so-field-add-item-mode",
    title: "Add item pricing mode",
    content:
      "Calculator: select catalog items — unit cost is calculated from BOM + Routing (read-only on the line). Manual: search catalog or enter a new name; attach documents and set cost when required. Sub-Contract: enter buy cost and select a vendor for purchase order creation.",
  },
  {
    id: "sosec-docs",
    title: "Documents and files",
    content:
      "Customer PO copies, contracts, drawings, and line attachments. Uploaded to /uploads and stored as JSON on the sales order or line. Select a row in Sales Order Items to manage files for that line; with no row selected, files apply to the whole order.",
  },
  {
    id: "sosec-jobs",
    title: "Associated jobs",
    content:
      "Production jobs auto-created from SO line items (sales_order_item_jobs). Shows job status and links to the machinist portal and scheduling. Loaded from the order's linked_jobs.",
  },
  {
    id: "so-save",
    title: "Save sales order",
    content:
      "Validates customer + SO number, saves to /api/sales-orders with all line items. Activity bar above shows linked quotation, jobs, and purchase orders.",
  },
]);

// ─── Purchase Order ──────────────────────────────────────────────────────────

export const purchaseOrderFormTutorial = tutorial("add-purchase-order", [
  {
    id: "posec-vendor",
    title: "Vendor information",
    content:
      "Supplier details for this PO. Selecting a vendor from the Vendors module fills contact, address, payment terms, and POC list.",
  },
  {
    id: "po-field-vendor",
    title: "Vendor name",
    content:
      "Search vendors via purchaseOrderService.searchVendors. Required. Sets vendor_id on save. Locked on edit. Can also be pre-filled when creating a PO from a job shortage flow.",
  },
  {
    id: "po-field-email",
    title: "Email",
    content:
      "From vendor.emailAddress or selected POC. Used for PO emails. Saved on the PO header.",
  },
  {
    id: "po-field-phone",
    title: "Phone",
    content:
      "From vendor.phoneNo or POC. Saved with the PO for vendor communication.",
  },
  {
    id: "po-field-vendor-address",
    title: "Vendor address",
    content:
      "From vendor.address on select. Stored as vendor_address on the purchase order.",
  },
  {
    id: "po-field-vendor-specialty",
    title: "Vendor specialty",
    content:
      "From vendor.speciality — what this supplier is known for (e.g. laser cutting, coatings). Stored as vendor_specialty.",
  },
  {
    id: "po-field-poc",
    title: "Point of contact",
    content:
      "From vendor.pointsOfContact JSON or vendor.pointOfContact. Selecting updates phone/email. Saved as point_of_contact.",
  },
  {
    id: "po-field-po-number",
    title: "PO number",
    content:
      "Auto-generated on create via purchaseOrderService.getNextNumber(). Unique reference for GRNs and vendor communication. Saved as po_number.",
  },
  {
    id: "po-field-quote-ref",
    title: "Quote reference",
    content:
      "Vendor's quote number for this order. Stored as quote_ref for audit trail.",
  },
  {
    id: "po-field-currency",
    title: "Currency",
    content:
      "From vendor defaults or manual entry (GBP, etc.). Saved as currency_code on the PO.",
  },
  {
    id: "po-field-priority",
    title: "Priority",
    content:
      "Low / Medium / High / Urgent — affects procurement urgency. Saved as priority.",
  },
  {
    id: "posec-header",
    title: "PO details",
    content:
      "Order header: status, type, dates, shipping, payment terms, and addresses sent to the vendor.",
  },
  {
    id: "po-field-status",
    title: "Status",
    content:
      "PO workflow: Draft → Sent → Acknowledged → Received, etc. Controls whether GRN can be created. Saved as status.",
  },
  {
    id: "po-field-po-type",
    title: "PO type",
    content:
      "Standard, Subcontract, or other types from PO_TYPES. Affects how the PO links to jobs and inventory. Saved as po_type.",
  },
  {
    id: "po-field-created-date",
    title: "Created date",
    content:
      "Date the PO was raised. Defaults to today on create. Saved as created_date.",
  },
  {
    id: "po-field-lead-time",
    title: "Lead time (days)",
    content:
      "Expected days until goods arrive. From vendor.lead_time_days or manual. Saved as lead_time_days.",
  },
  {
    id: "po-field-shipping-method",
    title: "Shipping method",
    content:
      "How the vendor will ship (courier, pallet, etc.). From vendor.shippingMethod or manual. Saved as shipping_method.",
  },
  {
    id: "po-field-payment-terms",
    title: "Payment terms",
    content:
      "From vendor.paymentTerms on select. Saved as payment_terms.",
  },
  {
    id: "po-field-ship-to",
    title: "Ship to",
    content:
      "Delivery address for goods. Defaults from vendor.shippingAddress. Saved as ship_to.",
  },
  {
    id: "po-field-bill-to",
    title: "Bill to",
    content:
      "Your company's billing address for the vendor invoice. Defaults from vendor.billingAddress. Saved as bill_to.",
  },
  {
    id: "po-field-notes-to-vendor",
    title: "Notes to vendor",
    content:
      "Instructions printed on the PO PDF/email to the supplier. Saved as notes_to_vendor.",
  },
  {
    id: "posec-items",
    title: "PO line items",
    content:
      "Use Add Item to pick from the catalog. Each line saves to purchase_order_items with quantity, unit price, expected receive date, and notes. Subtotal and total computed on save.",
  },
  {
    id: "po-field-order-qty",
    title: "Order quantity",
    content:
      "Units to purchase from the vendor. Saved as order_quantity on purchase_order_items; also sets pieces for receiving.",
  },
  {
    id: "po-field-unit-price",
    title: "Unit price",
    content:
      "Cost per unit from vendor quote or item default_unit_price. Saved as unit_price; qty × price = line subtotal.",
  },
  {
    id: "po-field-expected-receive",
    title: "Expected receive date",
    content:
      "When goods are expected to arrive. Used for procurement planning. Saved as expected_receive_date on purchase_order_items.",
  },
  {
    id: "po-field-item-notes",
    title: "Item notes",
    content:
      "Line-specific instructions for the vendor (specs, packaging, etc.). Saved as item_notes on purchase_order_items.",
  },
  {
    id: "posec-docs",
    title: "Attachments",
    content:
      "Vendor quotes, specs, certificates. Stored as JSON attachments on the purchase order.",
  },
  {
    id: "po-save",
    title: "Save purchase order",
    content:
      "Creates/updates the PO. Activity bar shows linked sales order, job, and quotation. Create a GRN when goods arrive.",
  },
]);

// ─── Quality Control ─────────────────────────────────────────────────────────

export const qualityControlFormTutorial = tutorial("add-quality-inspection", [
  {
    id: "qcsec-item",
    title: "Item information",
    content:
      "What is being inspected — part number, batch/lot traceability, quantities, and sampling approach.",
  },
  {
    id: "qc-field-item",
    title: "Item number",
    content:
      "Search the Items catalog via purchaseOrderService.searchItems. Auto-fills item description. Saved as item_number. Links to items table when matched.",
  },
  {
    id: "qc-field-batch",
    title: "Batch number",
    content:
      "Production or receipt batch for traceability. Suggestions come from previous inspections. Saved as batch_number.",
  },
  {
    id: "qc-field-lot",
    title: "Lot number",
    content:
      "Inventory lot identifier (often from GRN/lot tracking). Suggestions from prior inspections. Saved as lot_number.",
  },
  {
    id: "qc-field-qty-inspected",
    title: "Quantity inspected",
    content:
      "How many units were checked. Should be ≥ passed + failed. Saved as quantity_inspected.",
  },
  {
    id: "qc-field-qty-passed",
    title: "Quantity passed",
    content:
      "Units that met quality requirements. Saved as quantity_passed.",
  },
  {
    id: "qc-field-qty-failed",
    title: "Quantity failed",
    content:
      "Units that failed inspection. May trigger NCR records. Saved as quantity_failed.",
  },
  {
    id: "qc-field-sample-size",
    title: "Sample size",
    content:
      "Number of units in the sample (when not inspecting 100%). Saved as sample_size.",
  },
  {
    id: "qc-field-sample-method",
    title: "Sample method",
    content:
      "100% Inspection, Random Sampling, or AQL Sampling. Defines how quantities were selected. Saved as sample_method.",
  },
  {
    id: "qc-field-item-description",
    title: "Item description",
    content:
      "Auto-filled from the item catalog on select, or entered manually for non-catalog parts. Saved as item_description.",
  },
  {
    id: "qcsec-inspection",
    title: "Inspection details",
    content:
      "Core inspection metadata — type, status, inspector, dates, overall result, and defect breakdown.",
  },
  {
    id: "qc-field-inspection-number",
    title: "Inspection number",
    content:
      "Auto-generated on create via qualityService.getNextNumber(). Unique QC reference. Saved as inspection_number.",
  },
  {
    id: "qc-field-inspection-type",
    title: "Inspection type",
    content:
      "Incoming (goods receipt), In-Process (production), Final, or Outgoing (shipment). Saved as inspection_type.",
  },
  {
    id: "qc-field-status",
    title: "Status",
    content:
      "Draft → Pending → In Progress → Passed/Failed/Rejected. Saved as status.",
  },
  {
    id: "qc-field-priority",
    title: "Priority",
    content:
      "Low / Medium / High / Critical — escalation level for failed inspections. Saved as priority.",
  },
  {
    id: "qc-field-inspector",
    title: "Inspector name",
    content:
      "Required. Person performing the inspection. Can be typed or selected. Saved as inspector_name.",
  },
  {
    id: "qc-field-inspection-date",
    title: "Inspection date",
    content:
      "When the inspection was performed. Defaults to today. Saved as inspection_date.",
  },
  {
    id: "qc-field-scheduled-date",
    title: "Scheduled date",
    content:
      "When the inspection is planned (for pending inspections). Saved as scheduled_date.",
  },
  {
    id: "qc-field-overall-result",
    title: "Overall result",
    content:
      "Pass, Fail, or Conditional — summary outcome for the batch. Saved as overall_result.",
  },
  {
    id: "qc-field-defect-count",
    title: "Total defect count",
    content:
      "Total defects found across all severity levels. Saved as defect_count.",
  },
  {
    id: "qc-field-critical-defects",
    title: "Critical defects",
    content:
      "Defects that make the part unusable or unsafe. Saved as critical_defects.",
  },
  {
    id: "qc-field-major-defects",
    title: "Major defects",
    content:
      "Significant defects that may require rework. Saved as major_defects.",
  },
  {
    id: "qc-field-minor-defects",
    title: "Minor defects",
    content:
      "Cosmetic or minor deviations within tolerance. Saved as minor_defects.",
  },
  {
    id: "qcsec-relations",
    title: "Related documents",
    content:
      "Link this inspection to a Purchase Order, Sales Order, or Job for full traceability in the supply chain.",
  },
  {
    id: "qc-field-source-type",
    title: "Source type",
    content:
      "Standalone = no link. PO/SO/Job connects to that record's ID fields below. Determines which related_*_id is saved.",
  },
  {
    id: "qc-field-related-po",
    title: "Related purchase order",
    content:
      "Search POs from purchaseOrderService.getAll(). Saved as related_purchase_order_id — typical for incoming inspection.",
  },
  {
    id: "qc-field-related-so",
    title: "Related sales order",
    content:
      "Search SOs from salesOrderService.getAll(). Saved as related_sales_order_id.",
  },
  {
    id: "qc-field-related-job",
    title: "Related job",
    content:
      "Search production jobs via jobService.getAll(). Saved as related_job_id — typical for in-process/final inspection.",
  },
  {
    id: "qcsec-checklist",
    title: "Inspection checklist",
    content:
      "Step-by-step verification items. Each row has description, pass/fail/N/A, and notes. Saved as checklist_items JSON.",
  },
  {
    id: "qcsec-tests",
    title: "Test results",
    content:
      "Quantitative measurements (dimensions, hardness, etc.) and qualitative test outcomes. Saved as tests JSON array.",
  },
  {
    id: "qcsec-ncrs",
    title: "Non-conformances (NCR)",
    content:
      "Formal defect records with severity, root cause, and disposition. Saved as non_conformances JSON. Links to corrective actions.",
  },
  {
    id: "qcsec-documents",
    title: "Documents & evidence",
    content:
      "Photos, COCs, mill test certificates. Uploaded to /uploads and saved as attachments JSON.",
  },
  {
    id: "qcsec-notes",
    title: "Notes & actions",
    content:
      "Internal documentation and follow-up after the inspection.",
  },
  {
    id: "qc-field-notes",
    title: "Internal note",
    content:
      "Private notes for the quality team. Saved as notes.",
  },
  {
    id: "qc-field-recommendations",
    title: "Recommendations",
    content:
      "Suggested follow-up actions. Saved as recommendations.",
  },
  {
    id: "qc-field-corrective-actions",
    title: "Corrective actions",
    content:
      "Actions taken or planned to resolve failures. Saved as corrective_actions.",
  },
  {
    id: "qc-save",
    title: "Save inspection",
    content:
      "Requires inspector name. POST/PUT to /api/quality-inspections with all checklist, test, and NCR data.",
  },
]);
