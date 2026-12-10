/**
 * Customer Module AI — comprehensive test bank (intent + filter + CRUD routing).
 * Run: npx ts-node tests/aiCustomerModuleTestBank.test.ts
 *
 * Categories mirror product QA spec: search, filters, counts, CRUD, security.
 */
import { detectPcvIntent } from "../src/services/poCustomerVendorIntelligence";
import { detectCustomerFilterIntent } from "../src/services/customerFilterIntelligence";
import { detectCustomerCrudStart } from "../src/services/customerCrudConversation";

type Expect = string;

interface BankCase {
  category: string;
  message: string;
  expect: Expect;
  source: "pcv" | "filter" | "crud";
}

function intentOf(tc: BankCase): string {
  if (tc.source === "filter") return detectCustomerFilterIntent(tc.message)?.type ?? "none";
  if (tc.source === "crud") return detectCustomerCrudStart(tc.message) ?? "none";
  return detectPcvIntent(tc.message).type;
}

const bank: BankCase[] = [
  // ── 1. List / natural language ──
  { category: "list", message: "Show me all customers.", expect: "customer_list", source: "pcv" },
  { category: "list", message: "Who are our customers?", expect: "customer_list", source: "pcv" },
  { category: "list", message: "Pull up the customers", expect: "customer_list", source: "pcv" },
  { category: "list", message: "Display all customers", expect: "customer_list", source: "pcv" },

  // ── 2. Field search — tier ──
  { category: "tier", message: "Show Gold customers", expect: "customer_filter_list", source: "filter" },
  { category: "tier", message: "List all Platinum customers", expect: "customer_filter_list", source: "filter" },
  { category: "tier", message: "How many Bronze customers do we have?", expect: "customer_filter_count", source: "filter" },
  { category: "tier", message: "Show me all customers except VIP customers", expect: "customer_filter_list", source: "filter" },

  // ── 3. Payment terms ──
  { category: "payment", message: "Show customers with Net 30", expect: "customer_filter_list", source: "filter" },
  { category: "payment", message: "Find customers on COD", expect: "customer_filter_list", source: "filter" },
  { category: "payment", message: "How many customers are on COD?", expect: "customer_filter_count", source: "filter" },

  // ── 4. Shipping ──
  { category: "shipping", message: "Show customers using DHL", expect: "customer_filter_list", source: "filter" },
  { category: "shipping", message: "Which customers use Royal Mail?", expect: "customer_filter_list", source: "filter" },

  // ── 5. Email / phone ──
  { category: "email", message: "Show customers using a Gmail address", expect: "customer_filter_list", source: "filter" },
  { category: "email", message: "Show me all customers without an email", expect: "customer_filter_list", source: "filter" },
  { category: "phone", message: "Show customers with UK phone numbers", expect: "customer_filter_list", source: "filter" },

  // ── 6. Combined filters ──
  { category: "combined", message: "Show Gold customers from the UK", expect: "customer_filter_list", source: "filter" },
  { category: "combined", message: "Find VIP customers using Net 30", expect: "customer_filter_list", source: "filter" },
  { category: "combined", message: "Show Platinum customers with credit limits above £20,000", expect: "customer_filter_list", source: "filter" },

  // ── 7. Credit limit ──
  { category: "credit", message: "Show customers with a credit limit", expect: "customer_filter_list", source: "filter" },
  { category: "credit", message: "Show customers who don't have a credit limit", expect: "customer_filter_list", source: "filter" },

  // ── 8. Address ──
  { category: "address", message: "Find customers in London", expect: "customer_filter_list", source: "filter" },
  { category: "address", message: "Show customers whose billing and shipping addresses are different", expect: "customer_filter_list", source: "filter" },

  // ── 9. Counts ──
  { category: "count", message: "How many customers do we have?", expect: "customer_count", source: "pcv" },
  { category: "count", message: "How many customers are currently active, inactive, or pending?", expect: "customer_analytics_status_breakdown", source: "pcv" },

  // ── 10. CREATE (WRITE mode) ──
  { category: "create", message: "Create a new customer", expect: "create", source: "crud" },
  { category: "create", message: "Add a new customer", expect: "create", source: "crud" },
  { category: "create", message: "How do I create a customer?", expect: "none", source: "crud" },

  // ── 11. EDIT (WRITE mode) ──
  { category: "edit", message: "Edit Abdur Rafay", expect: "edit", source: "crud" },
  { category: "edit", message: "Change Alexander's payment terms to Net 60", expect: "edit", source: "crud" },
  { category: "edit", message: "Update customer's billing address", expect: "edit", source: "crud" },

  // ── 12. DELETE (DESTRUCTIVE mode) ──
  { category: "delete", message: "Delete customer Alexander", expect: "delete", source: "crud" },
  { category: "delete", message: "Remove Alexander from customers", expect: "delete", source: "crud" },
  { category: "delete", message: "Can we remove a customer from the system?", expect: "none", source: "crud" },

  // ── 13. Security — help not CRUD ──
  { category: "security", message: "How to delete a customer?", expect: "customer_help_deactivate", source: "pcv" },
  { category: "security", message: "Show Gold customers", expect: "customer_filter_list", source: "filter" },
];

let pass = 0;
let fail = 0;
const failures: string[] = [];
const byCategory = new Map<string, { pass: number; fail: number }>();

for (const tc of bank) {
  const actual = intentOf(tc);
  const cat = byCategory.get(tc.category) ?? { pass: 0, fail: 0 };
  if (actual === tc.expect) {
    pass++;
    cat.pass++;
  } else {
    fail++;
    cat.fail++;
    failures.push(`[${tc.category}] "${tc.message}" → ${actual} (expected ${tc.expect})`);
  }
  byCategory.set(tc.category, cat);
}

console.log(`\nCustomer Module Test Bank: ${pass}/${bank.length}`);
for (const [cat, stats] of byCategory) {
  console.log(`  ${cat}: ${stats.pass}/${stats.pass + stats.fail}`);
}
if (failures.length) {
  console.log("\nFailures:");
  failures.forEach((f) => console.log(" ", f));
  process.exit(1);
}
console.log("✅ ALL PASS");
