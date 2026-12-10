import { Quotation } from "../entity/Quotation";
import { QuotationItem } from "../entity/QuotationItem";
import { QuotationSODataService } from "./quotationSalesOrderContextBuilder";
import { OllamaSessionContext } from "./salesOrderFieldIntelligence";

export type QuotationFieldIntent =
  | "customer_name"
  | "status"
  | "total"
  | "tax"
  | "items_list"
  | "item_price"
  | "item_timeline"
  | "attachments"
  | "comments"
  | "linked_sales_order"
  | "quotation_pdf"
  | "full_details"
  | "exists_check";

function mdLink(label: string, url: string): string {
  return `[${label}](${url})`;
}

function formatMoney(amount: number | string | null | undefined, currency = "USD"): string {
  const n = Number(amount);
  if (!Number.isFinite(n)) return "not specified";
  return `${currency} ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "not specified";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function parseAttachments(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return raw ? [raw] : [];
  }
}

export function quotationPreviewUrl(quotationId: number): string {
  return `/dashboard/views/quotation-preview.html?id=${quotationId}`;
}

export function extractQuotationNumber(text: string): string | null {
  const normalized = text
    .replace(/quoattion/gi, "quotation")
    .replace(/quotattion/gi, "quotation");

  const mentionsSalesOrder = /\b(sales\s+orders?|so)\b/i.test(normalized);

  const patterns = [
    /\b(?:qt|q)[-\s#]?(\d+)\b/i,
    /quotations?[-\s#]+(\d+)\b/i,
    /quotes?[-\s#]+(\d+)\b/i,
    ...(mentionsSalesOrder
      ? []
      : [/(?:quotation|quote)\s*.*?(\d{2,6})\s*\??\s*$/i]),
  ];

  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    if (match?.[1]) {
      const digits = match[1].replace(/^0+/, "") || match[1];
      return `QT-${digits.padStart(5, "0")}`;
    }
  }
  return null;
}

export function findQuotationItemInMessage(items: QuotationItem[], message: string): QuotationItem | null {
  const m = message.toLowerCase();
  let best: QuotationItem | null = null;
  let bestLen = 0;
  for (const item of items) {
    const title = (item.item_title || "").toLowerCase();
    if (!title) continue;
    if (m.includes(title) && title.length > bestLen) {
      best = item;
      bestLen = title.length;
    }
  }
  return best;
}

export function detectQuotationFieldIntent(msg: string): QuotationFieldIntent {
  const m = msg.toLowerCase();
  if (/(^yes\b|want.*pdf|download.*pdf|pdf.*button)/.test(m)) return "quotation_pdf";
  if (/(customer\s*name|customer\s+(?:for|of)|who is the customer|client name)/.test(m)) {
    return "customer_name";
  }
  if (/(current status|what.*status|status of)/.test(m)) return "status";
  if (/(tax|vat|include.*tax)/.test(m)) return "tax";
  if (/(total|how much|cost|price)/.test(m) && !/item/.test(m)) return "total";
  if (/(item.*price|cost.*item|items?\s+cost)/.test(m)) return "item_price";
  if (/(what.*item|list.*item|items.*in)/.test(m)) return "items_list";
  if (/(attachment|file|pdf|document)/.test(m)) return "attachments";
  if (/(comment|note)/.test(m)) return "comments";
  if (
    /(sales\s+order).*(linked|associated|converted)|linked.*(sales\s+order|so)|converted\s+to\s+(?:a\s+)?sales\s+order/.test(
      m
    )
  ) {
    return "linked_sales_order";
  }
  if (/(expir|valid until)/.test(m)) return "full_details";
  if (/(do we have|find|show|overview|details)/.test(m)) return "full_details";
  return "full_details";
}

export function isQuotationFieldQuestion(message: string): boolean {
  const intent = detectQuotationFieldIntent(message);
  if (intent !== "full_details" && intent !== "exists_check") return true;
  return /\b(this|that|the|its)\b/i.test(message) || /\b(quotation|quote)\b/i.test(message);
}

export function formatQuotationFieldAnswer(
  q: Quotation | null,
  fieldIntent: QuotationFieldIntent,
  userMessage = ""
): string {
  if (!q) return "Quotation not found. Please check the number and try again.";

  const num = q.quotation_number;
  const currency = q.currency_code || "USD";
  const items = q.items || [];
  const matched = findQuotationItemInMessage(items, userMessage);

  switch (fieldIntent) {
    case "customer_name":
      return `Customer for ${num}: ${q.customer_name || "not specified"}`;
    case "status":
      return `Status of ${num}: ${q.status || "not specified"} | Expires: ${formatDate(q.expiration_date)}`;
    case "tax":
      return q.include_tax
        ? `${num} — Tax is included. Tax: ${formatMoney(q.tax_amount, currency)}`
        : `${num} — Tax is not included.`;
    case "total":
      return `${num} totals: Subtotal ${formatMoney(q.subtotal, currency)} | Tax ${formatMoney(q.tax_amount, currency)} | Total ${formatMoney(q.total_amount, currency)}`;
    case "items_list": {
      if (!items.length) return `No items in ${num}.`;
      return (
        `Items in ${num}:\n` +
        items
          .map(
            (i, idx) =>
              `${idx + 1}. ${i.item_title} — Qty: ${i.quantity} | ${formatMoney(i.price, currency)} | Total: ${formatMoney(i.total, currency)}`
          )
          .join("\n")
      );
    }
    case "item_price": {
      if (!items.length) return `No items in ${num}.`;
      return (
        `Item costs in ${num}:\n` +
        items
          .map((i) => `• ${i.item_title}: ${formatMoney(i.price, currency)} × ${i.quantity} = ${formatMoney(i.total, currency)}`)
          .join("\n")
      );
    }
    case "item_timeline":
      if (matched) {
        return `${matched.item_title} in ${num}: Qty ${matched.quantity}, Price ${formatMoney(matched.price, currency)}`;
      }
      return `Quotation ${num} does not store per-item delivery dates — convert to a sales order for deliverable timelines.`;
    case "attachments": {
      const files = parseAttachments(q.attachments);
      if (!files.length) return `No attachments for ${num}.`;
      return `Attachments for ${num}:\n${files.map((f) => `• ${f}`).join("\n")}`;
    }
    case "comments": {
      const comments = q.comments || [];
      if (!comments.length) return `No comments for ${num}.`;
      return comments.map((c) => `• [${c.created_by}]: ${c.comment}`).join("\n");
    }
    case "linked_sales_order":
      return q.salesOrder?.sales_order_number
        ? `${num} was converted to ${q.salesOrder.sales_order_number}`
        : q.sales_order_id
          ? `${num} linked to sales order ID ${q.sales_order_id}`
          : `${num} is not linked to a sales order.`;
    case "quotation_pdf":
      return `${num} PDF: ${mdLink("Download Quotation PDF", quotationPreviewUrl(q.id))}`;
    case "exists_check":
      return `Yes, ${num} exists. Status: ${q.status || "not specified"}`;
    case "full_details":
    default: {
      const itemLines = items.map((i) => `  • ${i.item_title} (Qty: ${i.quantity}) — ${formatMoney(i.total, currency)}`).join("\n");
      return [
        num,
        `Customer: ${q.customer_name || "not specified"} | Status: ${q.status || "not specified"}`,
        `Total: ${formatMoney(q.total_amount, currency)} | Expires: ${formatDate(q.expiration_date)}`,
        `Items (${items.length}):`,
        itemLines || "  No items",
        "",
        `PDF: ${mdLink("Download Quotation PDF", quotationPreviewUrl(q.id))}`,
      ].join("\n");
    }
  }
}

export async function handleQuotationQuery(
  userMessage: string,
  sessionCtx: OllamaSessionContext
): Promise<{ reply: string; updatedContext: OllamaSessionContext }> {
  const qNum = extractQuotationNumber(userMessage) ?? sessionCtx.lastQuotationNumber ?? null;
  if (!qNum) {
    return {
      reply: "Please mention a quotation number, e.g. QT-00001 or 'quotation 78715'.",
      updatedContext: sessionCtx,
    };
  }

  const q = await QuotationSODataService.getQuotationByNumber(qNum);
  let fieldIntent = detectQuotationFieldIntent(userMessage);
  if (/^yes\b/i.test(userMessage.trim()) && sessionCtx.lastIntent === "full_details") {
    fieldIntent = "quotation_pdf";
  }

  const reply = formatQuotationFieldAnswer(q, fieldIntent, userMessage);
  return {
    reply,
    updatedContext: {
      ...sessionCtx,
      lastQuotationNumber: qNum,
      lastIntent: fieldIntent,
    },
  };
}
