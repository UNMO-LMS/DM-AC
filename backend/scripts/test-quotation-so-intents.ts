/**
 * Run: npx ts-node scripts/test-quotation-so-intents.ts
 * Optional DB smoke test: npx ts-node scripts/test-quotation-so-intents.ts --live
 */
import "dotenv/config";
import { detectSOFieldIntent } from "../src/services/salesOrderFieldIntelligence";
import { detectQuotationFieldIntent } from "../src/services/quotationFieldIntelligence";
import {
  detectQuotationSOIntent,
  isQuotationSalesOrderQuestion,
  resolveQuotationSOIntent,
} from "../src/services/quotationSalesOrderIntelligence";
import { tryQuotationSOFastAnswer } from "../src/services/quotationSalesOrderIntelligence";
import { AppDataSource } from "../src/config/data-source";

type Case = { question: string; expected: string };

const SO_FIELD_CASES: Case[] = [
  { question: "What is the customer name of sales order 0052?", expected: "customer_name" },
  { question: "Who is the customer for SO-0052?", expected: "customer_name" },
  { question: "What is the customer email for SO-0052?", expected: "customer_email" },
  { question: "Phone number for sales order 0052?", expected: "customer_phone" },
  { question: "What is the billing address for SO-0052?", expected: "customer_address" },
  { question: "What is the status of sales order 0052?", expected: "status" },
  { question: "What about its status?", expected: "status" },
  { question: "What is the payment status of SO-0052?", expected: "payment_status" },
  { question: "Has sales order 0052 shipped?", expected: "shipped_status" },
  { question: "What are the payment terms for SO-0052?", expected: "payment_terms" },
  { question: "Who is the sales person for SO-0052?", expected: "sales_person" },
  { question: "What is the priority of SO-0052?", expected: "priority" },
  { question: "What currency is SO-0052 in?", expected: "currency" },
  { question: "What is the subtotal for SO-0052?", expected: "subtotal" },
  { question: "Is tax included in SO-0052?", expected: "tax" },
  { question: "What is the grand total for SO-0052?", expected: "total" },
  { question: "What items are in sales order 0052?", expected: "items_list" },
  {
    question: "What about quotation any quotation is linked with this sales order?",
    expected: "linked_quotation",
  },
  { question: "Tell which Quotation is linked with Sales order 0057?", expected: "linked_quotation" },
  { question: "Do we have any jobs linked with sales order 0052?", expected: "linked_jobs" },
  { question: "Any jobs linked to this sales order?", expected: "linked_jobs" },
  { question: "Any POs linked to SO-0052?", expected: "linked_purchase_orders" },
  { question: "How many items in SO-0052?", expected: "item_quantity" },
  { question: "What is the item price for SO-0052?", expected: "item_price" },
  { question: "What are the due dates for SO-0052?", expected: "item_dates" },
  { question: "Show ordered date of Wooden Board for SO-0052", expected: "item_timeline" },
  { question: "Any PDF attachments for sales order 0057?", expected: "attachments" },
  { question: "Any comments on SO-0052?", expected: "comments" },
  { question: "Download pdf for SO-0052", expected: "so_pdf" },
  { question: "QuickBooks balance for SO-0052", expected: "quickbooks" },
  { question: "Does sales order 0052 exist?", expected: "exists_check" },
  { question: "Show me sales order 0052", expected: "full_details" },
  { question: "What is in the sales order 0052?", expected: "items_list" },
];

const QUOTATION_FIELD_CASES: Case[] = [
  { question: "What is the customer name for quotation 00001?", expected: "customer_name" },
  { question: "What is the status of QT-00001?", expected: "status" },
  { question: "Is tax included in quotation 00001?", expected: "tax" },
  { question: "What is the total for quotation 00001?", expected: "total" },
  { question: "How much does quotation 00001 cost?", expected: "total" },
  { question: "What items are in quotation 00001?", expected: "items_list" },
  { question: "What is the item price for quotation 00001?", expected: "item_price" },
  { question: "Any attachments for QT-00001?", expected: "attachments" },
  { question: "Any comments on quotation 00001?", expected: "comments" },
  { question: "What sales order is linked to quotation 00001?", expected: "linked_sales_order" },
  { question: "Was quotation 00001 converted to a sales order?", expected: "linked_sales_order" },
  { question: "Download pdf for QT-00001", expected: "quotation_pdf" },
  { question: "Show me quotation 00001", expected: "full_details" },
];

