/**
 * @deprecated Use `npm run test:ai-e2e-customer` — loads guides/amrpacore_ai_canonical_test_guide.md
 * and runs full aiService.chat() with reply assertions.
 *
 * This file remains as a lightweight PCV fast-path smoke test (no session/aiService).
 * Run: npx ts-node tests/aiCustomerCanonicalGuide.test.ts
 */

import "reflect-metadata";
import { AppDataSource } from "../src/config/data-source";
import {
  detectPcvIntent,
  resolvePcvIntent,
  buildPcvContextWithMeta,
  continueEntityListPage,
} from "../src/services/poCustomerVendorIntelligence";
import { isListContinuationMessage } from "../src/services/aiListPagination";
import { isConversationalEntityTopic } from "../src/services/aiFuzzyNameMatch";

type Result = "pass" | "fail" | "partial";

interface CategoryReport {
  category: string;
  result: Result;
  notes: string[];
}

const reports: CategoryReport[] = [];

function report(category: string, result: Result, note: string) {
  const existing = reports.find((r) => r.category === category);
  if (existing) {
    if (result === "fail" || (result === "partial" && existing.result === "pass")) {
      existing.result = result;
    }
    existing.notes.push(note);
  } else {
    reports.push({ category, result, notes: [note] });
  }
}

function hasLeadIn(text: string): boolean {
  return /^(sure|here are|there are|found|yes|no|i can|which|please)/i.test(text.trim());
}

