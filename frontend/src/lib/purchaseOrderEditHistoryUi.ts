/** Maps edit-history field names to form `data-tutorial` anchors for scroll/highlight. */
export const PO_HISTORY_FIELD_TUTORIAL: Record<string, string> = {
  currency_code: "po-field-currency",
  priority: "po-field-priority",
  status: "po-field-status",
  payment_terms: "po-field-payment-terms",
  po_type: "po-field-po-type",
  shipping_method: "po-field-shipping-method",
  notes_to_vendor: "po-field-notes-to-vendor",
  point_of_contact: "po-field-poc",
  lead_time_days: "po-field-lead-time",
};

export const PO_HISTORY_ORDER_FIELDS = new Set(Object.keys(PO_HISTORY_FIELD_TUTORIAL));

export function orderHistoryHighlightClass(active: boolean): string {
  return active
    ? "rounded-xl ring-2 ring-amber-400 ring-offset-2 bg-amber-50/50 transition-shadow duration-300"
    : "";
}
