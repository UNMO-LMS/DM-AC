/**
 * Template-driven AI routing tests for Vendor, PO, Quotation, SO, Item, Job, Machine.
 * Organized by entity type × question type (list, count, lookup, filter, field, help, session).
 */
import { detectPcvIntent, resolvePcvIntent } from "../src/services/poCustomerVendorIntelligence";
import {
  detectQuotationSOIntent,
  resolveQuotationSOIntent,
} from "../src/services/quotationSalesOrderIntelligence";
import { detectItemCatalogIntent } from "../src/services/itemCatalogIntelligence";
import { routeQuestion } from "../src/services/aiQuestionRouter";

export type ErpTestSource = "pcv" | "qso" | "qso_resolve" | "pcv_resolve" | "item" | "route";

export interface ErpModuleCase {
  module: string;
  entityType: string;
  questionType: string;
  category: string;
  message: string;
  expect: string;
  source: ErpTestSource;
  history?: Array<{ role: string; content: string }>;
  recentHistory?: Array<{ contextType: string }>;
}

function push(cases: ErpModuleCase[], tc: ErpModuleCase) {
  if (!cases.some((x) => x.message === tc.message && x.source === tc.source)) {
    cases.push(tc);
  }
}

function erp(
  module: string,
  entityType: string,
  questionType: string,
  category: string,
  message: string,
  expect: string,
  source: ErpTestSource,
  extra?: Partial<ErpModuleCase>
): ErpModuleCase {
  return { module, entityType, questionType, category, message, expect, source, ...extra };
}

const VENDOR_NAMES = [
  "Acme Corp", "Smith Supplies", "Metro Parts Ltd", "Global Machining",
  "Fastener Co", "Precision Tools",
];
const CUSTOMER_NAMES = [
  "Amelia Johnson", "ABC Furniture", "Ali Test", "John Miller", "Sarah Chen",
];
const PO_NUMBERS = ["PO#00001", "PO#00007", "PO#00012", "PO-00045"];
const QT_NUMBERS = ["QT-00012", "QT-00034", "QT-00101"];
const SO_NUMBERS = ["SO-0052", "SO-0103", "SO-0200"];
const JOB_STATUSES = ["urgent", "overdue", "pending", "on hold", "late", "due today"];
const LIST_VERBS = ["Show", "List", "Get", "Find"];
const VENDOR_FIELDS = ["email", "phone", "lead time", "payment terms", "address", "speciality"];
const PO_STATES: Array<[string, string]> = [
  ["open", "po_open"], ["pending", "po_open"], ["received", "po_received"],
  ["draft", "po_open"], ["outstanding", "po_open"],
];
const QT_STATES: Array<[string, string]> = [
  ["recent", "quotation_recent"], ["pending", "quotation_pending"],
  ["expired", "quotation_expired"], ["high priority", "quotation_high_priority"],
  ["latest", "quotation_recent"], ["sent", "quotation_pending"],
];
const SO_STATES: Array<[string, string]> = [
  ["open", "so_open"], ["unpaid", "so_unpaid"], ["overdue", "so_overdue"],
  ["active", "so_open"], ["pending", "so_open"],
];
const VENDOR_SPECIALTIES = ["machining", "electronics", "packaging", "fasteners", "metals"];
const CITIES = ["London", "Manchester", "Birmingham", "Leeds"];

function cartesian<T>(arrays: T[][]): T[][] {
  return arrays.reduce<T[][]>((acc, curr) => acc.flatMap((a) => curr.map((c) => [...a, c])), [[]]);
}

