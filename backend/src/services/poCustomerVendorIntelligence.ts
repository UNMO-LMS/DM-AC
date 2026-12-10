import { AiContextType } from "../entity/AiChatHistory";
import { normalizeAiMessage } from "./aiMessageNormalizer";
import {
  extractCustomerCode,
  extractCustomerNameFromMessage,
  extractBareCustomerNameCandidate,
  extractNameFirstCustomerCandidate,
  formatCustomerAmbiguousReply,
  formatCustomerSuggestionsReply,
  formatCustomerMasterAnswer,
  handleCustomerMasterQuery,
  isCustomerMasterQuestion,
  detectCustomerMasterFieldIntent,
  isCustomerRelationshipQuestion,
  customerRelationshipScopeDeclineReply,
} from "./customerMasterFieldIntelligence";
import {
  CUSTOMER_MODULE_FAST_REPLY_INTENTS,
  customerModuleHelpReply,
  detectCustomerModuleIntent,
  isCustomerModuleQuestion,
} from "./customerModuleIntelligence";
import { detectCustomerFilterIntent } from "./customerFilterIntelligence";
import {
  CUSTOMER_CHAT_NAME_PROMPT,
  customerChatListLine,
  customerChatLabel,
} from "./aiCustomerChatDisplay";
import { isConversationalEntityTopic } from "./aiFuzzyNameMatch";
import {
  AI_LIST_PAGE_SIZE,
  advanceListContext,
  extractCustomerStatusFilter,
  formatListPageHeader,
  isAmbiguousEntityCountFollowUp,
  isAmbiguousEntityFollowUp,
  isDisambiguationSelectionFollowUp,
  pickDisambiguationCandidate,
  type AiLastListContext,
  type AiListEntity,
  type AiListMode,
  type AiTopicEntity,
  type CustomerSessionFocus,
} from "./aiListPagination";
import { mergeCustomerSessionFocus } from "./customerSessionContext";
import { formatCustomersCsvDownloadReply } from "./customersCsvExport";
import {
  formatCustomerListForReply,
  formatPOListForReply,
  formatVendorListForReply,
  PoCustomerVendorDataService,
  formatDate,
} from "./poCustomerVendorContextBuilder";
import {
  extractPONumber,
  formatPOFieldAnswer,
  handlePOQuery,
  isPOFieldQuestion,
  PO_FOCUSED_SYSTEM_PROMPT,
  PoSessionContext,
} from "./purchaseOrderFieldIntelligence";
import {
  extractVendorCode,
  extractVendorNameFromMessage,
  formatVendorFieldAnswer,
  handleVendorQuery,
  isVendorMasterQuestion,
  isVendorPurchaseOrderQuestion,
  detectVendorFieldIntent,
  formatVendorAmbiguousReply,
  formatVendorSuggestionsReply,
} from "./vendorFieldIntelligence";

export type PcvIntentType =
  | "po_by_number"
  | "po_open"
  | "po_received"
  | "po_by_vendor"
  | "po_summary"
  | "po_list"
  | "customer_by_name"
  | "customer_by_code"
  | "customer_by_email"
  | "customer_by_phone"
  | "customer_search"
  | "customer_list"
  | "customer_count"
  | "customer_export"
  | "customer_discuss"
  | "customer_relationship_decline"
  | "customer_help_create"
  | "customer_help_edit"
  | "customer_help_fields"
  | "customer_help_sync"
  | "customer_help_workflow"
  | "customer_help_deactivate"
  | "customer_analytics_credit"
  | "customer_analytics_tier"
  | "customer_help_export"
  | "customer_help_import"
  | "customer_help_search"
  | "customer_help_ui"
  | "customer_help_profile"
  | "customer_help_audit"
  | "customer_help_remove"
  | "customer_help_duplicates"
  | "customer_analytics_duplicates"
  | "customer_analytics_incomplete"
  | "customer_analytics_status_breakdown"
  | "customer_analytics_recent"
  | "customer_analytics_oldest"
  | "customer_analytics_location"
  | "customer_analytics_activity_decline"
  | "customer_filter_list"
  | "customer_filter_count"
  | "vendor_analytics_leadtime"
  | "vendor_analytics_fulfillment"
  | "vendor_by_name"
  | "vendor_by_code"
  | "vendor_by_email"
  | "vendor_by_phone"
  | "vendor_search"
  | "vendor_list"
  | "vendor_count"
  | "vendor_export"
  | "vendor_discuss"
  | "vendor_help_create"
  | "vendor_help_edit"
  | "vendor_help_fields"
  | "vendor_help_sync"
  | "vendor_help_workflow"
  | "vendor_help_deactivate"
  | "unknown";

export interface PcvIntent {
  type: PcvIntentType;
  param?: string;
}

export const PCV_SYSTEM_PROMPT = `You are AmpraCore's ERP assistant for Purchase Orders, Customers, and Vendors.
Use only LIVE DATA — never invent values.
Show PO numbers as PO#xxxxx and vendor codes in responses. Do not show internal customer IDs (CUST-xxxx) in chat — use customer names only.
Keep answers concise (max 8 lines unless listing records).`;

export function extractVendorNameFromConversation(
  history: Array<{ role: string; content: string }>
): string | null {
  for (const entry of [...history].reverse()) {
    const content = entry.content || "";
    const labeled = content.match(/\bVENDOR:\s*\S+\s+—\s+(.+)/i);
    if (labeled?.[1]) return labeled[1].split("\n")[0].trim();
    const dashed = content.match(/\bVEND-\S+\s+—\s+(.+)/i);
    if (dashed?.[1]) return dashed[1].split("\n")[0].trim();
  }
  return null;
}

export function buildPcvSessionContext(
  history: Array<{ role: string; content: string }>,
  topicFocus?: CustomerSessionFocus | null
): PoSessionContext {
  const merged = mergeCustomerSessionFocus(history, topicFocus);
  return {
    lastPONumber: extractPORefFromConversation(history) ?? undefined,
    lastCustomerCode: extractCustomerRefFromConversation(history) ?? undefined,
    lastCustomerName: merged.lastCustomerName,
    lastVendorCode: extractVendorRefFromConversation(history) ?? undefined,
    lastVendorName: extractVendorNameFromConversation(history) ?? undefined,
  };
}

