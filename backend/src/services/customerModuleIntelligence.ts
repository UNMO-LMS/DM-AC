/**
 * Customer module procedural + analytics intents trained from production chat history.
 * Handles "how do I…", "can we…", and data questions that are NOT name lookups.
 */
import { normalizeAiMessage } from "./aiMessageNormalizer";
import { isConversationalEntityTopic } from "./aiFuzzyNameMatch";
import {
  extractCustomerCode,
  extractCustomerNameFromMessage,
} from "./customerMasterFieldIntelligence";

export interface CustomerModuleIntent {
  type: string;
  param?: string;
}

const CUSTOMER_TYPO = /\b(cus?t+o?m+e?r?s?|cuistomers?|custmers?|cusotmers?)\b/i;

function mentionsCustomerModule(msg: string): boolean {
  return CUSTOMER_TYPO.test(msg) || /\bcustomer\s+(profile|record|list|module|page|directory)\b/i.test(msg);
}

/** Procedural / analytics — exclude from bare-name master lookups. */
export function isCustomerModuleQuestion(message: string): boolean {
  return detectCustomerModuleIntent(message) !== null;
}

function isProceduralNameFragment(name: string): boolean {
  return /^(duplicate|missing|incomplete|their|the|a|an|all|list|export|import|status|cuistomers|locations|location|highest|information|profiles|profile|details|addresses|address|csv)$/i.test(
    name.trim()
  ) || /\b(highest|locations?|missing|incomplete|exported|export|cuistomers)\b/i.test(name);
}

