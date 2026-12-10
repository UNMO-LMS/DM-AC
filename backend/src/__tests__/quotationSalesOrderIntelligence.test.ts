import { detectSOFieldIntent } from "../services/salesOrderFieldIntelligence";
import { detectQuotationFieldIntent } from "../services/quotationFieldIntelligence";
import {
  detectQuotationSOIntent,
  isQuotationSalesOrderQuestion,
  resolveQuotationSOIntent,
} from "../services/quotationSalesOrderIntelligence";
import {
  detectErpModuleIntent,
  isManufacturingQuestion,
  isQuickCountQuestion,
  routeQuestion,
} from "../services/aiQuestionRouter";

type Case = { question: string; expected: string; note?: string };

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
    note: "must not return items_list",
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
  { question: "Customer for quotation 78715", expected: "customer_name" },
  { question: "Sales order linked to quotation 78715", expected: "linked_sales_order" },
];

const ROUTING_CASES: Array<{ question: string; type: string; param?: string }> = [
  { question: "Do we have any sales order 0052?", type: "so_by_number", param: "SO-0052" },
  { question: "sales order 0052", type: "so_by_number", param: "SO-0052" },
  { question: "S0 0052", type: "so_by_number", param: "SO-0052" },
  { question: "Do we have quotation 00001?", type: "quotation_by_number", param: "QT-00001" },
  { question: "Show pending quotations", type: "quotation_pending" },
  { question: "Show expired quotations", type: "quotation_expired" },
  { question: "Recent quotations", type: "quotation_recent" },
  { question: "How many quotations do we have?", type: "quotation_summary" },
  { question: "Show open sales orders", type: "so_open" },
  { question: "Show unpaid sales orders", type: "so_unpaid" },
  { question: "Overdue sales orders", type: "so_overdue" },
  { question: "How many sales orders?", type: "so_summary" },
  { question: "Find invoice INV-305", type: "invoice_by_number", param: "INV-305" },
  { question: "Invoice 305", type: "invoice_by_number", param: "INV-305" },
  {
    question: "What are the payment terms for SO-0052?",
    type: "so_by_number",
    param: "SO-0052",
  },
  {
    question: "What about quotation linked with sales order 0052?",
    type: "so_by_number",
    param: "SO-0052",
  },
  {
    question: "Sales order linked to quotation 78715",
    type: "quotation_by_number",
    param: "QT-78715",
  },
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
  {
    question: "What is the customer name?",
    type: "so_by_number",
    param: "SO-0052",
    field: "customer_name",
  },
  {
    question: "What about quotation any quotation is linked with this sales order?",
    type: "so_by_number",
    param: "SO-0052",
    field: "linked_quotation",
  },
  {
    question: "Any jobs linked with?",
    type: "so_by_number",
    param: "SO-0052",
    field: "linked_jobs",
  },
  {
    question: "What are the payment terms?",
    type: "so_by_number",
    param: "SO-0052",
    field: "payment_terms",
  },
  {
    question: "What items are in this order?",
    type: "so_by_number",
    param: "SO-0052",
    field: "items_list",
  },
];

function failLines(cases: Array<{ question: string; got: string; expected: string }>): string {
  return cases
    .map((c) => `  ✗ "${c.question}"\n      expected: ${c.expected}\n      got:      ${c.got}`)
    .join("\n");
}

describe("Sales Order field intent detection", () => {
  it("routes all SO field questions correctly", () => {
    const failures: Array<{ question: string; got: string; expected: string }> = [];
    for (const c of SO_FIELD_CASES) {
      const got = detectSOFieldIntent(c.question);
      if (got !== c.expected) {
        failures.push({ question: c.question, got, expected: c.expected });
      }
    }
    if (failures.length) {
      throw new Error(`SO field intent failures (${failures.length}):\n${failLines(failures)}`);
    }
  });
});

describe("Quotation field intent detection", () => {
  it("routes all quotation field questions correctly", () => {
    const failures: Array<{ question: string; got: string; expected: string }> = [];
    for (const c of QUOTATION_FIELD_CASES) {
      const got = detectQuotationFieldIntent(c.question);
      if (got !== c.expected) {
        failures.push({ question: c.question, got, expected: c.expected });
      }
    }
    if (failures.length) {
      throw new Error(`Quotation field intent failures (${failures.length}):\n${failLines(failures)}`);
    }
  });
});

