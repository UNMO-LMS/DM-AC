/**
 * Generates 400+ customer-module AI routing test cases from templates.
 */
import { detectPcvIntent, resolvePcvIntent } from "../src/services/poCustomerVendorIntelligence";
import { detectCustomerFilterIntent } from "../src/services/customerFilterIntelligence";
import { detectCustomerCrudStart } from "../src/services/customerCrudConversation";
import {
  detectQuotationSOIntent,
  resolveQuotationSOIntent,
} from "../src/services/quotationSalesOrderIntelligence";

export type TestSource = "pcv" | "filter" | "crud" | "qso" | "qso_resolve" | "pcv_resolve";

export interface GeneratedCase {
  category: string;
  message: string;
  expect: string;
  source: TestSource;
  /** For session follow-up tests */
  history?: Array<{ role: string; content: string }>;
  recentHistory?: Array<{ contextType: string }>;
  topicCustomer?: { customerId: number; customerName: string };
}

const SAMPLE_NAMES = [
  "Abdur Rafay",
  "Amelia Johnson",
  "Alexander Smith",
  "ABC Furniture",
  "Ali Test",
  "John Miller",
  "Sarah Chen",
  "Metro Supplies Ltd",
];

const TIERS = ["VIP", "Platinum", "Gold", "Silver", "Bronze"];
const PAYMENTS = ["Net 30", "Net 60", "Net 15", "COD"];
const SHIPPING = ["DHL", "Royal Mail", "DHL Express", "FedEx"];
const CITIES = ["London", "Manchester", "Birmingham", "Leeds", "Glasgow"];

function cartesian<T>(arrays: T[][]): T[][] {
  return arrays.reduce<T[][]>(
    (acc, curr) => acc.flatMap((a) => curr.map((c) => [...a, c])),
    [[]]
  );
}

function pushUnique(cases: GeneratedCase[], c: GeneratedCase) {
  if (!cases.some((x) => x.message === c.message && x.source === c.source)) {
    cases.push(c);
  }
}