export function detectCustomerModuleIntent(message: string): CustomerModuleIntent | null {
  const normalized = normalizeAiMessage(message);
  const msg = normalized.toLowerCase().trim();
  if (isConversationalEntityTopic(normalized)) return null;
  if (!mentionsCustomerModule(msg)) return null;

  const exportPattern = /\b(download|csv|export(?:ed|ing)?)\b/i;

  // Export / CSV — before name-extraction guard (typos like cuistomers csv)
  if (exportPattern.test(msg) && CUSTOMER_TYPO.test(msg)) {
    if (/\b(what|which|should|included|fields|information|details)\b/i.test(msg)) {
      return { type: "customer_help_export" };
    }
    return { type: "customer_export" };
  }

  // Never treat explicit code lookups as module help
  if (extractCustomerCode(normalized)) return null;
  const extractedName = extractCustomerNameFromMessage(normalized);
  if (extractedName && !isProceduralNameFragment(extractedName)) {
    return null;
  }
  if (/\bexport(?:ed|ing)?\b/i.test(msg) && CUSTOMER_TYPO.test(msg)) {
    if (/\b(what|which|should|included|fields|information)\b/i.test(msg)) {
      return { type: "customer_help_export" };
    }
    return { type: "customer_export" };
  }

  // ── Import ──
  if (
    /\bimport\b/i.test(msg) ||
    /\bexisting\s+customer\s+database\b/i.test(msg) ||
    /\bimporting\s+and\s+exporting\s+customer/i.test(msg)
  ) {
    return { type: "customer_help_import" };
  }

  // ── Duplicates ──
  if (/\b(duplicate|duplicat|similar\s+or\s+duplicate)\b/i.test(msg) && CUSTOMER_TYPO.test(msg)) {
    if (/\b(how\s+should|handle|automatically\s+detect|what\s+happens|policy)\b/i.test(msg)) {
      return { type: "customer_help_duplicates" };
    }
    if (/\b(identify|find|detect|show|list|can\s+you|can\s+we|be\s+identified)\b/i.test(msg)) {
      return { type: "customer_analytics_duplicates" };
    }
  }

  // ── Segmentation / tiers ──
  if (
    /\b(segment|segmented|segmentation|categories?|labels?)\b/i.test(msg) &&
    CUSTOMER_TYPO.test(msg)
  ) {
    if (/\bhow\s+are\b/i.test(msg) || /\bcreated\b/i.test(msg)) {
      return { type: "customer_analytics_tier" };
    }
    return { type: "customer_help_profile" };
  }

  // ── Last created / newest (typos: shwo, newly customer) ──
  if (
    /\b(last\s+one\s+created|last\s+customer\s+created|newly\s+customer|shwo\s+me)\b/i.test(msg) ||
    (/\b(which|what)\s+customer\b/i.test(msg) && /\b(last|latest|newest|recent)\b/i.test(msg))
  ) {
    return { type: "customer_analytics_recent" };
  }

  // ── SO / order linkage ──
  if (/\bcustomers?\s+with\s+(?:so|sales\s+orders?)\b/i.test(msg)) {
    return { type: "customer_relationship_decline" };
  }

  // ── Update billing/shipping / contact changes ──
  if (
    /\b(update|changed|change)\b/i.test(msg) &&
    /\b(billing|shipping|contact)\b/i.test(msg) &&
    CUSTOMER_TYPO.test(msg)
  ) {
    return { type: "customer_help_edit" };
  }

  // ── Status change audit ──
  if (/\bstatus\b/i.test(msg) && /\b(changed|recently)\b/i.test(msg) && CUSTOMER_TYPO.test(msg)) {
    return { type: "customer_help_audit" };
  }

  // ── Inactive shortly after added / at risk ──
  if (
    /\b(inactive|at\s+risk)\b/i.test(msg) &&
    /\b(shortly|after\s+being\s+added|becoming)\b/i.test(msg) &&
    CUSTOMER_TYPO.test(msg)
  ) {
    return { type: "customer_analytics_activity_decline" };
  }

  // ── Find specific customer (generic) ──
  if (/\bfind\s+a\s+specific\s+customer\b/i.test(msg) || /^customer\?\s*$/i.test(msg.trim())) {
    return { type: "customer_discuss" };
  }

  // ── Self-service profile update ──
  if (/\bexisting\s+customer\s+update\s+their\s+own\b/i.test(msg)) {
    return { type: "customer_help_edit" };
  }

  // ── Document uploads ──
  if (/\b(file\s+types?|document\s+upload)\b/i.test(msg) && CUSTOMER_TYPO.test(msg)) {
    return { type: "customer_help_profile" };
  }

  // ── Multiple addresses (how-to, not lookup) ──
  if (/\bcontain\s+multiple\s+addresses\b/i.test(msg) || /\bmultiple\s+addresses?\s+or\s+contact\b/i.test(msg)) {
    return { type: "customer_help_profile" };
  }

  // ── Incomplete / missing profile data ──
  if (
    /\b(missing|incomplete|complete\s+information|profile\s+completion|most\s+complete)\b/i.test(msg) &&
    CUSTOMER_TYPO.test(msg)
  ) {
    if (
      /\bhow\s+(can|do)\s+(we|i)\s+know\b/i.test(msg) ||
      /\bwhich\s+customer\s+information\s+should\b/i.test(msg) ||
      /\brequired\s+when\s+creating\b/i.test(msg)
    ) {
      return { type: "customer_help_fields" };
    }
    const field = /\bshipping\b/i.test(msg)
      ? "shipping"
      : /\baddress/i.test(msg)
        ? "address"
        : /\bemail/i.test(msg)
          ? "email"
          : /\bphone/i.test(msg)
            ? "phone"
            : "any";
    return { type: "customer_analytics_incomplete", param: field };
  }

  // ── Multi-status breakdown ──
  if (
    (/\b(active|inactive|pending)\b.*\b(and|or|,)\b.*\b(active|inactive|pending)\b/i.test(msg) &&
      /\bhow\s+many\b/i.test(msg)) ||
    /\bhow\s+many\s+customers\s+are\s+(currently\s+)?(active|inactive|pending)/i.test(msg) ||
    /\bcustomer\s+status\s+breakdown\b/i.test(msg)
  ) {
    return { type: "customer_analytics_status_breakdown" };
  }

  // ── Status meaning / deactivation policy ──
  if (
    /\bhow\s+does\s+the\s+system\s+determine\b/i.test(msg) &&
    /\b(active|inactive|pending)\b/i.test(msg)
  ) {
    return { type: "customer_help_deactivate" };
  }

  // ── Location analytics ──
  if (
    (/\blocation/i.test(msg) &&
      /\b(highest|most|number|top)\b/i.test(msg) &&
      CUSTOMER_TYPO.test(msg)) ||
    /\bcustomers?\s+by\s+location\b/i.test(msg)
  ) {
    return { type: "customer_analytics_location" };
  }

  // ── Recently added ──
  if (
    /\b(latest|newest|recently\s+added|new\s+customer\s+was\s+added|added\s+\d+\s*d(?:ays?)?\s+ago)\b/i.test(
      msg
    ) &&
    CUSTOMER_TYPO.test(msg)
  ) {
    return { type: "customer_analytics_recent" };
  }

  // ── Oldest in system ──
  if (/\b(longest|oldest)\b/i.test(msg) && CUSTOMER_TYPO.test(msg)) {
    return { type: "customer_analytics_oldest" };
  }

  // ── Audit / created date ──
  if (
    CUSTOMER_TYPO.test(msg) &&
    /\b(who\s+added|audit\s+trail|when\s+was\s+(?:this\s+)?customer\s+created|customer\s+created)\b/i.test(msg)
  ) {
    return { type: "customer_help_audit" };
  }

  // ── Activity / growth (limited data — guide or decline) ──
  if (
    /\b(customer\s+activity|last\s+active|customer\s+growth|highest\s+level\s+of\s+customer)\b/i.test(msg) ||
    (/\bactivity\b/i.test(msg) && CUSTOMER_TYPO.test(msg))
  ) {
    if (/\b(last\s+updated|when\s+.*updated|who\s+added|when\s+was.*created|created\s+date)\b/i.test(msg)) {
      return { type: "customer_help_audit" };
    }
    return { type: "customer_analytics_activity_decline" };
  }

  // ── Search / filter / sort (UI capabilities) ──
  if (
    /\b(filter|search|sort)\b/i.test(msg) &&
    CUSTOMER_TYPO.test(msg) &&
    !/\bfind\s+customer\s+[A-Z]/i.test(normalized)
  ) {
    return { type: "customer_help_search" };
  }
  if (/\bwhat\s+details\s+can\s+we\s+use\s+to\s+search\b/i.test(msg)) {
    return { type: "customer_help_search" };
  }

  // ── Quick preview / summary without opening profile ──
  if (
    /\b(preview|summary|without\s+opening|quick\s+view)\b/i.test(msg) &&
    CUSTOMER_TYPO.test(msg)
  ) {
    return { type: "customer_help_ui" };
  }

  // ── Profile features: comments, tags, picture, multiple addresses ──
  if (
    /\b(comment|note|tags?|label|picture|logo|profile\s+picture|points\s+of\s+contact|multiple\s+address|additional\s+contact|billing\s+address|shipping\s+address|country\s+code)\b/i.test(
      msg
    ) &&
    CUSTOMER_TYPO.test(msg)
  ) {
    return { type: "customer_help_profile" };
  }

  // ── Delete / remove / restore / confirmation ──
  if (
    /\b(remove|delete|restore|deactivat|confirmation\s+before)\b/i.test(msg) &&
    CUSTOMER_TYPO.test(msg)
  ) {
    return { type: "customer_help_remove" };
  }

  // ── Edit (broader phrasing) ──
  if (/\bcan\s+we\s+edit\b/i.test(msg) && CUSTOMER_TYPO.test(msg)) {
    return { type: "customer_help_edit" };
  }

  // ── Audit / change history ──
  if (
    /\b(who\s+(added|made)|change\s+history|audit|last\s+updated|previous\s+information|keep\s+previous|identify\s+who\s+made)\b/i.test(
      msg
    ) &&
    CUSTOMER_TYPO.test(msg)
  ) {
    return { type: "customer_help_audit" };
  }

  // ── Employee assignment / staff access ──
  if (
    /\b(assign|employee|staff|team\s+member|multiple\s+staff)\b/i.test(msg) &&
    CUSTOMER_TYPO.test(msg)
  ) {
    return { type: "customer_help_workflow" };
  }

  // ── Tier / segment analytics (when not a name lookup) ──
  if (
    /\b(segment|tier|platinum|vip|bronze|gold|silver)\b/i.test(msg) &&
    CUSTOMER_TYPO.test(msg) &&
    /\b(how\s+many|which|percentage|grown|most|prioritize|growth)\b/i.test(msg)
  ) {
    return { type: "customer_analytics_tier" };
  }

  // ── Generic procedural phrasing ──
  if (
    /\b(can\s+we|can\s+i|how\s+can\s+we|how\s+do\s+i|is\s+there\s+a\s+way|what\s+information\s+should|what\s+happens\s+if)\b/i.test(
      msg
    ) &&
    CUSTOMER_TYPO.test(msg)
  ) {
    return { type: "customer_help_fields" };
  }

  return null;
}

