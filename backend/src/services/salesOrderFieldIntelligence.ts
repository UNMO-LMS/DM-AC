import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrderItemAttachment } from "../entity/SalesOrderItemAttachment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { QuotationSODataService } from "./quotationSalesOrderContextBuilder";

export type SOFieldIntent =
  | "customer_name"
  | "customer_email"
  | "customer_phone"
  | "customer_address"
  | "status"
  | "payment_status"
  | "shipped_status"
  | "payment_terms"
  | "sales_person"
  | "priority"
  | "currency"
  | "subtotal"
  | "tax"
  | "total"
  | "items_list"
  | "item_quantity"
  | "item_price"
  | "item_dates"
  | "item_timeline"
  | "attachments"
  | "comments"
  | "linked_quotation"
  | "linked_jobs"
  | "linked_purchase_orders"
  | "so_pdf"
  | "quickbooks"
  | "full_details"
  | "exists_check";

export interface OllamaSessionContext {
  lastSONumber?: string;
  lastQuotationNumber?: string;
  lastIntent?: string;
}

const JOB_PAGE = "/dashboard/index.html?view=edit-job&id=";

export const SO_FOCUSED_SYSTEM_PROMPT = `You are AmpraCore's manufacturing ERP assistant for Sales Orders and Quotations.

RULES:
1. Give SHORT, DIRECT answers. Do NOT dump all fields unless asked.
2. Use only the LIVE DATA below — never invent values.
3. Format currency with 2 decimal places.
4. If a field is empty, say "not specified".`;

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
    return [raw];
  }
}

export function salesOrderPreviewUrl(soId: number): string {
  return `/dashboard/views/sales-order-preview.html?id=${soId}`;
}

export function findItemInMessage(items: SalesOrderItem[], message: string): SalesOrderItem | null {
  const m = message.toLowerCase();
  const quoted = m.match(/(?:item|for|of)\s+["']?([^"']+?)["']?\s*(?:\?|$|ordered|production|delivery|ship)/i);
  const explicit = quoted?.[1]?.trim().toLowerCase();

  let best: SalesOrderItem | null = null;
  let bestLen = 0;

  for (const item of items) {
    const title = (item.itemTitle || "").toLowerCase();
    const subtitle = (item.itemSubtitle || "").toLowerCase();
    const full = subtitle ? `${title} — ${subtitle}` : title;
    if (!title) continue;

    if (explicit && (title.includes(explicit) || explicit.includes(title) || full.includes(explicit))) {
      return item;
    }
    if (m.includes(title) && title.length > bestLen) {
      best = item;
      bestLen = title.length;
    }
    if (subtitle && m.includes(subtitle) && subtitle.length > bestLen) {
      best = item;
      bestLen = subtitle.length;
    }
  }
  return best;
}