function listHasNoBareCodes(text: string): boolean {
  return !/\bCUST[-#][A-Z0-9]/i.test(text);
}

async function runCategory(
  category: string,
  messages: string[],
  opts: {
    expectIntent?: string;
    checkReply?: (text: string) => Result;
    resolve?: boolean;
    ambiguousCandidates?: string[];
  } = {}
) {
  for (const message of messages) {
    const intent = opts.resolve
      ? resolvePcvIntent(message, [], [{ contextType: "customer" }], "customer", opts.ambiguousCandidates ?? [])
      : detectPcvIntent(message);

    if (opts.expectIntent && intent.type !== opts.expectIntent) {
      report(category, "fail", `"${message}" → intent ${intent.type}, expected ${opts.expectIntent}`);
      continue;
    }

    try {
      const { text } = await buildPcvContextWithMeta(intent, message);
      if (!text) {
        report(category, "fail", `"${message}" → empty reply`);
        continue;
      }
      if (opts.checkReply) {
        const q = opts.checkReply(text);
        if (q === "fail") report(category, "fail", `"${message}" → ${text.slice(0, 80)}…`);
        else if (q === "partial") report(category, "partial", `"${message}" → quality issue`);
        else report(category, "pass", `"${message}" ✓`);
      } else {
        report(category, "pass", `"${message}" → ${intent.type}`);
      }
    } catch (e: any) {
      report(category, "fail", `"${message}" → ${e.message}`);
    }
  }
}

async function main() {
  await AppDataSource.initialize().catch(() => {
    console.error("DB not available — intent-only checks will still run where possible.");
  });

  // 1. Customer List
  await runCategory(
    "Customer List",
    [
      "Show me all customers.",
      "List our customers.",
      "Who are our customers?",
      "Can you show me the customer list?",
      "Give me the first page of customers.",
      "Show me 10 customers.",
      "Which customers do we currently have?",
    ],
    {
      expectIntent: "customer_list",
      checkReply: (t) =>
        hasLeadIn(t) && listHasNoBareCodes(t) ? "pass" : t.includes("customers") ? "partial" : "fail",
    }
  );

  // 2. Customer Count
  await runCategory(
    "Customer Count",
    [
      "How many customers do we have?",
      "What is the total number of customers?",
      "How many customers are in the system?",
      "Count our customers.",
      "Do we have more than 100 customers?",
      "How many customer records are there?",
    ],
    {
      expectIntent: "customer_count",
      checkReply: (t) => (/there are \d+ customers/i.test(t) ? "pass" : "partial"),
    }
  );

  // 3. Name Search
  await runCategory(
    "Customer Name Search",
    [
      "Find Amelia Johnson.",
      "Search for Oliver Smith.",
      "Can you find Ansar?",
      "Look up Amelia Jhonson.",
      "Search for Amelia Jonson.",
      "Do we have a customer named John Smith?",
      'Find customers whose name contains "Ali".',
      'Search for customers with "Muhammad" in their name.',
    ],
    {
      checkReply: (t) => (hasLeadIn(t) || t.includes("Found") || t.includes("—") ? "pass" : "partial"),
    }
  );

  // 4. Code Search
  await runCategory(
    "Customer Code Search",
    [
      "Show me CUST-1657.",
      "Find customer CUST-1234.",
      "Search cust-1657.",
      "Can you look up cust 1234?",
      "What customer is associated with CUST-1657?",
      "cust-1657",
    ],
    {
      checkReply: (t) => (t.length > 20 && listHasNoBareCodes(t) ? "pass" : "partial"),
    }
  );

  // 5. Existence
  await runCategory(
    "Existence / Yes-No",
    [
      "Do we have a customer named Amelia Johnson?",
      "Is Oliver Smith one of our customers?",
      "Do we have any customer named Ansar?",
      "Is CUST-1657 a valid customer?",
      "Do we have anyone named Amelia?",
    ],
    {
      checkReply: (t) =>
        /^(yes|no)\s*[—–-]/i.test(t.trim()) ||
        /^no customer/i.test(t.trim()) ||
        /are in the system/i.test(t)
          ? "pass"
          : "fail",
    }
  );

  // 6. Duplicates (initial)
  await runCategory(
    "Duplicate Testing",
    [
      "Find Amelia Johnson.",
      "Show all customers named Amelia Johnson.",
      "Which Amelia Johnson do we have?",
    ],
    {
      checkReply: (t) =>
        /Found \d+ customers/i.test(t) && listHasNoBareCodes(t) ? "pass" : t.includes("|") ? "partial" : "fail",
    }
  );

  // 7. Duplicate follow-ups (session)
  const followUps = [
    { message: "Show me the one with code CUST-1657.", expect: "customer_by_code" },
    { message: "The second one.", expect: "customer_by_code" },
    { message: "Show me that record.", expect: "customer_by_name" },
  ];
  for (const { message, expect: expectedType } of followUps) {
    const intent = resolvePcvIntent(
      message,
      [],
      [{ contextType: "customer" }],
      "customer",
      ["CUST-1657", "CUST-2SOFDT"]
    );
    if (intent.type === expectedType) {
      const { text } = await buildPcvContextWithMeta(intent, message);
      const ok =
        expectedType === "customer_by_code"
          ? text.length > 20 && listHasNoBareCodes(text)
          : /which one did you mean|which customer/i.test(text);
      report("Duplicate Follow-ups", ok ? "pass" : "partial", `"${message}" ✓`);
    } else {
      report("Duplicate Follow-ups", "fail", `"${message}" → ${intent.type}, expected ${expectedType}`);
    }
  }

  // 8. Details
  await runCategory(
    "Customer Details",
    [
      "What's the email for Amelia Johnson?",
      "Show me all details for Amelia Johnson.",
      "Give me the complete customer record for CUST-1657.",
      "What is the phone number for Ansar?",
    ],
    {
      checkReply: (t) => (t.length > 20 ? "pass" : "fail"),
    }
  );

  // 9. Pagination
  const listIntent = detectPcvIntent("Show me all customers.");
  const firstPage = await buildPcvContextWithMeta(listIntent);
  const stored = firstPage.listContext;
  if (stored) {
    for (const msg of ["Show more.", "Next page.", "Give me the next 10.", "Continue."]) {
      if (!isListContinuationMessage(msg)) {
        report("Pagination / Follow-up", "fail", `"${msg}" not detected as continuation`);
        continue;
      }
      const page = await continueEntityListPage(stored, "next");
      report(
        "Pagination / Follow-up",
        hasLeadIn(page.reply) && listHasNoBareCodes(page.reply) ? "pass" : "partial",
        `"${msg}" → page 2`
      );
    }
  } else {
    report("Pagination / Follow-up", "fail", "No list context from first page");
  }

  // 10. CSV
  const csvIntent = detectPcvIntent("Can u share Downloaded CSV button for all customers");
  const csv = await buildPcvContextWithMeta(
    csvIntent.type === "customer_export" ? csvIntent : detectPcvIntent("export customer list")
  );
  report(
    "CSV Export",
    csv.text.includes("customers-export.csv") ? "pass" : "fail",
    csv.text.slice(0, 120)
  );

  // 11. Conversational
  const conversational = [
    "I want to know about our customers.",
    "I need some information about customers.",
    "Can you help me find a customer?",
    "I'm looking for a customer named Amelia.",
    "I want to discuss customers.",
  ];
  for (const message of conversational) {
    const intent = detectPcvIntent(message);
    const discuss = intent.type === "customer_discuss" || isConversationalEntityTopic(message);
    if (message === "I want to discuss customers." && intent.type === "customer_list") {
      report("Natural / Conversational", "fail", `"${message}" dumped list intent`);
    } else if (discuss || intent.type === "customer_by_name") {
      const { text } = await buildPcvContextWithMeta(intent, message);
      const ok =
        message === "I want to discuss customers."
          ? !/here are your customers/i.test(text)
          : true;
      report("Natural / Conversational", ok ? "pass" : "fail", `"${message}" → ${intent.type}`);
    } else {
      report("Natural / Conversational", "partial", `"${message}" → ${intent.type}`);
    }
  }

  // 11. Relationship scope guard (SO/PO history — out of scope for customer module)
  const relationshipCases = [
    "What sales orders does Amelia Johnson have?",
    "Show orders for customer Amelia Johnson",
    "What is Amelia Johnson total purchases?",
    "Does Oliver Smith have open orders?",
    "Top customers by spend",
    "SO",
  ];
  for (const message of relationshipCases) {
    const intent = detectPcvIntent(message);
    if (intent.type !== "customer_relationship_decline") {
      report("Relationship scope guard", "fail", `"${message}" → ${intent.type}`);
      continue;
    }
    const { text } = await buildPcvContextWithMeta(intent, message);
    if (!/aren't available in chat yet/i.test(text)) {
      report("Relationship scope guard", "fail", `"${message}" → unexpected reply`);
    } else {
      report("Relationship scope guard", "pass", `"${message}" ✓`);
    }
  }

  if (AppDataSource.isInitialized) await AppDataSource.destroy();

  console.log("\n=== CANONICAL CUSTOMER GUIDE — RESULTS ===\n");
  for (const r of reports) {
    const icon = r.result === "pass" ? "✅" : r.result === "partial" ? "⚠️" : "❌";
    console.log(`${icon} ${r.category}: **${r.result.toUpperCase()}**`);
    for (const n of r.notes.slice(0, 3)) console.log(`   · ${n}`);
    if (r.notes.length > 3) console.log(`   · … +${r.notes.length - 3} more`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
