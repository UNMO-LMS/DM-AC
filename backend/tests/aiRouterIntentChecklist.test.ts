/**
 * Customer AI — Categorized Test Question Bank
 *
 * Run: npx ts-node tests/aiRouterIntentChecklist.test.ts
 *
 * Categories mirror the product test bank:
 *   1 list · 2 count · 3 exact name · 4 fuzzy (intent + similarity)
 *   5 existence · 6 bare name · 7 field detail · 8 conversational
 *   9 csv · 10 vendor · 11 greetings/off-topic
 */

import { detectPcvIntent, isPoCustomerVendorQuestion } from "../src/services/poCustomerVendorIntelligence";
import { detectQuotationSOIntent, isQuotationSalesOrderQuestion } from "../src/services/quotationSalesOrderIntelligence";
import { detectItemCatalogIntent, isItemCatalogQuestion } from "../src/services/itemCatalogIntelligence";
import { routeQuestion } from "../src/services/aiQuestionRouter";
import { isCustomerBreakdownQuestion, parseCustomerNameFromMessage } from "../src/services/jobContextBuilder";
import {
  findBestFuzzyNameMatch,
  findTopFuzzyNameMatches,
  isConversationalEntityTopic,
  nameSimilarity,
} from "../src/services/aiFuzzyNameMatch";
import { extractCustomerCode, extractCustomerNameFromMessage } from "../src/services/customerMasterFieldIntelligence";

interface TestCase {
  category: string;
  message: string;
  expectedIntent: string;
  source: "pcv" | "qso" | "route" | "item";
}

