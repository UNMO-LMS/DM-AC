import { CONTRACT_REVIEWS, contractAfterUpdate, contractReviewStep, contractTagSnapshot } from "../services/workflow/contractWorkflowFields";
import {
  canonicalValue,
  changedSnapshotKeys,
  findEditProblems,
  groupTargets,
  resolveTarget,
  reviewChanges,
  targetKey,
  targetProgress,
  type RuleRow,
} from "../services/workflow/tagRuleResolver";
import { mayPass } from "../services/workflow/workflowTaskEngine";
import {
  quotationCopiedFromCustomerKeys,
  quotationCreateEditedKeys,
} from "../services/workflow/quotationWorkflowFields";

const rules: RuleRow[] = [
  { sectionKey: "_full_page", requiredTagId: 1, requiredTag: { name: "Sales" } },
  { sectionKey: "quotation_items", requiredTagId: 2, requiredTag: { name: "Quality" }, enforcementMode: "strict" },
  { sectionKey: "quotation_information", fieldKey: "rfq_number", requiredTagId: 3, requiredTag: { name: "Admin" } },
];
const targets = groupTargets(rules);

describe("resolveTarget", () => {
  it("prefers field, then section, then page", () => {
    expect(resolveTarget(targets, "quotation_information", "rfq_number")?.tagNames).toEqual(["Admin"]);
    expect(resolveTarget(targets, "quotation_information", "customer_email")?.tagNames).toEqual(["Sales"]);
    expect(resolveTarget(targets, "quotation_items")?.mode).toBe("strict");
  });
  it("merges several tags on one target", () => {
    const t = groupTargets([...rules, { sectionKey: "quotation_items", requiredTagId: 4 }]);
    expect(t.get(targetKey("quotation_items"))?.tagIds).toEqual([2, 4]);
  });
});

describe("canonicalValue", () => {
  it("treats re-saves of the same value as unchanged", () => {
    expect(canonicalValue("12.50")).toBe(canonicalValue(12.5));
    expect(canonicalValue("2026-01-02T00:00:00Z")).toBe("2026-01-02");
    expect(canonicalValue(null)).toBe(canonicalValue(""));
    expect(canonicalValue("[]")).toBe("");
    expect(canonicalValue("007")).toBe("007");
    expect(changedSnapshotKeys({ a: "1.0", b: "x" }, { a: 1, b: "y" })).toEqual(["b"]);
  });
});

describe("findEditProblems", () => {
  const base = {
    entityType: "quotation" as const,
    targets,
    userId: 10,
    openTasks: new Map(),
  };
  it("flags edits outside the tag, by most specific rule", () => {
    const found = findEditProblems({ ...base, changedKeys: ["rfq_number", "customer_email"], userTagIds: new Set([1]) });
    expect(found.map((f) => [f.kind, f.target.tagNames[0]])).toEqual([["no_tag", "Admin"]]);
  });
  it("flags out of turn edits but lets the creator finish a new record", () => {
    const now = Date.now();
    const openTasks = new Map([
      [targetKey("_full_page"), { assigneeId: 11, createdBy: 10, createdAt: new Date(now - 30_000) }],
    ]);
    const args = { ...base, changedKeys: ["customer_email"], userTagIds: new Set([1]), openTasks };
    expect(findEditProblems({ ...args, now })).toEqual([]);
    const late = findEditProblems({ ...args, now: now + 10 * 60_000 });
    expect(late).toHaveLength(1);
    expect(late[0]).toMatchObject({ kind: "out_of_turn", assigneeId: 11 });
  });
  it("checks sections with no saved fields", () => {
    const found = findEditProblems({ ...base, changedKeys: [], touchedSections: ["quotation_send"], userTagIds: new Set() });
    expect(found[0]?.target.tagNames).toEqual(["Sales"]);
  });
});