const ROUTING_CASES: Array<{ question: string; type: string; param?: string }> = [
  { question: "Do we have any sales order 0052?", type: "so_by_number", param: "SO-0052" },
  { question: "sales order 0052", type: "so_by_number", param: "SO-0052" },
  { question: "S0 0052", type: "so_by_number", param: "SO-0052" },
  { question: "Do we have quotation 00001?", type: "quotation_by_number", param: "QT-00001" },
  {
    question: "What about quotation linked with sales order 0052?",
    type: "so_by_number",
    param: "SO-0052",
  },
  {
    question: "Tell which Quotation is linked with Sales order 0057?",
    type: "so_by_number",
    param: "SO-0057",
  },
  {
    question: "Sales order linked to quotation 78715",
    type: "quotation_by_number",
    param: "QT-78715",
  },
  { question: "Show pending quotations", type: "quotation_pending" },
  { question: "Show expired quotations", type: "quotation_expired" },
  { question: "Recent quotations", type: "quotation_recent" },
  { question: "How many quotations do we have?", type: "quotation_summary" },
  { question: "Show open sales orders", type: "so_open" },
  { question: "Show unpaid sales orders", type: "so_unpaid" },
  { question: "Overdue sales orders", type: "so_overdue" },
  { question: "How many sales orders?", type: "so_summary" },
  { question: "What are the payment terms for SO-0052?", type: "so_by_number", param: "SO-0052" },
];

const FOLLOW_UP_HISTORY = [
  {
    role: "assistant",
    content: "SALES ORDER: SO-0052\nCustomer: Acme Corp | Status: pending",
  },
  { role: "user", content: "Do we have sales order 0052?" },
];
const FOLLOW_UP_RECENT = [{ contextType: "sales_order" }];

const FOLLOW_UP_CASES: Array<{ question: string; type: string; param?: string; field?: string }> = [
  { question: "What is the customer name?", type: "so_by_number", param: "SO-0052", field: "customer_name" },
  {
    question: "What about quotation any quotation is linked with this sales order?",
    type: "so_by_number",
    param: "SO-0052",
    field: "linked_quotation",
  },
  { question: "Any jobs linked with?", type: "so_by_number", param: "SO-0052", field: "linked_jobs" },
  { question: "What are the payment terms?", type: "so_by_number", param: "SO-0052", field: "payment_terms" },
  { question: "What items are in this order?", type: "so_by_number", param: "SO-0052", field: "items_list" },
];

function runSection(title: string, failures: string[]): void {
  console.log(`\n=== ${title} ===`);
  if (!failures.length) {
    console.log("✓ All passed");
    return;
  }
  console.log(`✗ ${failures.length} failure(s):`);
  for (const f of failures) console.log(f);
}