export function customerHelpExportReply(): string {
  return [
    "CUSTOMER CSV EXPORT — FIELDS INCLUDED:",
    "Exports include: Customer Code, Name, Company, Email, Phone, Status, Payment Terms, Shipping Method,",
    "Main Address, Billing Address, Shipping Address, Industry, and Tier.",
    "",
    "From chat, say **\"export customers csv\"** or **\"download customer list\"** for a full export.",
    "On the **Customers** page, use the table **Export** button to export selected rows or the full directory.",
  ].join("\n");
}

export function customerHelpImportReply(): string {
  return [
    "IMPORTING CUSTOMERS INTO AMPRACORE:",
    "• **Manual entry:** Customers page → **+ Add Customer** for one record at a time.",
    "• **Accounting sync:** Connect **Xero** or **QuickBooks** to import/sync contacts as customers.",
    "• **Bulk CSV import** is not available in the UI yet — use accounting integration or add records manually.",
    "• After import, each customer is added to your directory and can be found by name.",
  ].join("\n");
}

export function customerHelpSearchReply(): string {
  return [
    "SEARCHING & FILTERING CUSTOMERS:",
    "On the **Customers** page (`/customers`):",
    "• **Quick Search** — name, email, phone, industry, or address.",
    "• **Status filter** — All, Active, or Pending.",
    "• **Sort** — name A→Z / Z→A, registration date (Most Recent / Oldest), or purchase amount.",
    "In chat, I can list customers, count by status, search by name/code/email/phone, or export CSV.",
  ].join("\n");
}

