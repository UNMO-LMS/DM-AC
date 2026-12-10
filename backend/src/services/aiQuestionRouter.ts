import { AiContextType } from "../entity/AiChatHistory";
import { normalizeAiMessage } from "./aiMessageNormalizer";
import {
  parseCustomerNameFromMessage,
  parseJobReference,
  parseMonthYearFromMessage,
  parsePartNameFromMessage,
} from "./jobContextBuilder";
import { isPoCustomerVendorQuestion } from "./poCustomerVendorIntelligence";
import { isQuotationSalesOrderQuestion } from "./quotationSalesOrderIntelligence";
import { isSOLinkedJobsQuestion } from "./salesOrderFieldIntelligence";

const GREETINGS = new Set([
  // Basic greetings
  "hi",
  "hello",
  "hey",
  "howdy",
  "hiya",
  "yo",
  "greetings",
  "hey there",
  "hello there",
  "hi there",
  "thanks",
  "thank you",
  "thx",
  "ty",
  "ok",
  "okay",
  "okk",
  "ap kese ho",
  "ap kaise ho",
  "kya haal hai",
  "good to see you",
  "nice to see you",
  "good to hear from you",
  "happy monday",
  "happy tuesday",
  "happy wednesday",
  "happy thursday",
  "happy friday",

  // How are you variations
  "how are you",
  "how are u",
  "how r u",
  "how r you",
  "how are you doing",
  "how you doing",
  "how you been",
  "how have you been",
  "how's it going",
  "hows it going",
  "how is it going",
  "how's everything",
  "hows everything",
  "how's your day",
  "hows your day",
  "how are things",
  "how's business",
  "how is business",

  // What's up variations
  "what's up",
  "whats up",
  "what up",
  "sup",
  "wassup",
  "what's good",
  "whats good",
  "what's new",
  "whats new",
  "what's going on",
  "whats going on",
  "anything new",

  // Good wishes
  "good morning",
  "good afternoon",
  "good evening",
  "good day",
  "good evening team",
  "good morning team",

  // Combined casual
  "hey what's up",
  "hey whats up",
  "hey how are you",
  "hi how are you",
  "hello how are you",
]);

/** Conversational openers that aren't exact set matches, e.g. "hey, how are you today?" */
const GREETING_PATTERNS = [
  /^(hi|hello|hey|howdy|hiya|yo)[\s,!]*(there)?[\s,!]*(how (are|r) (you|u)|how's it going|what'?s up)?[\s\w]{0,10}$/i,
  /^how (are|r) (you|u)( doing| today)?$/i,
];

