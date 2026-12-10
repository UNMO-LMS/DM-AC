import { Vendor } from "../entity/Vendor";
import {
  formatPOListForReply,
  PoCustomerVendorDataService,
} from "./poCustomerVendorContextBuilder";
import { normalizeAiMessage } from "./aiMessageNormalizer";
import { isConversationalEntityTopic } from "./aiFuzzyNameMatch";

export type VendorFieldIntent =
  | "vendor_name"
  | "phone"
  | "email"
  | "address"
  | "payment_terms"
  | "specialty"
  | "lead_time"
  | "point_of_contact"
  | "linked_purchase_orders"
  | "purchasing_summary"
  | "full_details"
  | "exists_check";

export function extractVendorCode(text: string): string | null {
  const normalized = normalizeAiMessage(text);
  
  // VEND-1234 / vend-1234 / VEND#1234
  const dashed = normalized.match(/\b(VEND[-#][A-Za-z0-9]+)\b/i);
  if (dashed?.[1]) return dashed[1].replace(/\s/g, "-").replace(/#/g, "-").toUpperCase();

  const explicit = normalized.match(/\bvendor\s+code\s+["']?(\w+)["']?/i);
  if (explicit?.[1]) return `VEND-${explicit[1].toUpperCase()}`;

  const spaced = normalized.match(/\bvend\s+([A-Za-z0-9]{1,20})\b/i);
  if (
    spaced?.[1] &&
    !/^(list|all|named|called|with|the|me|a|an|count|on|in|for|is|are|and|or)$/i.test(spaced[1])
  ) {
    return `VEND-${spaced[1].toUpperCase()}`;
  }

  const qb = normalized.match(/\b(QB-\d+)\b/i);
  if (qb?.[1]) return qb[1].toUpperCase();

  return null;
}

const VENDOR_NAME_STOP_WORDS = new Set([
  "registered",
  "any",
  "have",
  "created",
  "name",
  "named",
  "called",
  "for",
  "him",
  "her",
  "them",
  "it",
  "this",
  "that",
  "workflow",
  "process",
  "all",
]);

function cleanVendorNameCandidate(raw: string): string | null {
  const name = raw
    .replace(/[?.!,]+$/g, "")
    .replace(/\s+(registered|any|po|pos|purchase|purchases|orders?|for|him|her|them|made|bought|spent|issued)\b.*$/i, "")
    .trim();
  if (!name || name.length < 2) return null;
  if (VENDOR_NAME_STOP_WORDS.has(name.toLowerCase())) return null;
  return name;
}

export function extractVendorNameFromMessage(text: string): string | null {
  const normalized = normalizeAiMessage(text).replace(/[?.!,]+$/g, "").trim();
  if (/\bjob\s*#?\d+/i.test(normalized) && !/\bvendor\s+(?:named|called|name)/i.test(normalized)) {
    return null;
  }

  const possessiveLead = normalized.match(/^(.+?)['']s\s+lead\s*time/i);
  if (possessiveLead?.[1]) {
    const name = cleanVendorNameCandidate(possessiveLead[1].trim());
    if (name) return name;
  }

  const patterns = [
    /vendor\s+name\s+([a-zA-Z0-9][\w\s.-]{0,60}?)\s*$/i,
    /supplier\s+name\s+([a-zA-Z0-9][\w\s.-]{0,60}?)\s*$/i,
    /(?:for|from|by)\s+vendor\s+name\s+([a-zA-Z0-9][\w\s.-]{0,60}?)\s*$/i,
    /vendor\s+(?:named|called)\s+["']?([^"']+?)["']?\s*$/i,
    /supplier\s+(?:named|called)\s+["']?([^"']+?)["']?\s*$/i,
    /(?:find|show|get|about|any|search(?:\s+for)?|look\s*up|pull\s*up)\s+(?:vendor|supplier)\s+["']?([^"']+?)["']?\s*$/i,
    /(?:phone|email|address|payment\s+terms)\s+(?:for|of)\s+(?:vendor|supplier)\s+["']?([^"']+?)["']?\s*$/i,
    /purchase\s+orders?\s+(?:for|from|by)\s+(?:vendor|supplier)\s+["']?([^"']+?)["']?\s*$/i,
    /(?:purchase|purchases|po|pos)\s+.*?\bfor\s+vendor\s+["']?([^"']+?)["']?\s*$/i,
    /(?:how\s+much|total)\s+(?:purchasing|purchases|spend|spending)\s+(?:from|for|with)\s+(?:vendor|supplier)?\s*["']?([^"']+?)["']?\s*(?:made|issued)?\s*$/i,
    /vendor\s+([a-zA-Z][a-zA-Z0-9]{1,40})\s+(?:registered|any|have)/i,
    // Multi-word vendor names: "show vendor List Co"
    /\b(?:vendor|supplier)\s+([A-Z][A-Za-z0-9][\w.-]*(?:\s+[A-Za-z0-9][\w.-]*){0,4})\s*$/,
    /\bvendor\s+([a-zA-Z][a-zA-Z0-9]{1,40})\b/i,
    /\bsupplier\s+([a-zA-Z][a-zA-Z0-9]{1,40})\b/i,
  ];

  for (const pattern of patterns) {
    const m = normalized.match(pattern);
    const cleaned = m?.[1] ? cleanVendorNameCandidate(m[1]) : null;
    if (cleaned) return cleaned;
  }
  return extractBareVendorNameCandidate(normalized);
}

export function extractBareVendorNameCandidate(text: string): string | null {
  const normalized = normalizeAiMessage(text).replace(/[?.!,]+$/g, "").trim();
  if (!normalized || normalized.length < 2 || normalized.length > 50) return null;

  const fillerRegex =
    /\b(hello|hi|hey|thanks|thank|yes|no|ok|okay|please|pls|show|list|share|how|many|do|we|have|is|are|can|could|want|vendor|vendors|supplier|suppliers|job|jobs|item|items|po|so|quotation|quote|download|csv|task|tasks|today|discuss|talk|regarding|status|pending|active|inactive|next|previous|prev|more|continue|back|first|page|why|where|what|when|who)\b/i;
  if (fillerRegex.test(normalized)) return null;

  const patternRegex = /^[A-Za-z0-9.'-]+(?:\s+[A-Za-z0-9.'-]+){0,4}$/;
  if (!patternRegex.test(normalized)) return null;

  return cleanVendorNameCandidate(normalized);
}

export function formatVendorAmbiguousReply(matches: Vendor[], query: string): string {
  const lines = matches.map((v) => {
    const spec = v.speciality ? ` | Speciality: ${v.speciality}` : "";
    return `• ${v.vendorCode} — ${v.vendorName}${spec}`;
  });
  return [
    `Found ${matches.length} vendors matching "${query}":`,
    ...lines,
    `Which one did you mean? Reply with the vendor code (e.g. ${matches[0]?.vendorCode || "VEND-0001"}).`,
  ].join("\n");
}

export function formatVendorSuggestionsReply(suggestions: Vendor[], query: string): string {
  const lines = suggestions.map((v) => `• ${v.vendorCode} — ${v.vendorName}`);
  return [
    `No exact match for "${query}". Did you mean:`,
    ...lines,
    `Reply with a vendor code or a more specific name.`,
  ].join("\n");
}

export function isVendorPurchaseOrderQuestion(message: string): boolean {
  const m = message.toLowerCase();
  return (
    /\b(vendors?|suppliers?)\b/.test(m) &&
    /\b(purchase\s+orders?|\bpos?\b|purchases?)\b/.test(m)
  );
}

export function detectVendorFieldIntent(msg: string): VendorFieldIntent {
  const m = msg.toLowerCase();
  if (/(vendor\s*name|supplier\s*name|who is the vendor)/.test(m)) return "vendor_name";
  if (/(phone|mobile|contact)/.test(m)) return "phone";
  if (/(email)/.test(m)) return "email";
  if (/(billing|shipping\s*address|address)/.test(m)) return "address";
  if (/(payment\s*terms)/.test(m)) return "payment_terms";
  if (/(specialit|specialty|speciality)/.test(m)) return "specialty";
  if (/(lead\s*time)/.test(m)) return "lead_time";
  if (/(point\s*of\s*contact|contact\s*person)/.test(m)) return "point_of_contact";
  if (/(purchase\s+orders?).*(for|from|by)|pos?\s+(?:for|from)/.test(m)) {
    return "linked_purchase_orders";
  }
  if (
    /\b(how\s+much|total|amount|sum|volume|value|money)\b.*\b(purchas|bought|spent|orders?|pos?|buy)\b/.test(m) ||
    /\b(purchasing|purchases|spending|spend|order\s+volume|total\s+spend)\b/.test(m)
  ) {
    return "purchasing_summary";
  }
  if (/(does.*exist|find vendor)/.test(m)) return "exists_check";
  if (/(show vendor|vendor details|supplier details)/.test(m)) return "full_details";
  return "full_details";
}

export function isVendorMasterQuestion(message: string): boolean {
  if (/\bjob\s*#?\d+/i.test(message) && !/\b(vendor|supplier)\s+(?:record|master|named)/i.test(message)) {
    if (!/(purchase\s+order|po[#\s-]?\d)/i.test(message)) return false;
  }

  if (isConversationalEntityTopic(message)) return false;

  const intent = detectVendorFieldIntent(message);
  if (intent !== "full_details" && intent !== "exists_check") {
    if (extractVendorCode(message) || extractVendorNameFromMessage(message)) return true;
    if (/\b(vendor|supplier)s?\b/i.test(message)) return true;
    if (intent === "lead_time" && /['']s\s+lead\s*time/i.test(message)) return true;
  }

  return (
    isVendorPurchaseOrderQuestion(message) ||
    /\b(how\s+many|number\s+of|count\s+of|vendor\s+count)\b.*\b(vendors?|suppliers?)\b/i.test(message) ||
    /\b(count\s+(?:our|the)?\s*(?:vendors?|suppliers?))\b/i.test(message) ||
    /\b(what's|whats|what\s+is)\s+(?:our\s+)?vendor\s+count\b/i.test(message) ||
    /\bvendor\s+count\s+please\b/i.test(message) ||
    /\b(do we have|are there)\s+(?:more\s+than|less\s+than|over|under)?\s*\d+\s+(?:vendors?|suppliers?)\b/i.test(message) ||
    /\b(find|show|search|list|get|view|give|display|share|pull\s*up|enumerate|browse|who\s+are|what\s+are)\b.*\b(vendors?|suppliers?)\b/i.test(
      message
    ) ||
    /\b(vendors?|suppliers?)\b.*\b(list|all|csv|export|download)\b/i.test(message) ||
    /\b(can you|could you|please|pls|i want)\b.*\b(see|show|list|get|view|share|display)\b.*\b(vendors?|suppliers?)\b/i.test(
      message
    ) ||
    /\b(do we have|have we got)\b.*\b(vendors?|suppliers?)\b/i.test(message) ||
    /\b(vendor|supplier)\s+(?:record|master|profile|named|called)\b/i.test(message) ||
    (/\b(vendors?|suppliers?)\b/i.test(message) &&
      /(phone|email|address|payment\s+terms|purchase\s+orders?|\bpos?\b|purchases?)/i.test(message))
  );
}

export async function formatVendorFieldAnswer(
  vendor: Vendor | null,
  fieldIntent: VendorFieldIntent,
  nameHint?: string
): Promise<string> {
  if (!vendor) {
    return nameHint
      ? `Vendor "${nameHint}" not found. Try the exact vendor name or code.`
      : "Vendor not found. Please provide a vendor or supplier name.";
  }

  const label = `${vendor.vendorCode} — ${vendor.vendorName}`;

  switch (fieldIntent) {
    case "vendor_name":
      return `Vendor: ${vendor.vendorName} (${vendor.vendorCode})`;
    case "phone":
      return `Phone for ${label}: ${vendor.phoneNo || "not specified"}`;
    case "email":
      return `Email for ${label}: ${vendor.emailAddress || "not specified"}`;
    case "address":
      return `Address for ${label}: ${vendor.address || vendor.billingAddress || "not specified"}`;
    case "payment_terms":
      return `Payment terms for ${label}: ${vendor.paymentTerms || "not specified"}`;
    case "specialty":
      return `Speciality for ${label}: ${vendor.speciality || "not specified"}`;
    case "lead_time":
      return `Lead time for ${label}: ${vendor.lead_time_days != null ? `${vendor.lead_time_days} days` : "not specified"}`;
    case "point_of_contact":
      return `Contact for ${label}: ${vendor.pointOfContact || vendor.pointsOfContact || "not specified"}`;
    case "linked_purchase_orders": {
      const pos = await PoCustomerVendorDataService.getPurchaseOrdersByVendor(vendor.vendorName);
      if (!pos.length) return `No purchase orders found for ${vendor.vendorName}.`;
      return `Purchase orders for ${vendor.vendorName} (${pos.length}):\n${formatPOListForReply(pos)}`;
    }
    case "purchasing_summary": {
      const summary = await PoCustomerVendorDataService.getVendorPurchasingSummary(vendor);
      if (!summary || summary.totalPOs === 0) {
        return `No purchasing history / Purchase Orders found for ${label}.`;
      }
      return [
        `Purchasing & Spend Summary for ${label}:`,
        `• Total Purchase Orders Issued: ${summary.totalPOs} PO(s)`,
        `• Total Purchase Spend: £${summary.totalSpend.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        `• Received / Completed: ${summary.receivedCount} PO(s) (£${summary.receivedSpend.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`,
        `• Open / Pending: ${summary.openCount} PO(s) (£${summary.openSpend.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`,
      ].join("\n");
    }
    case "exists_check":
      return `Yes, ${label} exists.`;
    case "full_details":
    default:
      return [
        label,
        `Status: ${vendor.status || "Active"}${vendor.speciality ? ` | Speciality: ${vendor.speciality}` : ""}`,
        `Contact: ${vendor.pointOfContact || vendor.pointsOfContact || "not specified"}`,
        `Phone: ${vendor.phoneNo || "not specified"} | Email: ${vendor.emailAddress || "not specified"}`,
        `Payment terms: ${vendor.paymentTerms || "not specified"}${vendor.lead_time_days != null ? ` | Lead time: ${vendor.lead_time_days} days` : ""}${vendor.creditLimit ? ` | Credit limit: ${vendor.creditLimit}` : ""}`,
        `Shipping: ${vendor.shippingMethod || "not specified"}`,
        `Address: ${vendor.address || vendor.billingAddress || "not specified"}`,
        "",
        "💡 Quick Actions:",
        `• Reply "POs" or "orders" to view Purchase Orders for this supplier.`,
        `• Reply "Spend" to see lifetime purchase order spend summary.`,
        `• Reply "Lead Time" or "Terms" for fulfillment specs & payment terms.`,
      ].join("\n");
  }
}

export async function handleVendorQuery(
  userMessage: string,
  sessionCtx: { lastVendorCode?: string; lastVendorName?: string }
): Promise<{ reply: string; updatedContext: { lastVendorCode?: string; lastVendorName?: string } }> {
  const code = extractVendorCode(userMessage) ?? sessionCtx.lastVendorCode ?? null;
  const nameHint = extractVendorNameFromMessage(userMessage) ?? sessionCtx.lastVendorName ?? null;
  const fieldIntent = detectVendorFieldIntent(userMessage);

  let vendor: Vendor | null = null;
  if (code) {
    vendor = await PoCustomerVendorDataService.getVendorByCode(code);
    const reply = await formatVendorFieldAnswer(vendor, fieldIntent, code);
    return {
      reply,
      updatedContext: {
        lastVendorCode: vendor?.vendorCode ?? code ?? undefined,
        lastVendorName: vendor?.vendorName ?? sessionCtx.lastVendorName,
      },
    };
  }

  if (nameHint) {
    const resolved = await PoCustomerVendorDataService.resolveVendorByName(nameHint);
    if (resolved.kind === "ambiguous") {
      return {
        reply: formatVendorAmbiguousReply(resolved.matches, resolved.query),
        updatedContext: sessionCtx,
      };
    }
    if (resolved.kind === "suggestions") {
      return {
        reply: formatVendorSuggestionsReply(resolved.suggestions, resolved.query),
        updatedContext: sessionCtx,
      };
    }
    if (resolved.kind === "single") {
      vendor = resolved.vendor;
    }
  }

  const reply = await formatVendorFieldAnswer(vendor, fieldIntent, nameHint || undefined);

  return {
    reply,
    updatedContext: {
      lastVendorCode: vendor?.vendorCode ?? undefined,
      lastVendorName: vendor?.vendorName ?? nameHint ?? undefined,
    },
  };
}