const cases: TestCase[] = [
  // ─── 1. List requests ───
  { category: "1-list", message: "show customers", expectedIntent: "customer_list", source: "pcv" },
  { category: "1-list", message: "show me customers", expectedIntent: "customer_list", source: "pcv" },
  { category: "1-list", message: "list customers", expectedIntent: "customer_list", source: "pcv" },
  { category: "1-list", message: "list all customers", expectedIntent: "customer_list", source: "pcv" },
  { category: "1-list", message: "get customer list", expectedIntent: "customer_list", source: "pcv" },
  { category: "1-list", message: "can you show me the list of customers", expectedIntent: "customer_list", source: "pcv" },
  { category: "1-list", message: "share customers list", expectedIntent: "customer_list", source: "pcv" },
  { category: "1-list", message: "share list of customers", expectedIntent: "customer_list", source: "pcv" },
  { category: "1-list", message: "we have the list of customers", expectedIntent: "customer_list", source: "pcv" },
  { category: "1-list", message: "pull up all customers", expectedIntent: "customer_list", source: "pcv" },
  { category: "1-list", message: "view customers", expectedIntent: "customer_list", source: "pcv" },
  { category: "1-list", message: "what are our customers", expectedIntent: "customer_list", source: "pcv" },
  { category: "1-list", message: "who are our customers", expectedIntent: "customer_list", source: "pcv" },
  { category: "1-list", message: "display all customers", expectedIntent: "customer_list", source: "pcv" },
  { category: "1-list", message: "give me the customer list", expectedIntent: "customer_list", source: "pcv" },
  { category: "1-list", message: "customers list please", expectedIntent: "customer_list", source: "pcv" },

  // ─── 2. Count ───
  { category: "2-count", message: "how many customers do we have", expectedIntent: "customer_count", source: "pcv" },
  { category: "2-count", message: "how many customers are there in total", expectedIntent: "customer_count", source: "pcv" },
  { category: "2-count", message: "how many current customers are there", expectedIntent: "customer_count", source: "pcv" },
  { category: "2-count", message: "customer count", expectedIntent: "customer_count", source: "pcv" },
  { category: "2-count", message: "total number of customers", expectedIntent: "customer_count", source: "pcv" },
  { category: "2-count", message: "what's our customer count", expectedIntent: "customer_count", source: "pcv" },

  // ─── 3. Exact name search (intent = by_name; fuzzy used at lookup time) ───
  { category: "3-exact", message: "show vendor List Co", expectedIntent: "vendor_by_name", source: "pcv" },
  { category: "3-exact", message: "find customer Amelia Johnson", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "3-exact", message: "search for Ali Test", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "3-exact", message: "look up Oliver Smith", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "3-exact", message: "pull up John Carter's info", expectedIntent: "customer_by_name", source: "pcv" },

  // ─── 4. Fuzzy / typo (same by_name intent — matcher recovers the record) ───
  { category: "4-fuzzy", message: "can i see the record for Amelia Jhonson", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "4-fuzzy", message: "find customer Amleia Johnson", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "4-fuzzy", message: "look up Ollver Smith", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "4-fuzzy", message: "search Jon Carter", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "4-fuzzy", message: "do we have Micheal", expectedIntent: "customer_by_name", source: "pcv" },

  // ─── 5. Existence ───
  { category: "5-existence", message: "do we have any customer named Amelia Johnson", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "5-existence", message: "do we have any customer named as Amelia Johnson", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "5-existence", message: "is Amelia Johnson a customer", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "5-existence", message: "do we have a customer called Ali Test", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "5-existence", message: "Ali Test do we have any", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "5-existence", message: "is that customer in the system", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "5-existence", message: "does Oliver Smith exist as a customer", expectedIntent: "customer_by_name", source: "pcv" },

  // ─── 6. Bare name ───
  { category: "6-bare", message: "Amelia Johnson", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "6-bare", message: "Oliver Smith", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "6-bare", message: "Ali Test", expectedIntent: "customer_by_name", source: "pcv" },

  // ─── 7. Field / full detail ───
  { category: "7-field", message: "what's the email for Amelia Johnson", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "7-field", message: "show me all details for Ali Test", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "7-field", message: "what's Oliver Smith's phone number", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "7-field", message: "can i see full record for Amelia Johnson", expectedIntent: "customer_by_name", source: "pcv" },

  // ─── 8. Conversational — must NOT dump list ───
  { category: "8-discuss", message: "i want to discuss customers", expectedIntent: "customer_discuss", source: "pcv" },
  { category: "8-discuss", message: "sorry i want to discuss with you regarding customers", expectedIntent: "customer_discuss", source: "pcv" },
  { category: "8-discuss", message: "can we talk about our customers", expectedIntent: "customer_discuss", source: "pcv" },
  { category: "8-discuss", message: "i have a question about customers", expectedIntent: "customer_discuss", source: "pcv" },
  { category: "8-discuss", message: "regarding customers, can you help me", expectedIntent: "customer_discuss", source: "pcv" },

  // ─── 9. CSV / export ───
  { category: "9-csv", message: "can i download a csv for all customers", expectedIntent: "customer_export", source: "pcv" },
  { category: "9-csv", message: "i want to download the csv for customers", expectedIntent: "customer_export", source: "pcv" },
  { category: "9-csv", message: "create a download button for customers csv", expectedIntent: "customer_export", source: "pcv" },
  { category: "9-csv", message: "export customer list", expectedIntent: "customer_export", source: "pcv" },
  { category: "9-csv", message: "give me customers as csv", expectedIntent: "customer_export", source: "pcv" },

  // ─── 10. Vendor mirrors ───
  { category: "10-vendor", message: "show vendors", expectedIntent: "vendor_list", source: "pcv" },
  { category: "10-vendor", message: "how many vendors do we have", expectedIntent: "vendor_count", source: "pcv" },
  { category: "10-vendor", message: "do we have any vendor named Acme Corp", expectedIntent: "vendor_by_name", source: "pcv" },
  { category: "10-vendor", message: "vendor list csv please", expectedIntent: "vendor_export", source: "pcv" },

  // ─── 11. Greetings / off-topic ───
  { category: "11-control", message: "hello", expectedIntent: "greeting", source: "route" },
  { category: "11-control", message: "hi there", expectedIntent: "greeting", source: "route" },
  { category: "11-control", message: "ap kese ho", expectedIntent: "greeting", source: "route" },
  { category: "11-control", message: "thanks", expectedIntent: "greeting", source: "route" },
  { category: "11-control", message: "ok", expectedIntent: "greeting", source: "route" },

  // ─── Live regressions (exact production phrasings) ───
  { category: "live-bug", message: "Sorry i want to discuss with you regarding customers", expectedIntent: "customer_discuss", source: "pcv" },
  { category: "live-bug", message: "Can i see the record for Amelia Jhonson", expectedIntent: "customer_by_name", source: "pcv" },
  { category: "live-bug", message: "Do we have any customer named as Amelia Johnson?", expectedIntent: "customer_by_name", source: "pcv" },

  // ─── Direct code lookup ───
  { category: "code", message: "CUST-1234", expectedIntent: "customer_by_code", source: "pcv" },
  { category: "code", message: "cust-1234", expectedIntent: "customer_by_code", source: "pcv" },
  { category: "code", message: "show me cust 1234", expectedIntent: "customer_by_code", source: "pcv" },

  // ─── Job regression ───
  { category: "job-guard", message: "what's the customer on job 52", expectedIntent: "job_or_quick", source: "route" },
  { category: "job-guard", message: "show urgent jobs", expectedIntent: "job_or_quick", source: "route" },
  { category: "job-guard", message: "How many pending jobs are there?", expectedIntent: "job_or_quick", source: "route" },

  // ─── Item count ───
  { category: "item", message: "how many items are present in item list?", expectedIntent: "item_count", source: "item" },

  // ─── 12. Production chat history (customer module training) ───
  { category: "12-chat-history", message: "Can you identify duplicate customer profiles?", expectedIntent: "customer_analytics_duplicates", source: "pcv" },
  { category: "12-chat-history", message: "Can customer information be exported for further use?", expectedIntent: "customer_help_export", source: "pcv" },
  { category: "12-chat-history", message: "How many customers are currently active, inactive, or pending?", expectedIntent: "customer_analytics_status_breakdown", source: "pcv" },
  { category: "12-chat-history", message: "Can we filter customers by their status?", expectedIntent: "customer_help_search", source: "pcv" },
  { category: "12-chat-history", message: "Can you find customers with missing addresses?", expectedIntent: "customer_analytics_incomplete", source: "pcv" },
  { category: "12-chat-history", message: "Show me cuistomers csv", expectedIntent: "customer_export", source: "pcv" },
  { category: "12-chat-history", message: "how can we know which customer information is missing from a profile?", expectedIntent: "customer_help_fields", source: "pcv" },
  { category: "12-chat-history", message: "Can we see customer details in a quick preview? if yes then how", expectedIntent: "customer_help_ui", source: "pcv" },
  { category: "12-chat-history", message: "Can we import an existing customer database into the system?", expectedIntent: "customer_help_import", source: "pcv" },
  { category: "12-chat-history", message: "Which locations have the highest number of customers?", expectedIntent: "customer_analytics_location", source: "pcv" },
  { category: "12-chat-history", message: "which new customer was added 6 d ago", expectedIntent: "customer_analytics_recent", source: "pcv" },
  { category: "12-chat-history", message: "Are there any sudden increases or decreases in customer activity?", expectedIntent: "customer_analytics_activity_decline", source: "pcv" },
  { category: "12-chat-history", message: "Can we add tags to customer profiles?", expectedIntent: "customer_help_profile", source: "pcv" },
  { category: "12-chat-history", message: "how can we remove a customer from the system?", expectedIntent: "customer_help_remove", source: "pcv" },
  { category: "12-chat-history", message: "Can we search customers by email, phone number, or customer id?", expectedIntent: "customer_help_search", source: "pcv" },
  { category: "12-chat-history", message: "Can we restore a customer after removing them?", expectedIntent: "customer_help_remove", source: "pcv" },
  { category: "12-chat-history", message: "How should duplicate customer profiles be handled within the system?", expectedIntent: "customer_help_duplicates", source: "pcv" },
];

