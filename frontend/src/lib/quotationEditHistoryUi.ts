/** Maps edit-history field names to form `data-tutorial` anchors for scroll/highlight. */
export const Q_HISTORY_FIELD_TUTORIAL: Record<string, string> = {
  currency_code: "q-field-currency",
  priority: "q-field-priority",
  status: "q-field-status",
  payment_terms: "q-field-payment-terms",
  sales_person: "q-field-sales-owner",
  customer_po: "q-field-rfq",
};

export const Q_HISTORY_ORDER_FIELDS = new Set(Object.keys(Q_HISTORY_FIELD_TUTORIAL));

export function orderHistoryHighlightClass(active: boolean): string {
  return active
    ? "rounded-xl ring-2 ring-amber-400 ring-offset-2 bg-amber-50/50 transition-shadow duration-300"
    : "";
}
