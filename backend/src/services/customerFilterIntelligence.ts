/**
 * Structured customer search — maps natural language to backend filter objects.
 * Supports single-field and combined filters (e.g. Gold + UK + Net 30).
 */
import { normalizeAiMessage } from "./aiMessageNormalizer";
import { extractCustomerStatusFilter } from "./aiListPagination";

export interface CustomerSearchFilters {
  nameContains?: string;
  nameStartsWith?: string;
  phone?: string;
  phoneStartsWith?: string;
  email?: string;
  emailContains?: string;
  emailDomain?: string;
  missingEmail?: boolean;
  hasEmail?: boolean;
  hasPhone?: boolean;
  paymentTerms?: string;
  shippingMethod?: string;
  tier?: string;
  tierExclude?: string;
  currency?: string;
  creditLimitMin?: number;
  creditLimitMax?: number;
  hasCreditLimit?: boolean;
  noCreditLimit?: boolean;
  addressContains?: string;
  billingContains?: string;
  shippingContains?: string;
  sameBillingShipping?: boolean;
  differentBillingShipping?: boolean;
  notesContains?: string;
  industryContains?: string;
  status?: string;
  missingDocuments?: boolean;
  hasDocuments?: boolean;
  missingField?: "address" | "shipping" | "phone" | "email" | "any";
}

export type CustomerFilterIntentType = "customer_filter_list" | "customer_filter_count";

export interface CustomerFilterIntent {
  type: CustomerFilterIntentType;
  filters: CustomerSearchFilters;
  label: string;
}

const TIER_WORDS = /\b(vip|platinum|gold|silver|bronze)\b/i;
const PAYMENT_TERMS = /\b(cod|cash\s+on\s+delivery|net\s*15|net\s*30|net\s*60|net\s*45)\b/i;
const SHIPPING_CARRIERS =
  /\b(dhl(?:\s+express(?:\s+international)?)?|royal\s+mail|fedex|ups|cod\s+shipping|dfl)\b/i;
const CURRENCIES = /\b(gbp|usd|eur|£|pounds?|dollars?)\b/i;

function parseMoneyAmount(msg: string): number | null {
  const m = msg.match(/£\s*([\d,]+(?:\.\d+)?)|([\d,]+(?:\.\d+)?)\s*(?:pounds?|gbp)/i);
  const raw = m?.[1] || m?.[2];
  if (!raw) return null;
  const n = Number(raw.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

function extractEmail(msg: string): string | null {
  const m = msg.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/);
  return m?.[0]?.toLowerCase() ?? null;
}

function extractPhone(msg: string): string | null {
  const m = msg.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{2,5}\)?[-.\s]?\d{3,5}[-.\s]?\d{3,5}/);
  if (!m) return null;
  const digits = m[0].replace(/\D/g, "");
  return digits.length >= 7 ? m[0].trim() : null;
}