function getActualIntent(tc: TestCase): string {
  if (tc.source === "item") return detectItemCatalogIntent(tc.message).type;
  if (tc.source === "pcv") return detectPcvIntent(tc.message).type;
  if (tc.source === "qso") return detectQuotationSOIntent(tc.message).type;

  // Control / greeting rows: prefer router greeting before PCV bare-name heuristics
  const routeFirst = routeQuestion(tc.message);
  if (routeFirst === "greeting") return "greeting";

  const pcv = detectPcvIntent(tc.message);
  if (isPoCustomerVendorQuestion(tc.message, []) && pcv.type !== "unknown") return pcv.type;
  const qso = detectQuotationSOIntent(tc.message);
  if (isQuotationSalesOrderQuestion(tc.message, []) && qso.type !== "unknown") return qso.type;
  if (isItemCatalogQuestion(tc.message)) return detectItemCatalogIntent(tc.message).type;
  if (routeFirst === "job" || routeFirst === "quick" || routeFirst === "machine") return "job_or_quick";
  return routeFirst;
}

let pass = 0;
let fail = 0;
const failures: string[] = [];

for (const tc of cases) {
  const actual = getActualIntent(tc);
  if (actual === tc.expectedIntent) {
    pass++;
  } else {
    fail++;
    failures.push(`[${tc.category}] "${tc.message}" → ${actual} (expected ${tc.expectedIntent})`);
  }
}

// Fuzzy matcher unit checks (no DB)
const catalog = [
  { id: 1, name: "Amelia Johnson" },
  { id: 2, name: "Oliver Smith" },
  { id: 3, name: "John Carter" },
  { id: 4, name: "Michael Brown" },
  { id: 5, name: "Ali Test" },
];

