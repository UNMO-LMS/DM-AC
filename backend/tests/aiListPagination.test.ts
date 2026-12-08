/**
 * Unit tests for AI list pagination + topic/status follow-ups.
 * Run: npx ts-node tests/aiListPagination.test.ts
 */

import {
  advanceListContext,
  AI_LIST_PAGE_SIZE,
  extractCustomerStatusFilter,
  formatListPageHeader,
  isAmbiguousEntityCountFollowUp,
  isListContinuationMessage,
  isPaginatedListReply,
  listContextToTopic,
  parseSessionTopicContext,
  topicToListContext,
  type AiLastListContext,
} from "../src/services/aiListPagination";
import {
  detectPcvIntent,
  resolvePcvIntent,
  isPoCustomerVendorQuestion,
} from "../src/services/poCustomerVendorIntelligence";

function check(name: string, cond: boolean) {
  if (!cond) throw new Error(`FAIL: ${name}`);
  console.log(`✓ ${name}`);
}

function run() {
  // Continuation detection
  for (const msg of ["show more", "Show More!", "next page", "continue", "see more", "next", "show more customers"]) {
    check(`continuation: ${msg}`, isListContinuationMessage(msg));
  }
  for (const msg of [
    "list customers",
    "show more of what",
    "continue with Acme",
    "more",
    "",
  ]) {
    check(`not continuation: ${JSON.stringify(msg)}`, !isListContinuationMessage(msg));
  }

  // List reply detection
  check(
    "list reply ALL CUSTOMERS legacy",
    isPaginatedListReply("ALL CUSTOMERS (50):\n- Acme")
  );
  check(
    "list reply natural customer header",
    isPaginatedListReply("Sure, here are your customers — Showing 1–10 of 50:\n- Acme")
  );
  check(
    "list reply with range legacy",
    isPaginatedListReply("ALL CUSTOMERS (50) — showing 1–25 of 50:\n- Acme")
  );
  check(
    "list reply vendors matching",
    isPaginatedListReply('VENDORS MATCHING "smith" (3):\n- Smith')
  );
  check(
    "not list reply discuss",
    !isPaginatedListReply("Sure — happy to help with customers. What would you like?")
  );

  // Offset advance
  const page1: AiLastListContext = {
    entity: "customer",
    mode: "list",
    offset: 0,
    pageSize: AI_LIST_PAGE_SIZE,
    total: 60,
    updatedAt: new Date().toISOString(),
  };
  const after1 = advanceListContext(page1, AI_LIST_PAGE_SIZE);
  check("after page 1 offset is 10", after1?.offset === 10);
  const after2 = advanceListContext({ ...after1!, offset: after1!.offset }, AI_LIST_PAGE_SIZE);
  check("after page 2 offset is 20", after2?.offset === 20);
  const after3 = advanceListContext({ ...after2!, offset: after2!.offset }, 40);
  check("after page 3 exhausted → null", after3 === null);

  check(
    "customer header",
    formatListPageHeader("customer", "list", 50, 0, 25).startsWith("Sure, here are your customers")
  );
  check(
    "vendor header",
    formatListPageHeader("vendor", "list", 10, 0, 10).startsWith("Sure, here are your vendors")
  );

  // Topic blob round-trip (legacy flat → topic → list)
  const topic = listContextToTopic(page1);
  check("topic entity customer", topic.entity === "customer");
  check("topic has list", topic.list?.offset === 0);
  const back = topicToListContext(topic);
  check("round-trip list offset", back?.offset === 0 && back?.entity === "customer");

  const legacy = parseSessionTopicContext({
    entity: "vendor",
    mode: "list",
    offset: 25,
    pageSize: 25,
    total: 40,
  });
  check("legacy parse entity", legacy?.entity === "vendor");
  check("legacy parse list offset", legacy?.list?.offset === 25);

  // Status extraction
  check("status active", extractCustomerStatusFilter("How many customers are active?") === "Active");
  check(
    "status pending",
    extractCustomerStatusFilter("How many are in pending list?") === "Pending"
  );
  check("status inactive", extractCustomerStatusFilter("inactive customers") === "Inactive");
  check("status ignores current", extractCustomerStatusFilter("how many current customers") === null);

  // Ambiguous follow-ups
  check(
    "ambiguous count follow-up",
    isAmbiguousEntityCountFollowUp("How many are in pending list?")
  );
  check(
    "ambiguous how many are active",
    isAmbiguousEntityCountFollowUp("How many are active?")
  );
  check(
    "not ambiguous when entity present",
    !isAmbiguousEntityCountFollowUp("How many customers are active?")
  );

  // Intent: status-filtered count
  const activeCount = detectPcvIntent("How many customers are active?");
  check(
    "intent customer_count Active",
    activeCount.type === "customer_count" && activeCount.param === "Active"
  );
  const pendingCount = detectPcvIntent("How many customers are pending?");
  check(
    "intent customer_count Pending",
    pendingCount.type === "customer_count" && pendingCount.param === "Pending"
  );
  const totalCount = detectPcvIntent("How many customers do we have?");
  check(
    "intent customer_count all",
    totalCount.type === "customer_count" && totalCount.param === "all"
  );

  // Follow-up with last entity
  const follow = resolvePcvIntent(
    "How many are in pending list?",
    [],
    [{ contextType: "customer" }],
    "customer"
  );
  check(
    "follow-up pending count",
    follow.type === "customer_count" && follow.param === "Pending"
  );
  check(
    "isPcv with last entity follow-up",
    isPoCustomerVendorQuestion("How many are in pending list?", [], "customer")
  );
  check(
    "isPcv without context fails follow-up",
    !isPoCustomerVendorQuestion("How many are in pending list?", [], null)
  );

  const disambigFollow = resolvePcvIntent(
    "the second one",
    [],
    [{ contextType: "customer" }],
    "customer",
    ["CUST-1657", "CUST-2SOFDT"]
  );
  check(
    "disambiguation ordinal follow-up",
    disambigFollow.type === "customer_by_code" && disambigFollow.param === "CUST-2SOFDT"
  );
  check(
    "isPcv disambiguation follow-up",
    isPoCustomerVendorQuestion("the second one", [{ contextType: "customer" }], "customer", [
      "CUST-1657",
      "CUST-2SOFDT",
    ])
  );

  console.log("\nALL PASSED");
}

try {
  run();
} catch (e) {
  console.error(e);
  process.exit(1);
}