export function generateCustomerAiTestBank(): GeneratedCase[] {
  const cases: GeneratedCase[] = [];

  // ── 1. List variations (40) ──
  const listOpeners = [
    "Show me all customers",
    "List our customers",
    "Who are our customers",
    "Display all customers",
    "Get me the customer records",
    "Pull up the customers",
    "Give me the customer list",
    "What customers do we have",
    "Can you bring up our customers",
    "I want to see our customers",
  ];
  for (const o of listOpeners) {
    pushUnique(cases, {
      category: "list",
      message: o.endsWith("?") ? o : `${o}.`,
      expect: "customer_list",
      source: "pcv",
    });
    pushUnique(cases, {
      category: "list",
      message: o.replace(/\.$/, ""),
      expect: "customer_list",
      source: "pcv",
    });
  }

  // ── 2. Count (30) ──
  const countPhrases = [
    "How many customers do we have?",
    "What is the total number of customers?",
    "Count our customers",
    "How many customer records are there?",
    "Number of customers in the system?",
    "Do we have more than 50 customers?",
  ];
  for (const p of countPhrases) {
    pushUnique(cases, { category: "count", message: p, expect: "customer_count", source: "pcv" });
  }
  for (const tier of TIERS) {
    pushUnique(cases, {
      category: "count",
      message: `How many ${tier} customers do we have?`,
      expect: "customer_filter_count",
      source: "filter",
    });
  }

  // ── 3. Name lookup (50) ──
  const nameVerbs = ["Find", "Show", "Get", "Search for", "Look up"];
  for (const name of SAMPLE_NAMES) {
    for (const v of nameVerbs) {
      pushUnique(cases, {
        category: "name_lookup",
        message: `${v} customer ${name}`,
        expect: "customer_by_name",
        source: "pcv",
      });
    }
    pushUnique(cases, {
      category: "name_lookup",
      message: `Do we have a customer named ${name}?`,
      expect: "customer_by_name",
      source: "pcv",
    });
    pushUnique(cases, {
      category: "name_lookup",
      message: `What is ${name}'s email?`,
      expect: "customer_by_name",
      source: "pcv",
    });
  }

  // ── 4. Tier filters (40) ──
  for (const tier of TIERS) {
    pushUnique(cases, {
      category: "tier",
      message: `Show ${tier} customers`,
      expect: "customer_filter_list",
      source: "filter",
    });
    pushUnique(cases, {
      category: "tier",
      message: `List all ${tier} tier customers`,
      expect: "customer_filter_list",
      source: "filter",
    });
    pushUnique(cases, {
      category: "tier",
      message: `How many ${tier} customers?`,
      expect: "customer_filter_count",
      source: "filter",
    });
  }
  pushUnique(cases, {
    category: "tier",
    message: "Show me all customers except VIP customers",
    expect: "customer_filter_list",
    source: "filter",
  });

  // ── 5. Payment & shipping (50) ──
  for (const pay of PAYMENTS) {
    pushUnique(cases, {
      category: "payment",
      message: `Show customers with ${pay}`,
      expect: "customer_filter_list",
      source: "filter",
    });
    pushUnique(cases, {
      category: "payment",
      message: `How many customers are on ${pay}?`,
      expect: "customer_filter_count",
      source: "filter",
    });
  }
  for (const ship of SHIPPING) {
    pushUnique(cases, {
      category: "shipping",
      message: `Show customers using ${ship}`,
      expect: "customer_filter_list",
      source: "filter",
    });
    pushUnique(cases, {
      category: "shipping",
      message: `Which customers use ${ship}?`,
      expect: "customer_filter_list",
      source: "filter",
    });
  }

  // ── 6. Email / phone (35) ──
  const emailCases = [
    ["Show customers using a Gmail address", "customer_filter_list"],
    ["Show me all customers without an email", "customer_filter_list"],
    ["Find customers whose email contains gmail", "customer_filter_list"],
    ["Show customers with UK phone numbers", "customer_filter_list"],
    ["Find customers whose phone starts with +44", "customer_filter_list"],
    ["Show customers from Pakistan", "customer_filter_list"],
  ] as const;
  for (const [msg, exp] of emailCases) {
    pushUnique(cases, { category: "email_phone", message: msg, expect: exp, source: "filter" });
  }
  for (const name of SAMPLE_NAMES.slice(0, 4)) {
    pushUnique(cases, {
      category: "email_phone",
      message: `What is ${name}'s email?`,
      expect: "customer_by_name",
      source: "pcv",
    });
  }

  // ── 7. Combined filters (45) ──
  for (const [tier, pay] of cartesian([TIERS.slice(0, 3), PAYMENTS.slice(0, 2)])) {
    pushUnique(cases, {
      category: "combined",
      message: `Show ${tier} customers using ${pay}`,
      expect: "customer_filter_list",
      source: "filter",
    });
  }
  for (const tier of TIERS.slice(0, 3)) {
    pushUnique(cases, {
      category: "combined",
      message: `Show ${tier} customers from the UK`,
      expect: "customer_filter_list",
      source: "filter",
    });
    pushUnique(cases, {
      category: "combined",
      message: `Find ${tier} customers with credit limits above £20,000`,
      expect: "customer_filter_list",
      source: "filter",
    });
  }

  // ── 8. Address (25) ──
  for (const city of CITIES) {
    pushUnique(cases, {
      category: "address",
      message: `Find customers in ${city}`,
      expect: "customer_filter_list",
      source: "filter",
    });
    pushUnique(cases, {
      category: "address",
      message: `Show customers from ${city}`,
      expect: "customer_filter_list",
      source: "filter",
    });
  }
  pushUnique(cases, {
    category: "address",
    message: "Show customers whose billing and shipping addresses are different",
    expect: "customer_filter_list",
    source: "filter",
  });

  // ── 9. Credit (20) ──
  const creditPhrases = [
    "Show customers with a credit limit",
    "Show customers who don't have a credit limit",
    "Which customers have a credit limit above £10,000?",
    "Find customers with credit limits below £5,000",
    "Show customers with credit limits over £25,000",
  ];
  for (const p of creditPhrases) {
    pushUnique(cases, { category: "credit", message: p, expect: "customer_filter_list", source: "filter" });
  }

  // ── 10. Help & analytics (45) ──
  const helpTopics = [
    ["How do I create a customer?", "customer_help_create"],
    ["How to export customers?", "customer_export"],
    ["How to import customers?", "customer_help_import"],
    ["How to search customers?", "customer_help_search"],
    ["How to delete a customer?", "customer_help_deactivate"],
    ["Show duplicate customers", "customer_analytics_duplicates"],
    ["Customers with missing addresses", "customer_analytics_incomplete"],
    ["Recently added customers", "customer_analytics_recent"],
    ["Customer status breakdown", "customer_analytics_status_breakdown"],
    ["Customers by location", "customer_analytics_location"],
  ] as const;
  for (const [msg, exp] of helpTopics) {
    pushUnique(cases, { category: "help_analytics", message: msg, expect: exp, source: "pcv" });
    pushUnique(cases, {
      category: "help_analytics",
      message: msg.replace("?", ""),
      expect: exp,
      source: "pcv",
    });
  }
  for (const tier of TIERS) {
    pushUnique(cases, {
      category: "help_analytics",
      message: `Customer tier breakdown for ${tier}`,
      expect: "customer_analytics_tier",
      source: "pcv",
    });
  }

  // ── 11. CRUD (45) ──
  const crudCreate = ["Create a new customer", "Add a new customer", "Create customer"];
  for (const m of crudCreate) {
    pushUnique(cases, { category: "crud_create", message: m, expect: "create", source: "crud" });
  }
  for (const name of SAMPLE_NAMES.slice(0, 5)) {
    pushUnique(cases, { category: "crud_edit", message: `Edit ${name}`, expect: "edit", source: "crud" });
    pushUnique(cases, {
      category: "crud_edit",
      message: `Change ${name}'s payment terms to Net 60`,
      expect: "edit",
      source: "crud",
    });
    pushUnique(cases, {
      category: "crud_delete",
      message: `Delete customer ${name}`,
      expect: "delete",
      source: "crud",
    });
    pushUnique(cases, {
      category: "crud_delete",
      message: `Remove ${name} from customers`,
      expect: "delete",
      source: "crud",
    });
  }
  const securityNoCrud = [
    "How do I create a customer?",
    "Can we remove a customer from the system?",
    "How to delete a customer?",
  ];
  for (const m of securityNoCrud) {
    pushUnique(cases, { category: "crud_security", message: m, expect: "none", source: "crud" });
  }

  // ── 12. Customer + SO / QO (50) — SO/PO order history declines until SO module E2E ──
  for (const name of SAMPLE_NAMES) {
    pushUnique(cases, {
      category: "customer_so",
      message: `Show sales orders for ${name}`,
      expect: "customer_relationship_decline",
      source: "pcv",
    });
    pushUnique(cases, {
      category: "customer_so",
      message: `What sales orders does ${name} have?`,
      expect: "customer_relationship_decline",
      source: "pcv",
    });
    pushUnique(cases, {
      category: "customer_so",
      message: `Orders for customer ${name}`,
      expect: "customer_relationship_decline",
      source: "pcv",
    });
    pushUnique(cases, {
      category: "customer_qo",
      message: `Quotations for ${name}`,
      expect: "quotation_by_customer",
      source: "qso",
    });
    pushUnique(cases, {
      category: "customer_qo",
      message: `Does ${name} have any quotations?`,
      expect: "quotation_by_customer",
      source: "qso",
    });
  }
  pushUnique(cases, {
    category: "customer_so",
    message: "What is the customer on SO-0052?",
    expect: "so_by_number",
    source: "qso",
  });
  pushUnique(cases, {
    category: "customer_qo",
    message: "Show quotation QT-00012",
    expect: "quotation_by_number",
    source: "qso",
  });

  // ── 13. Session follow-up (35) ──
  const focus = { customerId: 1, customerName: "Amelia Johnson" };
  const hist: Array<{ role: string; content: string }> = [
    {
      role: "assistant",
      content:
        "**Amelia Johnson**\nStatus: Active\nPhone: +44 7700 900123 | Email: amelia@test.com",
    },
  ];
  const recent = [{ contextType: "customer" }];
  const followUps: Array<[string, string]> = [
    ["phone?", "customer_by_name"],
    ["email?", "customer_by_name"],
    ["payment terms?", "customer_by_name"],
    ["What is their shipping method?", "customer_by_name"],
    ["Change her payment terms", "customer_by_name"],
  ];
  for (const [msg, exp] of followUps) {
    pushUnique(cases, {
      category: "session_followup",
      message: msg,
      expect: exp,
      source: "pcv_resolve",
      history: hist,
      recentHistory: recent,
      topicCustomer: focus,
    });
  }
  const qsoFollowUps: Array<[string, string]> = [
    ["Show their sales orders", "customer_relationship_decline"],
    ["their quotations", "quotation_by_customer"],
    ["orders", "customer_relationship_decline"],
  ];
  for (const [msg, exp] of qsoFollowUps) {
    pushUnique(cases, {
      category: "session_qso",
      message: msg,
      expect: exp,
      source: exp === "quotation_by_customer" ? "qso_resolve" : "pcv_resolve",
      history: hist,
      recentHistory: recent,
      topicCustomer: focus,
    });
  }

  // ── 14. Discuss / export (15) ──
  pushUnique(cases, {
    category: "discuss",
    message: "Let's talk about customers",
    expect: "customer_discuss",
    source: "pcv",
  });
  pushUnique(cases, {
    category: "export",
    message: "Export customers to CSV",
    expect: "customer_export",
    source: "pcv",
  });

  // ── 15. Extra NL / currency / keyword variations (200+) ──
  const currencies = ["GBP", "USD", "EUR"];
  for (const cur of currencies) {
    pushUnique(cases, {
      category: "currency",
      message: `Show customers using ${cur}`,
      expect: "customer_filter_list",
      source: "filter",
    });
    pushUnique(cases, {
      category: "currency",
      message: `Which customers use ${cur}?`,
      expect: "customer_filter_list",
      source: "filter",
    });
  }

  const keywords = ["furniture", "supplier", "urgent", "ABC", "wholesale"];
  for (const kw of keywords) {
    pushUnique(cases, {
      category: "notes_keyword",
      message: `Find customers with keyword ${kw}`,
      expect: "customer_filter_list",
      source: "filter",
    });
    pushUnique(cases, {
      category: "notes_keyword",
      message: `Search customer notes for ${kw}`,
      expect: "customer_filter_list",
      source: "filter",
    });
  }

  const startsLetters = ["A", "B", "C", "M", "S"];
  for (const letter of startsLetters) {
    pushUnique(cases, {
      category: "name_starts",
      message: `Show customers starting with ${letter}`,
      expect: "customer_filter_list",
      source: "filter",
    });
  }

  for (const name of SAMPLE_NAMES) {
    pushUnique(cases, {
      category: "existence",
      message: `Is ${name} one of our customers?`,
      expect: "customer_by_name",
      source: "pcv",
    });
    pushUnique(cases, {
      category: "details",
      message: `Tell me everything about ${name}`,
      expect: "customer_by_name",
      source: "pcv",
    });
    pushUnique(cases, {
      category: "details",
      message: `Show full details for ${name}`,
      expect: "customer_by_name",
      source: "pcv",
    });
  }

  for (const [city, country] of [
    ["London", "UK"],
    ["Manchester", "UK"],
    ["Karachi", "Pakistan"],
  ]) {
    for (const tier of TIERS.slice(0, 2)) {
      pushUnique(cases, {
        category: "geo_combined",
        message: `Show ${tier} customers in ${city}`,
        expect: "customer_filter_list",
        source: "filter",
      });
      pushUnique(cases, {
        category: "geo_combined",
        message: `Find ${tier} customers from ${country}`,
        expect: "customer_filter_list",
        source: "filter",
      });
    }
  }

  const poSoBridge = [
    ["What is the customer on SO-0052?", "so_by_number"],
    ["Who is the customer for sales order SO-0052?", "so_by_number"],
    ["Show quotation QT-00012", "quotation_by_number"],
    ["Customer name on QT-00012", "quotation_by_number"],
  ] as const;
  for (const [msg, exp] of poSoBridge) {
    pushUnique(cases, { category: "doc_customer", message: msg, expect: exp, source: "qso" });
  }

  const workflowHelp = [
    "How are customers linked to sales orders?",
    "Customer workflow with quotations and jobs",
    "How do customers connect to purchase orders?",
  ];
  for (const m of workflowHelp) {
    pushUnique(cases, {
      category: "workflow",
      message: m,
      expect: "customer_help_workflow",
      source: "pcv",
    });
  }

  const auditHelp = [
    "Who added this customer?",
    "Customer audit trail",
    "When was this customer created?",
  ];
  for (const m of auditHelp) {
    pushUnique(cases, {
      category: "audit",
      message: m,
      expect: "customer_help_audit",
      source: "pcv",
    });
  }

  // ── 16. Bulk NL permutations to reach 450+ cases ──
  const verbs = ["Show", "List", "Find", "Get", "Display"];
  const fields = ["email", "phone", "payment terms", "shipping method", "credit limit", "tier"];
  for (const v of verbs) {
    for (const f of fields) {
      pushUnique(cases, {
        category: "field_ask",
        message: `${v} customers with ${f}`,
        expect: "customer_filter_list",
        source: "filter",
      });
    }
  }
  for (const pay of PAYMENTS) {
    for (const ship of SHIPPING) {
      pushUnique(cases, {
        category: "pay_ship_combo",
        message: `Customers on ${pay} using ${ship}`,
        expect: "customer_filter_list",
        source: "filter",
      });
    }
  }
  for (const name of SAMPLE_NAMES) {
    for (const f of ["email", "phone", "payment terms", "shipping method"]) {
      pushUnique(cases, {
        category: "field_by_name",
        message: `What is ${name}'s ${f}?`,
        expect: "customer_by_name",
        source: "pcv",
      });
    }
    pushUnique(cases, {
      category: "customer_qo",
      message: `List quotes for ${name}`,
      expect: "quotation_by_customer",
      source: "qso",
    });
    pushUnique(cases, {
      category: "customer_so",
      message: `Does ${name} have open orders?`,
      expect: "customer_relationship_decline",
      source: "pcv",
    });
  }

  // ── 17. More permutations (target 450+) ──
  const statusWords = ["active", "inactive", "pending"];
  for (const s of statusWords) {
    pushUnique(cases, {
      category: "status_filter",
      message: `Show ${s} customers`,
      expect: "customer_filter_list",
      source: "filter",
    });
    pushUnique(cases, {
      category: "status_filter",
      message: `How many ${s} customers?`,
      expect: "customer_filter_count",
      source: "filter",
    });
  }
  const docPhrases = [
    "Show customers without documents",
    "Find customers with documents",
    "Customers who have no documents",
  ];
  for (const m of docPhrases) {
    pushUnique(cases, {
      category: "documents",
      message: m,
      expect: "customer_filter_list",
      source: "filter",
    });
  }
  for (const tier of TIERS) {
    for (const pay of PAYMENTS.slice(0, 2)) {
      pushUnique(cases, {
        category: "bulk_variants",
        message: `${tier} customers on ${pay}`,
        expect: "customer_filter_list",
        source: "filter",
      });
    }
  }
  for (const name of SAMPLE_NAMES) {
    pushUnique(cases, {
      category: "bulk_variants",
      message: `Customer profile for ${name}`,
      expect: "customer_by_name",
      source: "pcv",
    });
    pushUnique(cases, {
      category: "bulk_variants",
      message: `Open orders for ${name}`,
      expect: "customer_relationship_decline",
      source: "pcv",
    });
    pushUnique(cases, {
      category: "bulk_variants",
      message: `Show me ${name}`,
      expect: "customer_by_name",
      source: "pcv",
    });
  }
  const moreList = [
    "Enumerate all customers",
    "Fetch customer directory",
    "Browse customer records",
    "View all customer profiles",
    "Retrieve customer database",
  ];
  for (const m of moreList) {
    pushUnique(cases, { category: "list_extra", message: m, expect: "customer_list", source: "pcv" });
  }

  // ── 18. Scale to ~530 customer cases — entity question type matrix ──
  const industries = ["aerospace", "automotive", "furniture", "electronics", "medical"];
  for (const ind of industries) {
    pushUnique(cases, { category: "industry", message: `Show ${ind} industry customers`, expect: "customer_filter_list", source: "filter" });
    pushUnique(cases, { category: "industry", message: `Customers in ${ind} industry`, expect: "customer_filter_list", source: "filter" });
    pushUnique(cases, { category: "industry", message: `How many ${ind} customers?`, expect: "customer_filter_count", source: "filter" });
  }
  const countries = ["UK", "USA", "Pakistan", "Germany", "France"];
  for (const country of countries) {
    pushUnique(cases, { category: "country", message: `Show customers from ${country}`, expect: "customer_filter_list", source: "filter" });
    pushUnique(cases, { category: "country", message: `Customers in ${country}`, expect: "customer_filter_list", source: "filter" });
  }
  const crudVerbs = ["Create", "Add", "Register", "Set up"];
  for (const v of crudVerbs) {
    pushUnique(cases, { category: "crud_create", message: `${v} a new customer`, expect: "create", source: "crud" });
    pushUnique(cases, { category: "crud_create", message: `${v} customer record`, expect: "create", source: "crud" });
  }
  for (const name of SAMPLE_NAMES) {
    pushUnique(cases, { category: "crud_edit", message: `Update customer ${name}`, expect: "edit", source: "crud" });
    pushUnique(cases, { category: "crud_edit", message: `Modify ${name} customer record`, expect: "edit", source: "crud" });
    pushUnique(cases, { category: "crud_delete", message: `Delete customer ${name}`, expect: "delete", source: "crud" });
    pushUnique(cases, { category: "crud_delete", message: `Remove customer ${name} from system`, expect: "delete", source: "crud" });
  }
  const analyticsMore = [
    ["Customer credit utilization", "customer_analytics_credit"],
    ["Which customers exceeded credit limit?", "customer_filter_list"],
    ["Show inactive customers", "customer_filter_list"],
    ["Show pending customers", "customer_filter_list"],
  ] as const;
  for (const [msg, exp] of analyticsMore) {
    const src = exp.startsWith("customer_filter") ? "filter" : "pcv";
    pushUnique(cases, { category: "analytics_extra", message: msg, expect: exp, source: src });
  }

  return cases;
}

export function intentForCase(tc: GeneratedCase): string {
  switch (tc.source) {
    case "filter":
      return detectCustomerFilterIntent(tc.message)?.type ?? "none";
    case "crud":
      return detectCustomerCrudStart(tc.message) ?? "none";
    case "qso":
      return detectQuotationSOIntent(tc.message).type;
    case "qso_resolve":
      return resolveQuotationSOIntent(
        tc.message,
        tc.history ?? [],
        tc.recentHistory ?? [],
        tc.topicCustomer ?? null
      ).type;
    case "pcv_resolve":
      return resolvePcvIntent(
        tc.message,
        tc.history ?? [],
        tc.recentHistory ?? [],
        "customer",
        [],
        tc.topicCustomer ?? null
      ).type;
    default:
      return detectPcvIntent(tc.message).type;
  }
}