export function parseCustomerSearchFilters(message: string): CustomerSearchFilters {
  const normalized = normalizeAiMessage(message);
  const msg = normalized.toLowerCase();
  const filters: CustomerSearchFilters = {};

  const status = extractCustomerStatusFilter(message);
  if (status) filters.status = status;

  if (/\b(without|no|missing)\s+(?:an?\s+)?email\b/i.test(msg) || /\bcustomers?\s+without\s+email/i.test(msg)) {
    filters.missingEmail = true;
  }
  if (/\bwith\s+(?:an?\s+)?email\b/i.test(msg) && /\bcustomers?\b/i.test(msg) && !filters.missingEmail) {
    filters.hasEmail = true;
  }
  if (/\bwith\s+(?:a\s+)?phone\b/i.test(msg) && /\bcustomers?\b/i.test(msg)) {
    filters.hasPhone = true;
  }

  const onUsing = msg.match(/\bcustomers?\s+on\s+(.+?)\s+using\s+(.+?)\s*$/i);
  if (onUsing?.[1] && onUsing?.[2]) {
    const pay = onUsing[1].trim();
    const ship = onUsing[2].trim();
    if (PAYMENT_TERMS.test(pay)) filters.paymentTerms = pay.replace(/\s+/g, " ");
    if (SHIPPING_CARRIERS.test(ship)) filters.shippingMethod = ship;
  }

  if (/\bwithout\s+documents?\b/i.test(msg) || /\bno\s+documents?\b/i.test(msg)) {
    filters.missingDocuments = true;
  }
  if (/\bwith\s+documents?\b/i.test(msg) || /\bhave\s+documents?\b/i.test(msg)) {
    filters.hasDocuments = true;
  }

  if (/\bsame\s+billing\s+and\s+shipping\b/i.test(msg)) {
    filters.sameBillingShipping = true;
  }
  if (
    /\b(shipping|billing)\s+address(?:es)?\s+(?:is|are)\s+different\b/i.test(msg) ||
    /\bdifferent\s+(?:from\s+)?(?:their\s+)?billing\b/i.test(msg) ||
    /\bbilling\s+and\s+shipping\s+(?:address(?:es)?\s+)?(?:are\s+)?different\b/i.test(msg)
  ) {
    filters.differentBillingShipping = true;
  }

  if (/\b(from|in)\s+(?:the\s+)?uk\b/i.test(msg) || /\buk\s+customers?\b/i.test(msg)) {
    filters.addressContains = filters.addressContains || "UK";
    filters.phoneStartsWith = filters.phoneStartsWith || "+44";
  }
  if (/\b(from|in)\s+pakistan\b/i.test(msg) || /\bpakistan\b/i.test(msg)) {
    filters.addressContains = filters.addressContains || "Pakistan";
    filters.phoneStartsWith = filters.phoneStartsWith || "+92";
  }

  const cityMatch = msg.match(/\b(?:in|from)\s+([a-z][a-z\s]{1,30}?)(?:\s+customers?|\?|$)/i);
  if (cityMatch?.[1]) {
    const city = cityMatch[1].trim();
    if (
      !/^(the|a|an|our|all|total|active|pending|system)$/i.test(city) &&
      !/^the\s+system$/i.test(city)
    ) {
      filters.addressContains = city;
    }
  }

  const billingCity = msg.match(/\bbilling\s+address\s+in\s+([a-z\s]+?)(?:\?|$)/i);
  if (billingCity?.[1]) filters.billingContains = billingCity[1].trim();

  const tierEx = msg.match(/\b(?:except|excluding|not)\s+(vip|platinum|gold|silver|bronze)\b/i);
  if (tierEx?.[1]) filters.tierExclude = tierEx[1];

  const tierMatch = msg.match(
    /\b(vip|platinum|gold|silver|bronze)\s+(?:tier\s+)?customers?\b/i
  ) || msg.match(/\b(?:show|list|find)\s+(vip|platinum|gold|silver|bronze)\b/i);
  if (tierMatch?.[1] && !filters.tierExclude) filters.tier = tierMatch[1];

  const payMatch = msg.match(PAYMENT_TERMS);
  if (payMatch?.[1]) {
    filters.paymentTerms = payMatch[1].replace(/\s+/g, " ");
  }

  const shipMatch = msg.match(SHIPPING_CARRIERS);
  if (shipMatch?.[1]) filters.shippingMethod = shipMatch[1];

  const currMatch = msg.match(/\b(gbp|usd|eur)\b/i);
  if (currMatch?.[1]) filters.currency = currMatch[1].toUpperCase();
  if (/\bpounds?\b/i.test(msg) && !filters.currency) filters.currency = "GBP";
  if (/\bdollars?\b/i.test(msg) && !filters.currency) filters.currency = "USD";

  if (/\b(credit\s+limit|with\s+a\s+credit\s+limit)\b/i.test(msg) && !/\bwithout\b/i.test(msg)) {
    filters.hasCreditLimit = true;
  }
  if (/\b(without|no)\s+(?:a\s+)?credit\s+limit\b/i.test(msg)) {
    filters.noCreditLimit = true;
  }

  const above = msg.match(/(?:above|over|greater\s+than|more\s+than)\s*£?\s*([\d,]+)/i);
  if (above?.[1]) filters.creditLimitMin = Number(above[1].replace(/,/g, ""));

  const below = msg.match(/(?:below|under|less\s+than)\s*£?\s*([\d,]+)/i);
  if (below?.[1]) filters.creditLimitMax = Number(below[1].replace(/,/g, ""));

  const amt = parseMoneyAmount(msg);
  if (amt && /credit\s+limit/i.test(msg)) {
    if (/above|over|greater|more/i.test(msg)) filters.creditLimitMin = amt;
    if (/below|under|less/i.test(msg)) filters.creditLimitMax = amt;
  }

  const email = extractEmail(normalized);
  if (email) filters.email = email;

  if (/\bgmail\b/i.test(msg) && !filters.email) filters.emailDomain = "gmail.com";
  if (/\bemail\s+contains?\s+["']?([^"']+)["']?/i.test(msg)) {
    const em = msg.match(/\bemail\s+contains?\s+["']?([^"']+)["']?/i);
    if (em?.[1]) filters.emailContains = em[1].trim();
  }

  const phone = extractPhone(normalized);
  if (phone) filters.phone = phone;

  if (/\bphone\s+starts?\s+with\s+(\+\d+)/i.test(msg)) {
    const p = msg.match(/\bphone\s+starts?\s+with\s+(\+\d+)/i);
    if (p?.[1]) filters.phoneStartsWith = p[1];
  }
  if (/\buk\s+phone\b/i.test(msg) || /\b\+44\b/.test(normalized)) {
    filters.phoneStartsWith = "+44";
  }

  const nameContains = msg.match(
    /(?:name\s+contains?|whose\s+name\s+contains?|with\s+["'])([^"']+)["']?(?:\s+in\s+their\s+name)?/i
  );
  if (nameContains?.[1]) filters.nameContains = nameContains[1].trim();

  const startsWith = msg.match(/\b(?:starting|start)\s+with\s+([a-z])\b/i);
  if (startsWith?.[1]) filters.nameStartsWith = startsWith[1].toUpperCase();

  const notesKw = msg.match(/\b(?:notes?|keyword)\s+(?:contain(?:s|ing)?|with)\s+["']?([^"'.?!]+)["']?/i);
  if (notesKw?.[1]) filters.notesContains = notesKw[1].trim();

  const notesSearch = msg.match(/\bsearch\s+customer\s+notes?\s+for\s+["']?([^"'.?!]+)["']?/i);
  if (notesSearch?.[1]) filters.notesContains = notesSearch[1].trim();

  const industryLine = msg.match(/\b([a-z]+)\s+industry\s+customers?\b/i);
  if (industryLine?.[1]) filters.industryContains = industryLine[1].trim();
  const industryIn = msg.match(/\bcustomers?\s+in\s+([a-z]+)\s+industry\b/i);
  if (industryIn?.[1]) filters.industryContains = industryIn[1].trim();

  const howManyIndustry = msg.match(/\bhow\s+many\s+([a-z]+)\s+customers?\b/i);
  if (
    howManyIndustry?.[1] &&
    !/\b(vip|platinum|gold|silver|bronze|active|inactive|pending|current|total|all|our)\b/i.test(howManyIndustry[1])
  ) {
    filters.industryContains = howManyIndustry[1].trim();
  }

  const countryIn = msg.match(/\bcustomers?\s+in\s+(uk|usa|us|pakistan|germany|france)\b/i);
  if (countryIn?.[1]) {
    const c = countryIn[1].toUpperCase();
    filters.addressContains = c === "US" ? "USA" : c;
  }

  const industryKw = msg.match(/\bkeyword\s+["']?([^"'.?!]+)["']?/i);
  if (industryKw?.[1]) filters.industryContains = industryKw[1].trim();

  if (/\bmissing\s+addresses?\b/i.test(msg)) filters.missingField = "address";
  if (/\bmissing\s+shipping\b/i.test(msg)) filters.missingField = "shipping";

  return filters;
}

function filtersAreEmpty(f: CustomerSearchFilters): boolean {
  return !Object.entries(f).some(([, v]) => v !== undefined && v !== null && v !== "");
}

function buildFilterLabel(f: CustomerSearchFilters): string {
  const parts: string[] = [];
  if (f.tier) parts.push(`${f.tier} tier`);
  if (f.tierExclude) parts.push(`not ${f.tierExclude}`);
  if (f.paymentTerms) parts.push(f.paymentTerms);
  if (f.shippingMethod) parts.push(f.shippingMethod);
  if (f.currency) parts.push(f.currency);
  if (f.status) parts.push(f.status);
  if (f.addressContains) parts.push(`in ${f.addressContains}`);
  if (f.nameContains) parts.push(`name contains "${f.nameContains}"`);
  if (f.email) parts.push(f.email);
  if (f.phone) parts.push(f.phone);
  if (f.hasCreditLimit) parts.push("with credit limit");
  if (f.creditLimitMin) parts.push(`credit > £${f.creditLimitMin}`);
  if (f.missingEmail) parts.push("without email");
  return parts.length ? parts.join(" + ") : "your criteria";
}

export function detectCustomerFilterIntent(message: string): CustomerFilterIntent | null {
  const normalized = normalizeAiMessage(message);
  const msg = normalized.toLowerCase().trim();
  if (!/\bcustomers?\b/i.test(msg)) return null;

  const isCount =
    /\b(how\s+many|number\s+of|count\s+of)\b/i.test(msg) ||
    (/\bhow\s+many\b/i.test(msg) && /\b(on|use|with|have)\b/i.test(msg));

  const isList =
    /\b(show|list|find|display|get|pull\s+up|give\s+me|which|search)\b/i.test(msg) ||
    /\bwho\s+(has|have|uses?)\b/i.test(msg) ||
    /\bcustomers?\s+on\s+\w/i.test(msg) ||
    /\bcustomers?\s+(?:in|from)\s+[a-z]/i.test(msg);

  if (!isCount && !isList) return null;

  // Skip pure name lookups handled elsewhere (e.g. "Find Abdur Rafay"), not filter lists
  const looksLikeNameLookup =
    /\b(find|show|get|search)\s+(?:the\s+)?customer\s+(?!notes?\b|keywords?\b|list\b|records?\b)[A-Z][a-z]/.test(
      normalized
    ) ||
    (/\b(find|show|get|search)\s+[A-Z][a-z]/.test(normalized) &&
      !/\bcustomers\b/i.test(msg) &&
      !/\b(?:in|from|with|using|on|without|who|whose|that)\s+[a-z]/i.test(msg));
  if (looksLikeNameLookup && !TIER_WORDS.test(msg) && !PAYMENT_TERMS.test(msg) && !SHIPPING_CARRIERS.test(msg)) {
    return null;
  }

  const filters = parseCustomerSearchFilters(message);
  if (filtersAreEmpty(filters)) {
    // Field-specific list without structured parse — let other handlers run
    if (
      /\b(payment\s+terms|shipping\s+method|credit\s+limit|tier|currency|gmail|documents?|billing|shipping\s+address)\b/i.test(
        msg
      )
    ) {
      // Loose term extraction fallback
      const loose = msg.match(
        /\b(?:using|with|on|have)\s+([a-z0-9\s+]+?)(?:\s+payment|\s+shipping|\s+customers?|$)/i
      );
      if (loose?.[1] && loose[1].trim().length > 1) {
        const term = loose[1].trim();
        if (PAYMENT_TERMS.test(term)) filters.paymentTerms = term;
        else if (SHIPPING_CARRIERS.test(term)) filters.shippingMethod = term;
        else if (TIER_WORDS.test(term)) filters.tier = term.match(TIER_WORDS)?.[1];
        else filters.shippingMethod = term;
      }
    }
  }

  if (filtersAreEmpty(filters)) return null;

  return {
    type: isCount ? "customer_filter_count" : "customer_filter_list",
    filters,
    label: buildFilterLabel(filters),
  };
}

export function hasStructuredCustomerFilters(filters: CustomerSearchFilters): boolean {
  return !filtersAreEmpty(filters);
}