export function isGreeting(message: string): boolean {
  const q = message.toLowerCase().trim();
  if (/(what'?s new|any updates?|recent activity|status update|what changed)/.test(q)) {
    return false;
  }

  const normalized = message
    .trim()
    .toLowerCase()
    .replace(/[!.,?']+/g, (m) => (m === "'" ? "'" : ""))
    .replace(/[!.,?]+$/g, "")
    .trim();

  if (GREETINGS.has(normalized)) return true;
  // Strip apostrophes for matching ("what's up" vs "whats up")
  if (GREETINGS.has(normalized.replace(/'/g, ""))) return true;

  // No job/machine keywords → safe to treat short conversational lines as greetings
  if (/(job|machine|order|customer|due|urgent|produce)/i.test(normalized)) return false;
  return GREETING_PATTERNS.some((p) => p.test(normalized));
}

export function isQuickCountQuestion(message: string): boolean {
  if (parseJobReference(message)) return false;
  if (parseCustomerNameFromMessage(message)) return false;

  const q = message.toLowerCase().trim();
  if (/(cad|3d|csv|export|download)/.test(q)) return false;
  if (/job\s*count/.test(q)) return true;
  if (/(tell me|what is|what's|give me).*(total|count).*(job|jobs)/.test(q)) return true;
  if (/^(tell me about|show me|list|which|details on|give me details)/.test(q) && !/(how many|count of|number of|total)/.test(q)) return false;

  const asksCount = /(how many|number of|count of|total|stats|summary|overview|currently running|running now|current stats)/.test(
    q
  );
  if (!asksCount) return false;
  // Status-filtered job lists ("how many jobs are in progress") are job queries, not quick counts
  if (/\bjobs?\b/.test(q) && /(in\s+progress|on\s+hold|overdue|due\s+today|waiting|pending|urgent|late)/.test(q)) {
    return false;
  }
  return /(job|jobs|machine|machines|order|orders|work order|work orders|purchase order|purchase orders|sales order|sales orders|so\b|po\b|rfq|rfqs|grn|goods receipt|goods receipts|purchase planning|quotation|quotations|quote|invoice|invoices|payment|payments|vendor|vendor orders|customer|customers?|inventory|stock|materials?|attendance|clock[- ]?in|approval|approvals|quality|inspection|workflow tag|workflow tags|maintenance|schedule|delivery|shipment|ship|shipping|backorder|reorder|WIP|throughput|uptime|downtime)/.test(q);
}

export function isManufacturingQuestion(message: string): boolean {
  const q = message.toLowerCase().trim();
  if (parseJobReference(message)) return true;
  if (parseCustomerNameFromMessage(message)) return true;
  if (parsePartNameFromMessage(message)) return true;
  if (isDueJobsQuestion(message)) return true;
  return /(job|jobs|work order|work orders|machine|customer|production|manufactur|urgent|overdue|due|sales order|so\b|quotation|quote|invoice|invoices|payment|payments|billing|purchase order|po\b|rfq|rfqs|request for quotation|grn|goods receipt|goods receipts|purchase planning|vendor|supplier|supplier|stock|inventory|material|bom|routing|quality|inspection|attendance|clock[- ]?in|approval|approvals|employee|workflow tag|workflow tags|maintenance|planned maintenance|preventive maintenance|corrective maintenance|capacity|utilization|throughput|schedule|production schedule|lead time|ETA|estimate|cost|pricing|margin|revenue|delivery|deliveries|shipment|ship|shipping|dispatch|receipt|receipts|subcontract|subcontractor|backorder|reorder|safety stock|stockout|allocation|traceability|batch|lot|serial|NCR|non[- ]conformance|rework|inspection|audit|compliance|kpi|throughput|WIP|work[- ]in[- ]progress|uptime|downtime|cycle time|setup time|changeover|invoice status|order status|due date|stock level|available quantity|reserved|packing|invoice status)/.test(
    q
  );
}

export function isMachineQuestion(message: string): boolean {
  const q = message.toLowerCase().trim();
  // Broad list queries: "show machines", "list our machines"
  if (/(?:show|list|get|view)\s+(?:all\s+|our\s+|the\s+)?machines?\b/.test(q)) {
    return true;
  }
  // "Which machines?" without utilisation context is usually job-scoped (handled by job route)
  if (/which machines/.test(q) && !/(overload|utiliz|utilis|capacity|load|busy|idle|available|down|maintenance|uptime|downtime|queue|queued|throughput|assignment|availability)/.test(q)) {
    return false;
  }
  return (
    (/(overloaded|overload|utilization|utilisation|capacity|load balancing|downtime|uptime|idle|busy|available|maintenance|throughput|availability|speed|queue|queued|work center|workcentre|assignment|assignments)/.test(q) &&
      /machine/.test(q)) ||
    /\bmachine\s+load\b/.test(q) ||
    /(which|what).*(machines|machine|work center|workcentre).*(busy|idle|available|down|running|load|utilization|capacity|maintenance|uptime|downtime|queue|throughput|assignment)/.test(q)
  );
}

export function isJobSpecificQuestion(message: string): boolean {
  const q = message.toLowerCase().trim();
  if (isQuickCountQuestion(message)) return false;
  if (isQuotationSalesOrderQuestion(message)) return false;
  if (isSOLinkedJobsQuestion(message)) return false;
  if (isPoCustomerVendorQuestion(message)) return false;

  return (
    /(urgent|overdue|attention|due soon|at risk|at risk|priority|pending|open|on hold)/.test(q) ||
    /(which|what|list|show|tell me about|give me|give me details on|show me details for).*(job|jobs|order|work order)/.test(q) ||
    /(what is the status of|what's the status of|how is|how's).*(job|jobs|order|work order)/.test(q) ||
    /job\s*#?\d+/i.test(message) ||
    (/(customer|client)/.test(q) && /(job|order|due|status|progress)/.test(q)) ||
    /status of/.test(q) ||
    /(working on|work on|doing work on|progress on|progress for|progress of)/.test(q) ||
    /(any job|any jobs|is there a job|are there jobs)/.test(q) ||
    /jobs?\s+(?:for|on|involving|under|with|from|assigned to)/.test(q) ||
    Boolean(parsePartNameFromMessage(message))
  );
}

export function routeQuestion(message: string): AiContextType {
  const trimmed = message.trim();
  if (!trimmed) return "job";
  if (isGreeting(trimmed)) return "greeting";
  if (isQuickCountQuestion(trimmed)) return "quick";
  if (isMachineQuestion(trimmed)) return "machine";
  if (!isManufacturingQuestion(trimmed)) return "general";
  return "job";
}

export type ErpModuleName =
  | "sales"
  | "supply"
  | "contracts"
  | "jobs"
  | "quality"
  | "inventory"
  | "people"
  | "systems"
  | "general";

export function detectErpModuleIntent(message: string): ErpModuleName {
  const q = normalizeAiMessage(message).toLowerCase().trim();

  if (!q) return "general";

  if (/(customer|customers|quotation|quotations|quote|sales order|sales orders|so\b|invoice|invoices|billing|payment terms|payment status)/.test(q)) {
    return "sales";
  }

  if (/(rfq|rfqs|request for quotation|vendor|vendors|supplier|suppliers|purchase order|purchase orders|po\b|goods receipt|grn|purchase planning|receiving|supplier approval)/.test(q)) {
    return "supply";
  }

  if (/(contract|contracts|contract review|commercial review|production review|quality review|supply chain review|contract approval|contract status)/.test(q)) {
    return "contracts";
  }

  if (/(quality|inspection|inspections|qc|ncr|non[- ]conformance|report|reports|audit|compliance)/.test(q)) {
    return "quality";
  }

  if (/(item|items|inventory|stock|available quantity|reserved|on hand|stock level|material|bom)/.test(q)) {
    return "inventory";
  }

  if (/(workflow tag|workflow tags|settings|tag|team tag|access|role|profile|chat|integrations)/.test(q)) {
    return "systems";
  }

  if (/(employee|employees|team|approval|approvals|attendance|payroll|holiday|leave|roster|manager)/.test(q)) {
    return "people";
  }

  if (/(job|jobs|work order|work orders|schedule|scheduling|calendar|machine|machines|clock[- ]?in|clock[- ]?out|productive|shift)/.test(q)) {
    return "jobs";
  }

  return "general";
}

export type JobSubIntent =
  | "urgent"
  | "due"
  | "overdue"
  | "month"
  | "customer"
  | "single"
  | "part"
  | "recent";

export function isDueJobsQuestion(message: string): boolean {
  const q = message.toLowerCase().trim();
  return (
    /\bjobs?\b.*\bdue\b/.test(q) ||
    /\bdue\b.*\bjobs?\b/.test(q) ||
    /(show|list|which|what).*\bdue\b/.test(q) ||
    /\bdue\s+(this month|soon|date|dates)\b/.test(q)
  );
}

export function detectJobSubIntent(message: string): JobSubIntent {
  const q = message.toLowerCase().trim();
  if (parseJobReference(message)) return "single";
  if (/(overdue|past due|late)/.test(q) && !isDueJobsQuestion(message)) return "overdue";
  if (/(urgent|attention|at risk|list urgent)/.test(q)) return "urgent";
  if (isDueJobsQuestion(message)) return "due";
  if (parseMonthYearFromMessage(message)) return "month";
  if (parseCustomerNameFromMessage(message)) return "customer";
  if (parsePartNameFromMessage(message)) return "part";
  return "recent";
}
