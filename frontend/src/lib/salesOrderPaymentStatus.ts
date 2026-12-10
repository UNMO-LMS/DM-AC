/** Display label for sales_order.payment_status from API (snake_case). */
export function formatSalesOrderPaymentStatus(api: string | null | undefined): string {
  const n = String(api || "unpaid")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
  switch (n) {
    case "paid":
    case "fully_paid":
      return "Paid";
    case "partially_paid":
    case "partial":
      return "Partially Paid";
    case "partially_raised":
      return "Partially Raised";
    case "invoice_raised":
      return "Invoice Raised";
    case "unpaid":
    default:
      return "Unpaid";
  }
}

export function paymentStatusToApi(label: string): string {
  const n = label.trim().toLowerCase().replace(/\s+/g, "_");
  if (n === "partially paid") return "partially_paid";
  if (n === "partially raised") return "partially_raised";
  if (n === "invoice raised") return "invoice_raised";
  return n.replace(/\s+/g, "_");
}