export function extractPORefFromConversation(
  history: Array<{ role: string; content: string }>
): string | null {
  const patterns = [
    /PURCHASE ORDER:\s*(PO[#\s-]*\d+)/i,
    /Purchase Order\s*(PO[#\s-]*\d+)/i,
    /\b(PO#\d+)\b/i,
  ];
  for (const entry of [...history].reverse()) {
    for (const pattern of patterns) {
      const m = (entry.content || "").match(pattern);
      if (m?.[1]) return m[1].replace(/\s/g, "").replace(/^PO-/i, "PO#");
    }
  }
  return null;
}

export function extractCustomerRefFromConversation(
  history: Array<{ role: string; content: string }>
): string | null {
  for (const entry of [...history].reverse()) {
    const m = (entry.content || "").match(/\b(CUST[-\w]+)\b/i);
    if (m?.[1]) return m[1].toUpperCase();
  }
  return null;
}

export function extractVendorRefFromConversation(
  history: Array<{ role: string; content: string }>
): string | null {
  for (const entry of [...history].reverse()) {
    const content = entry.content || "";
    const qb = content.match(/\b(QB-\d+)\b/i);
    if (qb?.[1]) return qb[1].toUpperCase();
    const code = content.match(/^([A-Z0-9]{4,20})\s+—/);
    if (code?.[1] && !code[1].startsWith("PO") && !code[1].startsWith("CUST")) {
      return code[1];
    }
  }
  return null;
}

export function hasRecentPcvContext(
  recentHistory: Array<{ contextType: string }>
): "purchase_order" | "customer" | "vendor" | null {
  for (const turn of [...recentHistory].reverse()) {
    if (turn.contextType === "purchase_order") return "purchase_order";
    if (turn.contextType === "customer") return "customer";
    if (turn.contextType === "vendor") return "vendor";
  }
  return null;
}

function mentionsPurchaseContext(msg: string): boolean {
  return (
    /\b(purchase\s+orders?|\bpos?\b|purchases?)\b/i.test(msg) ||
    /(created\s+for|registered\s+any|any\s+po\b)/i.test(msg)
  );
}

export function detectPcvIntent(userMessage: string): PcvIntent {
  const normalized = normalizeAiMessage(userMessage);
  const msg = normalized.toLowerCase().trim();

  const poRef = extractPONumber(normalized);
  const custCode = extractCustomerCode(normalized);
  const vendorCode = extractVendorCode(normalized);
  const custName = extractCustomerNameFromMessage(normalized);
  const vendorName = extractVendorNameFromMessage(normalized);

  const emailMatch = msg.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/);
  if (emailMatch) {
    if (/\b(vendor|supplier)\b/i.test(msg)) {
      return { type: "vendor_by_email", param: emailMatch[0].trim() };
    }
    return { type: "customer_by_email", param: emailMatch[0].trim() };
  }

  const phoneMatch = msg.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{2,5}\)?[-.\s]?\d{3,5}[-.\s]?\d{3,5}/);
  if (phoneMatch && phoneMatch[0].replace(/\D/g, "").length >= 7 && /\b(phone|mobile|number|call|contact)\b/i.test(msg)) {
    if (/\b(vendor|supplier)\b/i.test(msg)) {
      return { type: "vendor_by_phone", param: phoneMatch[0].trim() };
    }
    return { type: "customer_by_phone", param: phoneMatch[0].trim() };
  }

  const mentionsPO = mentionsPurchaseContext(msg) && !/\bjob\b/i.test(msg);
  const mentionsCustomer = /\bcustomers?\b/i.test(msg) && !/\b(sales\s+order|quotation)\s+\d/i.test(msg);
  const mentionsVendor = /\b(vendors?|suppliers?)\b/i.test(msg);

  const isVendorExistence = msg.match(/^is\s+(.+?)\s+a\s+(?:vendor|supplier)\s*\??$/i);
  if (isVendorExistence?.[1]) {
    return { type: "vendor_by_name", param: isVendorExistence[1].trim() };
  }

  if (poRef && /\bstats?\b/i.test(msg)) {
    return { type: "po_summary" };
  }

  if (poRef && isPOFieldQuestion(normalized)) {
    return { type: "po_by_number", param: poRef };
  }

  if (
    mentionsVendor &&
    mentionsPO &&
    vendorName &&
    !/^(on|for|from|by|the|a|an|our|list|all)$/i.test(vendorName) &&
    !/\b(workflow|process|help|how\s+to|guide)\b/i.test(msg)
  ) {
    return { type: "po_by_vendor", param: vendorName };
  }
  if (isVendorPurchaseOrderQuestion(normalized) && vendorName) {
    return { type: "po_by_vendor", param: vendorName };
  }

  if (poRef && mentionsPO) {
    return { type: "po_by_number", param: poRef };
  }
  if (poRef && !mentionsCustomer && !mentionsVendor) {
    return { type: "po_by_number", param: poRef };
  }

  if (mentionsPO && mentionsVendor && /(which|who|top|most|fulfillment|stats|breakdown|volume)/i.test(msg)) {
    return { type: "vendor_analytics_fulfillment" };
  }

  const leadTimeForVendor = msg.match(/\blead\s+time\s+for\s+(?:vendor|supplier)\s+(.+?)\s*$/i);
  if (leadTimeForVendor?.[1]) {
    return { type: "vendor_by_name", param: leadTimeForVendor[1].trim() };
  }

  if (mentionsPO) {
    if (
      /\bpurchase\s+orders?\b/.test(msg) &&
      /\bcustomers?\b/.test(msg) &&
      !/\b(vendors?|suppliers?)\b/.test(msg) &&
      !/\b(how\s+(?:do|to|does|can)|workflow|process|connect|link)\b/i.test(msg)
    ) {
      return { type: "customer_relationship_decline" };
    }
    const openPosFor = msg.match(/\bopen\s+pos?\s+for\s+(.+)/i);
    if (openPosFor?.[1]) return { type: "po_by_vendor", param: openPosFor[1].trim() };
    if (/(open|pending|draft|outstanding)/.test(msg) && !mentionsVendor && !/\bfor\s+[a-z]/i.test(msg)) {
      return { type: "po_open" };
    }
    if (/(received|receipt)/.test(msg) && !mentionsVendor) return { type: "po_received" };
    if (/(summary|count|how many|stats)/.test(msg) && !mentionsVendor) return { type: "po_summary" };
    const allPosFrom = msg.match(/\b(?:all\s+)?pos?\s+from\s+(.+)/i);
    if (allPosFrom?.[1]) return { type: "po_by_vendor", param: allPosFrom[1].trim() };
    const byVendor = msg.match(
      /purchase\s+orders?\s+(?:for|from|by)\s+(?:vendor|supplier)\s+(.+)/i
    );
    if (byVendor) return { type: "po_by_vendor", param: byVendor[1].trim() };
    const byVendorLoose = msg.match(/purchase\s+orders?\s+(?:for|from|by)\s+(.+)/i);
    if (byVendorLoose) return { type: "po_by_vendor", param: byVendorLoose[1].trim() };
  }

  // Procedural / How-To guidance for new users
  if (/\b(how\s+to|how\s+do\s+i|where\s+do\s+i|can\s+i)\s+(?:create|add|register|new)\s+(?:a\s+)?(?:new\s+)?customers?\b/i.test(msg) ||
      /\b(create|add|new)\s+customers?\s+(?:process|steps|guide|how\s+to)\b/i.test(msg)) {
    return { type: "customer_help_create" };
  }
  if (/\b(how\s+to|how\s+do\s+i|where\s+do\s+i|can\s+i)\s+(?:edit|update|change|modify)\s+(?:a\s+)?customers?\b/i.test(msg)) {
    return { type: "customer_help_edit" };
  }
  if (/\b(how\s+to|how\s+do\s+i|can\s+i)\s+(?:deactivate|delete|remove|inactivate)\s+(?:a\s+)?customers?\b/i.test(msg) ||
      /\b(active|inactive|pending)\s+status\s+(?:meaning|difference|types)\b/i.test(msg)) {
    return { type: "customer_help_deactivate" };
  }
  if (/\b(what\s+fields|what\s+information|schema|profile\s+fields)\b.*\bcustomers?\b/i.test(msg) ||
      /\bcustomers?\s+(?:code|id|fields|attributes|schema)\s+(?:format|generated|meaning|what\s+is|do\s+we\s+store)\b/i.test(msg)) {
    return { type: "customer_help_fields" };
  }
  if (/\b(xero|quickbooks|accounting|sync)\b.*\bcustomers?\b/i.test(msg) ||
      /\bcustomers?\b.*\b(xero|quickbooks|accounting|sync)\b/i.test(msg)) {
    return { type: "customer_help_sync" };
  }
  if ((/\b(workflow|process|link|connect|sales\s+orders?|quotations?|jobs?)\b.*\bcustomers?\b/i.test(msg) ||
      /\bcustomers?\b.*\b(workflow|process|link|connect|sales\s+orders?|quotations?|jobs?)\b/i.test(msg)) &&
      !/\bjob\s*#?\d+/i.test(msg)) {
    return { type: "customer_help_workflow" };
  }

  const moduleIntent = detectCustomerModuleIntent(normalized);
  if (moduleIntent) {
    return { type: moduleIntent.type as PcvIntentType, param: moduleIntent.param };
  }

  const filterIntent = detectCustomerFilterIntent(normalized);
  if (filterIntent) {
    return {
      type: filterIntent.type as PcvIntentType,
      param: JSON.stringify({ filters: filterIntent.filters, label: filterIntent.label }),
    };
  }

  // Procedural / How-To guidance for Vendors
  if (/\b(how\s+to|how\s+do\s+i|where\s+do\s+i|can\s+i)\s+(?:create|add|register|new)\s+(?:a\s+)?(?:new\s+)?(?:vendors?|suppliers?)\b/i.test(msg) ||
      /\b(create|add|new)\s+(?:vendors?|suppliers?)\s+(?:process|steps|guide|how\s+to)\b/i.test(msg)) {
    return { type: "vendor_help_create" };
  }
  if (/\b(how\s+to|how\s+do\s+i|where\s+do\s+i|can\s+i)\s+(?:edit|update|change|modify)\s+(?:a\s+)?(?:vendors?|suppliers?)\b/i.test(msg)) {
    return { type: "vendor_help_edit" };
  }
  if (/\b(how\s+to|how\s+do\s+i|can\s+i)\s+(?:deactivate|delete|remove|inactivate)\s+(?:a\s+)?(?:vendors?|suppliers?)\b/i.test(msg)) {
    return { type: "vendor_help_deactivate" };
  }
  if (/\b(what\s+fields|what\s+information|schema|profile\s+fields|attributes)\b.*\b(?:vendors?|suppliers?)\b/i.test(msg) ||
      /\b(?:vendors?|suppliers?)\s+(?:code|id|fields|attributes|schema)\s+(?:format|generated|meaning|what\s+is|do\s+we\s+store)\b/i.test(msg) ||
      /\bvendor\s+schema\b/i.test(msg)) {
    return { type: "vendor_help_fields" };
  }
  if (/\b(xero|quickbooks|accounting|sync)\b.*\b(?:vendors?|suppliers?)\b/i.test(msg) ||
      /\b(?:vendors?|suppliers?)\b.*\b(xero|quickbooks|accounting|sync)\b/i.test(msg)) {
    return { type: "vendor_help_sync" };
  }
  if (/\b(workflow|process|link|connect|purchase\s+orders?|pos?)\b.*\b(?:vendors?|suppliers?)\b/i.test(msg) ||
      /\b(?:vendors?|suppliers?)\b.*\b(workflow|process|link|connect|purchase\s+orders?|pos?)\b/i.test(msg)) {
    return { type: "vendor_help_workflow" };
  }

  // Customer ↔ SO/PO relationship queries — out of scope until dedicated module AI work
  if (isCustomerRelationshipQuestion(normalized)) {
    return { type: "customer_relationship_decline" };
  }

  // ── DYNAMIC ANALYTICS INTENTS ──────────────────────────────────────────────
  // Customer Credit Limit Analytics & Utilization
  if (
    /\b(credit\s*(?:utilization|limit|used|exceeded|over|available))\b.*\bcustomers?\b/i.test(msg) ||
    /\bcustomers?\b.*\b(credit\s*(?:utilization|exceeded|near|over|limit))\b/i.test(msg) ||
    /\bwhich\s+customers?\s+(?:have\s+)?(?:exceeded|over|reached|used)\s+(?:their\s+)?credit/i.test(msg) ||
    /\bcredit\s+(?:limit\s+)?utilization\b/i.test(msg)
  ) {
    return { type: "customer_analytics_credit" };
  }

  // Customer Tier & Average Order Value (AOV) Breakdown
  if (
    /\b(average\s+order\s+value|aov|spend\s+per\s+tier|tier\s+breakdown|revenue\s+by\s+tier)\b/i.test(msg) ||
    /\bcustomers?\s+(?:by\s+)?tier\s+(?:breakdown|analytics|performance|aov|average)\b/i.test(msg)
  ) {
    return { type: "customer_analytics_tier" };
  }

  // Vendor Lead Time Analytics & Comparison (aggregate only — not single-vendor lookup)
  if (
    !/\blead\s+time\s+for\s+(?:vendor|supplier)\s+/i.test(msg) &&
    (
      /\b(vendor|supplier)\s+lead\s+time\s+(?:comparison|analysis|breakdown|average|stats)\b/i.test(msg) ||
      /\b(shortest|longest|average)\s+lead\s+time\b.*\b(vendors?|suppliers?)\b/i.test(msg) ||
      /\blead\s+times?\s+(?:for|across)\s+(?:all\s+)?(?:vendors?|suppliers?)\b/i.test(msg)
    )
  ) {
    const specialityMatch = msg.match(/(?:for|in)\s+([a-zA-Z0-9\s-]{2,30})\s+(?:vendors?|suppliers?|speciality)/i);
    return { type: "vendor_analytics_leadtime", param: specialityMatch?.[1]?.trim() };
  }

  // Vendor PO Fulfillment & Open Volume Analytics
  if (
    /\b(vendor|supplier)\s+(?:fulfillment|open\s+orders?|pending\s+pos?|po\s+volume)\b/i.test(msg) ||
    /\bwhich\s+(?:vendors?|suppliers?)\s+have\s+(?:the\s+)?most\s+(?:open|pending)\s*(?:pos?|orders?)\b/i.test(msg) ||
    /\b(vendors?|suppliers?)\s+with\s+(?:open|pending)\s+(?:pos?|purchase\s+orders?)\b/i.test(msg)
  ) {
    return { type: "vendor_analytics_fulfillment" };
  }

  // Top Customers by spend
  if (
    /\b(top|highest|most|biggest|largest|best)\b.*\bcustomers?\b.*\b(spend|spending|revenue|orders?|purchases?)\b/i.test(msg) ||
    /\bcustomers?\b.*\b(top|highest|most|biggest)\b.*\b(spend|revenue|orders?)\b/i.test(msg) ||
    /\b(rank|compare|sort|order)\b.*\bcustomers?\b/i.test(msg) ||
    /\bwhich\s+customer\b.*\b(bought|spent|purchased|ordered)\s+the\s+most\b/i.test(msg) ||
    /\bcustomer\s+with\s+(highest|most|largest)\b/i.test(msg)
  ) {
    return { type: "customer_search", param: "analytics_top_spend" };
  }

  // Top Vendors by spend
  if (
    /\b(top|highest|most|biggest|largest|best)\b.*\b(vendors?|suppliers?)\b.*\b(spend|spending|orders?|purchases?|pos?)\b/i.test(msg) ||
    /\b(vendors?|suppliers?)\b.*\b(top|highest|most|biggest)\b.*\b(spend|orders?|pos?)\b/i.test(msg) ||
    /\b(rank|compare|sort)\b.*\b(vendors?|suppliers?)\b/i.test(msg) ||
    /\bwhich\s+(vendor|supplier)\b.*\b(most|highest|largest)\b/i.test(msg) ||
    /\bwhich\s+(vendor|supplier)\s+do\s+we\s+(buy|order|purchase)\s+from\s+most\b/i.test(msg) ||
    /\b(vendor|supplier)\s+(performance|comparison|benchmark)\b/i.test(msg) ||
    /\bwhat\s+vendor\b.*\b(most|highest|largest)\b/i.test(msg) ||
    /\bwhich\s+supplier\b.*\b(most|highest)\b/i.test(msg)
  ) {
    return { type: "vendor_search", param: "analytics" };
  }

  // ── PURCHASING SUMMARY with name fragment ("total purchases for tabin", "revenue from X") ──
  if (
    /\b(what\s+is|what's|whats)\s+(?:[a-z\s]+?)?(?:total\s+)?(purchases?|purchasing|spend|spending|revenue)\b/i.test(msg) ||
    /\b(revenue|income|spend|spending|purchases?)\s+from\b/i.test(msg) ||
    /\bpurchasing\s+history\s+(for|of)\b/i.test(msg) ||
    /\btotal\s+purchases?\s+(?:for|of|by)\b/i.test(msg) ||
    /\bwhat\b.*\btotal\s+(purchases?|purchasing|spend|revenue)\b/i.test(msg)
  ) {
    const nameForSummary =
      msg.match(/(?:revenue|spend|spending|purchases?|purchasing)\s+from\s+([a-zA-Z][a-zA-Z\s.'-]{1,60}?)(?:\?|$)/i)?.[1] ||
      msg.match(/(?:for|of|by)\s+(?:customer\s+)?([a-zA-Z][a-zA-Z\s.'-]{1,60}?)(?:(?:'s)?\s+(?:total|purchases?|spend|purchasing|history))?(?:\?|$)/i)?.[1];
    const cleanedForSummary = nameForSummary?.trim().replace(/\b(total|purchases?|spend|spending|purchasing|history|revenue)\b.*/i, "").trim();
    if (cleanedForSummary && cleanedForSummary.length > 1 && !/^(the|a|an|our|this|all|list)$/i.test(cleanedForSummary)) {
      return { type: "customer_by_name", param: cleanedForSummary };
    }
    // Also match: "what is tabin noor total purchases" (name THEN total purchases)
    const nameBeforePurchases = msg.match(/^(?:what\s+is\s+)?([a-zA-Z][a-zA-Z\s.'-]{1,50}?)(?:'s)?\s+total\s+(?:purchases?|purchasing|spend|spending|revenue)\s*\??$/i)?.[1];
    const cleanedBefore = nameBeforePurchases?.trim().replace(/\b(total|purchases?|spend|spending|revenue)\b.*/i, "").trim();
    if (cleanedBefore && cleanedBefore.length > 1 && !/^(the|a|an|our|this|all|list|what|is)$/i.test(cleanedBefore)) {
      return { type: "customer_by_name", param: cleanedBefore };
    }
  }

  // ── OPEN ORDERS for customer ("does tabin have open orders") ──
  if (/\b(open|pending|active|outstanding)\s*(orders?|sos?|sales\s+orders?)\b/i.test(msg)) {
    // Patterns: "does X have open orders", "X has open orders", "tabin's open orders"
    const m =
      msg.match(/\bdoes\s+((?:\w+\s+){1,5}?)have\s+(?:any\s+)?(?:open|pending|active|outstanding)/i) ||
      msg.match(/\bhas\s+((?:\w+\s+){1,5}?)(?:any\s+)?(?:open|pending|active|outstanding)/i) ||
      msg.match(/\b((?:[A-Z]\w+\s*){1,4})(?:'s)?\s+(?:open|pending|active|outstanding)\s*(?:orders?|sos?)/);
    const name = m?.[1]?.trim().replace(/\s*(have|has|got|any)\s*$/i, "").trim();
    if (name && name.length > 1 && !/^(we|our|the|a|an|all|which|how|show|list|customers?|vendors?)$/i.test(name)) {
      return { type: "customer_by_name", param: name };
    }
  }

  // ── CREDIT LIMIT queries ("customer credit limit", "tabin credit limit", "what is amelia's credit limit") ──
  if (/\b(credit\s*limit|credit\s*used|credit\s*balance|credit\s*available)\b/i.test(msg)) {
    const nameForCredit =
      msg.match(/(?:credit\s*limit|credit\s*used|credit\s*balance)\s+(?:for|of)?\s*([a-zA-Z][a-zA-Z\s.'-]{1,60}?)(?:\?|$)/i)?.[1] ||
      msg.match(/([a-zA-Z][a-zA-Z\s.'-]{1,60}?)(?:'s)?\s+(?:credit\s*limit|credit\s*used|credit\s*balance)/i)?.[1];
    const cleanedCredit = nameForCredit?.trim().replace(/\b(credit|limit|used|balance|available)\b.*/i, "").trim();
    if (cleanedCredit && cleanedCredit.length > 1 && !/^(customer|the|a|an|our|this)$/i.test(cleanedCredit)) {
      return { type: "customer_by_name", param: cleanedCredit };
    }
    // bare "customer credit limit" without name → list intent to show all
    if (/\bcustomers?\b/i.test(msg)) return { type: "customer_list" };
  }

  // ── VENDOR name-only (no vendor keyword, bare name like "saxd email" or "acme details") ──
  // Route to vendor when name doesn't resolve as customer but may be a vendor
  // (handled downstream; we just need to NOT lose it as unknown)

  // Conversational framing — never dump the full list (unless explicit vendor lookup)
  const tellMeVendor = msg.match(/\btell\s+me\s+(?:about|everything\s+about)\s+(?:vendor|supplier)\s+(.+)/i);
  if (tellMeVendor?.[1]) {
    return { type: "vendor_by_name", param: tellMeVendor[1].replace(/[?.!]+$/, "").trim() };
  }
  if (isConversationalEntityTopic(normalized)) {
    if (/\b(vendors?|suppliers?)\b/i.test(msg)) return { type: "vendor_discuss" };
    return { type: "customer_discuss" };
  }

  // Exact customer codes bypass name/fuzzy matching entirely
  if (custCode) {
    return { type: "customer_by_code", param: custCode };
  }
  if (vendorCode && !mentionsPO) {
    return { type: "vendor_by_code", param: vendorCode };
  }

  // Broad entity list detection — loose matching (list-verb + entity anywhere in message)
  // Takes priority over name-extraction to prevent trailing words like "list" being treated as names
  const hasCustomerCountIntent =
    /\b(how\s+many|number\s+of|count\s+of|total\s+number\s+of)\b.*\bcustomers?\b/i.test(msg) ||
    /\bcustomers?\b.*\b(how\s+many|in\s+total|count)\b/i.test(msg) ||
    /\b(count\s+(?:our|the)?\s*customers?)\b/i.test(msg) ||
    /\b(do we have|are there)\s+(?:more\s+than|less\s+than|over|under)?\s*\d+\s+customers\b/i.test(msg) ||
    /\bcustomer\s+count\b/i.test(msg) ||
    /\b(what's|whats|what\s+is)\s+(our\s+)?customer\s+count\b/i.test(msg);
  const hasVendorCountIntent =
    /\b(how\s+many|number\s+of|count\s+of|total\s+number\s+of)\b.*\b(vendors?|suppliers?)\b/i.test(msg) ||
    /\b(vendors?|suppliers?)\b.*\b(how\s+many|in\s+total|count)\b/i.test(msg) ||
    /\b(count\s+(?:our|the)?\s*(?:vendors?|suppliers?))\b/i.test(msg) ||
    /\bvendor\s+count\b/i.test(msg) ||
    /\b(what's|whats|what\s+is)\s+(?:our\s+)?vendor\s+count\b/i.test(msg) ||
    /\bvendor\s+count\s+please\b/i.test(msg) ||
    /\b(do we have|are there)\s+(?:more\s+than|less\s+than|over|under)?\s*\d+\s+(?:vendors?|suppliers?)\b/i.test(msg);
  const hasCustomerExportIntent =
    /\b(download|csv|export(?:ed|ing)?)\b.*\b(cus?t+o?m+e?r?s?|cuistomers?|custmers?)\b/i.test(msg) ||
    /\b(cus?t+o?m+e?r?s?|cuistomers?|custmers?)\b.*\b(download|csv|export(?:ed|ing)?)\b/i.test(msg) ||
    /\bcreate\s+a\s+download\s+button\b.*\bcustomers?\b/i.test(msg) ||
    /\bexport\s+customer\s+list\b/i.test(msg) ||
    /\bgive\s+me\s+cus?t+o?m+e?r?s?\s+as\s+csv\b/i.test(msg) ||
    /\bshow\s+me\s+cus?t+o?m+e?r?s?\s+csv\b/i.test(msg);
  const hasVendorExportIntent =
    /\b(download|csv|export)\b.*\b(vendors?|suppliers?)\b/i.test(msg) ||
    /\b(vendors?|suppliers?)\b.*\b(download|csv|export)\b/i.test(msg) ||
    /\bvendor\s+list\s+csv\b/i.test(msg);
  // Substring search pattern (e.g. Find customers whose name contains "Ali", Search for customers with "Muhammad" in their name)
  const searchContains =
    msg.match(/(?:find|search(?:\s+for)?)\s+customers?\s+(?:whose\s+name\s+contains|with|having)\s+["']([^"']+)["']\s*(?:in\s+their\s+name)?/i) ||
    msg.match(/(?:find|search(?:\s+for)?)\s+customers?\s+(?:whose\s+name\s+contains|with|having)\s+([A-Za-z0-9.'-]+)\s*(?:in\s+their\s+name)?/i);
  if (searchContains?.[1]) {
    return { type: "customer_search", param: searchContains[1].replace(/["']/g, "").trim() };
  }

  // Flexible Attribute / Filter searches (e.g. "show premium customers", "tier 1 customers", "customers in London", "aerospace industry customers")
  const tierMatch = msg.match(/\b(premium|gold|silver|bronze|vip|tier\s*\d+|category\s+[a-z0-9]+)\b.*\bcustomers?\b/i) ||
                    msg.match(/\bcustomers?\b.*\b(premium|gold|silver|bronze|vip|tier\s*\d+)\b/i);
  if (tierMatch) {
    const term = tierMatch[1].replace(/customers?/i, "").trim();
    return { type: "customer_search", param: term };
  }

  const industryMatch = msg.match(/\b([a-z0-9.'-]+)\s+industry\s+customers?\b/i) ||
                        msg.match(/\bcustomers?\b\s+in\s+([a-z0-9.'-]+)\s+industry\b/i);
  if (industryMatch?.[1]) {
    return { type: "customer_search", param: industryMatch[1].trim() };
  }

  const locationMatch = msg.match(/\bcustomers?\s+(?:in|located\s+in|from)\s+([a-z0-9\s.'-]+)/i);
  if (locationMatch?.[1] && !/^(the|a|an|our|this|system|the\s+system|this\s+system|our\s+system|total|current|active|pending|inactive|all|list)$/i.test(locationMatch[1].trim())) {
    return { type: "customer_search", param: locationMatch[1].trim() };
  }

  const termsMatch = msg.match(/\b(net\s*\d+|cod|cash\s+on\s+delivery)\b.*\bcustomers?\b/i) ||
                     msg.match(/\bcustomers?\b.*\b(net\s*\d+|cod)\b/i);
  if (termsMatch?.[1]) {
    return { type: "customer_search", param: termsMatch[1].trim() };
  }

  const generalAttributeSearch = msg.match(/\b(?:find|search|filter)\s+customers?\s+(?:with|having|by|for)\s+(.+)/i);
  if (generalAttributeSearch?.[1]) {
    const term = generalAttributeSearch[1].replace(/[?.!]+$/, "").replace(/^(?:the|a|an)\s+/i, "").trim();
    if (
      term &&
      !/^(list|all|details|info|data|records?|missing|incomplete|their\s+status)$/i.test(term)
    ) {
      if (/\bmissing\b/i.test(term) || /\bincomplete\b/i.test(term)) {
        const field = /\bshipping\b/i.test(term)
          ? "shipping"
          : /\baddress/i.test(term)
            ? "address"
            : "any";
        return { type: "customer_analytics_incomplete", param: field };
      }
      return { type: "customer_search", param: term };
    }
  }

  // Flexible Vendor Attribute / Filter searches
  const vendorSearchContains =
    msg.match(/(?:find|search(?:\s+for)?)\s+(?:vendors?|suppliers?)\s+(?:whose\s+name\s+contains|with|having)\s+["']([^"']+)["']\s*(?:in\s+their\s+name)?/i) ||
    msg.match(/(?:find|search(?:\s+for)?)\s+(?:vendors?|suppliers?)\s+(?:whose\s+name\s+contains|with|having)\s+([A-Za-z0-9.'-]+)\s*(?:in\s+their\s+name)?/i);
  if (vendorSearchContains?.[1]) {
    return { type: "vendor_search", param: vendorSearchContains[1].replace(/["']/g, "").trim() };
  }

  // Direct vendor name lookup before specialty/tag filters (avoid "Global Machining" → machining specialty)
  const findVendorDirect = msg.match(/\b(?:find|show|get|lookup|look\s*up|search(?:\s+for)?)\s+(?:vendor|supplier)\s+([A-Za-z].+?)\s*$/i);
  if (findVendorDirect?.[1] && !/^(with|having|by|for|whose|all|list)\b/i.test(findVendorDirect[1])) {
    return { type: "vendor_by_name", param: findVendorDirect[1].trim() };
  }
  const namedSupplier = msg.match(/\b(?:do we have|have we got)\s+(?:a\s+)?(?:vendor|supplier)\s+named\s+(.+?)\s*\??$/i);
  if (namedSupplier?.[1]) {
    return { type: "vendor_by_name", param: namedSupplier[1].trim() };
  }

  const vendorFieldPossessive = msg.match(
    /\b(?:what\s+is|what's|whats|show|get)\s+(?:vendor|supplier)\s+(.+?)['']s\s+(?:email|phone|lead\s*time|address|payment\s+terms|specialit)/i
  );
  if (vendorFieldPossessive?.[1]) {
    return { type: "vendor_by_name", param: vendorFieldPossessive[1].trim() };
  }

  const vendorSpecialityMatch = msg.match(/\b(machining|electronics|metals?|packaging|fasteners?|plastics?|raw\s+materials?)\b.*\b(?:vendors?|suppliers?)\b/i) ||
                                msg.match(/\b(?:vendors?|suppliers?)\b.*\b(machining|electronics|metals?|packaging|fasteners?|plastics?|raw\s+materials?)\b/i);
  if (vendorSpecialityMatch) {
    const term = vendorSpecialityMatch[1].replace(/(?:vendors?|suppliers?)/i, "").trim();
    return { type: "vendor_search", param: term };
  }

  const vendorTagMatch = msg.match(/\b(preferred|certified|approved|tier\s*\d+|iso\d*)\b.*\b(?:vendors?|suppliers?)\b/i) ||
                         msg.match(/\b(?:vendors?|suppliers?)\b.*\b(preferred|certified|approved|tier\s*\d+|iso\d*)\b/i);
  if (vendorTagMatch) {
    const term = vendorTagMatch[1].replace(/(?:vendors?|suppliers?)/i, "").trim();
    return { type: "vendor_search", param: term };
  }

  const vendorLocationMatch = msg.match(/\b(?:vendors?|suppliers?)\s+(?:in|located\s+in|from)\s+([a-z0-9\s.'-]+)/i);
  if (
    vendorLocationMatch?.[1] &&
    !/^(the|a|an|our|this|system|total|current|active|pending|inactive|all|list)$/i.test(vendorLocationMatch[1].trim()) &&
    !/\b(the\s+)?system\b/i.test(vendorLocationMatch[1])
  ) {
    return { type: "vendor_search", param: vendorLocationMatch[1].trim() };
  }

  const vendorTermsMatch = msg.match(/\b(net\s*\d+|cod|cash\s+on\s+delivery)\b.*\b(?:vendors?|suppliers?)\b/i) ||
                           msg.match(/\b(?:vendors?|suppliers?)\b.*\b(net\s*\d+|cod)\b/i);
  if (vendorTermsMatch?.[1]) {
    return { type: "vendor_search", param: vendorTermsMatch[1].trim() };
  }

  const generalVendorSearch = msg.match(/\b(?:find|search|filter)\s+(?:vendors?|suppliers?)\s+(?:with|having|by|for)\s+(.+)/i);
  if (generalVendorSearch?.[1]) {
    const term = generalVendorSearch[1].replace(/[?.!]+$/, "").replace(/^(?:the|a|an)\s+/i, "").trim();
    if (term && !/^(list|all|details|info|data|records?)$/i.test(term)) {
      return { type: "vendor_search", param: term };
    }
  }

  // List = explicit data verbs. Do NOT treat bare "i want … customers" as list (that's often conversational).
  const hasCustomerListIntent =
    /\b(show|list|get|view|give|display|share|pull\s*up|bring\s+up|fetch|retrieve|browse|enumerate|view)\b.*\bcustomers?\b/i.test(msg) ||
    /\bcustomers?\b.*\b(list|all|currently\s+have)\b/i.test(msg) ||
    /\b(which\s+customers)\b/i.test(msg) ||
    /\bwhat\s+customers\b/i.test(msg) ||
    /\b(list|share)\s+(?:of\s+)?customers?\b/i.test(msg) ||
    /\b(we have|ok\s+share)\b.*\b(list\s+of\s+)?customers?\b/i.test(msg) ||
    /\b(who|what)\s+(are|is)\b.*\bcustomers?\b/i.test(msg) ||
    /\b(do we have|have we got)\s+customers?\s*\??$/i.test(msg) ||
    /\b(can you|could you|can u|please|pls|i want)\b.*\b(see|show|list|get|view|share|display|pull\s*up|bring\s+up)\b.*\bcustomers?\b/i.test(
      msg
    );
  const hasVendorListIntent =
    /\b(show|list|get|view|give|display|share|pull\s*up|find|enumerate|browse)\b.*\b(vendors?|suppliers?)\b/i.test(msg) ||
    /\b(vendors?|suppliers?)\b.*\b(list|all|records?)\b/i.test(msg) ||
    /\b(who|what)\s+(are|is)\b.*\b(vendors?|suppliers?)\b/i.test(msg) ||
    /\b(do we have|have we got)\s+(vendors?|suppliers?)\s*\??$/i.test(msg) ||
    /\b(can you|could you|can u|please|pls|i want)\b.*\b(see|show|list|get|view|share|display|pull\s*up)\b.*\b(vendors?|suppliers?)\b/i.test(
      msg
    );

  // Detect if message contains a name-like segment (proper noun, quoted, or after "named/called/with name")
  const hasNameQualifier =
    /\b(named|called|with\s+name|by\s+name)\s+\S/i.test(msg) ||
    /["'][^"']+["']/.test(msg);
  // Capitalized proper noun after entity keyword (e.g. "customer Hamza Parvaiz")
  // Case-SENSITIVE check — only matches actual capitalized names
  const hasProperNounAfterEntity =
    /\bcustomers?\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)/.test(normalized) ||
    /\b(?:vendors?|suppliers?)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)/.test(normalized);

  const fillerNames =
    /^(list|all|details|info|data|please|pls|the|our|me|us|any|records?|csv|download|button|which|are|in|this|system|total|current|active)$/i;

  if (hasCustomerCountIntent && isCustomerMasterQuestion(normalized)) {
    const status = extractCustomerStatusFilter(msg);
    return { type: "customer_count", param: status || "all" };
  }
  if (hasVendorCountIntent && isVendorMasterQuestion(normalized)) {
    return { type: "vendor_count" };
  }
  if (hasCustomerExportIntent && isCustomerMasterQuestion(normalized)) {
    return { type: "customer_export" };
  }
  if (hasVendorExportIntent) {
    return { type: "vendor_export" };
  }

  // Name-first existence: "Ali Test do we have any?"
  const nameFirst = extractNameFirstCustomerCandidate(normalized);
  if (nameFirst) {
    return { type: "customer_by_name", param: nameFirst };
  }

  if (hasCustomerListIntent && isCustomerMasterQuestion(normalized)) {
    if (custCode) return { type: "customer_by_code", param: custCode };
    if (custName && !fillerNames.test(custName)) return { type: "customer_by_name", param: custName };
    if (hasNameQualifier || hasProperNounAfterEntity) {
      // Re-extract with broader patterns (use normalized to preserve case for proper noun detection)
      const nameMatch = normalized.match(/(?:named|called|with\s+name|by\s+name)\s+["']?([^"'?!]+?)["']?\s*[?!]?\s*$/i) ||
        normalized.match(/\bcustomers?\s+["']?([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)["']?\s*[?!]?\s*$/);
      if (nameMatch?.[1] && !fillerNames.test(nameMatch[1].trim())) {
        return { type: "customer_by_name", param: nameMatch[1].trim() };
      }
    }
    return { type: "customer_list" };
  }
  if (hasVendorListIntent && isVendorMasterQuestion(normalized)) {
    if (vendorCode) return { type: "vendor_by_code", param: vendorCode };
    if (vendorName && !fillerNames.test(vendorName)) return { type: "vendor_by_name", param: vendorName };
    if (hasNameQualifier || hasProperNounAfterEntity) {
      const nameMatch = normalized.match(/(?:named|called|with\s+name|by\s+name)\s+["']?([^"'?!]+?)["']?\s*[?!]?\s*$/i) ||
        normalized.match(/\b(?:vendors?|suppliers?)\s+["']?([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)["']?\s*[?!]?\s*$/);
      if (nameMatch?.[1] && !fillerNames.test(nameMatch[1].trim())) {
        return { type: "vendor_by_name", param: nameMatch[1].trim() };
      }
    }
    return { type: "vendor_list" };
  }

  if (isCustomerMasterQuestion(normalized)) {
    if (custCode) return { type: "customer_by_code", param: custCode };
    if (custName && !fillerNames.test(custName)) return { type: "customer_by_name", param: custName };
    const bare = extractBareCustomerNameCandidate(normalized);
    if (bare) return { type: "customer_by_name", param: bare };
    // Demonstrative existence ("is that customer in the system?") — resolve via session in resolvePcvIntent
    if (/\bis\s+(that|this|the)\s+customer\b/i.test(msg) || /\bcustomer\b.*\bin\s+the\s+system\b/i.test(msg)) {
      return { type: "customer_by_name" };
    }
    const search = msg.match(/(?:find|search|show)\s+customers?\s+(?:named\s+)?(.+)/i);
    if (search) {
      const term = search[1].trim();
      if (term && !fillerNames.test(term) && !/^(which|who|what)\b/i.test(term)) {
        return { type: "customer_search", param: term };
      }
    }
  }

  if (isVendorMasterQuestion(normalized)) {
    if (vendorCode) return { type: "vendor_by_code", param: vendorCode };
    if (vendorName) return { type: "vendor_by_name", param: vendorName };
    const isVendorCheck = msg.match(/^is\s+(.+?)\s+a\s+(?:vendor|supplier)\s*\??$/i);
    if (isVendorCheck?.[1]) return { type: "vendor_by_name", param: isVendorCheck[1].trim() };
    // Field question with bare vendor name ("what is saxd vendor code", "saxd email")
    const bareVendorInField = msg.match(/\b(?:what\s+is|what's|whats|show|get)\b.*\b(?:vendor|supplier)\b.*?([a-zA-Z][a-zA-Z0-9\s.'-]{1,40})\b(?:\s+(?:code|email|phone|address|contact|status|lead\s*time|specialit))?/i);
    if (bareVendorInField?.[1]) {
      const candidate = bareVendorInField[1].trim().replace(/\b(code|email|phone|address|contact|status|lead\s*time|specialit\w*|vendor|supplier)\b.*/gi, "").trim();
      if (candidate && candidate.length > 1) return { type: "vendor_by_name", param: candidate };
    }
    const search = msg.match(/(?:find|search|show)\s+(?:vendors?|suppliers?)\s+(?:named\s+)?(.+)/i);
    if (search) {
      const term = search[1].trim();
      if (/^(all|list|details|info|data|records?)$/i.test(term)) {
        return { type: "vendor_list" };
      }
      if (term && !/^(which|who|what|with|having|by|for)\b/i.test(term)) {
        return { type: "vendor_by_name", param: term };
      }
    }
  }

  // Bare proper name with no entity keyword — try vendor first if vendor-context words present, else customer
  if (/\blead\s*time\b/i.test(msg)) {
    const possessiveVendor = normalized.match(/^(.+?)['']s\s+lead\s*time/i);
    if (possessiveVendor?.[1]) {
      const name = possessiveVendor[1].trim();
      if (name.length > 1) return { type: "vendor_by_name", param: name };
    }
    const vendorFromField = extractVendorNameFromMessage(normalized);
    if (vendorFromField) return { type: "vendor_by_name", param: vendorFromField };
  }

  const bareOnly = extractBareCustomerNameCandidate(normalized);
  if (bareOnly) {
    // If message has field words that are more vendor-centric ("speciality", "lead time", "PO") go vendor
    if (/\b(speciality|specialty|lead\s*time|purchase\s+order|\bpo\b)\b/i.test(msg)) {
      return { type: "vendor_by_name", param: bareOnly };
    }
    return { type: "customer_by_name", param: bareOnly };
  }

  // Catch broad list verbs for POs
  if (mentionsPO) {
    if (/\b(show|list|get|view|give|display)\b.*\b(purchase\s+orders?|pos)\b/i.test(msg) ||
        /\b(can you|could you|please|pls|i want)\b.*\b(purchase\s+orders?|pos)\b/i.test(msg) ||
        /\bpo\s+list\b/i.test(msg)) {
      return { type: "po_list" };
    }
  }

  return { type: "unknown" };
}

export function isPcvFollowUp(
  message: string,
  recentHistory: Array<{ contextType: string }> = []
): boolean {
  if (extractPONumber(message) || extractCustomerCode(message) || extractVendorCode(message)) {
    return false;
  }
  const ctx = hasRecentPcvContext(recentHistory);
  if (ctx === "purchase_order" && isPOFieldQuestion(message)) return true;
  if (ctx === "customer" && isCustomerMasterQuestion(message)) return true;
  if (ctx === "vendor" && isVendorMasterQuestion(message)) return true;
  return (
    /\b(this|that|the)\s+(purchase\s+order|po|customer|vendor|supplier)\b/i.test(message) ||
    (ctx !== null && /^(phone|email|address|status|payment terms|items?)\s*\??$/i.test(message.trim()))
  );
}

export function resolvePcvIntent(
  userMessage: string,
  history: Array<{ role: string; content: string }> = [],
  recentHistory: Array<{ contextType: string }> = [],
  lastEntity: AiTopicEntity | null = null,
  ambiguousCandidates: string[] = [],
  topicCustomerFocus?: CustomerSessionFocus | null
): PcvIntent {
  const direct = detectPcvIntent(userMessage);

  const recentCtx = hasRecentPcvContext(recentHistory);
  const session = buildPcvSessionContext(history, topicCustomerFocus);
  const entityHint: AiTopicEntity | null =
    lastEntity ||
    (recentCtx === "customer" || recentCtx === "vendor" || recentCtx === "purchase_order"
      ? recentCtx
      : null);

  // Disambiguation follow-ups override spurious bare-name detections (e.g. "the second one").
  if (
    entityHint === "customer" &&
    ambiguousCandidates.length > 0 &&
    isDisambiguationSelectionFollowUp(userMessage)
  ) {
    const picked = pickDisambiguationCandidate(userMessage, ambiguousCandidates);
    if (picked) return { type: "customer_by_code", param: picked };
    const fromHistory = extractCustomerRefFromConversation(history);
    if (
      fromHistory &&
      ambiguousCandidates.some((c) => c.toUpperCase() === fromHistory.toUpperCase())
    ) {
      return { type: "customer_by_code", param: fromHistory };
    }
    return { type: "customer_by_name" };
  }

  if (direct.type !== "unknown") {
    if (
      recentCtx === "purchase_order" &&
      session.lastPONumber &&
      (isPOFieldQuestion(userMessage) || isPcvFollowUp(userMessage, recentHistory))
    ) {
      return { type: "po_by_number", param: session.lastPONumber };
    }
    if (
      recentCtx === "vendor" &&
      session.lastVendorName &&
      /\b(their|his|her)\b/i.test(userMessage) &&
      /\b(purchase\s+orders?|\bpos?\b)\b/i.test(userMessage)
    ) {
      return { type: "po_by_vendor", param: session.lastVendorName };
    }
    if (
      recentCtx === "customer" &&
      (session.lastCustomerCode || session.lastCustomerName) &&
      /\b(their|his|her)\b/i.test(userMessage) &&
      /\b(sales\s+orders?|orders?)\b/i.test(userMessage)
    ) {
      return { type: "customer_relationship_decline" };
    }
    if (
      recentCtx === "vendor" &&
      session.lastVendorName &&
      /^(email|phone|payment\s+terms?|lead\s*time)\s*\??$/i.test(userMessage.trim())
    ) {
      return { type: "vendor_by_name", param: session.lastVendorName };
    }
    if (
      recentCtx === "vendor" &&
      session.lastVendorName &&
      /\b(their|his|her)\b/i.test(userMessage) &&
      /\blead\s*time\b/i.test(userMessage)
    ) {
      return { type: "vendor_by_name", param: session.lastVendorName };
    }
    return direct;
  }

  if (
    recentCtx === "customer" &&
    (session.lastCustomerCode || session.lastCustomerName) &&
    /\b(their|his|her)\b/i.test(userMessage) &&
    /\b(sales\s+orders?|orders?)\b/i.test(userMessage)
  ) {
    return { type: "customer_relationship_decline" };
  }

  if (
    recentCtx === "vendor" &&
    session.lastVendorName &&
    /\b(their|his|her)\b/i.test(userMessage) &&
    /\blead\s*time\b/i.test(userMessage)
  ) {
    return { type: "vendor_by_name", param: session.lastVendorName };
  }

  // Entity-less follow-ups: "How many are in pending list?" after a customer turn
  if (isAmbiguousEntityCountFollowUp(userMessage)) {
    if (entityHint === "customer") {
      const status = extractCustomerStatusFilter(userMessage);
      return { type: "customer_count", param: status || "all" };
    }
    if (entityHint === "vendor") {
      return { type: "vendor_count" };
    }
  }

  // ── PROACTIVE SHORTHAND QUICK ACTION CONTINUATIONS ────────────────────────
  const trimmedLower = userMessage.trim().toLowerCase();
  if (/^(so|sales\s*orders?|orders)$/i.test(trimmedLower)) {
    if (session.lastCustomerCode || session.lastCustomerName) {
      return { type: "customer_relationship_decline" };
    }
    if (session.lastVendorName || session.lastVendorCode) {
      return { type: "po_by_vendor", param: session.lastVendorName || session.lastVendorCode };
    }
  }
  if (/^(pos?|purchase\s*orders?)$/i.test(trimmedLower)) {
    if (session.lastVendorName) return { type: "po_by_vendor", param: session.lastVendorName };
    if (session.lastVendorCode) return { type: "vendor_by_code", param: session.lastVendorCode };
  }
  if (/^(purchases?|purchasing|spend|spending)$/i.test(trimmedLower)) {
    if (session.lastCustomerName || session.lastCustomerCode) {
      return { type: "customer_relationship_decline" };
    }
    if (session.lastVendorName) return { type: "vendor_by_name", param: session.lastVendorName };
  }
  if (/^(contact|phone|email)$/i.test(trimmedLower)) {
    if (session.lastCustomerName) return { type: "customer_by_name", param: session.lastCustomerName };
    if (session.lastVendorName) return { type: "vendor_by_name", param: session.lastVendorName };
  }
  if (/^(terms|lead\s*time|credit)$/i.test(trimmedLower)) {
    if (session.lastCustomerName) return { type: "customer_by_name", param: session.lastCustomerName };
    if (session.lastVendorName) return { type: "vendor_by_name", param: session.lastVendorName };
  }
  if (
    /\b(their|his|her)\b/i.test(userMessage) &&
    (session.lastCustomerName || topicCustomerFocus?.customerName) &&
    /\b(phone|email|address|shipping|payment|tier|credit|contact|method|terms)\b/i.test(userMessage)
  ) {
    return {
      type: "customer_by_name",
      param: session.lastCustomerName || topicCustomerFocus!.customerName!,
    };
  }

  if (isAmbiguousEntityFollowUp(userMessage) && entityHint === "customer") {
    const status = extractCustomerStatusFilter(userMessage);
    if (status) {
      return { type: "customer_count", param: status };
    }
  }

  if (recentCtx === "purchase_order" && session.lastPONumber && isPOFieldQuestion(userMessage)) {
    return { type: "po_by_number", param: session.lastPONumber };
  }
  if (recentCtx === "customer" && isCustomerMasterQuestion(userMessage)) {
    if (session.lastCustomerCode) return { type: "customer_by_code", param: session.lastCustomerCode };
    if (session.lastCustomerName) return { type: "customer_by_name", param: session.lastCustomerName };
    if (topicCustomerFocus?.customerName) {
      return { type: "customer_by_name", param: topicCustomerFocus.customerName };
    }
  }
  if (recentCtx === "vendor" && isVendorMasterQuestion(userMessage)) {
    if (session.lastVendorCode) return { type: "vendor_by_code", param: session.lastVendorCode };
    if (session.lastVendorName) return { type: "vendor_by_name", param: session.lastVendorName };
  }

  if (!isPcvFollowUp(userMessage, recentHistory)) return { type: "unknown" };

  if (recentCtx === "purchase_order" && session.lastPONumber) {
    return { type: "po_by_number", param: session.lastPONumber };
  }
  if (recentCtx === "customer" && session.lastCustomerName) {
    return { type: "customer_by_name", param: session.lastCustomerName };
  }
  if (recentCtx === "vendor" && session.lastVendorName) {
    return { type: "vendor_by_name", param: session.lastVendorName };
  }

  return { type: "unknown" };
}

export function isPoCustomerVendorQuestion(
  message: string,
  recentHistory: Array<{ contextType: string }> = [],
  lastEntity: AiTopicEntity | null = null,
  ambiguousCandidates: string[] = []
): boolean {
  const normalized = normalizeAiMessage(message);
  if (isVendorPurchaseOrderQuestion(normalized)) return true;
  if (extractVendorNameFromMessage(normalized) && mentionsPurchaseContext(normalized.toLowerCase())) {
    return true;
  }
  if (detectPcvIntent(normalized).type !== "unknown") return true;
  if (detectCustomerModuleIntent(normalized)) return true;

  const recentCtx = hasRecentPcvContext(recentHistory);
  const entityHint: AiTopicEntity | null =
    lastEntity ||
    (recentCtx === "customer" || recentCtx === "vendor" || recentCtx === "purchase_order"
      ? recentCtx
      : null);

  if (
    entityHint === "customer" &&
    ambiguousCandidates.length > 0 &&
    isDisambiguationSelectionFollowUp(normalized)
  ) {
    return true;
  }

  if (
    entityHint &&
    (isAmbiguousEntityCountFollowUp(normalized) || isAmbiguousEntityFollowUp(normalized))
  ) {
    return true;
  }

  if (recentCtx === "purchase_order" && isPOFieldQuestion(normalized)) return true;
  if (recentCtx === "customer" && isCustomerMasterQuestion(normalized)) return true;
  if (recentCtx === "vendor" && isVendorMasterQuestion(normalized)) return true;

  if (!isPcvFollowUp(normalized, recentHistory)) return false;
  return recentCtx !== null;
}

export function contextTypeForPcvIntent(intent: PcvIntent): AiContextType {
  if (intent.type.startsWith("po_")) return "purchase_order";
  if (intent.type.startsWith("customer_")) return "customer";
  if (intent.type.startsWith("vendor_")) return "vendor";
  return "general";
}

export function softClarifyFollowUpReply(): string {
  return "Sorry, I didn't quite catch that — could you clarify what you're asking about?";
}

export function pcvClarificationReply(): string {
  return "Which purchase order, customer, or vendor do you mean? For example: PO#00001, customer name, or vendor name.";
}

export function pcvFallbackReply(): string {
  return [
    "I can help with Purchase Orders, Customers, and Vendors. Try asking:",
    "• Show purchase order PO#00001",
    "• Open purchase orders",
    "• Payment terms for customer Acme Corp",
    "• Purchase orders for vendor Smith Supplies",
    "• Show vendor details for supplier ABC",
  ].join("\n");
}

export async function buildEntityListPage(opts: {
  entity: AiListEntity;
  mode: AiListMode;
  searchTerm?: string;
  offset?: number;
  pageSize?: number;
}): Promise<{ reply: string; listContext: AiLastListContext | null }> {
  const pageSize = opts.pageSize ?? AI_LIST_PAGE_SIZE;
  const offset = Math.max(0, opts.offset ?? 0);
  const searchTerm = opts.searchTerm?.trim() || undefined;

  let total = 0;
  let body = "";
  let pageCount = 0;

  if (opts.entity === "customer") {
    if (opts.mode === "search" && searchTerm) {
      total = await PoCustomerVendorDataService.countCustomersMatching(searchTerm);
      const rows = await PoCustomerVendorDataService.searchCustomers(
        searchTerm,
        pageSize,
        offset
      );
      pageCount = rows.length;
      body = formatCustomerListForReply(rows);
    } else {
      total = await PoCustomerVendorDataService.countCustomers();
      const rows = await PoCustomerVendorDataService.listAllCustomers(pageSize, offset);
      pageCount = rows.length;
      body = formatCustomerListForReply(rows);
    }
  } else if (opts.mode === "search" && searchTerm) {
    total = await PoCustomerVendorDataService.countVendorsMatching(searchTerm);
    const rows = await PoCustomerVendorDataService.searchVendors(searchTerm, pageSize, offset);
    pageCount = rows.length;
    body = formatVendorListForReply(rows);
  } else {
    total = await PoCustomerVendorDataService.countVendors();
    const rows = await PoCustomerVendorDataService.listAllVendors(pageSize, offset);
    pageCount = rows.length;
    body = formatVendorListForReply(rows);
  }

  if (total === 0) {
    const empty =
      opts.entity === "customer"
        ? opts.mode === "search"
          ? `No customers matching "${searchTerm}".`
          : "No customers found."
        : opts.mode === "search"
          ? `No vendors matching "${searchTerm}".`
          : "No vendors found.";
    return { reply: empty, listContext: null };
  }

  if (offset >= total || pageCount === 0) {
    return {
      reply: `No more ${opts.entity === "customer" ? "customers" : "vendors"} to show.`,
      listContext: null,
    };
  }

  const header = formatListPageHeader(
    opts.entity,
    opts.mode,
    total,
    offset,
    pageCount,
    searchTerm
  );
  const remaining = total - offset - pageCount;
  const hasMore = remaining > 0;
  const footer = hasMore
    ? `\n(Say "show more" for the next ${Math.min(pageSize, remaining)}.)`
    : "\n(End of list.)";

  const listContext: AiLastListContext = {
    entity: opts.entity,
    mode: opts.mode,
    searchTerm,
    offset,
    pageSize,
    total,
    updatedAt: new Date().toISOString(),
  };

  return {
    reply: `${header}\n${body}${footer}`,
    listContext: advanceListContext(listContext, pageCount),
  };
}

/** Continue a prior paginated list using stored session context (supports direction: next | prev | first). */
export async function continueEntityListPage(
  ctx: AiLastListContext,
  direction: "next" | "prev" | "first" = "next"
): Promise<{ reply: string; listContext: AiLastListContext | null }> {
  const pageSize = ctx.pageSize || AI_LIST_PAGE_SIZE;
  let targetOffset = ctx.offset;

  if (direction === "first") {
    targetOffset = 0;
  } else if (direction === "prev") {
    targetOffset = Math.max(0, ctx.offset - 2 * pageSize);
  }

  return buildEntityListPage({
    entity: ctx.entity,
    mode: ctx.mode,
    searchTerm: ctx.searchTerm,
    offset: targetOffset,
    pageSize,
  });
}

export type PcvFastAnswerResult = {
  reply: string;
  listContext?: AiLastListContext | null;
  ambiguousCandidates?: string[];
  clearAmbiguous?: boolean;
  lastCustomer?: CustomerSessionFocus | null;
};

export async function buildPcvContext(intent: PcvIntent): Promise<string> {
  const { text } = await buildPcvContextWithMeta(intent);
  return text;
}

export async function buildPcvContextWithMeta(
  intent: PcvIntent,
  userMessage?: string
): Promise<{
  text: string;
  listContext?: AiLastListContext | null;
  ambiguousCandidates?: string[];
  clearAmbiguous?: boolean;
}> {
  switch (intent.type) {
    case "po_by_number": {
      const po = await PoCustomerVendorDataService.getPurchaseOrderByNumber(intent.param!);
      return { text: formatPOFieldAnswer(po, "full_details"), listContext: null };
    }
    case "po_open": {
      const list = await PoCustomerVendorDataService.getOpenPurchaseOrders();
      return {
        text: `OPEN PURCHASE ORDERS (${list.length}):\n${formatPOListForReply(list)}`,
        listContext: null,
      };
    }
    case "po_received": {
      const list = await PoCustomerVendorDataService.getReceivedPurchaseOrders();
      return {
        text: `RECEIVED PURCHASE ORDERS (${list.length}):\n${formatPOListForReply(list)}`,
        listContext: null,
      };
    }
    case "po_by_vendor": {
      const list = await PoCustomerVendorDataService.getPurchaseOrdersByVendor(intent.param!);
      return {
        text: `POs FOR "${intent.param}" (${list.length}):\n${formatPOListForReply(list)}`,
        listContext: null,
      };
    }
    case "po_summary": {
      const summary = await PoCustomerVendorDataService.getPurchaseOrderSummary();
      if (!summary.length) return { text: "No purchase orders found.", listContext: null };
      return {
        text:
          "PURCHASE ORDER SUMMARY:\n" +
          summary.map((s) => `  ${s.status}: ${s.count} orders`).join("\n"),
        listContext: null,
      };
    }
    case "po_list": {
      const list = await PoCustomerVendorDataService.getOpenPurchaseOrders();
      if (!list.length) return { text: "No purchase orders found.", listContext: null };
      return {
        text: `PURCHASE ORDERS (${list.length}):\n${formatPOListForReply(list)}`,
        listContext: null,
      };
    }
    case "customer_by_code": {
      const c = await PoCustomerVendorDataService.getCustomerByCode(intent.param!);
      const fieldIntent = userMessage
        ? detectCustomerMasterFieldIntent(userMessage)
        : "full_details";
      return {
        text: await formatCustomerMasterAnswer(c, fieldIntent, intent.param),
        listContext: null,
        clearAmbiguous: true,
      };
    }
    case "customer_by_name": {
      if (!intent.param) {
        return {
          text: CUSTOMER_CHAT_NAME_PROMPT,
          listContext: null,
        };
      }
      const fieldIntent = userMessage
        ? detectCustomerMasterFieldIntent(userMessage)
        : "full_details";
      const resolved = await PoCustomerVendorDataService.resolveCustomerByName(intent.param);
      if (resolved.kind === "ambiguous") {
        if (fieldIntent === "exists_check") {
          return {
            text: `Yes — ${resolved.matches.length} customers named "${resolved.query}" are in the system.`,
            listContext: null,
            ambiguousCandidates: resolved.matches.map((c) => c.customerCode),
          };
        }
        return {
          text: formatCustomerAmbiguousReply(resolved.matches, resolved.query),
          listContext: null,
          ambiguousCandidates: resolved.matches.map((c) => c.customerCode),
        };
      }
      if (resolved.kind === "suggestions") {
        if (fieldIntent === "exists_check") {
          return {
            text: `No customer named ${intent.param} found.`,
            listContext: null,
          };
        }
        return {
          text: formatCustomerSuggestionsReply(resolved.suggestions, resolved.query),
          listContext: null,
        };
      }
      if (resolved.kind === "single") {
        return {
          text: await formatCustomerMasterAnswer(
            resolved.customer,
            fieldIntent,
            intent.param
          ),
          listContext: null,
          clearAmbiguous: true,
        };
      }
      // Customer not found — try vendor fallback (e.g. bare name "saxd" or "acme supplies")
      const vendorFallback = await PoCustomerVendorDataService.resolveVendorByName(intent.param);
      if (vendorFallback.kind === "single") {
        return {
          text: await formatVendorFieldAnswer(vendorFallback.vendor, "full_details", intent.param),
          listContext: null,
        };
      }
      if (vendorFallback.kind === "ambiguous") {
        return {
          text: formatVendorAmbiguousReply(vendorFallback.matches, vendorFallback.query),
          listContext: null,
        };
      }
      return {
        text: await formatCustomerMasterAnswer(null, "full_details", intent.param),
        listContext: null,
      };
    }
    case "customer_by_email": {
      if (!intent.param) return { text: "Please provide an email address.", listContext: null };
      const resolved = await PoCustomerVendorDataService.resolveCustomerByEmail(intent.param);
      if (resolved.kind === "ambiguous") {
        return {
          text: formatCustomerAmbiguousReply(resolved.matches, resolved.query),
          listContext: null,
          ambiguousCandidates: resolved.matches.map((c) => c.customerCode),
        };
      }
      if (resolved.kind === "single") {
        return {
          text: await formatCustomerMasterAnswer(resolved.customer, "full_details", intent.param),
          listContext: null,
        };
      }
      const vendor = await PoCustomerVendorDataService.getVendorByEmail(intent.param);
      if (vendor) {
        return {
          text: await formatVendorFieldAnswer(vendor, "full_details", intent.param),
          listContext: null,
        };
      }
      return {
        text: `No customer or vendor record found with email "${intent.param}".`,
        listContext: null,
      };
    }
    case "customer_by_phone": {
      if (!intent.param) return { text: "Please provide a phone number.", listContext: null };
      const resolved = await PoCustomerVendorDataService.resolveCustomerByPhone(intent.param);
      if (resolved.kind === "ambiguous") {
        return {
          text: formatCustomerAmbiguousReply(resolved.matches, resolved.query),
          listContext: null,
          ambiguousCandidates: resolved.matches.map((c) => c.customerCode),
        };
      }
      if (resolved.kind === "single") {
        return {
          text: await formatCustomerMasterAnswer(resolved.customer, "full_details", intent.param),
          listContext: null,
        };
      }
      return {
        text: `No customer record found with phone number "${intent.param}".`,
        listContext: null,
      };
    }
    case "customer_analytics_credit": {
      const util = await PoCustomerVendorDataService.getCustomerCreditUtilization();
      if (!util.length) return { text: "No customers with configured credit limits found.", listContext: null };
      const lines = util.map((u) =>
        `• ${u.customerName}: ${u.currency}${u.usedCredit.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} used of ${u.currency}${u.creditLimit.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${u.utilizationPercent}%)${u.isOverLimit ? " ⚠️ OVER LIMIT" : ""}`
      );
      return {
        text: `Customer Credit Limit Utilization (${util.length} monitored):\n${lines.join("\n")}`,
        listContext: null,
      };
    }
    case "customer_analytics_tier": {
      const tiers = await PoCustomerVendorDataService.getCustomerTierAnalytics();
      if (!tiers.length) return { text: "No customer tier data available.", listContext: null };
      const lines = tiers.map((t) =>
        `• Tier "${t.tier}": ${t.customerCount} customer(s), ${t.orderCount} order(s), £${t.totalRevenue.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} total revenue (Average Order Value: £${Math.round(t.avgOrderValue).toLocaleString("en-GB")})`
      );
      return {
        text: `Customer Tier & Average Order Value (AOV) Breakdown:\n${lines.join("\n")}`,
        listContext: null,
      };
    }
    case "vendor_analytics_leadtime": {
      const lt = await PoCustomerVendorDataService.getVendorLeadTimeAnalytics(intent.param);
      if (!lt.length) return { text: "No vendor lead time data recorded.", listContext: null };
      const lines = lt.map((l) =>
        `• Speciality "${l.speciality}": Average ${l.avgLeadTime} days (Range: ${l.minLeadTime} – ${l.maxLeadTime} days across ${l.vendorCount} supplier(s))`
      );
      return {
        text: `Vendor Lead Time Analysis:\n${lines.join("\n")}`,
        listContext: null,
      };
    }
    case "vendor_analytics_fulfillment": {
      const f = await PoCustomerVendorDataService.getVendorFulfillmentAnalytics();
      if (!f.length) return { text: "No supplier purchase order fulfillment data recorded.", listContext: null };
      const lines = f.map((v) =>
        `• ${v.vendorName} (${v.vendorCode}): ${v.openPOs} open / ${v.totalPOs} total PO(s) (£${v.totalSpend.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} spend)`
      );
      return {
        text: `Supplier PO Fulfillment & Open Volume:\n${lines.join("\n")}`,
        listContext: null,
      };
    }
    case "customer_search": {
      // Analytics: top customers by spend
      if (intent.param === "analytics_top_spend") {
        const topCustomers = await PoCustomerVendorDataService.getTopCustomersBySpend(5);
        if (!topCustomers.length) return { text: "No sales order data available to rank customers.", listContext: null };
        const lines = topCustomers.map((r, i) =>
          `${i + 1}. ${r.customerName} — ${r.currency}${Number(r.totalSpend).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} across ${r.orderCount} order(s)`
        );
        return { text: `Top Customers by Sales Order Spend:\n${lines.join("\n")}`, listContext: null };
      }
      const page = await buildEntityListPage({
        entity: "customer",
        mode: "search",
        searchTerm: intent.param,
        offset: 0,
      });
      return { text: page.reply, listContext: page.listContext };
    }
    case "customer_list": {
      const page = await buildEntityListPage({
        entity: "customer",
        mode: "list",
        offset: 0,
      });
      return { text: page.reply, listContext: page.listContext };
    }
    case "customer_count": {
      const statusParam =
        intent.param && intent.param !== "all" ? intent.param : null;
      const count = await PoCustomerVendorDataService.countCustomers({
        status: statusParam,
      });
      if (statusParam) {
        return {
          text: `There are ${count} customers which are currently ${statusParam.toLowerCase()}.`,
          listContext: null,
        };
      }
      return { text: `There are ${count} customers in total.`, listContext: null };
    }
    case "customer_export": {
      return {
        text: formatCustomersCsvDownloadReply(),
        listContext: null,
      };
    }
    case "customer_discuss": {
      return {
        text:
          "Sure — happy to help with customers. What would you like to know? " +
          "I can list customers, look someone up by name, give a count, or pull a field like email or phone.",
        listContext: null,
      };
    }
    case "customer_relationship_decline": {
      return {
        text: customerRelationshipScopeDeclineReply(),
        listContext: null,
      };
    }
    case "customer_help_create": {
      return {
        text: [
          "HOW TO CREATE A NEW CUSTOMER IN AMPRACORE:",
          "1. Go to the **Customers** page from the sidebar menu (or visit `/customers`).",
          "2. Click the **+ Add Customer** button at the top right of the page.",
          "3. Enter the customer details:",
          "   • Customer Name & Company Name",
          "   • Contact Information (Email Address, Phone Number)",
          "   • Payment Terms (e.g. Net 30, COD) & Shipping Method",
          "   • Addresses (Main Address, Billing Address, Shipping Address)",
          "4. Click **Save**. The customer will be added to your directory.",
        ].join("\n"),
        listContext: null,
      };
    }
    case "customer_help_edit": {
      return {
        text: [
          "HOW TO EDIT A CUSTOMER PROFILE:",
          "1. Go to the **Customers** page (`/customers`).",
          "2. Search or find the customer by name.",
          "3. Click the customer row or click the **Edit** action button.",
          "4. Update the necessary fields (Email, Phone, Payment Terms, Address, or Status).",
          "5. Click **Save Changes**.",
        ].join("\n"),
        listContext: null,
      };
    }
    case "customer_help_deactivate": {
      return {
        text: [
          "CUSTOMER STATUS & DEACTIVATION:",
          "• **Active:** Customer is active and can be selected on new Quotations, Sales Orders, and Jobs.",
          "• **Pending:** Customer record is pending verification or approval.",
          "• **Inactive:** Customer is deactivated. Inactive customers remain in history for audit compliance but cannot be assigned to new orders.",
          "• To change status: Edit the customer profile and update the **Status** dropdown to Active, Pending, or Inactive.",
        ].join("\n"),
        listContext: null,
      };
    }
    case "customer_help_fields": {
      return {
        text: [
          "CUSTOMER MODULE SCHEMA & FIELDS:",
          "AmpraCore tracks the following attributes for every customer:",
          "• **Customer Name & Company Name**",
          "• **Contact Details:** Email Address, Phone / Mobile Number",
          "• **Terms & Logistics:** Payment Terms (COD, Net 30, Net 60), Shipping Method",
          "• **Addresses:** Main Physical Address, Billing Address, Shipping Address",
          "• **Status:** Active | Pending | Inactive",
          "• **Linked ERP Data:** Quotations, Sales Orders, Production Jobs, and User Comments",
        ].join("\n"),
        listContext: null,
      };
    }
    case "customer_help_sync": {
      return {
        text: [
          "CUSTOMER ACCOUNTING & SYNC INTEGRATION:",
          "• **Xero Contact Sync:** When Xero Integration is active, customers automatically sync bi-directionally between AmpraCore and Xero Contacts.",
          "• **QuickBooks Online:** Customers can be synced/imported via the QuickBooks integration setup.",
          "• **Invoicing & Payments:** Linked Sales Orders and Invoices automatically reference the customer's Xero/QB contact ID for accounting accuracy.",
        ].join("\n"),
        listContext: null,
      };
    }
    case "customer_help_workflow": {
      return {
        text: [
          "CUSTOMER ERP WORKFLOW IN AMPRACORE:",
          "1. **Quotation (QT#):** Create a quotation for the customer with itemized pricing.",
          "2. **Sales Order (SO#):** Convert the accepted quotation into a Sales Order assigned to the customer.",
          "3. **Production Jobs (Job#):** Manufacturing jobs are dispatched to fulfill the customer's sales order items.",
          "4. **Shipment & Invoicing:** Items are shipped to the customer's shipping address and invoiced to their billing address.",
        ].join("\n"),
        listContext: null,
      };
    }
    case "customer_help_export":
    case "customer_help_import":
    case "customer_help_search":
    case "customer_help_ui":
    case "customer_help_profile":
    case "customer_help_audit":
    case "customer_help_remove":
    case "customer_help_duplicates":
    case "customer_analytics_activity_decline": {
      const helpText = customerModuleHelpReply(intent);
      return { text: helpText || customerRelationshipScopeDeclineReply(), listContext: null };
    }
    case "customer_analytics_duplicates": {
      const dupes = await PoCustomerVendorDataService.findDuplicateCustomerNames(15);
      if (!dupes.length) {
        return {
          text: "No duplicate customer names found — each customer name in the system is unique.",
          listContext: null,
        };
      }
      const lines = dupes.map((d) => `• "${d.customerName}" — ${d.count} record(s)`);
      return {
        text: `Duplicate customer names (${dupes.length} group(s)):\n${lines.join("\n")}`,
        listContext: null,
      };
    }
    case "customer_analytics_incomplete": {
      const field = intent.param || "any";
      const total = await PoCustomerVendorDataService.countCustomersWithMissingFields(field);
      if (!total) {
        return {
          text: `All customers have the requested contact/address fields filled in.`,
          listContext: null,
        };
      }
      const rows = await PoCustomerVendorDataService.findCustomersWithMissingFields(field, 10, 0);
      const label =
        field === "any"
          ? "incomplete contact or address details"
          : `missing ${field}`;
      const lines = rows.map((c) => customerChatListLine(c));
      return {
        text: [
          `Found ${total} customer(s) with ${label} — showing 1–${Math.min(10, total)}:`,
          ...lines,
          total > 10 ? '(Say "show more" after a customer list, or refine your question.)' : "",
        ]
          .filter(Boolean)
          .join("\n"),
        listContext: null,
      };
    }
    case "customer_analytics_status_breakdown": {
      const breakdown = await PoCustomerVendorDataService.getCustomerStatusBreakdown();
      if (!breakdown.length) {
        return { text: "No customer status data available.", listContext: null };
      }
      const lines = breakdown.map((b) => `• ${b.status}: ${b.count}`);
      const total = breakdown.reduce((sum, b) => sum + b.count, 0);
      return {
        text: `Customer status breakdown (${total} total):\n${lines.join("\n")}`,
        listContext: null,
      };
    }
    case "customer_analytics_recent": {
      const daysMatch = String(userMessage || "").match(/(\d+)\s*d(?:ays?)?\s+ago/i);
      const withinDays = daysMatch ? Number(daysMatch[1]) : undefined;
      const recent = await PoCustomerVendorDataService.getRecentlyAddedCustomers(10, withinDays);
      if (!recent.length) {
        return {
          text: withinDays
            ? `No customers were added in the last ${withinDays} day(s).`
            : "No recently added customers found.",
          listContext: null,
        };
      }
      const lines = recent.map(
        (c) =>
          `• ${customerChatLabel(c)} | added ${formatDate(c.createdAt)} | ${c.status || "Active"}`
      );
      const header = withinDays
        ? `Customers added in the last ${withinDays} day(s):`
        : "Most recently added customers:";
      return { text: `${header}\n${lines.join("\n")}`, listContext: null };
    }
    case "customer_analytics_oldest": {
      const oldest = await PoCustomerVendorDataService.getOldestCustomers(10);
      if (!oldest.length) {
        return { text: "No customer records found.", listContext: null };
      }
      const lines = oldest.map(
        (c) =>
          `• ${customerChatLabel(c)} | since ${formatDate(c.createdAt)} | ${c.status || "Active"}`
      );
      return {
        text: `Customers in the system the longest:\n${lines.join("\n")}`,
        listContext: null,
      };
    }
    case "customer_analytics_location": {
      const locations = await PoCustomerVendorDataService.getCustomerLocationBreakdown(8);
      if (!locations.length) {
        return {
          text: "No customer address data available to group by location.",
          listContext: null,
        };
      }
      const lines = locations.map((l) => `• ${l.location}: ${l.count} customer(s)`);
      return {
        text: `Top locations by customer count (from address field):\n${lines.join("\n")}`,
        listContext: null,
      };
    }
    case "customer_filter_list":
    case "customer_filter_count": {
      let parsed: { filters: import("./customerFilterIntelligence").CustomerSearchFilters; label: string } = {
        filters: {},
        label: "your criteria",
      };
      try {
        if (intent.param) parsed = JSON.parse(intent.param);
      } catch {
        /* ignore */
      }
      const total = await PoCustomerVendorDataService.countCustomersWithFilters(parsed.filters);
      if (intent.type === "customer_filter_count") {
        return {
          text: `There are ${total} customers matching ${parsed.label}.`,
          listContext: null,
        };
      }
      if (!total) {
        return { text: `No customers found matching ${parsed.label}.`, listContext: null };
      }
      const rows = await PoCustomerVendorDataService.searchCustomersWithFilters(parsed.filters, 10, 0);
      const lines = rows.map((c) => customerChatListLine(c));
      return {
        text: [
          `Customers matching ${parsed.label} — Showing 1–${Math.min(10, total)} of ${total}:`,
          ...lines,
          total > 10 ? '(Say "show more" after asking for a customer list.)' : "",
        ]
          .filter(Boolean)
          .join("\n"),
        listContext: null,
      };
    }
    case "vendor_by_code": {
      const v = await PoCustomerVendorDataService.getVendorByCode(intent.param!);
      return {
        text: await formatVendorFieldAnswer(v, "full_details"),
        listContext: null,
      };
    }
    case "vendor_by_name": {
      if (!intent.param) return { text: "Please provide a vendor name.", listContext: null };
      const resolved = await PoCustomerVendorDataService.resolveVendorByName(intent.param);
      if (resolved.kind === "ambiguous") {
        return {
          text: formatVendorAmbiguousReply(resolved.matches, resolved.query),
          listContext: null,
        };
      }
      if (resolved.kind === "suggestions") {
        return {
          text: formatVendorSuggestionsReply(resolved.suggestions, resolved.query),
          listContext: null,
        };
      }
      return {
        text: await formatVendorFieldAnswer(resolved.kind === "single" ? resolved.vendor : null, "full_details", intent.param),
        listContext: null,
      };
    }
    case "vendor_search": {
      // Analytics: top vendors by spend / PO count
      if (intent.param === "analytics") {
        const topVendors = await PoCustomerVendorDataService.getTopVendorsBySpend(5);
        if (!topVendors.length) return { text: "No purchase order data available to rank vendors.", listContext: null };
        const lines = topVendors.map((r, i) =>
          `${i + 1}. ${r.vendorName} (${r.vendorCode}) \u2014 \u00a3${Number(r.totalSpend).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} across ${r.poCount} PO(s)`
        );
        return { text: `Top Vendors by Purchase Order Spend:\n${lines.join("\n")}`, listContext: null };
      }
      const page = await buildEntityListPage({
        entity: "vendor",
        mode: "search",
        searchTerm: intent.param,
        offset: 0,
      });
      return { text: page.reply, listContext: page.listContext };
    }
    case "vendor_by_email": {
      if (!intent.param) return { text: "Please provide an email address.", listContext: null };
      const resolved = await PoCustomerVendorDataService.resolveVendorByEmail(intent.param);
      if (resolved.kind === "ambiguous") {
        return {
          text: formatVendorAmbiguousReply(resolved.matches, resolved.query),
          listContext: null,
        };
      }
      if (resolved.kind === "single") {
        return {
          text: await formatVendorFieldAnswer(resolved.vendor, "full_details", intent.param),
          listContext: null,
        };
      }
      return {
        text: `No vendor record found with email "${intent.param}".`,
        listContext: null,
      };
    }
    case "vendor_by_phone": {
      if (!intent.param) return { text: "Please provide a phone number.", listContext: null };
      const resolved = await PoCustomerVendorDataService.resolveVendorByPhone(intent.param);
      if (resolved.kind === "ambiguous") {
        return {
          text: formatVendorAmbiguousReply(resolved.matches, resolved.query),
          listContext: null,
        };
      }
      if (resolved.kind === "single") {
        return {
          text: await formatVendorFieldAnswer(resolved.vendor, "full_details", intent.param),
          listContext: null,
        };
      }
      return {
        text: `No vendor record found with phone number "${intent.param}".`,
        listContext: null,
      };
    }
    case "vendor_help_create": {
      return {
        text: [
          "HOW TO CREATE A NEW VENDOR / SUPPLIER IN AMPRACORE:",
          "1. Go to the **Vendors** page from the sidebar menu (or visit `/vendors`).",
          "2. Click the **+ Add Vendor** button at the top right of the page.",
          "3. Enter vendor details:",
          "   • Vendor / Supplier Name & Point of Contact",
          "   • Phone Number & Email Address",
          "   • Payment Terms (e.g. Net 30, COD) & Lead Time (days)",
          "   • Speciality (e.g. Machining, Fasteners, Electronics)",
          "   • Physical, Billing & Shipping Addresses",
          "4. Click **Save**. A unique Vendor Code (e.g. VEND-0001) will be generated automatically.",
        ].join("\n"),
        listContext: null,
      };
    }
    case "vendor_help_edit": {
      return {
        text: [
          "HOW TO EDIT A VENDOR PROFILE:",
          "1. Go to the **Vendors** page (`/vendors`).",
          "2. Search or find the vendor by name or vendor code (e.g. VEND-0001).",
          "3. Click the vendor row or click the **Edit** action button.",
          "4. Update fields (Speciality, Lead Time, Contact, Phone, Payment Terms, or Address).",
          "5. Click **Save Changes**.",
        ].join("\n"),
        listContext: null,
      };
    }
    case "vendor_help_deactivate": {
      return {
        text: [
          "VENDOR STATUS & DEACTIVATION:",
          "• **Active:** Vendor is active and available for issuing Purchase Orders (PO#).",
          "• **Pending:** Vendor record is awaiting approval or compliance check.",
          "• **Inactive:** Vendor is deactivated. Preserved for audit compliance but cannot receive new Purchase Orders.",
          "• To change status: Edit the vendor profile and update the **Status** dropdown.",
        ].join("\n"),
        listContext: null,
      };
    }
    case "vendor_help_fields": {
      return {
        text: [
          "VENDOR MODULE SCHEMA & FIELDS:",
          "AmpraCore tracks the following attributes for every supplier:",
          "• **Vendor Code:** Unique system identifier (e.g. VEND-0001)",
          "• **Vendor Name & Point of Contact**",
          "• **Contact Details:** Email Address, Phone Number",
          "• **Logistics & Terms:** Payment Terms (Net 30, COD), Lead Time (Days), Shipping Method",
          "• **Capability & Tags:** Speciality (e.g. Machining, Sheet Metal), Tags (Preferred, Certified)",
          "• **Addresses:** Main Physical Address, Billing Address, Shipping Address",
          "• **Status:** Active | Pending | Inactive",
          "• **Linked ERP Data:** Purchase Orders (PO#) & Supplier Invoices",
        ].join("\n"),
        listContext: null,
      };
    }
    case "vendor_help_sync": {
      return {
        text: [
          "VENDOR ACCOUNTING & SYNC INTEGRATION:",
          "• **Xero Contact Sync:** Vendors automatically sync bi-directionally with Xero Contacts when integration is enabled.",
          "• **QuickBooks Online:** Suppliers can be imported or synced via QuickBooks setup.",
          "• **Purchase Invoices:** Purchase Orders automatically map to vendor accounting contacts.",
        ].join("\n"),
        listContext: null,
      };
    }
    case "vendor_help_workflow": {
      return {
        text: [
          "VENDOR ERP WORKFLOW IN AMPRACORE:",
          "1. **Vendor Onboarding:** Create vendor with speciality, lead time, and payment terms.",
          "2. **Purchase Order (PO#):** Create a Purchase Order specifying items, quantities, and agreed prices.",
          "3. **Goods Receipt:** Track received goods against the vendor's PO and verify quantities.",
          "4. **Supplier Invoicing:** Match vendor invoice against received PO items.",
        ].join("\n"),
        listContext: null,
      };
    }
    case "vendor_search": {
      const page = await buildEntityListPage({
        entity: "vendor",
        mode: "search",
        searchTerm: intent.param,
        offset: 0,
      });
      return { text: page.reply, listContext: page.listContext };
    }
    case "vendor_list": {
      const page = await buildEntityListPage({
        entity: "vendor",
        mode: "list",
        offset: 0,
      });
      return { text: page.reply, listContext: page.listContext };
    }
    case "vendor_count": {
      const count = await PoCustomerVendorDataService.countVendors();
      return { text: `There are ${count} vendors in total.`, listContext: null };
    }
    case "vendor_export": {
      return {
        text: "CSV download isn't available in chat. Ask me to list vendors here, or export from the Vendors page in AmpraCore.",
        listContext: null,
      };
    }
    case "vendor_discuss": {
      return {
        text:
          "Sure — happy to help with vendors. What would you like to know? " +
          "I can list vendors, look someone up by name, or give a count.",
        listContext: null,
      };
    }
    default:
      return { text: "", listContext: null };
  }
}

export async function tryPcvFastAnswer(
  message: string,
  intent: PcvIntent,
  history: Array<{ role: string; content: string }> = [],
  topicCustomerFocus?: CustomerSessionFocus | null
): Promise<PcvFastAnswerResult | null> {
  const normalized = normalizeAiMessage(message);
  const session = buildPcvSessionContext(history, topicCustomerFocus);

  if (intent.type === "po_by_number" && intent.param) {
    const { reply } = await handlePOQuery(normalized, {
      ...session,
      lastPONumber: intent.param,
    });
    return { reply, listContext: null };
  }

  if (intent.type === "customer_by_code" || intent.type === "customer_by_name") {
    const { reply, ambiguousCandidates, updatedContext } = await handleCustomerMasterQuery(normalized, {
      lastCustomerCode: intent.type === "customer_by_code" ? intent.param : session.lastCustomerCode,
      lastCustomerName: intent.type === "customer_by_name" ? intent.param : session.lastCustomerName,
    });
    let lastCustomer: CustomerSessionFocus | null = null;
    if (updatedContext.lastCustomerName && !ambiguousCandidates?.length) {
      const resolved = await PoCustomerVendorDataService.resolveCustomerByName(
        updatedContext.lastCustomerName
      );
      if (resolved.kind === "single") {
        lastCustomer = {
          customerId: resolved.customer.id,
          customerName: resolved.customer.customerName,
        };
      }
    }
    return {
      reply,
      listContext: null,
      ambiguousCandidates,
      clearAmbiguous: !ambiguousCandidates?.length,
      lastCustomer,
    };
  }

  if (intent.type === "vendor_by_code" || intent.type === "vendor_by_name") {
    const { reply } = await handleVendorQuery(normalized, {
      lastVendorCode: intent.type === "vendor_by_code" ? intent.param : session.lastVendorCode,
      lastVendorName: intent.type === "vendor_by_name" ? intent.param : session.lastVendorName,
    });
    return { reply, listContext: null };
  }

  const { text, listContext, ambiguousCandidates, clearAmbiguous } =
    await buildPcvContextWithMeta(intent, normalized);
  if (!text) return null;

  if (
    intent.type.endsWith("_summary") ||
    intent.type.endsWith("_open") ||
    intent.type.endsWith("_received") ||
    intent.type.endsWith("_search") ||
    intent.type.endsWith("_list") ||
    intent.type.endsWith("_count") ||
    intent.type.endsWith("_discuss") ||
    intent.type === "customer_relationship_decline" ||
    intent.type.startsWith("customer_help_") ||
    intent.type.startsWith("customer_analytics_") ||
    intent.type === "customer_filter_list" ||
    intent.type === "customer_filter_count" ||
    CUSTOMER_MODULE_FAST_REPLY_INTENTS.includes(intent.type) ||
    intent.type.startsWith("vendor_help_") ||
    intent.type === "customer_by_email" ||
    intent.type === "customer_by_phone" ||
    intent.type === "vendor_by_email" ||
    intent.type === "vendor_by_phone" ||
    intent.type === "customer_export" ||
    intent.type === "vendor_export" ||
    intent.type === "po_by_vendor"
  ) {
    return {
      reply: text,
      listContext: listContext ?? null,
      ambiguousCandidates,
      clearAmbiguous,
    };
  }

  return null;
}

export async function handlePcvQuery(
  userMessage: string,
  intent?: PcvIntent,
  history: Array<{ role: string; content: string }> = [],
  recentHistory: Array<{ contextType: string }> = [],
  lastEntity: AiTopicEntity | null = null
): Promise<{
  context: string;
  systemPrompt: string;
  intent: PcvIntent;
  contextType: AiContextType;
  listContext?: AiLastListContext | null;
}> {
  const resolved =
    intent ?? resolvePcvIntent(userMessage, history, recentHistory, lastEntity);
  const { text, listContext } =
    resolved.type === "unknown"
      ? { text: "", listContext: null as AiLastListContext | null }
      : await buildPcvContextWithMeta(resolved, userMessage);
  const systemPrompt =
    resolved.type.startsWith("po_") ? PO_FOCUSED_SYSTEM_PROMPT : PCV_SYSTEM_PROMPT;

  return {
    context: text,
    systemPrompt,
    intent: resolved,
    contextType: contextTypeForPcvIntent(resolved),
    listContext: listContext ?? null,
  };
}