describe("targetProgress", () => {
  const state = (values: Record<string, unknown>, sent = false) => ({ values, sent });
  it("a field with its own rule is its own task", () => {
    const p = targetProgress("quotation", { sectionKey: "quotation_information", fieldKey: "rfq_number" }, targets, state({}));
    expect(p).toEqual({ complete: false, missing: ["RFQ"] });
    const page = targetProgress("quotation", { sectionKey: "_full_page", fieldKey: "" }, targets, state({}));
    expect(page?.missing).not.toContain("Line items");
  });
  it("items finish once there is a line", () => {
    const t = { sectionKey: "quotation_items", fieldKey: "" };
    expect(targetProgress("quotation", t, targets, state({ items: 0 }))?.complete).toBe(false);
    expect(targetProgress("quotation", t, targets, state({ items: 2 }))?.complete).toBe(true);
  });
  it("email finishes when sent, BOM only by hand", () => {
    expect(targetProgress("quotation", { sectionKey: "quotation_send", fieldKey: "" }, targets, state({}, true))?.complete).toBe(true);
    expect(targetProgress("quotation", { sectionKey: "quotation_bom_routing", fieldKey: "" }, targets, state({}))?.complete).toBe(false);
  });
});

describe("mayPass", () => {
  const p = { userId: 1, assigneeId: 2, userPriority: 2, assigneePriority: 1 };
  it("follows the hierarchy", () => {
    expect(mayPass({ ...p, assigneeId: 1 })).toBe(true);
    expect(mayPass(p)).toBe(false);
    expect(mayPass({ ...p, userPriority: 0 })).toBe(true);
    expect(mayPass({ ...p, role: "director" })).toBe(true);
    expect(mayPass({ ...p, role: "admin" })).toBe(false);
    expect(mayPass({ ...p, userPriority: null })).toBe(false);
    expect(mayPass({ ...p, assigneeId: null, assigneePriority: null })).toBe(true);
  });
});

describe("quotationCreateEditedKeys", () => {
  it("ignores values copied from the customer and defaults", () => {
    const customer = {
      phoneNo: "+44 (0)1234 567890",
      email: "buy@acme.test",
      paymentTerms: "30 days",
      pointsOfContact: JSON.stringify([{ name: "Jo Bloggs" }]),
    };
    const keys = quotationCreateEditedKeys(
      {
        customer_id: 5,
        customer_name: "Acme",
        customer_phone: "+44 01234 567890",
        customer_email: "buy@acme.test",
        customer_contact: "Jo Bloggs",
        payment_terms: "30 days",
        currency_code: "GBP",
        status: "draft",
        priority: "medium",
        customer_po: "RFQ-1",
      },
      customer
    );
    expect(keys.sort()).toEqual(["customer_id", "customer_name", "rfq_number"]);
  });
});

describe("details copied from the customer", () => {
  const customer = { id: 7, billingAddress: "1 Mill Lane, Leeds", paymentTerms: "Net 30", phoneNo: "0113 496 0000" };
  const billing = groupTargets([
    ...rules,
    { sectionKey: "quotation_billing", requiredTagId: 5, requiredTag: { name: "Accounts" }, enforcementMode: "strict" },
  ]);

  it("knows which values came from the customer record", () => {
    const snap = { billing_address: "1 Mill Lane, Leeds", payment_terms: "Net 60", customer_phone: "+44 113 496 0000" };
    expect(quotationCopiedFromCustomerKeys(snap, customer)).toEqual(["billing_address"]);
    expect(quotationCopiedFromCustomerKeys({ customer_phone: "01134960000" }, customer)).toEqual(["customer_phone"]);
    expect(quotationCopiedFromCustomerKeys(snap, null)).toEqual([]);
  });

  it("asks the owning tag to check copies made by someone outside it", () => {
    const changes = reviewChanges({
      entityType: "quotation",
      targets: billing,
      copiedKeys: ["billing_address", "payment_terms"],
      editedKeys: [],
      userTagIds: new Set([1]),
    });
    expect(changes.get(targetKey("quotation_billing"))).toEqual({
      add: ["Billing Address", "Payment Terms"],
      clear: false,
    });
  });

  it("needs no check when a tag member saves it, and clears an old one", () => {
    const changes = reviewChanges({
      entityType: "quotation",
      targets: billing,
      copiedKeys: ["billing_address"],
      editedKeys: [],
      userTagIds: new Set([5]),
    });
    expect(changes.get(targetKey("quotation_billing"))).toEqual({ add: [], clear: true });
  });

  it("asks nothing for fields in the saver's own tag", () => {
    const changes = reviewChanges({
      entityType: "quotation",
      targets: billing,
      copiedKeys: ["customer_email"],
      editedKeys: [],
      userTagIds: new Set([1]),
    });
    expect(changes.get(targetKey("quotation_billing"))).toBeUndefined();
    expect(changes.get(targetKey("_full_page"))?.add).toEqual([]);
  });
});

