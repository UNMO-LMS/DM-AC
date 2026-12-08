/**
 * Run: npx ts-node scripts/test-po-customer-vendor-intents.ts
 * Optional live: npx ts-node scripts/test-po-customer-vendor-intents.ts --live
 */
import "dotenv/config";
import { detectCustomerMasterFieldIntent } from "../src/services/customerMasterFieldIntelligence";
import {
  detectPcvIntent,
  isPoCustomerVendorQuestion,
  resolvePcvIntent,
  tryPcvFastAnswer,
} from "../src/services/poCustomerVendorIntelligence";
import { detectPOFieldIntent } from "../src/services/purchaseOrderFieldIntelligence";
import { detectVendorFieldIntent } from "../src/services/vendorFieldIntelligence";
import { AppDataSource } from "../src/config/data-source";

type Case = { kind: string; q: string; intent?: string; route?: string; check: (r: string) => boolean };

const ROUTING: Array<{ q: string; type: string }> = [
  { q: "Show purchase order PO#00007", type: "po_by_number" },
  { q: "What is the status of purchase order 7", type: "po_by_number" },
  { q: "Show open purchase orders", type: "po_open" },
  { q: "Received purchase orders", type: "po_received" },
  { q: "How many purchase orders", type: "po_summary" },
  { q: "Purchase orders for vendor Alex", type: "po_by_vendor" },
  { q: "Payment terms for customer test", type: "customer_by_name" },
  { q: "Show vendor Muhammad Tabin Noor", type: "vendor_by_name" },
  { q: "do we have any Vendor abc registered any PO for him?", type: "po_by_vendor" },
  { q: "Any Purchase do we have created for vendor name abc?", type: "po_by_vendor" },
];

const LIVE: Case[] = [
  { kind: "PO", q: "Show purchase order PO#00007", intent: "full_details", check: (r) => r.includes("PO#00007") },
  { kind: "PO", q: "Who is the vendor for PO#00007", intent: "vendor_name", check: (r) => r.includes("abc") },
  { kind: "PO", q: "What items are on PO#00007", intent: "items_list", check: (r) => r.includes("Items") || r.includes("No line") },
  { kind: "PO", q: "Show open purchase orders", check: (r) => r.length > 10 },
  { kind: "PO", q: "Purchase orders for vendor Alex", check: (r) => r.includes("Alex") || r.includes("PO") },
  { kind: "CUST", q: "Payment terms for customer test", intent: "payment_terms", check: (r) => r.includes("Payment") },
  { kind: "VEND", q: "Show vendor Muhammad Tabin Noor", intent: "full_details", check: (r) => r.includes("Muhammad") },
  { kind: "VEND", q: "Payment terms for vendor Test", intent: "payment_terms", check: (r) => r.includes("Payment") },
  { kind: "VEND", q: "Purchase orders for vendor Alex", intent: "linked_purchase_orders", check: (r) => r.includes("PO") || r.includes("Alex") },
  {
    kind: "PO",
    q: "do we have any Vendor abc registered any PO for him?",
    check: (r) => r.toLowerCase().includes("abc") && r.includes("PO"),
  },
  {
    kind: "PO",
    q: "Any Purchase do we have created for vendor name abc?",
    check: (r) => r.toLowerCase().includes("abc") && (r.includes("PO") || r.includes("purchase")),
  },
];

async function main(): Promise<void> {
  let failures = 0;

  console.log("\n=== Routing ===");
  for (const c of ROUTING) {
    const got = detectPcvIntent(c.q);
    if (got.type !== c.type) {
      failures++;
      console.log(`✗ "${c.q}" → ${got.type}, expected ${c.type}`);
    } else {
      console.log(`✓ "${c.q}"`);
    }
  }

  if (!isPoCustomerVendorQuestion("Show purchase order PO#00007")) {
    failures++;
    console.log("✗ isPoCustomerVendorQuestion failed for PO");
  }

  if (isPoCustomerVendorQuestion("What is the customer name for SO-0052")) {
    failures++;
    console.log("✗ PO router wrongly captured SO customer question");
  }

  const live = process.argv.includes("--live");
  if (live) {
    console.log("\n=== Live DB ===");
    await AppDataSource.initialize();
    for (const c of LIVE) {
      const route = detectPcvIntent(c.q);
      const reply = (await tryPcvFastAnswer(c.q, route, []))?.reply ?? "";
      const got =
        c.kind === "PO"
          ? detectPOFieldIntent(c.q)
          : c.kind === "CUST"
            ? detectCustomerMasterFieldIntent(c.q)
            : detectVendorFieldIntent(c.q);
      const intentOk = !c.intent || got === c.intent;
      if (!intentOk || !c.check(reply)) {
        failures++;
        console.log(`✗ ${c.q}`);
        console.log(`  intent=${got} route=${route.type}`);
        console.log(`  ${reply.slice(0, 120)}`);
      } else {
        console.log(`✓ ${c.q} → ${reply.split("\n")[0]}`);
      }
    }
    await AppDataSource.destroy();
  }

  console.log(failures ? `\nFAILURES: ${failures}` : "\nALL PASSED");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
