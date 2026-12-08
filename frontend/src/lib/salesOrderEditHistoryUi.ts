/** Maps edit-history field names to form `data-tutorial` anchors for scroll/highlight. */
export const SO_HISTORY_FIELD_TUTORIAL: Record<string, string> = {
  currency_code: "so-field-currency",
  priority: "so-field-priority",
  status: "so-field-status",
  payment_status: "so-field-payment-status",
  shipped_status: "so-field-shipped-status",
  payment_terms: "so-field-payment-terms",
  sales_person: "so-field-sales-owner",
  customer_po: "so-field-customer-po",
};

export const SO_HISTORY_ORDER_FIELDS = new Set(Object.keys(SO_HISTORY_FIELD_TUTORIAL));

export function orderHistoryHighlightClass(active: boolean): string {
  return active
    ? "rounded-xl ring-2 ring-amber-400 ring-offset-2 bg-amber-50/50 transition-shadow duration-300"
    : "";
}
