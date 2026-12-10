import { AiContextType } from "../entity/AiChatHistory";
import { normalizeAiMessage } from "./aiMessageNormalizer";
import { extractCustomerNameFromConversation } from "./customerSessionContext";
import {
  formatListForReply,
  QuotationSODataService,
} from "./quotationSalesOrderContextBuilder";
import {
  detectQuotationFieldIntent,
  extractQuotationNumber,
  formatQuotationFieldAnswer,
  handleQuotationQuery,
  isQuotationFieldQuestion,
} from "./quotationFieldIntelligence";
import {
  formatSOFieldAnswer,
} from "./salesOrderFieldIntelligence";
import {
  extractSONumber,
  handleSOQuery,
  isSOFieldQuestion,
  isSOLinkedJobsQuestion,
  isSOLinkedQuotationQuestion,
  OllamaSessionContext,
  SO_FOCUSED_SYSTEM_PROMPT,
} from "./salesOrderFieldIntelligence";

export const QUOTATION_SO_SYSTEM_PROMPT = `You are AmpraCore's manufacturing ERP assistant. You help users find information about Quotations and Sales Orders.

Use only the LIVE DATA provided — never invent values.
Always show quotation_number or sales_order_number in your response.
Show currency with amounts (2 decimal places).
Format dates as "Jan 15, 2025".
If data is missing, say "not specified".
Keep responses concise (max 8 lines unless listing multiple records).`;

export type QuotationSOIntentType =
  | "quotation_by_number"
  | "quotation_pending"
  | "quotation_expired"
  | "quotation_by_customer"
  | "quotation_by_salesperson"
  | "quotation_recent"
  | "quotation_high_priority"
  | "quotation_summary"
  | "invoice_by_number"
  | "so_by_number"
  | "so_open"
  | "so_unpaid"
  | "so_by_customer"
  | "so_by_salesperson"
  | "so_overdue"
  | "so_summary"
  | "unknown";

export interface QuotationSOIntent {
  type: QuotationSOIntentType;
  param?: string;
}

export function parseQuotationReference(message: string): string | null {
  return extractQuotationNumber(normalizeAiMessage(message));
}

export function parseInvoiceReference(message: string): string | null {
  const normalized = normalizeAiMessage(message);
  const patterns = [/\binvoice\s*#?\s*(\d+)\b/i, /\binv[-\s]?(\d+)\b/i, /\b(INV[-\s#]*\d+)\b/i];
  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    if (match?.[1]) {
      const value = match[1].toUpperCase().replace(/\s+/g, "").replace(/INV-/, "INV-");
      return value.startsWith("INV") ? value : `INV-${match[1].padStart(3, "0")}`;
    }
  }
  return null;
}

export function buildSessionContextFromHistory(
  history: Array<{ role: string; content: string }>
): OllamaSessionContext {
  return {
    lastSONumber: extractSalesOrderRefFromConversation(history) ?? undefined,
    lastQuotationNumber: extractQuotationRefFromConversation(history) ?? undefined,
  };
}

export function isQuotationSOFollowUpQuestion(
  message: string,
  recentHistory: Array<{ contextType: string }> = []
): boolean {
  const q = message.toLowerCase().trim();
  if (parseSalesOrderReference(message) || parseQuotationReference(message)) {
    return false;
  }

  const recentContext = hasRecentQuotationSOContext(recentHistory);
  if (recentContext === "sales_order" && isSOFieldQuestion(message)) {
    return true;
  }

  return (
    /\b(this|that|the)\s+(sales\s+)?orders?\b/.test(q) ||
    /\b(this|that|the)\s+(quotation|quote)\b/.test(q) ||
    /\b(this|that|the)\s+so\b/.test(q) ||
    (/\b(sales\s+order|quotation|quote)\b/.test(q) &&
      /(customer|client|item|line|cost|price|total|status|payment|ship|deliver|due|tax|address|attachment|comment|quantity|qty)/.test(
        q
      ))
  );
}