async function main(): Promise<void> {
  let totalFailures = 0;

  const soFails: string[] = [];
  for (const c of SO_FIELD_CASES) {
    const got = detectSOFieldIntent(c.question);
    if (got !== c.expected) {
      soFails.push(`  "${c.question}"\n    expected ${c.expected}, got ${got}`);
    }
  }
  runSection(`Sales Order field intents (${SO_FIELD_CASES.length})`, soFails);
  totalFailures += soFails.length;

  const qFails: string[] = [];
  for (const c of QUOTATION_FIELD_CASES) {
    const got = detectQuotationFieldIntent(c.question);
    if (got !== c.expected) {
      qFails.push(`  "${c.question}"\n    expected ${c.expected}, got ${got}`);
    }
  }
  runSection(`Quotation field intents (${QUOTATION_FIELD_CASES.length})`, qFails);
  totalFailures += qFails.length;

  const routeFails: string[] = [];
  for (const c of ROUTING_CASES) {
    const got = detectQuotationSOIntent(c.question);
    if (got.type !== c.type) {
      routeFails.push(`  "${c.question}"\n    type expected ${c.type}, got ${got.type}`);
    } else if (c.param && got.param !== c.param) {
      routeFails.push(`  "${c.question}"\n    param expected ${c.param}, got ${got.param}`);
    }
  }
  const pt = detectQuotationSOIntent("Show payment terms for all sales orders");
  if (pt.type === "so_unpaid") {
    routeFails.push('  "Show payment terms for all sales orders" wrongly routed to so_unpaid');
  }
  runSection(`Top-level routing (${ROUTING_CASES.length})`, routeFails);
  totalFailures += routeFails.length;

  const followFails: string[] = [];
  for (const c of FOLLOW_UP_CASES) {
    const got = resolveQuotationSOIntent(c.question, FOLLOW_UP_HISTORY, FOLLOW_UP_RECENT);
    if (got.type !== c.type) {
      followFails.push(`  "${c.question}"\n    type expected ${c.type}, got ${got.type}`);
    } else if (c.param && got.param !== c.param) {
      followFails.push(`  "${c.question}"\n    param expected ${c.param}, got ${got.param}`);
    } else if (c.field && detectSOFieldIntent(c.question) !== c.field) {
      followFails.push(
        `  "${c.question}"\n    field expected ${c.field}, got ${detectSOFieldIntent(c.question)}`
      );
    }
  }
  if (!isQuotationSalesOrderQuestion("What is the customer name?", FOLLOW_UP_RECENT)) {
    followFails.push('  isQuotationSalesOrderQuestion rejected valid SO follow-up');
  }
  runSection(`Follow-up routing (${FOLLOW_UP_CASES.length})`, followFails);
  totalFailures += followFails.length;

  const live = process.argv.includes("--live");
  if (live) {
    console.log("\n=== Live DB response smoke test ===");
    try {
      if (!AppDataSource.isInitialized) await AppDataSource.initialize();

      const liveCases = [
        { q: "What is the customer name of sales order 0052?", mustInclude: ["Customer", "SO-0052"] },
        {
          q: "What about quotation linked with sales order 0052?",
          mustInclude: ["SO-0052", "quotation"],
          mustNotInclude: ["Wooden Chair"],
        },
        { q: "What items are in sales order 0052?", mustInclude: ["Items in SO-0052", "Qty"] },
        { q: "What is the status of quotation 78715?", mustInclude: ["QT-78715", "Status"] },
        { q: "Do we have any jobs linked with sales order 0057?", mustInclude: ["SO-0057"] },
        { q: "What are the payment terms for SO-0052?", mustInclude: ["Payment terms", "SO-0052"] },
      ];

      for (const c of liveCases) {
        const intent = detectQuotationSOIntent(c.q);
        const reply = (await tryQuotationSOFastAnswer(c.q, intent, [])) ?? "";
        const missing = c.mustInclude.filter((s) => !reply.toLowerCase().includes(s.toLowerCase()));
        const bad = (c as { mustNotInclude?: string[] }).mustNotInclude?.filter((s) =>
          reply.toLowerCase().includes(s.toLowerCase())
        );
        if (missing.length || bad?.length) {
          totalFailures++;
          console.log(`✗ "${c.q}" [${intent.type}${intent.param ? ` ${intent.param}` : ""}]`);
          if (missing.length) console.log(`    missing: ${missing.join(", ")}`);
          if (bad?.length) console.log(`    should not include: ${bad.join(", ")}`);
          console.log(`    reply: ${reply.slice(0, 250)}`);
        } else {
          console.log(`✓ "${c.q}" [${intent.type}]`);
          console.log(`    → ${reply.split("\n")[0]}`);
        }
      }

      await AppDataSource.destroy();
    } catch (err) {
      console.log(`✗ Live DB test skipped/failed: ${(err as Error).message}`);
    }
  }

  console.log(`\n${"=".repeat(50)}`);
  if (totalFailures === 0) {
    console.log("ALL TESTS PASSED");
    process.exit(0);
  } else {
    console.log(`TOTAL FAILURES: ${totalFailures}`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
