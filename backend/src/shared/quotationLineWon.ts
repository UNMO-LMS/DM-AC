/** Whether a quotation line should transfer to a sales order (strict for Partially Won). */
export function isQuotationLineWonForSalesOrderTransfer(
  line: { isWon?: boolean | null; is_won?: boolean | null },
  quotationStatus: string
): boolean {
  const won = line.isWon ?? line.is_won;
  if (won === false) return false;
  const st = String(quotationStatus || "").toLowerCase().trim();
  if (st === "partially won") return won === true;
  return true;
}

/**
 * Whether a quotation line's pricing is frozen against live calculator recalculation.
 * - When quotation is won, every line is frozen.
 * - When quotation is partially won, only accepted (isWon === true) lines are frozen.
 * - Other statuses (e.g. draft) do not freeze pricing.
 */
export function quotationLineLivePricingFrozen(
  quotationStatus: string,
  line?: { isWon?: boolean | null; is_won?: boolean | null } | null
): boolean {
  const st = String(quotationStatus || "").toLowerCase().trim();
  if (st === "won") return true;
  if (st === "partially won") {
    const won = line?.isWon ?? line?.is_won;
    return won === true;
  }
  return false;
}