export function customerHelpUiReply(): string {
  return [
    "CUSTOMER QUICK PREVIEW (WITHOUT OPENING FULL PROFILE):",
    "• Click a customer row on the **Customers** directory — opens a **preview panel** with key fields.",
    "• Or use the row link: `/customers/?preview={id}`",
    "• **Hover** on a name in the table for a compact profile card (email, phone, status).",
    "• The list shows name, contact, status, and profile-completion progress at a glance.",
    "• Click **Edit** in the preview to open the full customer form.",
  ].join("\n");
}

export function customerHelpProfileReply(): string {
  return [
    "CUSTOMER PROFILE FEATURES:",
    "• **Internal notes** — add in the customer form; visible to staff on the profile.",
    "• **Comments** — threaded comments on each customer record.",
    "• **Profile picture** — upload on the customer form (shown in directory & preview).",
    "• **Points of contact** — additional contacts with phone/email on the form.",
    "• **Addresses** — main, billing, and shipping address fields (one set per customer).",
    "• **Tags / custom labels** — use **Industry**, **Tier**, and **Notes** today; dedicated tag labels are not separate yet.",
  ].join("\n");
}

export function customerHelpAuditReply(): string {
  return [
    "CUSTOMER CHANGE HISTORY:",
    "• Each profile stores **Created** and **Last Updated** timestamps.",
    "• Full field-level audit trail (who changed what) is **not** shown in chat yet.",
    "• Previous values are **not** automatically archived when you edit — update the profile directly.",
    "• For compliance, inactive customers are retained in the system when status is set to Inactive.",
    "• Use the customer form to review current values; check Sales Orders for linked transaction history.",
  ].join("\n");
}

export function customerHelpRemoveReply(): string {
  return [
    "REMOVING OR DEACTIVATING CUSTOMERS:",
    "• **Deactivate (recommended):** Edit the customer → set **Status** to **Inactive**. Record stays for audit/history.",
    "• **Delete:** Select row(s) on Customers page → bulk actions → **Delete**. A **confirmation modal** appears first.",
    "• **Restore:** Deleted customers are permanently removed — there is no restore. Use Inactive status instead.",
    "• Inactive customers cannot be assigned to new quotations or sales orders.",
  ].join("\n");
}

export function customerHelpDuplicatesReply(): string {
  return [
    "HANDLING DUPLICATE CUSTOMERS:",
    "• AmpraCore does **not** auto-merge duplicates on create — review before saving.",
    "• Search by name on the Customers page or in chat to find possible duplicates.",
    "• Best practice: merge contact details into one profile and set the duplicate to **Inactive**.",
    "• Say **\"find duplicate customers\"** in chat and I can list names that appear more than once.",
  ].join("\n");
}

export function customerAnalyticsActivityDeclineReply(): string {
  return (
    "Customer activity trends (spikes, seasonality, engagement over time) aren't available in chat yet. " +
    "I can show profile data, counts by status, recently added customers, and duplicate names. " +
    "Use the Customers dashboard charts for tier segmentation and growth KPIs."
  );
}

export const CUSTOMER_MODULE_FAST_REPLY_INTENTS: string[] = [
  "customer_help_export",
  "customer_help_import",
  "customer_help_search",
  "customer_help_ui",
  "customer_help_profile",
  "customer_help_audit",
  "customer_help_remove",
  "customer_help_duplicates",
  "customer_analytics_duplicates",
  "customer_analytics_incomplete",
  "customer_analytics_status_breakdown",
  "customer_analytics_recent",
  "customer_analytics_oldest",
  "customer_analytics_location",
  "customer_analytics_activity_decline",
];

export function customerModuleHelpReply(intent: CustomerModuleIntent): string | null {
  switch (intent.type) {
    case "customer_help_export":
      return customerHelpExportReply();
    case "customer_help_import":
      return customerHelpImportReply();
    case "customer_help_search":
      return customerHelpSearchReply();
    case "customer_help_ui":
      return customerHelpUiReply();
    case "customer_help_profile":
      return customerHelpProfileReply();
    case "customer_help_audit":
      return customerHelpAuditReply();
    case "customer_help_remove":
      return customerHelpRemoveReply();
    case "customer_help_duplicates":
      return customerHelpDuplicatesReply();
    case "customer_analytics_activity_decline":
      return customerAnalyticsActivityDeclineReply();
    default:
      return null;
  }
}