describe("step sections (jobs, despatch, CoC)", () => {
  const soTargets = groupTargets([
    { sectionKey: "sales_order_jobs", requiredTagId: 2, requiredTag: { name: "Estimating" } },
    { sectionKey: "sales_order_coc", requiredTagId: 3, requiredTag: { name: "Quality" } },
  ]);
  const jobs = { sectionKey: "sales_order_jobs", fieldKey: "" };
  const coc = { sectionKey: "sales_order_coc", fieldKey: "" };
  it("waits for the lines the loader reports", () => {
    const p = targetProgress("sales_order", jobs, soTargets, {
      values: {},
      sent: false,
      steps: { sales_order_jobs: { done: false, missing: ["Line 2: Bracket"] } },
    });
    expect(p).toEqual({ complete: false, missing: ["Line 2: Bracket"] });
  });
  it("finishes when the step is done", () => {
    const p = targetProgress("sales_order", jobs, soTargets, {
      values: {},
      sent: false,
      steps: { sales_order_jobs: { done: true, missing: [] } },
    });
    expect(p?.complete).toBe(true);
  });
  it("no task while the step does not apply yet (no despatch note, no CoC work)", () => {
    expect(targetProgress("sales_order", coc, soTargets, { values: {}, sent: false, steps: { sales_order_coc: null } })).toBeNull();
  });
  it("an unfinished step always says what is left", () => {
    const p = targetProgress("sales_order", jobs, soTargets, {
      values: {},
      sent: false,
      steps: { sales_order_jobs: { done: false, missing: [] } },
    });
    expect(p).toEqual({ complete: false, missing: ["Not finished"] });
  });
});

describe("keys owned by a step section", () => {
  it("a PO status change is an edit of the Status step", () => {
    const poTargets = groupTargets([{ sectionKey: "po_status", requiredTagId: 1, requiredTag: { name: "Sales" } }]);
    const found = findEditProblems({
      entityType: "purchase_order",
      targets: poTargets,
      changedKeys: ["status"],
      userId: 9,
      userTagIds: new Set([2]),
      openTasks: new Map(),
    });
    expect(found.map((f) => [f.kind, f.sectionKey])).toEqual([["no_tag", "po_status"]]);
  });
});

describe("contract review", () => {
  const commercial = CONTRACT_REVIEWS[0];
  const schema = { commercial: { fields: [{ id: "drawingSupplied", type: "yes_no", label: "Drawing?" }] } };
  it("a review is filled in once every question is answered and it is accepted", () => {
    const base = { cr_custom_schema: schema, commercial_dynamic_responses: {}, commercial: { isCompleted: "No" } };
    expect(contractReviewStep(base, commercial)).toEqual({ done: false, missing: ["Checklist questions", "Accept the review"] });
    const answered = { ...base, commercial_dynamic_responses: { drawingSupplied: "Yes" } };
    expect(contractReviewStep(answered, commercial).missing).toEqual(["Accept the review"]);
    expect(contractReviewStep({ ...answered, commercial: { isCompleted: "Yes" } }, commercial).done).toBe(true);
  });
  it("saving the review unchanged is not an edit (timestamps, blanks and number formats ignored)", () => {
    const saved = {
      customerName: "ABBON",
      commercial: { id: 4, contractId: 2, reviewedBy: "Admin", partsInStockQuantity: 5, notes: null, updatedAt: new Date() },
      commercial_dynamic_responses: "{}",
    };
    const body = { customerName: "ABBON", commercial: { reviewedBy: "Admin", partsInStockQuantity: "5", notes: "" }, commercial_dynamic_responses: {} };
    expect(changedSnapshotKeys(contractTagSnapshot(saved), contractAfterUpdate(saved, body))).toEqual([]);
    const edited = { ...body, commercial_dynamic_responses: { drawingSupplied: "No" } };
    expect(changedSnapshotKeys(contractTagSnapshot(saved), contractAfterUpdate(saved, edited))).toEqual(["commercial_dynamic_responses"]);
  });
});