describe("Top-level quotation/SO routing", () => {
  it("detectQuotationSOIntent resolves list and lookup queries", () => {
    const failures: string[] = [];
    for (const c of ROUTING_CASES) {
      const got = detectQuotationSOIntent(c.question);
      if (got.type !== c.type) {
        failures.push(`"${c.question}" → type ${got.type}, expected ${c.type}`);
        continue;
      }
      if (c.param && got.param !== c.param) {
        failures.push(`"${c.question}" → param ${got.param}, expected ${c.param}`);
      }
    }
    if (failures.length) {
      throw new Error(`Routing failures:\n  ✗ ${failures.join("\n  ✗ ")}`);
    }
  });

  it("payment terms does not route to so_unpaid list", () => {
    const got = detectQuotationSOIntent("Show payment terms for all sales orders");
    expect(got.type).not.toBe("so_unpaid");
  });
});

describe("Follow-up routing with conversation context", () => {
  it("resolveQuotationSOIntent uses prior SO from history", () => {
    const failures: string[] = [];
    for (const c of FOLLOW_UP_CASES) {
      const got = resolveQuotationSOIntent(c.question, FOLLOW_UP_HISTORY, FOLLOW_UP_RECENT);
      if (got.type !== c.type) {
        failures.push(`"${c.question}" → type ${got.type}, expected ${c.type}`);
        continue;
      }
      if (c.param && got.param !== c.param) {
        failures.push(`"${c.question}" → param ${got.param}, expected ${c.param}`);
      }
      if (c.field && detectSOFieldIntent(c.question) !== c.field) {
        failures.push(
          `"${c.question}" → field ${detectSOFieldIntent(c.question)}, expected ${c.field}`
        );
      }
    }
    if (failures.length) {
      throw new Error(`Follow-up failures:\n  ✗ ${failures.join("\n  ✗ ")}`);
    }
  });

  it("isQuotationSalesOrderQuestion accepts SO follow-ups", () => {
    expect(isQuotationSalesOrderQuestion("What is the customer name?", FOLLOW_UP_RECENT)).toBe(true);
    expect(
      isQuotationSalesOrderQuestion(
        "What about quotation linked with this sales order?",
        FOLLOW_UP_RECENT
      )
    ).toBe(true);
  });
});

describe("Natural-language ERP intent coverage", () => {
  it("recognizes broader real-world wording around orders, invoices, and delivery", () => {
    expect(isManufacturingQuestion("Can you check the delivery status for order 0052?")).toBe(true);
    expect(isManufacturingQuestion("What is the current payment status of invoice INV-305?")).toBe(true);
    expect(isManufacturingQuestion("Show me the vendor details for Acme Metals")).toBe(true);
    expect(routeQuestion("Tell me about the open orders for this customer")).toBe("job");
  });

  it("recognizes shorthand SO and sales-order count questions", () => {
    expect(isQuickCountQuestion("how many SO are there")).toBe(true);
    expect(routeQuestion("how many SO are there")).toBe("quick");
    expect(routeQuestion("how many sales order are there")).toBe("quick");
  });

  it("recognizes the full ERP module vocabulary used across the platform", () => {
    expect(isManufacturingQuestion("How many RFQs are pending?")).toBe(true);
    expect(isManufacturingQuestion("Show me the vendor list for current suppliers")).toBe(true);
    expect(isManufacturingQuestion("What is the stock level of item 1001?")).toBe(true);
    expect(isManufacturingQuestion("Any GRN received this week?")).toBe(true);
    expect(isManufacturingQuestion("List quality inspection failures")).toBe(true);
    expect(isManufacturingQuestion("How many workflow tags are active?")).toBe(true);
    expect(isManufacturingQuestion("Check employee attendance and approvals")).toBe(true);
    expect(isManufacturingQuestion("Did anyone clock in today?")).toBe(true);
    expect(isManufacturingQuestion("What is the purchase planning status?")).toBe(true);
    expect(routeQuestion("How many purchase orders are open?")).toBe("quick");
    expect(routeQuestion("Which customers are overdue?")).toBe("job");
  });

  it("classifies each major ERP module separately", () => {
    expect(detectErpModuleIntent("Tell me about customer ABC")).toBe("sales");
    expect(detectErpModuleIntent("Show pending RFQs from vendors")).toBe("supply");
    expect(detectErpModuleIntent("What is the contract review status for CR-104?")).toBe("contracts");
    expect(detectErpModuleIntent("List jobs scheduled this week")).toBe("jobs");
    expect(detectErpModuleIntent("Any quality inspection failures?")).toBe("quality");
    expect(detectErpModuleIntent("What is the stock on hand for item 1001?")).toBe("inventory");
    expect(detectErpModuleIntent("Check attendance and approval status for employees")).toBe("people");
    expect(detectErpModuleIntent("Which workflow tags are assigned to this team?")).toBe("systems");
  });
});
