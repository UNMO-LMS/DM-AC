import { Customer } from "../entity/Customer";
import { PoCustomerVendorDataService } from "./poCustomerVendorContextBuilder";
import { normalizeAiMessage } from "./aiMessageNormalizer";
import { isConversationalEntityTopic } from "./aiFuzzyNameMatch";
import {
  CUSTOMER_CHAT_DISAMBIGUATION_FOOTER,
  CUSTOMER_CHAT_NOT_FOUND,
  CUSTOMER_CHAT_NOT_FOUND_HINT,
  CUSTOMER_CHAT_SUGGESTIONS_FOOTER,
  customerChatDisambiguationLine,
  customerChatLabel,
} from "./aiCustomerChatDisplay";

export type CustomerMasterFieldIntent =
  | "customer_name"
  | "company"
  | "phone"
  | "email"
  | "address"
  | "billing_address"
  | "shipping_address"
  | "payment_terms"
  | "shipping_method"
  | "notes"
  | "comments"
  | "linked_sales_orders"
  | "purchasing_summary"
  | "full_details"
  | "exists_check";

export function extractCustomerCode(text: string): string | null {
  const normalized = normalizeAiMessage(text);
  // CUST-1234 / cust-1234 / CUST#1234
  const dashed = normalized.match(/\b(CUST[-#][A-Za-z0-9]+)\b/i);
  if (dashed?.[1]) return dashed[1].replace(/\s/g, "-").replace(/#/g, "-").toUpperCase();

  // "customer code 1234" / "customer code 2SOFDT"
  const withLabel = normalized.match(/\bcustomer\s+code\s+([A-Za-z0-9]{2,20})\b/i);
  if (withLabel?.[1]) return `CUST-${withLabel[1].toUpperCase()}`;

  // Short form only: "cust 1234" / "show me cust 2SOFDT" — never match the word "customer"
  const spaced = normalized.match(/\bcust\s+([A-Za-z0-9]{2,20})\b/i);
  if (
    spaced?.[1] &&
    !/^(list|all|named|called|with|the|me|a|an|count|on|in|for|is|are|and|or)$/i.test(spaced[1])
  ) {
    return `CUST-${spaced[1].toUpperCase()}`;
  }
  return null;
}

const CUSTOMER_NAME_FILLER =
  /^(list|all|details|info|data|please|pls|the|our|me|us|any|records?|csv|download|button|which|are|in|this|system|total|current|active|customers?|clients?|vendors?|suppliers?|co|corp|inc|ltd|full|record|of)$/i;

function cleanExtractedCustomerName(raw: string): string | null {
  let name = raw
    .replace(/[?.!,]+$/g, "")
    .replace(/^(?:as|the|a|an)\s+/i, "") // "named as Amelia" → Amelia
    .replace(/['’]s\b.*$/i, "")
    .replace(/\b(info|details?|record|profile|data|made|bought|spent|purchased)\s*$/i, "")
    .trim();
  if (!name || name.length < 2) return null;
  if (CUSTOMER_NAME_FILLER.test(name)) return null;
  // Reject list-ish / domain noun captures: "me customers", "all customers", "urgent jobs", "vendors"
  if (/\b(customers?|vendors?|suppliers?|jobs?|items?|quotations?|quotes?|pos?|sales\s+orders?|purchase\s+orders?|list)\b/i.test(name)) return null;
  if (/^(which|who|what|how|when|where|me|my|our|the|a|an|as|pull|up|show|find|urgent)\b/i.test(name)) return null;
  return name;
}

/** Name-first existence: "Ali Test do we have any?" */
export function extractNameFirstCustomerCandidate(text: string): string | null {
  const normalized = normalizeAiMessage(text).replace(/[?.!,]+$/g, "").trim();
  const m = normalized.match(
    /^([A-Za-z][A-Za-z0-9.'-]{0,40}(?:\s+[A-Za-z][A-Za-z0-9.'-]{0,40}){0,3})\s+(?:do we have|have we got|is there)\s+(?:any|a|one)?\s*\??$/i
  );
  return m?.[1] ? cleanExtractedCustomerName(m[1]) : null;
}

/** Bare name with no verb: "Amelia Johnson" or "tabin noor" */
export function extractBareCustomerNameCandidate(text: string): string | null {
  const normalized = normalizeAiMessage(text).replace(/[?.!,]+$/g, "").trim();
  if (!normalized || normalized.length < 2) return null;
  if (
    /\b(hello|hi|hey|thanks|thank|yes|no|ok|okay|please|pls|show|list|share|how|many|do|we|have|is|are|can|could|want|customer|customers|vendor|vendors|job|jobs|item|items|po|so|quotation|quote|download|csv|task|tasks|today|discuss|talk|regarding|kese|kaise|haal|status|pending|active|inactive|next|previous|prev|more|continue|back|first|page|why|where|what|when|who)\b/i.test(
      normalized
    )
  ) {
    return null;
  }
  if (
    !/^[A-Za-z0-9.'-]+(?:\s+[A-Za-z0-9.'-]+){0,3}$/.test(normalized)
  ) {
    return null;
  }
  return cleanExtractedCustomerName(normalized);
}

/**
 * Single name-extraction path for lookup / existence / field questions.
 * Fuzzy matching happens later in getCustomerByName — this only pulls the query string.
 */
export function extractCustomerNameFromMessage(text: string): string | null {
  const normalized = normalizeAiMessage(text).replace(/[?.!,]+$/g, "").trim();
  if (/\b(sales\s+order|quotation|quote|so[-\s#]?\d|job\s*#?\d)\b/i.test(normalized)) {
    return null;
  }
  // Vendor-scoped messages belong to vendor extraction
  if (/\b(vendors?|suppliers?)\b/i.test(normalized) && !/\bcustomers?\b/i.test(normalized)) {
    return null;
  }

  const nameFirst = extractNameFirstCustomerCandidate(normalized);
  if (nameFirst) return nameFirst;

  // Multi-word name captures (up to 4 words)
  const properName = "([A-Za-z0-9.'-]+(?:\\s+[A-Za-z0-9.'-]+){0,3})";
  const patterns: RegExp[] = [
    new RegExp(`(?:named|called|named\\s+as|with\\s+name|by\\s+name)\\s+["']?${properName}["']?\\s*$`, "i"),
    new RegExp(
      `(?:do we have|is there|have we got)\\s+(?:a|any)?\\s*customer\\s+(?:named|called|named\\s+as|with\\s+name|by\\s+name)?\\s*["']?${properName}["']?\\s*$`,
      "i"
    ),
    new RegExp(`\\bis\\s+${properName}\\s+(?:one\\s+of\\s+our\\s+customers?|a\\s+valid\\s+customer|a\\s+customer)\\b`, "i"),
    new RegExp(`\\bdoes\\s+${properName}\\s+exist\\s+(?:as\\s+)?(?:a\\s+)?customer\\b`, "i"),
    new RegExp(
      `(?:find|show|get|search(?:\\s+for)?|look\\s*up|pull\\s*up|looking\\s+for)\\s+(?:a|the)?\\s*customer\\s+(?:named|called)?\\s*["']?${properName}["']?\\s*$`,
      "i"
    ),
    new RegExp(`(?:find|show\\s+me|show|get|search(?:\\s+for)?|look\\s*up|pull\\s*up)\\s+["']?${properName}["']?\\s*$`, "i"),
    new RegExp(
      `(?:i\\s+want\\s+the\\s+record\\s+for|show\\s+all\\s+customers\\s+named|which|show\\s+me\\s+both|i\\s+need\\s+to\\s+select\\s+the\\s+correct)\\s+["']?${properName}["']?`,
      "i"
    ),
    new RegExp(
      `(?:can\\s+i\\s+see|see)\\s+(?:the\\s+)?(?:record|details?|info)\\s+for\\s+["']?${properName}["']?\\s*$`,
      "i"
    ),
    new RegExp(
      `(?:tell\\s+me\\s+)?(?:everything\\s+about|all\\s+about)\\s+["']?${properName}["']?\\s*$`,
      "i"
    ),
    new RegExp(
      `(?:show\\s+me\\s+)?(?:all\\s+)?(?:full\\s+)?(?:record|details?|info|contact\\s+information|contact\\s+details|contact\\s+person)\\s+for\\s+["']?${properName}["']?\\s*$`,
      "i"
    ),
    new RegExp(
      `(?:email|phone(?:\\s+number)?|address|payment\\s+terms|contact\\s+information|contact\\s+details|contact\\s+person)\\s+(?:for|of)\\s+(?:customer\\s+)?${properName}\\s*$`,
      "i"
    ),
    new RegExp(
      `(?:what's|what\\s+is|whats)\\s+(?:the\\s+)?(?:email|phone(?:\\s+number)?|address|contact\\s+information|contact\\s+details|contact\\s+person)\\s+(?:for|of)\\s+${properName}\\s*$`,
      "i"
    ),
    new RegExp(`(?:how\\s+much|total)\\s+(?:purchasing|purchases|spend|spending|sales|revenue)\\s+(?:has|for|by)?\\s*["']?${properName}["']?\\s*(?:made|bought|spent)?\\s*$`, "i"),
    new RegExp(`how\\s+much\\s+has\\s+["']?${properName}["']?\\s*(?:purchased|spent|bought)\\s*$`, "i"),
    new RegExp(`(?:what's|what\\s+is|whats)?\\s*${properName}['’]s\\s+(?:phone(?:\\s+number)?|email|address|info|details?|contact\\s+information)\\b`, "i"),
    new RegExp(
      `(?:edit|update|change|modify)\\s+(?:customer\\s+)?["']?${properName}["']?(?:['’]s)?\\b`,
      "i"
    ),
    new RegExp(
      `(?:what\\s+is|what's|whats)\\s+${properName}['’]s\\s+(?:payment\\s+terms|phone|email|address|shipping\\s+method|shipping|billing|tier|credit\\s+limit|currency|notes?)`,
      "i"
    ),
    new RegExp(
      `\\b([A-Z][A-Za-z0-9.'-]+(?:\\s+[A-Z][A-Za-z0-9.'-]+){0,2})['’]s\\s+(?:payment\\s+terms|phone|email|address|shipping\\s+method|shipping|billing|tier|credit\\s+limit|currency|notes?)`,
      "i"
    ),
    new RegExp(`(?:delete|remove)\\s+(?:the\\s+)?(?:customer\\s+(?:named\\s+)?)?["']?${properName}["']?\\b`, "i"),
    new RegExp(`(?:remove|delete)\\s+["']?${properName}["']?\\s+from\\s+(?:the\\s+)?customers?\\b`, "i"),
    new RegExp(`customer\\s+["']?${properName}["']?\\s*(?:phone|email|address|payment|company|contact)`, "i"),
    new RegExp(`(?:customer\\s+)?profile\\s+for\\s+["']?${properName}["']?\\s*$`, "i"),
    // "do we have Micheal" without entity word
    new RegExp(`(?:do we have|have we got|is there)\\s+(?:a|any)?\\s*${properName}\\s*$`, "i"),
  ];

  for (const pattern of patterns) {
    const m = normalized.match(pattern);
    const cleaned = m?.[1] ? cleanExtractedCustomerName(m[1]) : null;
    if (cleaned) return cleaned;
  }

  return extractBareCustomerNameCandidate(normalized);
}

export function isCustomerExistenceQuestion(message: string): boolean {
  const m = String(message || "").toLowerCase();
  const mentionsCustomer =
    /\bcustomers?\b/i.test(message) || /\bCUST[-#]?\w+/i.test(message);
  const implicitNameExistence = /\bdo we have\s+any(?:one|body)?\s+named\b/i.test(m);
  if (!mentionsCustomer && !implicitNameExistence) {
    return false;
  }
  if (
    /\b(show|list|get|view|give|display|share|pull\s*up|download|csv|export|how\s+many|count)\b/.test(
      m
    ) &&
    !/\b(do we have|is there|does .+ exist|valid customer)\b/.test(m)
  ) {
    return false;
  }
  return (
    /\bdo we have\b.*\bcustomers?\b/.test(m) ||
    /\b(is there|are there)\s+any\b.*\bcustomers?\b/.test(m) ||
    /\bis\s+.+\s+one of our customers?\b/.test(m) ||
    /\bis\s+.+\s+a\s+(?:valid\s+)?customers?\b/.test(m) ||
    /\bdoes\s+.+\s+exist\s+(?:as\s+)?(?:a\s+)?customers?\b/.test(m) ||
    /\bdo we have\s+any(?:one|body)?\s+named\b/.test(m) ||
    /\bdo we have\s+anyone\s+named\b/.test(m) ||
    /\bis\s+cust[-#]?\w+\s+a\s+valid\s+customers?\b/.test(m) ||
    /\bdo we have\s+a\s+customers?\s+with\s+code\b/.test(m) ||
    (/\bin the system\b/.test(m) && /\bcustomers?\b/.test(m))
  );
}

/** SO/PO order history for a customer — not in core customer AI scope yet. */
export function customerRelationshipScopeDeclineReply(): string {
  return (
    "I can show customer profile fields (name, contact, address, payment terms), " +
    "but linked sales orders and purchase history aren't available in chat yet. " +
    "Use the Customers page or Sales Orders list in AmpraCore for order data."
  );
}

export function isCustomerRelationshipQuestion(message: string): boolean {
  const raw = String(message || "").trim();
  const m = raw.toLowerCase();
  if (!raw) return false;

  if (
    /\b(how\s+(?:do|to|does|can)|where\s+(?:do|can)|workflow|process|what\s+fields|guide|steps)\b/i.test(
      m
    ) &&
    /\bcustomers?\b/.test(m)
  ) {
    return false;
  }

  if (/^(so|sales\s*orders?|orders|purchases?|purchasing|spend|spending)$/i.test(raw)) {
    return true;
  }

  if (/\b(vendors?|suppliers?)\b/.test(m) && !/\bcustomers?\b/.test(m)) {
    return false;
  }

  if (
    /(sales\s+orders?).*(for|linked)|orders?\s+for\s+(?:this\s+)?customer/.test(m) ||
    /\bwhat\s+(?:orders?|sales\s+orders?)\s+(?:does|has)\b/i.test(m) ||
    (/\b(list|show|get|view)\b.*\b(sales\s+orders?|orders?)\b.*\bfor\b/i.test(m) &&
      /\bcustomer/.test(m)) ||
    (/\bpurchase\s+orders?\b/.test(m) && /\bcustomers?\b/.test(m))
  ) {
    return true;
  }

  if (
    /\b(what\s+is|what's|whats)\s+(?:[a-z\s]+?)?(?:total\s+)?(purchases?|purchasing|spend|spending|revenue)\b/.test(
      m
    ) ||
    /\b(revenue|income|spend|spending|purchases?)\s+from\b/.test(m) ||
    /\bpurchasing\s+history\s+(for|of)\b/.test(m) ||
    /\btotal\s+purchases?\s+(?:for|of|by)\b/.test(m) ||
    /\bwhat\b.*\btotal\s+(purchases?|purchasing|spend|revenue)\b/.test(m)
  ) {
    return true;
  }

  if (
    /\b(how\s+much|total)\b.*\b(purchas|bought|spent|orders?|sales|revenue|buy)\b/.test(m) &&
    (/\bcustomer/.test(m) || /\bfor\b/.test(m) || /\bfrom\b/.test(m))
  ) {
    return true;
  }

  if (
    /\b(open|pending|active|outstanding)\s*(orders?|sos?|sales\s+orders?)\b/.test(m) &&
    !/\b(vendors?|suppliers?|purchase\s+orders?)\b/.test(m)
  ) {
    return true;
  }

  if (
    /\b(top|highest|most|biggest|largest|best)\b.*\bcustomers?\b.*\b(spend|spending|revenue|orders?|purchases?)\b/.test(
      m
    ) ||
    /\bcustomers?\b.*\b(top|highest|most|biggest)\b.*\b(spend|revenue|orders?)\b/.test(m) ||
    /\b(rank|compare|sort|order)\b.*\bcustomers?\b/.test(m) ||
    /\bwhich\s+customer\b.*\b(bought|spent|purchased|ordered)\s+the\s+most\b/.test(m) ||
    /\bcustomer\s+with\s+(highest|most|largest)\b/.test(m)
  ) {
    return true;
  }

  return false;
}

export function detectCustomerMasterFieldIntent(msg: string): CustomerMasterFieldIntent {
  const m = msg.toLowerCase();
  if (isCustomerExistenceQuestion(msg)) {
    return "exists_check";
  }
  if (/\bcustomer\s+name\b/i.test(msg) && !/\bcustomer\s+named\b/i.test(msg)) {
    return "customer_name";
  }
  if (/(phone|mobile|contact number)/.test(m)) return "phone";
  if (/(email)/.test(m) && !/sales\s*person/.test(m)) return "email";
  if (/(billing\s*address)/.test(m)) return "billing_address";
  if (/(shipping\s*address|ship\s+to)/.test(m)) return "shipping_address";
  if (/(address)/.test(m)) return "address";
  if (/(payment\s*terms)/.test(m)) return "payment_terms";
  if (/(shipping\s*method)/.test(m)) return "shipping_method";
  if (/(sales\s+orders?).*(for|linked)|orders?\s+for\s+this\s+customer/.test(m)) {
    return "linked_sales_orders";
  }
  if (
    /\b(how\s+much|total|amount|sum|volume|value|money)\b.*\b(purchas|bought|spent|orders?|sales|revenue|buy)\b/.test(m) ||
    /\b(purchasing|purchases|spending|spend|sales\s+volume|total\s+spent)\b/.test(m)
  ) {
    return "purchasing_summary";
  }
  if (/(comment|note)/.test(m)) return "comments";
  if (/(notes)/.test(m)) return "notes";
  if (
    /\b(company\s+name|what\s+company|which\s+company|company\s+for)\b/.test(m) ||
    (/\bcompan(y|ies)\b/.test(m) && !/quickbooks|xero|accounting|customer/.test(m))
  ) {
    return "company";
  }
  if (
    /(show customer|customer details|customer overview|company details|full record|all details|what fields|contact information|contact details|contact person)/.test(
      m
    )
  ) {
    return "full_details";
  }
  return "full_details";
}

export function isCustomerMasterQuestion(message: string): boolean {
  if (/\b(sales\s+orders?|so[-\s#]?\d+|quotations?|quotes?|qt[-\s#]?\d+)\b/i.test(message)) {
    return false;
  }
  if (/\bjob\s*#?\d+/i.test(message)) return false;
  if (/\bcustomers?\b/i.test(message) && /\bjobs?\b/i.test(message) && !/\b(how\s+many|list|csv)\b/i.test(message)) {
    return false;
  }

  // Conversational "discuss customers" is handled separately — not master data
  if (isConversationalEntityTopic(message)) return false;

  if (extractNameFirstCustomerCandidate(message) || extractBareCustomerNameCandidate(message)) {
    return true;
  }

  // Name lookup / field ask without the word "customer" (e.g. "look up Oliver Smith")
  const extractedName = extractCustomerNameFromMessage(message);
  if (extractedName && !/\b(customers?|list|all)\b/i.test(extractedName)) {
    return true;
  }

  const intent = detectCustomerMasterFieldIntent(message);
  if (intent !== "full_details" && intent !== "exists_check") {
    if (extractCustomerCode(message) || extractCustomerNameFromMessage(message)) return true;
    if (/\b(customer|company|companies)\b/i.test(message) && !/\b(sales\s+order|quotation)\s+\d/i.test(message)) {
      return true;
    }
  }

  return (
    /\b(CUST[-\s#]?\w+)\b/i.test(message) ||
    /\b(how\s+many|number\s+of|count\s+of|customer\s+count|total\s+number)\b.*\b(customers?|compan(?:y|ies))\b/i.test(
      message
    ) ||
    /\b(customers?|compan(?:y|ies))\b.*\b(how\s+many|in\s+total|count)\b/i.test(message) ||
    /\bcustomer\s+count\b/i.test(message) ||
    /\b(find|show|search|list|get|view|give|display|share|pull\s*up|who\s+are|what\s+are)\b.*\b(customers?|compan(?:y|ies))\b/i.test(
      message
    ) ||
    /\b(customers?|compan(?:y|ies))\b.*\b(list|all)\b/i.test(message) ||
    /\b(we have|ok\s+share|share)\b.*\b(list\s+of\s+)?customers?\b/i.test(message) ||
    /\b(can you|could you|can u|please|pls|i want)\b.*\b(see|show|list|get|view|share|display|download|export)\b.*\b(customers?|compan(?:y|ies))\b/i.test(
      message
    ) ||
    /\b(do we have|have we got)\b.*\b(customers?|compan(?:y|ies))\b/i.test(message) ||
    /\b(download|csv|export)\b.*\bcustomers?\b/i.test(message) ||
    /\bcustomers?\b.*\b(download|csv|export)\b/i.test(message) ||
    /\bis\s+.+\s+a\s+customer\b/i.test(message) ||
    /\bdoes\s+.+\s+exist\s+(?:as\s+)?(?:a\s+)?customer\b/i.test(message) ||
    /\bis\s+(that|this|the)\s+customer\b/i.test(message) ||
    /\bcustomer\b.*\bin\s+the\s+system\b/i.test(message) ||
    /\bcustomer\s+(?:record|master|profile|named|called)\b/i.test(message) ||
    /\bcompan(?:y|ies)\s+(?:record|named|called|for)\b/i.test(message) ||
    (/\b(customers?|compan(?:y|ies))\b/i.test(message) &&
      /(phone|email|address|payment\s+terms|shipping|company|fields?|details?|record)/i.test(message) &&
      !/\b(sales\s+order|so-|quotation|qt-)/i.test(message))
  );
}

export function formatCustomerAmbiguousReply(matches: Customer[], query: string): string {
  const lines = matches.map((c) => customerChatDisambiguationLine(c));
  return [
    `Found ${matches.length} customers matching "${query}":`,
    ...lines,
    CUSTOMER_CHAT_DISAMBIGUATION_FOOTER,
  ].join("\n");
}

export function formatCustomerSuggestionsReply(suggestions: Customer[], query: string): string {
  const lines = suggestions.map((c) => customerChatDisambiguationLine(c));
  return [
    `No exact match for "${query}". Did you mean:`,
    ...lines,
    CUSTOMER_CHAT_SUGGESTIONS_FOOTER,
  ].join("\n");
}

export async function formatCustomerMasterAnswer(
  customer: Customer | null,
  fieldIntent: CustomerMasterFieldIntent,
  nameHint?: string
): Promise<string> {
  if (!customer) {
    const cleanHint = nameHint && !/^(customers?|vendors?|jobs?|pos?|sales\s+orders?)$/i.test(nameHint.trim()) ? nameHint.trim() : null;
    if (fieldIntent === "exists_check") {
      const code = extractCustomerCode(cleanHint || "");
      if (code) {
        return "No matching customer found.";
      }
      return cleanHint
        ? `No customer named ${cleanHint} found.`
        : "No matching customer found.";
    }
    return cleanHint ? CUSTOMER_CHAT_NOT_FOUND_HINT(cleanHint) : CUSTOMER_CHAT_NOT_FOUND;
  }

  const label = customerChatLabel(customer);

  switch (fieldIntent) {
    case "customer_name":
      return `Customer: ${customer.customerName}`;
    case "company":
      return `Company for ${label}: ${customer.company || "not specified"}`;
    case "phone":
      return `Phone for ${label}: ${customer.phoneNo || "not specified"}`;
    case "email":
      return `Email for ${label}: ${customer.emailAddress || "not specified"}`;
    case "address":
      return `Address for ${label}: ${customer.address || "not specified"}`;
    case "billing_address":
      return `Billing address for ${label}: ${customer.billingAddress || "not specified"}`;
    case "shipping_address":
      return `Shipping address for ${label}: ${customer.shippingAddress || "not specified"}`;
    case "payment_terms":
      return `Payment terms for ${label}: ${customer.paymentTerms || "not specified"}`;
    case "shipping_method":
      return `Shipping method for ${label}: ${customer.shippingMethod || "not specified"}`;
    case "notes":
      return `Notes for ${label}: ${customer.notes || "not specified"}`;
    case "comments": {
      const comments = customer.comments || [];
      if (!comments.length) return `No comments for ${label}.`;
      return comments.map((c) => `• ${c.commentText}`).join("\n");
    }
    case "linked_sales_orders":
    case "purchasing_summary":
      return customerRelationshipScopeDeclineReply();
    case "exists_check":
      return `Yes — ${label} is in the system.`;
    case "full_details":
    default:
      return [
        label,
        `Status: ${customer.status || "Active"}${customer.customerTier ? ` | Tier: ${customer.customerTier}` : ""}${customer.industry ? ` | Industry: ${customer.industry}` : ""}`,
        `Company: ${customer.company || "not specified"}`,
        `Phone: ${customer.phoneNo || "not specified"} | Email: ${customer.emailAddress || "not specified"}`,
        `Payment terms: ${customer.paymentTerms || "not specified"}${customer.creditLimit ? ` | Credit Limit: ${customer.currencyCode || "$"}${customer.creditLimit}` : ""}`,
        `Shipping: ${customer.shippingMethod || "not specified"}`,
        `Address: ${customer.address || "not specified"}`,
        `Billing: ${customer.billingAddress || "not specified"}`,
        `Shipping: ${customer.shippingAddress || "not specified"}`,
        "",
        "💡 Quick Actions:",
        `• Reply "Contact" for phone & email or "Terms" for payment/shipping rules.`,
      ].join("\n");
  }
}

export async function handleCustomerMasterQuery(
  userMessage: string,
  sessionCtx: { lastCustomerCode?: string; lastCustomerName?: string }
): Promise<{
  reply: string;
  updatedContext: { lastCustomerCode?: string; lastCustomerName?: string };
  ambiguousCandidates?: string[];
}> {
  const code = extractCustomerCode(userMessage) ?? sessionCtx.lastCustomerCode ?? null;
  const nameHint = extractCustomerNameFromMessage(userMessage) ?? sessionCtx.lastCustomerName ?? null;
  const fieldIntent = detectCustomerMasterFieldIntent(userMessage);

  if (
    isCustomerRelationshipQuestion(userMessage) ||
    fieldIntent === "linked_sales_orders" ||
    fieldIntent === "purchasing_summary"
  ) {
    return {
      reply: customerRelationshipScopeDeclineReply(),
      updatedContext: {
        lastCustomerCode: sessionCtx.lastCustomerCode,
        lastCustomerName: sessionCtx.lastCustomerName,
      },
    };
  }

  let customer: Customer | null = null;

  if (code) {
    // Direct code lookup — bypass fuzzy name matching entirely
    customer = await PoCustomerVendorDataService.getCustomerByCode(code);
    const reply = await formatCustomerMasterAnswer(customer, fieldIntent, code);
    return {
      reply,
      updatedContext: {
        lastCustomerCode: customer?.customerCode ?? code ?? undefined,
        lastCustomerName: customer?.customerName ?? undefined,
      },
    };
  }

  if (nameHint) {
    const resolved = await PoCustomerVendorDataService.resolveCustomerByName(nameHint);
    if (resolved.kind === "ambiguous") {
      if (fieldIntent === "exists_check") {
        return {
          reply: `Yes — ${resolved.matches.length} customers named "${resolved.query}" are in the system.`,
          updatedContext: {
            lastCustomerCode: sessionCtx.lastCustomerCode,
            lastCustomerName: nameHint,
          },
          ambiguousCandidates: resolved.matches.map((c) => c.customerCode),
        };
      }
      return {
        reply: formatCustomerAmbiguousReply(resolved.matches, resolved.query),
        updatedContext: {
          lastCustomerCode: sessionCtx.lastCustomerCode,
          lastCustomerName: nameHint,
        },
        ambiguousCandidates: resolved.matches.map((c) => c.customerCode),
      };
    }
    if (resolved.kind === "suggestions") {
      if (fieldIntent === "exists_check") {
        return {
          reply: `No customer named ${nameHint} found.`,
          updatedContext: {
            lastCustomerCode: sessionCtx.lastCustomerCode,
            lastCustomerName: nameHint,
          },
        };
      }
      return {
        reply: formatCustomerSuggestionsReply(resolved.suggestions, resolved.query),
        updatedContext: {
          lastCustomerCode: sessionCtx.lastCustomerCode,
          lastCustomerName: nameHint,
        },
      };
    }
    if (resolved.kind === "single") {
      customer = resolved.customer;
    }
  }

  const reply = await formatCustomerMasterAnswer(customer, fieldIntent, nameHint || undefined);

  return {
    reply,
    updatedContext: {
      lastCustomerCode: customer?.customerCode ?? code ?? undefined,
      lastCustomerName: customer?.customerName ?? nameHint ?? undefined,
    },
  };
}