export function detectSOFieldIntent(msg: string): SOFieldIntent {
  const m = msg.toLowerCase();

  if (/(^yes\b|want.*pdf|download.*pdf|pdf.*button|share.*pdf)/.test(m)) return "so_pdf";

  if (
    /(jobs?|production).*(linked|associated|for|running)|linked.*jobs?|jobs?\s+linked|associated\s+jobs?|jobs?\s+(linked|associated|for)\b|any\s+jobs?\s+(linked|running)|what about.*jobs?/.test(
      m
    )
  ) {
    return "linked_jobs";
  }

  if (/(purchase\s+orders?|\bpos?\b).*(linked|associated|for)/.test(m)) {
    return "linked_purchase_orders";
  }

  if (
    /(quotation|quote).*(linked|associated)|linked.*(quotation|quote)|any\s+quotations?\s*(linked|associated)|which\s+quotations?\s+(is\s+)?linked|what about.*quotations?.*linked|quotations?\s+linked\s+(with|to)/.test(
      m
    )
  ) {
    return "linked_quotation";
  }

  if (/(customer\s*name|who is the customer|client name|name of.*customer)/.test(m)) {
    return "customer_name";
  }
  if (/(customer\s*email|(?<!sales\s)email)/.test(m) && !/sales\s*person/.test(m)) {
    return "customer_email";
  }
  if (/(phone|contact number|mobile|telephone)/.test(m)) return "customer_phone";
  if (/(billing address|address of|customer address|where.*ship)/.test(m)) {
    return "customer_address";
  }

  if (/(payment terms|terms of payment|net \d+|how.*pay)/.test(m)) return "payment_terms";
  if (/(payment status|is.*paid|unpaid amount)/.test(m) && !/payment terms/.test(m)) {
    return "payment_status";
  }
  if (/(ship.*status|shipped|not shipped|dispatch)/.test(m)) return "shipped_status";
  if (/(current status|what.*status|status of|is it.*complet|is it.*pending|order status|what stage|what about its)/.test(m)) {
    return "status";
  }

  if (/(tax|vat|include.*tax|tax.*include|tax.*amount|tax.*being)/.test(m)) return "tax";
  if (/(sales person|salesperson|handled by|who.*handle|assigned to)/.test(m)) {
    return "sales_person";
  }
  if (/(subtotal|sub total|before tax)/.test(m)) return "subtotal";
  if (/(order total|grand total|total amount)/.test(m) && !/item/.test(m)) return "total";
  if (
    /(total item cost|total cost|total value|how much.*order|order.*total|cost of all items|list.*cost)/.test(
      m
    ) &&
    !/(grand total|order total|total amount)/.test(m)
  ) {
    return "item_price";
  }
  if (/(priority|urgent|high priority|low priority)/.test(m)) return "priority";
  if (/(currency|gbp|usd|pkr)/.test(m)) return "currency";

  if (/(deliverable timeline|ordered date|production date|delivery date|ship.*date|order date|when.*due|when.*deliver|timeline)/.test(m)) {
    return "item_timeline";
  }

  if (/(item.*quantity|quantity.*item|how many.*item|qty|units.*order|how many.*add|total.*quantity)/.test(m)) {
    return "item_quantity";
  }
  if (/(item.*price|price.*item|unit price|cost.*item|item.*cost|items?\s+cost|order items cost)/.test(m)) {
    return "item_price";
  }
  if (/(due date|dates for)/.test(m)) return "item_dates";
  if (
    /(what\s+(?:items?|products?|are\s+the\s+items)|list\s+(?:all\s+)?(?:line\s+)?items?|line\s+items?|items?\s+(?:in|on)\s+(?:the\s+)?(?:sales\s+)?order|show\s+(?:me\s+)?(?:the\s+)?(?:line\s+)?items?|what\s+is\s+in\s+(?:the\s+)?(?:sales\s+)?order|what\s+(?:was\s+)?included|which\s+items?)/.test(
      m
    )
  ) {
    return "items_list";
  }

  if (/(attachment|file|pdf|document|download)/.test(m)) return "attachments";
  if (/(comment|note|internal note)/.test(m)) return "comments";
  if (/(quotation|quote|from\s+quotation)/.test(m) && !/sales\s+order/.test(m)) {
    return "linked_quotation";
  }
  if (/(quickbooks|qb|invoice|balance)/.test(m)) return "quickbooks";

  if (/(does.*exist|is there a sales order)/.test(m)) return "exists_check";
  if (/(do we have|find|show me|tell me about|details of|overview|show|get)/.test(m)) {
    return "full_details";
  }

  return "full_details";
}

export function isSOFieldQuestion(message: string): boolean {
  const intent = detectSOFieldIntent(message);
  if (
    intent !== "full_details" &&
    intent !== "exists_check"
  ) {
    return true;
  }
  const q = message.toLowerCase();
  return (
    /\b(this|that|the|its)\b/.test(q) ||
    /\b(this|that|the)\s+(sales\s+)?orders?\b/.test(q) ||
    /\b(this|that|the)\s+so\b/.test(q) ||
    /^(ordered date|delivery date|production date|status|tax|total)\s*\??$/i.test(q.trim())
  );
}

export function isSOLinkedJobsQuestion(message: string): boolean {
  return detectSOFieldIntent(message) === "linked_jobs";
}