export function extractSalesOrderRefFromConversation(
  history: Array<{ role: string; content: string }>
): string | null {
  const patterns = [
    /SALES ORDER:\s*(SO[-\s#]*\d+)/i,
    /Sales Order\s*#?\s*(\d+)/i,
    /Sales Order\s*#?\s*(SO[-\s#]*\d+)/i,
    /\b(SO\s*#\s*\d+)\b/i,
    /\b(SO[-\s#]*\d+)\b/i,
  ];

  for (const entry of [...history].reverse()) {
    const content = entry.content || "";
    for (const pattern of patterns) {
      const m = content.match(pattern);
      if (m?.[1]) {
        return normalizeSalesOrderRef(m[1]);
      }
    }
  }
  return null;
}

export function extractQuotationRefFromConversation(
  history: Array<{ role: string; content: string }>
): string | null {
  const patterns = [
    /QUOTATION:\s*((?:QT|Q)[-\s#]*\d+)/i,
    /Quotation\s*#?\s*((?:QT|Q)[-\s#]*\d+)/i,
    /\b((?:QT|Q)[-\s#]*\d+)\b/i,
  ];

  for (const entry of [...history].reverse()) {
    const content = entry.content || "";
    for (const pattern of patterns) {
      const m = content.match(pattern);
      if (m?.[1]) {
        return normalizeQuotationRef(m[1]);
      }
    }
  }
  return null;
}

export function hasRecentQuotationSOContext(
  recentHistory: Array<{ contextType: string }>
): "sales_order" | "quotation" | null {
  for (const turn of [...recentHistory].reverse()) {
    if (turn.contextType === "sales_order") return "sales_order";
    if (turn.contextType === "quotation") return "quotation";
  }
  return null;
}

export function resolveQuotationSOIntent(
  userMessage: string,
  history: Array<{ role: string; content: string }> = [],
  recentHistory: Array<{ contextType: string }> = [],
  topicCustomerFocus?: { customerId?: number; customerName?: string } | null
): QuotationSOIntent {
  const normalized = normalizeAiMessage(userMessage);
  const direct = detectQuotationSOIntent(normalized);
  if (direct.type !== "unknown") return direct;

  const msg = normalized.toLowerCase().trim();
  const customerName =
    topicCustomerFocus?.customerName ||
    extractCustomerNameFromConversation(history) ||
    null;

  const recentCustomerCtx = recentHistory.some((t) => t.contextType === "customer");
  if (customerName && (recentCustomerCtx || topicCustomerFocus?.customerName)) {
    if (
      /\b(their|his|her|this\s+customer'?s?)\s+(?:sales\s+)?orders?\b/i.test(msg) ||
      /^(?:sales\s+)?orders?\s*$/i.test(msg)
    ) {
      return { type: "so_by_customer", param: customerName };
    }
    if (
      /\b(their|his|her|this\s+customer'?s?)\s+(?:quotations?|quotes?)\b/i.test(msg) ||
      /^(?:quotations?|quotes?)\s*$/i.test(msg)
    ) {
      return { type: "quotation_by_customer", param: customerName };
    }
  }

  const invoiceRef = parseInvoiceReference(userMessage);
  if (invoiceRef) {
    return { type: "invoice_by_number", param: invoiceRef };
  }

  const recentContext = hasRecentQuotationSOContext(recentHistory);
  const soRef = extractSalesOrderRefFromConversation(history);
  const qRef = extractQuotationRefFromConversation(history);

  if (recentContext === "sales_order" && isSOFieldQuestion(normalized) && soRef) {
    return { type: "so_by_number", param: soRef };
  }
  if (recentContext === "quotation" && isQuotationFieldQuestion(normalized) && qRef) {
    return { type: "quotation_by_number", param: qRef };
  }
  if (isSOLinkedJobsQuestion(normalized) && soRef) {
    return { type: "so_by_number", param: soRef };
  }
  if (isSOLinkedQuotationQuestion(normalized) && soRef) {
    return { type: "so_by_number", param: soRef };
  }

  if (!isQuotationSOFollowUpQuestion(userMessage, recentHistory)) {
    return { type: "unknown" };
  }

  const asksQuotation = /\b(quotation|quote)\b/.test(msg);
  const asksSalesOrder = /\b(sales\s+order|orders?)\b/.test(msg);

  if (
    (asksSalesOrder || recentContext === "sales_order") &&
    soRef &&
    (isSOLinkedQuotationQuestion(normalized) || !asksQuotation)
  ) {
    return { type: "so_by_number", param: soRef };
  }
  if (asksQuotation && qRef && !asksSalesOrder) {
    return { type: "quotation_by_number", param: qRef };
  }
  if (recentContext === "quotation" && qRef) {
    return { type: "quotation_by_number", param: qRef };
  }
  if (recentContext === "sales_order" && soRef) {
    return { type: "so_by_number", param: soRef };
  }
  if (soRef && !asksQuotation) {
    return { type: "so_by_number", param: soRef };
  }
  if (qRef && !asksSalesOrder) {
    return { type: "quotation_by_number", param: qRef };
  }

  return { type: "unknown" };
}

export function normalizeSalesOrderRef(raw: string): string {
  const digits = raw.replace(/\D/g, "").replace(/^0+/, "") || raw.replace(/\D/g, "") || "0";
  return `SO-${digits.padStart(4, "0")}`;
}

export function normalizeQuotationRef(raw: string): string {
  const digits = raw.replace(/\D/g, "").replace(/^0+/, "") || raw.replace(/\D/g, "") || "0";
  return `QT-${digits.padStart(5, "0")}`;
}

export function parseSalesOrderReference(message: string): string | null {
  return extractSONumber(message);
}

export function detectQuotationSOIntent(userMessage: string): QuotationSOIntent {
  const normalized = normalizeAiMessage(userMessage);
  const msg = normalized.toLowerCase().trim();

  const mentionsQuotation = /\b(quotations?|quotes?)\b/.test(msg);
  const mentionsSalesOrder = /\b(sales\s+orders?|so)\b/.test(msg);
  const invoiceRef = parseInvoiceReference(normalized);
  if (invoiceRef) return { type: "invoice_by_number", param: invoiceRef };

  if (isSOLinkedQuotationQuestion(normalized)) {
    const soRef = parseSalesOrderReference(normalized);
    if (soRef) return { type: "so_by_number", param: soRef };
  }

  if (detectQuotationFieldIntent(normalized) === "linked_sales_order") {
    const qRef = parseQuotationReference(normalized);
    if (qRef) return { type: "quotation_by_number", param: qRef };
  }

  if (isSOFieldQuestion(normalized) || isQuotationFieldQuestion(normalized)) {
    const soRef = parseSalesOrderReference(normalized);
    const qRef = parseQuotationReference(normalized);
    if (
      mentionsQuotation &&
      mentionsSalesOrder &&
      soRef &&
      detectQuotationFieldIntent(normalized) !== "linked_sales_order"
    ) {
      return { type: "so_by_number", param: soRef };
    }
    if (mentionsQuotation && qRef) return { type: "quotation_by_number", param: qRef };
    if (mentionsSalesOrder && soRef) return { type: "so_by_number", param: soRef };
    if (soRef) return { type: "so_by_number", param: soRef };
    if (qRef) return { type: "quotation_by_number", param: qRef };
  }

  const soRef = parseSalesOrderReference(normalized);
  const qRef = parseQuotationReference(normalized);
  if (
    mentionsQuotation &&
    mentionsSalesOrder &&
    soRef &&
    detectQuotationFieldIntent(normalized) !== "linked_sales_order"
  ) {
    return { type: "so_by_number", param: soRef };
  }
  if (mentionsQuotation && qRef) {
    return { type: "quotation_by_number", param: qRef };
  }
  if (soRef) {
    return { type: "so_by_number", param: soRef };
  }
  if (qRef) {
    return { type: "quotation_by_number", param: qRef };
  }

  const isQuotation = /\b(quotations?|quotes?)\b/.test(msg);

  if (isQuotation) {
    const openQuotesFor = msg.match(/\bopen\s+quotes?\s+for\s+(.+?)\s*$/i);
    if (openQuotesFor?.[1]) {
      return { type: "quotation_by_customer", param: openQuotesFor[1].trim() };
    }
    if (/(expired|expir)/.test(msg)) return { type: "quotation_expired" };
    if (/(pending|open|draft|sent)/.test(msg) && !/\bfor\s+[a-z]/i.test(msg)) return { type: "quotation_pending" };
    if (/(recent|latest|new)/.test(msg)) return { type: "quotation_recent" };
    if (/(high priority|urgent)/.test(msg)) return { type: "quotation_high_priority" };
    if (/(summary|count|how many)/.test(msg)) return { type: "quotation_summary" };

    const byCustomer = msg.match(/(?:quotations?|quotes?)\s+for\s+(.+)/i);
    if (byCustomer) return { type: "quotation_by_customer", param: byCustomer[1].trim() };

    const doesHaveQuotes = msg.match(
      /(?:what|which|any)\s+(?:quotations?|quotes?)\s+(?:does|do|has|have)\s+(.+?)(?:\s+have)?\s*$/i
    );
    if (doesHaveQuotes?.[1]) {
      return { type: "quotation_by_customer", param: doesHaveQuotes[1].replace(/\?$/, "").trim() };
    }
    const customerHasQuotes = msg.match(
      /(?:does|do)\s+(.+?)\s+have\s+(?:any\s+)?(?:quotations?|quotes?)/i
    );
    if (customerHasQuotes?.[1]) {
      return { type: "quotation_by_customer", param: customerHasQuotes[1].trim() };
    }

    const bySP = msg.match(/quotations?\s+by\s+(.+)/i);
    if (bySP) return { type: "quotation_by_salesperson", param: bySP[1].trim() };

    // Broad list: "show quotations", "list our quotes", "can you show me quotes?"
    if (/\b(show|list|get|view|give|display|find|browse)\b.*\b(quotations?|quotes?)\b/i.test(msg) ||
        /\b(can you|could you|please|pls|i want)\b.*\b(quotations?|quotes?)\b/i.test(msg)) {
      return { type: "quotation_recent" };
    }
  }

  if (/\b(invoices?|invoice)\b/.test(msg)) {
    if (/(unpaid|outstanding|not paid|past due|overdue|due)/.test(msg)) return { type: "so_unpaid" };
    if (/(summary|count|how many|total)/.test(msg)) return { type: "so_summary" };
  }

  const isSalesOrder =
    /\bsales\s+orders?\b/.test(msg) ||
    /(?:show|list|get|view)\s+(?:all\s+|our\s+|the\s+)?sos?\b/.test(msg) ||
    /\bopen\s+orders?\b/.test(msg) ||
    /\bactive\s+orders?\b/.test(msg) ||
    /\boverdue\s+orders?\b/.test(msg) ||
    /\bunpaid\s+orders?\b/.test(msg) ||
    /\borders?\s+for\s+(?:customer\s+)?[a-z]/i.test(msg) ||
    (/\borders?\b/.test(msg) &&
      /(unpaid|not paid|payment|shipped|shipping|overdue|late|delivery|open|active|pending)/.test(
        msg
      ));

  if (isSalesOrder) {
    if (/(payment terms|terms of payment)/.test(msg)) {
      return { type: "unknown" };
    }
    if (/(unpaid|not paid|outstanding)/.test(msg) && !/(this|that)\s+(sales\s+)?order/.test(msg)) {
      return { type: "so_unpaid" };
    }
    if (/(overdue|late|past due|delivery|ship|shipment)/.test(msg)) return { type: "so_overdue" };

    const byCustomer = msg.match(/(?:sales\s+)?orders?\s+for\s+(?:customer\s+)?(.+)/i);
    if (byCustomer) return { type: "so_by_customer", param: byCustomer[1].trim() };

    const doesHaveOrders = msg.match(
      /(?:what|which|any)\s+(?:sales\s+)?orders?\s+(?:does|do|has|have)\s+(.+?)(?:\s+have)?\s*$/i
    );
    if (doesHaveOrders?.[1]) {
      return { type: "so_by_customer", param: doesHaveOrders[1].replace(/\?$/, "").trim() };
    }
    const customerHasOrders = msg.match(
      /(?:does|do)\s+(.+?)\s+have\s+(?:any\s+)?(?:open\s+|active\s+)?(?:sales\s+)?orders?/i
    );
    if (customerHasOrders?.[1]) {
      return { type: "so_by_customer", param: customerHasOrders[1].trim() };
    }
    const whatOpenOrders = msg.match(/\bwhat\s+open\s+orders?\s+does\s+(.+?)\s+have\s*\??$/i);
    if (whatOpenOrders?.[1]) {
      return { type: "so_by_customer", param: whatOpenOrders[1].trim() };
    }

    if (/(open|active)\s+(sales\s+)?orders?/.test(msg) && !/(does|do)\s+.+\s+have/.test(msg)) {
      return { type: "so_open" };
    }
    if (/\bpending\s+(sales\s+)?orders?\b/.test(msg) && !/\bthis\b/.test(msg)) {
      return { type: "so_open" };
    }
    if (/(summary|count|how many)/.test(msg)) return { type: "so_summary" };

    const bySP = msg.match(/(?:sales\s+)?orders?\s+by\s+(.+)/i);
    if (bySP) return { type: "so_by_salesperson", param: bySP[1].trim() };

    // Broad list: skip possessive follow-ups (resolved with session customer name)
    if (!/\b(their|his|her)\b/i.test(msg)) {
      if (
        /\b(show|list|get|view|give|display|find|browse)\b.*\b(sales\s+orders?|sos)\b/i.test(msg) ||
        /\b(can you|could you|please|pls|i want)\b.*\b(sales\s+orders?|sos)\b/i.test(msg) ||
        /\bsales\s+order\s+list\b/i.test(msg)
      ) {
        return { type: "so_open" };
      }
    }
  }

  return { type: "unknown" };
}

export function isQuotationSalesOrderQuestion(
  message: string,
  recentHistory: Array<{ contextType: string }> = []
): boolean {
  const normalized = normalizeAiMessage(message);
  if (detectQuotationSOIntent(normalized).type !== "unknown") return true;

  const recentContext = hasRecentQuotationSOContext(recentHistory);
  if (recentContext === "sales_order" && isSOFieldQuestion(normalized)) return true;
  if (recentContext === "quotation" && isQuotationFieldQuestion(normalized)) return true;
  if (isSOLinkedJobsQuestion(normalized)) return true;
  if (isSOLinkedQuotationQuestion(normalized)) return true;

  if (!isQuotationSOFollowUpQuestion(normalized, recentHistory)) return false;
  return (
    recentContext !== null ||
    /\b(sales\s+order|quotation|quote)\b/i.test(message)
  );
}

export function quotationSOClarificationReply(): string {
  return "Which sales order or quotation do you mean? For example: SO-0052 or QT-00001.";
}

export function quotationSOFallbackReply(): string {
  return [
    "I can help with Quotations and Sales Orders. Try asking:",
    "• Show quotation QT-00001",
    "• Any pending quotations?",
    "• Status of SO-0001",
    "• Unpaid sales orders",
    "• Delivery dates for SO-0001",
    "• Find invoice INV-305",
  ].join("\n");
}

export function contextTypeForIntent(intent: QuotationSOIntent): AiContextType {
  if (intent.type.startsWith("so_") || intent.type === "invoice_by_number") return "sales_order";
  if (intent.type.startsWith("quotation_")) return "quotation";
  return "general";
}

export async function buildQuotationSOContext(intent: QuotationSOIntent): Promise<string> {
  switch (intent.type) {
    case "quotation_by_number": {
      const q = await QuotationSODataService.getQuotationByNumber(intent.param!);
      if (!q) return "Quotation not found.";
      return formatQuotationFieldAnswer(q, "full_details");
    }
    case "quotation_pending": {
      const list = await QuotationSODataService.getPendingQuotations();
      return `PENDING QUOTATIONS (${list.length}):\n${formatListForReply(list, "quotation")}`;
    }
    case "quotation_expired": {
      const list = await QuotationSODataService.getExpiredQuotations();
      return `EXPIRED QUOTATIONS (${list.length}):\n${formatListForReply(list, "quotation")}`;
    }
    case "quotation_by_customer": {
      const list = await QuotationSODataService.getQuotationsByCustomer(intent.param!);
      return `QUOTATIONS FOR "${intent.param}" (${list.length}):\n${formatListForReply(list, "quotation")}`;
    }
    case "quotation_by_salesperson": {
      const list = await QuotationSODataService.getQuotationsBySalesPerson(intent.param!);
      return `QUOTATIONS BY "${intent.param}" (${list.length}):\n${formatListForReply(list, "quotation")}`;
    }
    case "quotation_recent": {
      const list = await QuotationSODataService.getRecentQuotations(10);
      return `RECENT QUOTATIONS:\n${formatListForReply(list, "quotation")}`;
    }
    case "quotation_high_priority": {
      const list = await QuotationSODataService.getHighPriorityQuotations();
      return `HIGH PRIORITY QUOTATIONS (${list.length}):\n${formatListForReply(list, "quotation")}`;
    }
    case "quotation_summary": {
      const summary = await QuotationSODataService.getQuotationSummary();
      if (!summary.length) return "No quotations found.";
      return (
        "QUOTATION SUMMARY:\n" +
        summary
          .map(
            (s: { status: string; count: string; total_value: string }) =>
              `  ${s.status}: ${s.count} quotations | Value: ${s.total_value ?? "0"}`
          )
          .join("\n")
      );
    }
    case "invoice_by_number": {
      const so = await QuotationSODataService.getSalesOrderByInvoiceReference(intent.param!);
      if (!so) return "Invoice not found.";
      const itemIds = (so.items || []).map((i) => i.id);
      const [atts, jobs] = await Promise.all([
        itemIds.length
          ? QuotationSODataService.getSalesOrderItemAttachments(so.id, itemIds)
          : Promise.resolve([]),
        itemIds.length
          ? QuotationSODataService.getSalesOrderJobs(so.id, itemIds)
          : Promise.resolve([]),
      ]);
      return formatSOFieldAnswer(so, "full_details", atts, jobs);
    }
    case "so_by_number": {
      const so = await QuotationSODataService.getSalesOrderByNumber(intent.param!);
      if (!so) return "Sales order not found.";
      const itemIds = (so.items || []).map((i) => i.id);
      const [atts, jobs] = await Promise.all([
        itemIds.length
          ? QuotationSODataService.getSalesOrderItemAttachments(so.id, itemIds)
          : Promise.resolve([]),
        itemIds.length
          ? QuotationSODataService.getSalesOrderJobs(so.id, itemIds)
          : Promise.resolve([]),
      ]);
      return formatSOFieldAnswer(so, "full_details", atts, jobs);
    }
    case "so_open": {
      const list = await QuotationSODataService.getOpenSalesOrders();
      return `OPEN SALES ORDERS (${list.length}):\n${formatListForReply(list, "so")}`;
    }
    case "so_unpaid": {
      const list = await QuotationSODataService.getUnpaidSalesOrders();
      return `UNPAID SALES ORDERS (${list.length}):\n${formatListForReply(list, "so")}`;
    }
    case "so_by_customer": {
      const list = await QuotationSODataService.getSalesOrdersByCustomer(intent.param!);
      return `SALES ORDERS FOR "${intent.param}" (${list.length}):\n${formatListForReply(list, "so")}`;
    }
    case "so_by_salesperson": {
      const list = await QuotationSODataService.getSalesOrdersBySalesPerson(intent.param!);
      return `SALES ORDERS BY "${intent.param}" (${list.length}):\n${formatListForReply(list, "so")}`;
    }
    case "so_overdue": {
      const list = await QuotationSODataService.getOverdueSalesOrders();
      return `OVERDUE SALES ORDERS (${list.length}):\n${formatListForReply(list, "so")}`;
    }
    case "so_summary": {
      const summary = await QuotationSODataService.getSalesOrderSummary();
      if (!summary.length) return "No sales orders found.";
      return (
        "SALES ORDER SUMMARY:\n" +
        summary
          .map(
            (s: { status: string; count: string; total_value: string }) =>
              `  ${s.status}: ${s.count} orders | Value: ${s.total_value ?? "0"}`
          )
          .join("\n")
      );
    }
    default:
      return "";
  }
}

/** Deterministic answers — skip Ollama when formatted data is sufficient. */
export async function tryQuotationSOFastAnswer(
  message: string,
  intent: QuotationSOIntent,
  history: Array<{ role: string; content: string }> = []
): Promise<string | null> {
  const normalized = normalizeAiMessage(message);
  const sessionCtx = buildSessionContextFromHistory(history);

  if (intent.type === "invoice_by_number" && intent.param) {
    const so = await QuotationSODataService.getSalesOrderByInvoiceReference(intent.param);
    if (!so) return "Invoice not found.";
    sessionCtx.lastSONumber = so.sales_order_number;
    const { reply } = await handleSOQuery(normalized, sessionCtx);
    return reply;
  }

  if (intent.type === "so_by_number" && intent.param) {
    sessionCtx.lastSONumber = intent.param;
    const { reply } = await handleSOQuery(normalized, sessionCtx);
    return reply;
  }

  if (intent.type === "quotation_by_number" && intent.param) {
    sessionCtx.lastQuotationNumber = intent.param;
    const { reply } = await handleQuotationQuery(normalized, sessionCtx);
    return reply;
  }

  const context = await buildQuotationSOContext(intent);
  if (!context) return null;

  if (context === "Quotation not found." || context === "Sales order not found.") {
    return context;
  }

  const q = message.toLowerCase();

  if (intent.type === "quotation_by_number") {
    if (/(status|accepted|approved|expired|pending)/.test(q)) {
      const statusLine = context.split("\n").find((l) => l.startsWith("Status:"));
      const expiryLine = context.split("\n").find((l) => l.includes("Expires:"));
      if (statusLine) return [statusLine, expiryLine].filter(Boolean).join("\n");
    }
    if (/(total|price|how much|amount)/.test(q)) {
      const totalLine = context.split("\n").find((l) => l.includes("Subtotal:"));
      if (totalLine) return totalLine;
    }
    if (/(items?|lines?|what.*in)/.test(q)) {
      const itemsStart = context.indexOf("ITEMS (");
      if (itemsStart >= 0) return context.slice(itemsStart);
    }
  }

  if (
    intent.type.endsWith("_summary") ||
    intent.type.endsWith("_pending") ||
    intent.type.endsWith("_expired") ||
    intent.type.endsWith("_open") ||
    intent.type.endsWith("_unpaid") ||
    intent.type.endsWith("_overdue") ||
    intent.type.endsWith("_recent") ||
    intent.type.endsWith("_priority") ||
    intent.type.endsWith("_customer") ||
    intent.type.endsWith("_salesperson")
  ) {
    return context;
  }

  return null;
}

export async function handleQuotationSOQuery(
  userMessage: string,
  intent?: QuotationSOIntent,
  history: Array<{ role: string; content: string }> = [],
  recentHistory: Array<{ contextType: string }> = []
): Promise<{
  context: string;
  systemPrompt: string;
  intent: QuotationSOIntent;
  contextType: AiContextType;
}> {
  const resolvedIntent =
    intent ?? resolveQuotationSOIntent(userMessage, history, recentHistory);
  const context =
    resolvedIntent.type === "unknown" ? "" : await buildQuotationSOContext(resolvedIntent);

  const systemPrompt =
    resolvedIntent.type === "so_by_number" || resolvedIntent.type === "invoice_by_number"
      ? SO_FOCUSED_SYSTEM_PROMPT
      : QUOTATION_SO_SYSTEM_PROMPT;

  return {
    context,
    systemPrompt,
    intent: resolvedIntent,
    contextType: contextTypeForIntent(resolvedIntent),
  };
}

export { detectSOFieldIntent, extractSONumber, handleSOQuery } from "./salesOrderFieldIntelligence";