const fuzzyPairs: Array<{ query: string; expectName: string }> = [
  { query: "Amelia Jhonson", expectName: "Amelia Johnson" },
  { query: "Amleia Johnson", expectName: "Amelia Johnson" },
  { query: "Ollver Smith", expectName: "Oliver Smith" },
  { query: "Jon Carter", expectName: "John Carter" },
  { query: "Micheal", expectName: "Michael Brown" },
];

for (const pair of fuzzyPairs) {
  const hit = findBestFuzzyNameMatch(pair.query, catalog, (c) => [c.name], 0.72);
  const ok = hit?.matchedName === pair.expectName;
  if (ok) pass++;
  else {
    fail++;
    failures.push(
      `[fuzzy] "${pair.query}" → ${hit?.matchedName ?? "null"} (expected ${pair.expectName}, score=${hit?.score?.toFixed(2) ?? "n/a"})`
    );
  }
}

// Duplicate / tie disambiguation — must surface ALL equally strong matches
{
  const dupes = [
    { id: 1, name: "Amelia Johnson", code: "CUST-1657" },
    { id: 2, name: "Amelia Johnson", code: "CUST-2SOFDT" },
    { id: 3, name: "Oliver Smith", code: "CUST-OTHER" },
  ];
  const tops = findTopFuzzyNameMatches("Amelia Johnson", dupes, (c) => [c.name], 0.72, 0.03);
  if (tops.length === 2 && tops.every((t) => t.matchedName === "Amelia Johnson")) {
    pass++;
  } else {
    fail++;
    failures.push(`[ambiguous] expected 2 Amelia Johnson ties, got ${tops.length}`);
  }
}

const codeChecks: Array<{ message: string; expect: string }> = [
  { message: "CUST-1234", expect: "CUST-1234" },
  { message: "cust-1234", expect: "CUST-1234" },
  { message: "show me cust 1234", expect: "CUST-1234" },
];
for (const c of codeChecks) {
  const got = extractCustomerCode(c.message);
  if (got === c.expect) pass++;
  else {
    fail++;
    failures.push(`[code] "${c.message}" → ${got ?? "null"} (expected ${c.expect})`);
  }
}

const nameExtractChecks: Array<{ message: string; expect: string }> = [
  { message: "find customer Amelia Johnson", expect: "Amelia Johnson" },
  { message: "search for Ali Test", expect: "Ali Test" },
  { message: "look up Oliver Smith", expect: "Oliver Smith" },
  { message: "pull up John Carter's info", expect: "John Carter" },
  { message: "is Amelia Johnson a customer", expect: "Amelia Johnson" },
  { message: "can i see the record for Amelia Jhonson", expect: "Amelia Jhonson" },
  { message: "Do we have any customer named as Amelia Johnson?", expect: "Amelia Johnson" },
];

for (const c of nameExtractChecks) {
  const got = extractCustomerNameFromMessage(c.message);
  if (got === c.expect) pass++;
  else {
    fail++;
    failures.push(`[extract] "${c.message}" → ${got ?? "null"} (expected ${c.expect})`);
  }
}

const discussOk =
  isConversationalEntityTopic("i want to discuss customers") &&
  !isConversationalEntityTopic("show customers") &&
  !isConversationalEntityTopic("how many customers are there");
if (discussOk) pass++;
else {
  fail++;
  failures.push("[guard] conversational classifier misclassified command vs discuss");
}

const guardChecks: Array<{ label: string; ok: boolean }> = [
  {
    label: "parseCustomerName must not eat count queries",
    ok: parseCustomerNameFromMessage("How many customers are there in total?") === null,
  },
  {
    label: "customer breakdown must not match plain list",
    ok: !isCustomerBreakdownQuestion("SHow me the list of all customers"),
  },
  {
    label: "Jhonson≈Johnson similarity high enough",
    ok: nameSimilarity("Amelia Jhonson", "Amelia Johnson") >= 0.72,
  },
];

for (const g of guardChecks) {
  if (g.ok) pass++;
  else {
    fail++;
    failures.push(`[guard] ${g.label}`);
  }
}

console.log(`\nAI Router Intent Checklist: ${pass}/${pass + fail}`);
if (failures.length) {
  console.log("\n⚠️  FAILURES:");
  failures.forEach((f) => console.log("  " + f));
  process.exit(1);
} else {
  console.log("✅ ALL PASS");
}

/**
 * BACKLOG (do not fail checklist):
 * - "i want to see todays task" — jobs/tasks-due-today
 * - "what fields do we have for this customer" — needs active session context
 */