export function isSOLinkedQuotationQuestion(message: string): boolean {
  return detectSOFieldIntent(message) === "linked_quotation";
}

function formatItemTimeline(item: SalesOrderItem, currency: string): string {
  return [
    `${item.itemTitle}${item.itemSubtitle ? ` — ${item.itemSubtitle}` : ""}`,
    `  Ordered: ${formatDate(item.ordered_date)}`,
    `  Production Due: ${formatDate(item.production_due_date)}`,
    `  Ship By: ${formatDate(item.ship_by_date)}`,
    `  Delivery Due: ${formatDate(item.delivery_due_date)}`,
    `  Qty: ${item.quantity} | Price: ${formatMoney(item.price, currency)} | Total: ${formatMoney(item.total, currency)}`,
  ].join("\n");
}

function formatAttachmentLinks(
  so: SalesOrder,
  itemAttachments: SalesOrderItemAttachment[]
): string {
  const lines: string[] = [];
  const orderFiles = parseAttachments(so.attachments);
  for (const file of orderFiles) {
    lines.push(`• ${file}`);
  }
  for (const att of itemAttachments) {
    const itemId = att.item?.id;
    if (!itemId) continue;
    const url = `/api/sales-orders/${so.id}/items/${itemId}/attachments/${att.id}/raw?download=1`;
    const itemLabel = att.item?.itemTitle ? ` (${att.item.itemTitle})` : "";
    lines.push(`• ${mdLink(`Download ${att.fileName}${itemLabel}`, url)}`);
  }
  return lines.join("\n");
}