export function generateErpModuleTestBank(): ErpModuleCase[] {
  const cases: ErpModuleCase[] = [];

  // ══════════════════════════════════════════════════════════════════════════
  // VENDOR — list, count, lookup, field, filter, help, analytics, session
  // ══════════════════════════════════════════════════════════════════════════
  for (const v of LIST_VERBS) {
    for (const phrase of ["vendors", "all suppliers", "our vendors", "the vendor list", "supplier list"]) {
      push(cases, erp("vendor", "vendor", "list", "vendor_list", `${v} ${phrase}`, "vendor_list", "pcv"));
    }
  }
  const vendorCountPhrases = [
    "How many vendors do we have?",
    "Count our suppliers",
    "Number of vendors in the system?",
    "What is our vendor count?",
    "How many supplier records are there?",
    "Total number of vendors?",
    "Vendor count please",
    "Do we have more than 20 vendors?",
  ];
  for (const m of vendorCountPhrases) {
    push(cases, erp("vendor", "vendor", "count", "vendor_count", m, "vendor_count", "pcv"));
  }

  const vendorVerbs = ["Find", "Show", "Get", "Search for"];
  for (const name of VENDOR_NAMES) {
    for (const v of vendorVerbs) {
      push(cases, erp("vendor", "vendor", "lookup", "vendor_lookup", `${v} vendor ${name}`, "vendor_by_name", "pcv"));
    }
    push(cases, erp("vendor", "vendor", "lookup", "vendor_lookup", `Do we have a supplier named ${name}?`, "vendor_by_name", "pcv"));
    push(cases, erp("vendor", "vendor", "lookup", "vendor_lookup", `Is ${name} a vendor?`, "vendor_by_name", "pcv"));
    for (const field of VENDOR_FIELDS) {
      push(cases, erp("vendor", "vendor", "field", "vendor_field", `What is vendor ${name}'s ${field}?`, "vendor_by_name", "pcv"));
    }
    push(cases, erp("vendor", "vendor", "details", "vendor_details", `Tell me about vendor ${name}`, "vendor_by_name", "pcv"));
  }

  const vendorHelp: Array<[string, string]> = [
    ["How do I create a vendor?", "vendor_help_create"],
    ["How to add a new supplier?", "vendor_help_create"],
    ["How to edit a vendor?", "vendor_help_edit"],
    ["How to delete a vendor?", "vendor_help_deactivate"],
    ["What fields does a vendor have?", "vendor_help_fields"],
    ["Vendor workflow with purchase orders", "vendor_help_workflow"],
    ["Sync vendors with Xero", "vendor_help_sync"],
    ["How are vendors linked to purchase orders?", "vendor_help_workflow"],
    ["Vendor schema and attributes", "vendor_help_fields"],
    ["Can I deactivate a supplier?", "vendor_help_deactivate"],
  ];
  for (const [m, exp] of vendorHelp) {
    push(cases, erp("vendor", "vendor", "help", "vendor_help", m, exp, "pcv"));
  }
  push(cases, erp("vendor", "vendor", "export", "vendor_export", "Export vendors to CSV", "vendor_export", "pcv"));
  push(cases, erp("vendor", "vendor", "export", "vendor_export", "Download supplier list", "vendor_export", "pcv"));

  for (const spec of VENDOR_SPECIALTIES) {
    push(cases, erp("vendor", "vendor", "filter", "vendor_filter", `Show ${spec} vendors`, "vendor_search", "pcv"));
    push(cases, erp("vendor", "vendor", "filter", "vendor_filter", `List suppliers in ${spec}`, "vendor_search", "pcv"));
  }
  for (const city of CITIES) {
    push(cases, erp("vendor", "vendor", "filter", "vendor_filter", `Vendors in ${city}`, "vendor_search", "pcv"));
    push(cases, erp("vendor", "vendor", "filter", "vendor_filter", `Suppliers located in ${city}`, "vendor_search", "pcv"));
  }

  const vendorHist = [{ role: "assistant", content: "VENDOR: VEND-0001 — Acme Corp\nLead time: 14 days" }];
  const vendorFollowUps: Array<[string, string]> = [
    ["What is their lead time?", "vendor_by_name"],
    ["Show their purchase orders", "po_by_vendor"],
    ["email?", "vendor_by_name"],
    ["payment terms?", "vendor_by_name"],
  ];
  for (const [msg, exp] of vendorFollowUps) {
    push(cases, erp("vendor", "vendor", "session", "vendor_session", msg, exp, "pcv_resolve", {
      history: vendorHist,
      recentHistory: [{ contextType: "vendor" }],
    }));
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PURCHASE ORDER — by_number, list, by_vendor, summary, field
  // ══════════════════════════════════════════════════════════════════════════
  for (const po of PO_NUMBERS) {
    for (const v of ["Show", "Get", "What is the status of"]) {
      push(cases, erp("po", "purchase_order", "lookup", "po_number", `${v} ${po}`, "po_by_number", "pcv"));
      push(cases, erp("po", "purchase_order", "lookup", "po_number", `${v} purchase order ${po}`, "po_by_number", "pcv"));
    }
    push(cases, erp("po", "purchase_order", "field", "po_field", `Who is the vendor on ${po}?`, "po_by_number", "pcv"));
  }
  for (const [state, exp] of PO_STATES) {
    for (const v of LIST_VERBS.slice(0, 3)) {
      push(cases, erp("po", "purchase_order", "list", "po_list", `${v} ${state} purchase orders`, exp, "pcv"));
      push(cases, erp("po", "purchase_order", "list", "po_list", `${v} ${state} POs`, exp, "pcv"));
    }
  }
  for (const name of VENDOR_NAMES) {
    for (const v of ["Show", "List", "Find"]) {
      push(cases, erp("po", "purchase_order", "by_vendor", "po_vendor", `${v} purchase orders for ${name}`, "po_by_vendor", "pcv"));
    }
    push(cases, erp("po", "purchase_order", "by_vendor", "po_vendor", `POs from vendor ${name}`, "po_by_vendor", "pcv"));
  }
  const poSummary = ["Purchase order summary", "How many purchase orders do we have?", "PO count", "PO stats", "Purchase order stats"];
  for (const m of poSummary) {
    const exp = /how many|count|stats/i.test(m) ? "po_summary" : "po_summary";
    push(cases, erp("po", "purchase_order", "summary", "po_summary", m, exp, "pcv"));
  }

  const poHist = [{ role: "assistant", content: "PURCHASE ORDER: PO#00007\nVendor: Acme Corp\nStatus: Open" }];
  const poFollowUps: Array<[string, string]> = [
    ["Who is the vendor?", "po_by_number"],
    ["What is the status?", "po_by_number"],
    ["Show line items", "po_by_number"],
  ];
  for (const [msg, exp] of poFollowUps) {
    push(cases, erp("po", "purchase_order", "session", "po_session", msg, exp, "pcv_resolve", {
      history: poHist,
      recentHistory: [{ contextType: "purchase_order" }],
    }));
  }

  // ══════════════════════════════════════════════════════════════════════════
  // QUOTATION — list, by_number, by_customer, summary
  // ══════════════════════════════════════════════════════════════════════════
  for (const [state, exp] of QT_STATES) {
    for (const v of LIST_VERBS.slice(0, 3)) {
      push(cases, erp("quotation", "quotation", "list", "qt_list", `${v} ${state} quotations`, exp, "qso"));
    }
  }
  push(cases, erp("quotation", "quotation", "summary", "qt_summary", "Quotation summary", "quotation_summary", "qso"));
  push(cases, erp("quotation", "quotation", "count", "qt_count", "How many quotations do we have?", "quotation_summary", "qso"));

  for (const qt of QT_NUMBERS) {
    for (const v of ["Show", "Find"]) {
      push(cases, erp("quotation", "quotation", "lookup", "qt_number", `${v} quotation ${qt}`, "quotation_by_number", "qso"));
    }
    push(cases, erp("quotation", "quotation", "field", "qt_field", `Who is the customer on ${qt}?`, "quotation_by_number", "qso"));
  }
  for (const name of CUSTOMER_NAMES) {
    for (const v of ["Show", "List", "Find"]) {
      push(cases, erp("quotation", "quotation", "by_customer", "qt_customer", `${v} quotations for ${name}`, "quotation_by_customer", "qso"));
    }
    push(cases, erp("quotation", "quotation", "by_customer", "qt_customer", `Does ${name} have any quotations?`, "quotation_by_customer", "qso"));
  }

  const qtHist = [{ role: "assistant", content: "QUOTATION: QT-00012\nCustomer: Amelia Johnson" }];
  push(cases, erp("quotation", "quotation", "session", "qt_session", "Who is the customer?", "quotation_by_number", "qso_resolve", {
    history: qtHist,
    recentHistory: [{ contextType: "quotation" }],
  }));

  // ══════════════════════════════════════════════════════════════════════════
  // SALES ORDER — list, by_number, by_customer, summary, session
  // ══════════════════════════════════════════════════════════════════════════
  for (const [state, exp] of SO_STATES) {
    for (const v of LIST_VERBS.slice(0, 3)) {
      push(cases, erp("sales_order", "sales_order", "list", "so_list", `${v} ${state} sales orders`, exp, "qso"));
    }
  }
  push(cases, erp("sales_order", "sales_order", "summary", "so_summary", "Sales order summary", "so_summary", "qso"));
  push(cases, erp("sales_order", "sales_order", "count", "so_count", "How many sales orders are open?", "so_summary", "qso"));

  for (const so of SO_NUMBERS) {
    for (const v of ["Show", "Find"]) {
      push(cases, erp("sales_order", "sales_order", "lookup", "so_number", `${v} ${so}`, "so_by_number", "qso"));
    }
    push(cases, erp("sales_order", "sales_order", "field", "so_field", `What is the customer on ${so}?`, "so_by_number", "qso"));
  }
  for (const name of CUSTOMER_NAMES) {
    for (const v of ["Show", "List", "Find"]) {
      push(cases, erp("sales_order", "sales_order", "by_customer", "so_customer", `${v} sales orders for ${name}`, "so_by_customer", "qso"));
    }
    push(cases, erp("sales_order", "sales_order", "by_customer", "so_customer", `Does ${name} have open orders?`, "so_by_customer", "qso"));
  }

  const soHist = [{ role: "assistant", content: "SALES ORDER: SO-0052\nCustomer: Amelia Johnson" }];
  const soFollowUps: Array<[string, string]> = [
    ["What is the payment status?", "so_by_number"],
    ["Who is the customer?", "so_by_number"],
    ["Show line items", "so_by_number"],
    ["Is it shipped?", "so_by_number"],
  ];
  for (const [msg, exp] of soFollowUps) {
    push(cases, erp("sales_order", "sales_order", "session", "so_session", msg, exp, "qso_resolve", {
      history: soHist,
      recentHistory: [{ contextType: "sales_order" }],
    }));
  }

  // ══════════════════════════════════════════════════════════════════════════
  // ITEM — list, count
  // ══════════════════════════════════════════════════════════════════════════
  for (const v of LIST_VERBS.slice(0, 3)) {
    for (const phrase of ["all items", "the item catalog", "item list"]) {
      push(cases, erp("item", "item", "list", "item_list", `${v} ${phrase}`, "item_list", "item"));
    }
  }
  const itemCountPhrases = [
    "How many items are in the catalog?",
    "How many items do we have?",
    "Count items in item list",
    "Number of items in the system?",
    "What is the item count?",
    "Total items in item list?",
    "Item count please",
  ];
  for (const m of itemCountPhrases) {
    push(cases, erp("item", "item", "count", "item_count", m, "item_count", "item"));
  }

  // ══════════════════════════════════════════════════════════════════════════
  // JOB — list/filter, quick count
  // ══════════════════════════════════════════════════════════════════════════
  for (const status of JOB_STATUSES) {
    for (const v of ["Show", "List", "What"]) {
      push(cases, erp("job", "job", "list", "job_route", `${v} ${status} jobs`, "job", "route"));
    }
  }
  const jobExtras = [
    "Show subcontracted jobs", "List all jobs", "Jobs waiting for materials",
    "Which jobs need attention?", "Show jobs for customer Amelia Johnson",
    "Jobs due this week", "Show WIP jobs", "What jobs are running?",
    "Jobs on hold", "Show late manufacturing jobs",
  ];
  for (const m of jobExtras) {
    push(cases, erp("job", "job", "list", "job_route", m, "job", "route"));
  }
  const quickQueries = [
    "How many jobs do we have?", "Total number of jobs?", "Job count",
    "How many work orders?", "Count of jobs in system?",
  ];
  for (const m of quickQueries) {
    push(cases, erp("job", "job", "count", "job_quick", m, "quick", "route"));
  }
  for (const name of CUSTOMER_NAMES.slice(0, 4)) {
    push(cases, erp("job", "job", "by_customer", "job_customer", `Jobs for ${name}`, "job", "route"));
    push(cases, erp("job", "job", "by_customer", "job_customer", `Show jobs for customer ${name}`, "job", "route"));
  }

  // ══════════════════════════════════════════════════════════════════════════
  // MACHINE — utilization, load, assignments
  // ══════════════════════════════════════════════════════════════════════════
  const machineTopics = ["utilization", "load", "assignments", "downtime", "capacity"];
  for (const topic of machineTopics) {
    push(cases, erp("machine", "machine", "analytics", "machine_route", `Show machine ${topic}`, "machine", "route"));
    push(cases, erp("machine", "machine", "analytics", "machine_route", `Machine ${topic} today`, "machine", "route"));
  }
  const machineQueries = [
    "Show machine utilization", "Which machines are busy?", "Machine load today",
    "Show pending machine assignments", "What machines are idle?",
    "Machine downtime report", "Which work centers are overloaded?",
    "List all machines", "Show our machines", "Machine availability report",
  ];
  for (const m of machineQueries) {
    push(cases, erp("machine", "machine", "list", "machine_route", m, "machine", "route"));
  }

  // ══════════════════════════════════════════════════════════════════════════
  // CROSS-ENTITY NL permutations
  // ══════════════════════════════════════════════════════════════════════════
  for (const v of ["Show", "List", "Find", "Get"]) {
    push(cases, erp("vendor", "vendor", "list", "vendor_nl", `${v} all vendors`, "vendor_list", "pcv"));
    push(cases, erp("po", "purchase_order", "list", "po_nl", `${v} open POs`, "po_open", "pcv"));
    push(cases, erp("quotation", "quotation", "list", "qt_nl", `${v} quotations`, "quotation_recent", "qso"));
    push(cases, erp("sales_order", "sales_order", "list", "so_nl", `${v} sales orders`, "so_open", "qso"));
  }

  for (const [vendor, customer] of cartesian([VENDOR_NAMES.slice(0, 3), CUSTOMER_NAMES.slice(0, 2)])) {
    push(cases, erp("po", "purchase_order", "by_vendor", "po_vendor_x", `All POs from ${vendor}`, "po_by_vendor", "pcv"));
    push(cases, erp("sales_order", "sales_order", "by_customer", "so_customer_x", `Open orders for ${customer}`, "so_by_customer", "qso"));
  }

  // Extra entity × question-type coverage to reach ~550 ERP cases
  const invoiceCases = [
    ["Show unpaid invoices", "so_unpaid"],
    ["List overdue invoices", "so_unpaid"],
    ["Invoice summary", "so_summary"],
  ] as const;
  for (const [msg, exp] of invoiceCases) {
    push(cases, erp("sales_order", "invoice", "list", "invoice_list", msg, exp, "qso"));
  }
  for (const name of CUSTOMER_NAMES) {
    push(cases, erp("sales_order", "sales_order", "by_customer", "so_open_customer", `What open orders does ${name} have?`, "so_by_customer", "qso"));
    push(cases, erp("quotation", "quotation", "by_customer", "qt_open_customer", `Open quotes for ${name}`, "quotation_by_customer", "qso"));
  }
  for (const name of VENDOR_NAMES) {
    push(cases, erp("vendor", "vendor", "lookup", "vendor_lead", `Lead time for vendor ${name}`, "vendor_by_name", "pcv"));
    push(cases, erp("po", "purchase_order", "by_vendor", "po_vendor_open", `Open POs for ${name}`, "po_by_vendor", "pcv"));
    push(cases, erp("vendor", "vendor", "lookup", "vendor_code", `Show vendor ${name} details`, "vendor_by_name", "pcv"));
  }
  for (const so of SO_NUMBERS) {
    push(cases, erp("sales_order", "sales_order", "field", "so_ship", `Has ${so} shipped?`, "so_by_number", "qso"));
    push(cases, erp("sales_order", "sales_order", "field", "so_due", `Delivery date for ${so}`, "so_by_number", "qso"));
  }
  for (const qt of QT_NUMBERS) {
    push(cases, erp("quotation", "quotation", "field", "qt_expiry", `When does ${qt} expire?`, "quotation_by_number", "qso"));
  }
  for (const status of ["in progress", "completed", "waiting"]) {
    push(cases, erp("job", "job", "filter", "job_filter", `Show jobs ${status}`, "job", "route"));
    push(cases, erp("job", "job", "filter", "job_filter", `List jobs that are ${status}`, "job", "route"));
  }
  // Round out to ~1000 total cases
  const roundOut = [
    ["customer", "customer", "list", "list_round", "Bring up customer list", "customer_list", "pcv"],
    ["customer", "customer", "count", "count_round", "Customer total count", "customer_count", "pcv"],
    ["vendor", "vendor", "list", "list_round", "Enumerate vendors", "vendor_list", "pcv"],
    ["po", "purchase_order", "list", "list_round", "List all POs", "po_list", "pcv"],
    ["quotation", "quotation", "list", "list_round", "Browse quotations", "quotation_recent", "qso"],
    ["sales_order", "sales_order", "list", "list_round", "Browse sales orders", "so_open", "qso"],
    ["item", "item", "list", "list_round", "Browse item catalog", "item_list", "item"],
    ["job", "job", "list", "list_round", "Browse jobs", "job", "route"],
  ] as const;
  for (const [module, entity, qType, cat, msg, exp, src] of roundOut) {
    push(cases, erp(module, entity, qType, cat, msg, exp, src as ErpTestSource));
  }
  for (const name of CUSTOMER_NAMES) {
    push(cases, erp("customer", "customer", "bridge", "customer_bridge", `Show customer ${name} profile`, "customer_by_name", "pcv"));
  }
  for (const i of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]) {
    push(cases, erp("job", "job", "list", "job_round", `Show job priority level ${i}`, "job", "route"));
  }

  return cases;
}

export function intentForErpCase(tc: ErpModuleCase): string {
  switch (tc.source) {
    case "pcv":
      return detectPcvIntent(tc.message).type;
    case "pcv_resolve": {
      const entity = tc.module === "po" ? "purchase_order" : "vendor";
      return resolvePcvIntent(tc.message, tc.history ?? [], tc.recentHistory ?? [], entity).type;
    }
    case "qso":
      return detectQuotationSOIntent(tc.message).type;
    case "qso_resolve":
      return resolveQuotationSOIntent(tc.message, tc.history ?? [], tc.recentHistory ?? []).type;
    case "item":
      return detectItemCatalogIntent(tc.message).type;
    case "route":
      return routeQuestion(tc.message);
    default:
      return "unknown";
  }
}
