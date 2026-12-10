/**
 * RAG-style context for PCV Ollama fallback — attach matching DB records before the model answers.
 */
import { normalizeAiMessage } from "./aiMessageNormalizer";
import {
  extractCustomerCode,
  extractCustomerNameFromMessage,
  formatCustomerAmbiguousReply,
  formatCustomerMasterAnswer,
  formatCustomerSuggestionsReply,
} from "./customerMasterFieldIntelligence";
import { extractPONumber, formatPOFieldAnswer } from "./purchaseOrderFieldIntelligence";
import {
  extractVendorCode,
  extractVendorNameFromMessage,
  formatVendorAmbiguousReply,
  formatVendorFieldAnswer,
  formatVendorSuggestionsReply,
} from "./vendorFieldIntelligence";
import {
  formatCustomerListForReply,
  formatVendorListForReply,
  PoCustomerVendorDataService,
} from "./poCustomerVendorContextBuilder";

const SEARCH_STOP_WORDS = new Set([
  "the",
  "a",
  "an",
  "and",
  "or",
  "for",
  "with",
  "from",
  "about",
  "show",
  "list",
  "find",
  "get",
  "give",
  "tell",
  "what",
  "who",
  "where",
  "when",
  "how",
  "does",
  "have",
  "has",
  "are",
  "was",
  "were",
  "can",
  "you",
  "our",
  "their",
  "this",
  "that",
  "customer",
  "customers",
  "vendor",
  "vendors",
  "supplier",
  "suppliers",
  "purchase",
  "order",
  "orders",
  "details",
  "info",
  "information",
]);

function extractSearchTokens(message: string): string[] {
  const tokens = normalizeAiMessage(message)
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter((w) => w.length >= 3 && !SEARCH_STOP_WORDS.has(w));
  return [...new Set(tokens)].slice(0, 6);
}

async function appendCustomerNameSection(
  sections: string[],
  name: string
): Promise<void> {
  const resolved = await PoCustomerVendorDataService.resolveCustomerByName(name);
  if (resolved.kind === "single") {
    sections.push(
      await formatCustomerMasterAnswer(resolved.customer, "full_details", name)
    );
    return;
  }
  if (resolved.kind === "ambiguous") {
    sections.push(formatCustomerAmbiguousReply(resolved.matches, resolved.query));
    return;
  }
  if (resolved.kind === "suggestions") {
    sections.push(formatCustomerSuggestionsReply(resolved.suggestions, resolved.query));
  }
}

async function appendVendorNameSection(sections: string[], name: string): Promise<void> {
  const resolved = await PoCustomerVendorDataService.resolveVendorByName(name);
  if (resolved.kind === "single") {
    sections.push(await formatVendorFieldAnswer(resolved.vendor, "full_details", name));
    return;
  }
  if (resolved.kind === "ambiguous") {
    sections.push(formatVendorAmbiguousReply(resolved.matches, resolved.query));
    return;
  }
  if (resolved.kind === "suggestions") {
    sections.push(formatVendorSuggestionsReply(resolved.suggestions, resolved.query));
  }
}

/**
 * Build LIVE DATA text from whatever customer/vendor/PO signals appear in the message.
 * Returns null when nothing relevant is found in the database.
 */
export async function buildPcvRagContextFromMessage(
  message: string
): Promise<string | null> {
  if (!message?.trim()) return null;

  const normalized = normalizeAiMessage(message);
  const sections: string[] = [];
  const seen = new Set<string>();

  const poRef = extractPONumber(normalized);
  if (poRef) {
    const po = await PoCustomerVendorDataService.getPurchaseOrderByNumber(poRef);
    if (po) {
      sections.push(formatPOFieldAnswer(po, "full_details"));
      seen.add(`po:${poRef}`);
    }
  }

  const custCode = extractCustomerCode(normalized);
  if (custCode && !seen.has(`code:${custCode}`)) {
    const customer = await PoCustomerVendorDataService.getCustomerByCode(custCode);
    if (customer) {
      sections.push(
        await formatCustomerMasterAnswer(customer, "full_details", custCode)
      );
      seen.add(`code:${custCode}`);
    }
  }

  const vendorCode = extractVendorCode(normalized);
  if (vendorCode && !seen.has(`vcode:${vendorCode}`)) {
    const vendor = await PoCustomerVendorDataService.getVendorByCode(vendorCode);
    if (vendor) {
      sections.push(await formatVendorFieldAnswer(vendor, "full_details", vendorCode));
      seen.add(`vcode:${vendorCode}`);
    }
  }

  const emailMatch = normalized.match(
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/
  );
  if (emailMatch?.[0] && !seen.has(`email:${emailMatch[0]}`)) {
    const email = emailMatch[0];
    const byEmail = await PoCustomerVendorDataService.resolveCustomerByEmail(email);
    if (byEmail.kind === "single") {
      sections.push(
        await formatCustomerMasterAnswer(byEmail.customer, "full_details", email)
      );
    } else if (byEmail.kind === "ambiguous") {
      sections.push(formatCustomerAmbiguousReply(byEmail.matches, byEmail.query));
    } else {
      const vendor = await PoCustomerVendorDataService.getVendorByEmail(email);
      if (vendor) {
        sections.push(await formatVendorFieldAnswer(vendor, "full_details", email));
      }
    }
    seen.add(`email:${email}`);
  }

  const custName = extractCustomerNameFromMessage(normalized);
  if (custName && !seen.has(`cname:${custName.toLowerCase()}`)) {
    await appendCustomerNameSection(sections, custName);
    seen.add(`cname:${custName.toLowerCase()}`);
  }

  const vendorName = extractVendorNameFromMessage(normalized);
  if (vendorName && !seen.has(`vname:${vendorName.toLowerCase()}`)) {
    await appendVendorNameSection(sections, vendorName);
    seen.add(`vname:${vendorName.toLowerCase()}`);
  }

  if (!sections.length) {
    for (const token of extractSearchTokens(normalized)) {
      if (seen.has(`tok:${token}`)) continue;
      seen.add(`tok:${token}`);

      const customers = await PoCustomerVendorDataService.searchCustomers(token, 5);
      if (customers.length === 1) {
        sections.push(
          await formatCustomerMasterAnswer(customers[0], "full_details", token)
        );
        break;
      }
      if (customers.length > 1) {
        sections.push(
          `CUSTOMERS MATCHING "${token}" (${customers.length}):\n${formatCustomerListForReply(customers)}`
        );
        break;
      }

      const vendors = await PoCustomerVendorDataService.searchVendors(token, 5);
      if (vendors.length === 1) {
        sections.push(
          await formatVendorFieldAnswer(vendors[0], "full_details", token)
        );
        break;
      }
      if (vendors.length > 1) {
        sections.push(
          `VENDORS MATCHING "${token}" (${vendors.length}):\n${formatVendorListForReply(vendors)}`
        );
        break;
      }
    }
  }

  if (!sections.length) return null;

  return [
    "RELEVANT DATABASE RECORDS (use only this data — do not invent values):",
    ...sections,
  ].join("\n\n");
}
