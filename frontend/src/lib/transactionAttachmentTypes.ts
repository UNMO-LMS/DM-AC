/** File-picker accept string for quotation & sales order attachments (header + line docs). */
export const TRANSACTION_ATTACHMENT_ACCEPT =
  ".pdf,.doc,.docx,.xls,.xlsx,.csv,image/*";

/** Short label for upload dropzones. */
export const TRANSACTION_ATTACHMENT_TYPES_LABEL = "PDF · DOC · DOCX · XLS · XLSX · CSV · Images";

export const TRANSACTION_ATTACHMENT_TYPE_CHIPS = ["PDF", "DOC", "DOCX", "XLS", "XLSX", "CSV", "PNG"];

export function isSpreadsheetPath(value: string, name?: string | null): boolean {
  const hay = `${value || ""} ${name || ""}`.toLowerCase();
  return /\.(xls|xlsx|csv)(?:[?#].*)?$/i.test(hay);
}