export async function formatSOFieldAnswer(
  so: SalesOrder | null,
  fieldIntent: SOFieldIntent,
  itemAttachments: SalesOrderItemAttachment[] = [],
  jobs: SalesOrderItemJob[] = [],
  userMessage = ""
): Promise<string> {
  if (!so) {
    return "Sales order not found. Please check the number and try again.";
  }

  const soNum = so.sales_order_number;
  const currency = so.currency_code || "USD";
  const items = so.items || [];
  const matchedItem = findItemInMessage(items, userMessage);

  switch (fieldIntent) {
    case "customer_name":
      return `Customer for ${soNum}: ${so.customer_name || "not specified"}`;

    case "customer_email":
      return `Email for ${soNum}: ${so.customer_email || "not specified"}`;

    case "customer_phone":
      return `Phone for ${soNum}: ${so.customer_phone || "not specified"}`;

    case "customer_address":
      return `Billing address for ${soNum}: ${so.customer_address || "not specified"}`;

    case "status":
      return `Status of ${soNum}: ${so.status || "not specified"}`;

    case "payment_status":
      return `Payment status of ${soNum}: ${so.payment_status || "not specified"}\nTotal: ${formatMoney(so.total_amount, currency)}`;

    case "shipped_status":
      return `Shipping status of ${soNum}: ${so.shipped_status || "not specified"}`;

    case "payment_terms":
      return `Payment terms for ${soNum}: ${so.payment_terms || "not specified"}`;

    case "tax": {
      const taxLine = so.include_tax
        ? `Tax is included. Tax amount: ${formatMoney(so.tax_amount, currency)}`
        : "Tax is not included in this order.";
      return `${soNum} — ${taxLine}`;
    }

    case "sales_person":
      return `Sales person for ${soNum}: ${so.sales_person || "not assigned"}`;

    case "priority":
      return `Priority of ${soNum}: ${so.priority || "not specified"}`;

    case "currency":
      return `Currency for ${soNum}: ${currency}`;

    case "subtotal":
      return `Subtotal for ${soNum}: ${formatMoney(so.subtotal, currency)} (before tax)`;

    case "total":
      return [
        `${soNum} totals:`,
        `• Subtotal: ${formatMoney(so.subtotal, currency)}`,
        `• Tax: ${formatMoney(so.tax_amount, currency)}`,
        `• Total: ${formatMoney(so.total_amount, currency)}`,
      ].join("\n");

    case "items_list": {
      if (!items.length) return `No items found in ${soNum}.`;
      const list = items
        .map(
          (i, idx) =>
            `${idx + 1}. ${i.itemTitle} — Qty: ${i.quantity} | ${formatMoney(i.price, currency)} each | Total: ${formatMoney(i.total, currency)}`
        )
        .join("\n");
      return `Items in ${soNum} (${items.length} items):\n${list}`;
    }

    case "item_quantity": {
      if (!items.length) return `No items in ${soNum}.`;
      const totalQty = items.reduce((sum, i) => sum + (i.quantity || 0), 0);
      const list = items.map((i) => `• ${i.itemTitle}: ${i.quantity} units`).join("\n");
      return `Quantities in ${soNum}:\n${list}\nTotal units: ${totalQty}`;
    }

    case "item_price": {
      if (!items.length) return `No items in ${soNum}.`;
      const list = items
        .map(
          (i) =>
            `• ${i.itemTitle}: ${formatMoney(i.price, currency)} × ${i.quantity} = ${formatMoney(i.total, currency)}`
        )
        .join("\n");
      return `Item costs in ${soNum}:\n${list}`;
    }

    case "item_timeline":
    case "item_dates": {
      if (!items.length) return `No items in ${soNum}.`;
      if (matchedItem) {
        return `Deliverable timeline for ${matchedItem.itemTitle} in ${soNum}:\n${formatItemTimeline(matchedItem, currency)}`;
      }
      const list = items.map((i) => formatItemTimeline(i, currency)).join("\n\n");
      return `Deliverable timeline for ${soNum}:\n${list}`;
    }

    case "linked_jobs": {
      if (!jobs.length) return `No production jobs linked to ${soNum}.`;
      const lines = jobs.map((j) => {
        const part = j.item?.itemTitle || "Item";
        const label = j.job_number || `Job #${j.id}`;
        return `• ${mdLink(label, `${JOB_PAGE}${j.id}`)} — ${part} — ${j.status} | Produced: ${j.produced_qty}/${j.ordered_qty} | Shipped: ${j.shipped_qty}`;
      });
      return `Jobs linked to ${soNum} (${jobs.length}):\n${lines.join("\n")}`;
    }

    case "linked_purchase_orders": {
      const pos = await QuotationSODataService.getPurchaseOrdersForSalesOrder(so.id);
      if (!pos.length) return `No purchase orders linked to ${soNum}.`;
      return (
        `Purchase orders linked to ${soNum}:\n` +
        pos
          .map(
            (po) =>
              `• ${po.poNumber || `PO#${po.id}`} — ${po.vendor?.vendorName || "not specified"} — ${po.status || "not specified"}`
          )
          .join("\n")
      );
    }

    case "attachments": {
      const links = formatAttachmentLinks(so, itemAttachments);
      if (!links) return `No file attachments found for ${soNum}.`;
      return `Attachments for ${soNum}:\n${links}`;
    }

    case "so_pdf":
      return `${soNum} PDF: ${mdLink("Download Sales Order PDF", salesOrderPreviewUrl(so.id))}`;

    case "comments": {
      const comments = so.comments || [];
      if (!comments.length) return `No comments/notes for ${soNum}.`;
      return (
        `Comments for ${soNum}:\n` +
        comments.map((c) => `• [${c.created_by}]: ${c.comment}`).join("\n")
      );
    }

    case "linked_quotation":
      return so.quotation?.quotation_number
        ? `${soNum} was created from ${so.quotation.quotation_number}`
        : so.quotation_id
          ? `${soNum} is linked to quotation ID ${so.quotation_id}`
          : `${soNum} is not linked to any quotation.`;

    case "quickbooks":
      return [
        `QuickBooks info for ${soNum}:`,
        `• Invoice: ${so.quickbooksInvoiceDocNumber || "not specified"}`,
        `• Balance: ${so.quickbooksBalance != null ? formatMoney(so.quickbooksBalance, currency) : "not specified"}`,
      ].join("\n");

    case "exists_check":
      return `Yes, ${soNum} exists. Status: ${so.status || "not specified"} | Customer: ${so.customer_name || "not specified"}`;

    case "full_details":
    default: {
      const itemSummary = items.length
        ? items
            .map(
              (i) =>
                `  • ${i.itemTitle} (Qty: ${i.quantity}) — ${formatMoney(i.total, currency)}`
            )
            .join("\n")
        : "  No items";
      const pdfLink = mdLink("Download Sales Order PDF", salesOrderPreviewUrl(so.id));
      return [
        soNum,
        `Customer: ${so.customer_name || "not specified"} | Status: ${so.status || "not specified"} | Priority: ${so.priority || "not specified"}`,
        `Payment: ${so.payment_status || "not specified"} | Shipping: ${so.shipped_status || "not specified"}`,
        `Sales Person: ${so.sales_person || "not specified"}`,
        `Total: ${formatMoney(so.total_amount, currency)} (Tax: ${formatMoney(so.tax_amount, currency)})`,
        `Items (${items.length}):`,
        itemSummary,
        "",
        `Would you like the PDF? ${pdfLink}`,
      ].join("\n");
    }
  }
}

export async function handleSOQuery(
  userMessage: string,
  sessionCtx: OllamaSessionContext
): Promise<{ reply: string; updatedContext: OllamaSessionContext; soNumber: string | null }> {
  const soNumber = extractSONumber(userMessage) ?? sessionCtx.lastSONumber ?? null;

  if (!soNumber) {
    return {
      reply: "I can help with Sales Orders. Please mention a number, e.g. SO-0052 or 'sales order 52'.",
      updatedContext: sessionCtx,
      soNumber: null,
    };
  }

  const so = await QuotationSODataService.getSalesOrderByNumber(soNumber);
  const itemIds = (so?.items || []).map((i) => i.id);
  const [itemAttachments, jobs] = await Promise.all([
    so && itemIds.length
      ? QuotationSODataService.getSalesOrderItemAttachments(so.id, itemIds)
      : Promise.resolve([]),
    so && itemIds.length
      ? QuotationSODataService.getSalesOrderJobs(so.id, itemIds)
      : Promise.resolve([]),
  ]);

  let fieldIntent = detectSOFieldIntent(userMessage);
  if (/^yes\b/i.test(userMessage.trim()) && sessionCtx.lastIntent === "full_details") {
    fieldIntent = "so_pdf";
  }

  const reply = await formatSOFieldAnswer(so, fieldIntent, itemAttachments, jobs, userMessage);

  return {
    reply,
    updatedContext: {
      ...sessionCtx,
      lastSONumber: soNumber,
      lastIntent: fieldIntent,
    },
    soNumber,
  };
}

export function extractSONumber(text: string): string | null {
  const normalized = text
    .replace(/\bs\.?\s*o\.?\b/gi, "so")
    .replace(/\bs0(?=[-\s#]?\d)/gi, "so");

  const mentionsQuotation = /\b(quotations?|quotes?|qt)\b/i.test(normalized);
  const mentionsSalesOrder = /\b(sales\s+orders?|so)\b/i.test(normalized);

  if (mentionsQuotation && !mentionsSalesOrder) {
    return null;
  }

  const patterns = [
    /\bso\s*#\s*(\d+)\b/i,
    /\bso[-\s]?(\d+)\b/i,
    /sales[-\s]?orders?[-\s#]*(\d+)\b/i,
    /(?:tell me about|details of|about|find|show|get)\s+(?:the\s+)?order\s+(\d+)\b/i,
    /(?:do we have|is there|does)\s+(?:any\s+)?(?:a\s+)?(?:sales\s+)?orders?\s+(\d+)\b/i,
    ...(mentionsQuotation
      ? []
      : [
          /(?:sales\s+order|so)\s*.*?(\d{2,5})\s*\??\s*$/i,
          /\b(\d{2,5})\s*\??\s*$/i,
        ]),
  ];

  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    if (match?.[1] && !/purchase\s+order/i.test(normalized)) {
      if (pattern.source.includes("$") && !/\b(sales|order|so|quotation|quote)\b/i.test(normalized)) {
        continue;
      }
      return `SO-${match[1].padStart(4, "0")}`;
    }
  }
  return null;
}
