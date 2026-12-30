import { isDynamicChecklistComplete } from "../contractReviewChecklistService";
import type { StepState } from "./tagRuleResolver";

type Obj = Record<string, any>;

/** The four reviews: snapshot key, request body key, checklist answers key, schema key. */
export const CONTRACT_REVIEWS = [
  { section: "contract_commercial", key: "commercial", dyn: "commercial_dynamic_responses", schema: "commercial" },
  { section: "contract_production", key: "production", dyn: "production_dynamic_responses", schema: "production" },
  { section: "contract_quality", key: "quality", dyn: "quality_dynamic_responses", schema: "quality" },
  { section: "contract_supply_chain", key: "supplyChain", dyn: "supply_chain_dynamic_responses", schema: "supplyChain" },
] as const;

const REVIEW_SKIP = new Set(["id", "contractId", "contract", "createdAt", "updatedAt", "completedAt"]);

const parse = (v: unknown) => {
  if (typeof v !== "string") return v;
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
};

/** A stable string for a review or answers object: blanks dropped, keys sorted, scalars as text. */
function stable(v: unknown): string {
  const o = parse(v);
  if (!o || typeof o !== "object" || Array.isArray(o)) return "";
  const entries = Object.entries(o as Obj)
    .filter(([k, x]) => !REVIEW_SKIP.has(k) && x != null && String(x).trim() !== "")
    .map(([k, x]) => [k, typeof x === "object" ? JSON.stringify(x) : String(x).trim()] as const)
    .sort(([a], [b]) => a.localeCompare(b));
  return entries.length ? JSON.stringify(entries) : "";
}

function attachmentNames(raw: unknown): string {
  const list = parse(raw);
  if (!Array.isArray(list) || !list.length) return "";
  return JSON.stringify(list.map((f: any) => String(f?.path ?? f?.filename ?? f?.name ?? f ?? "")).sort());
}

/** Snapshot keys aligned with the contract sections in sectionCatalog. Takes loadWorkflowEntity("contract"). */
export function contractTagSnapshot(c: Obj): Record<string, unknown> {
  const out: Record<string, unknown> = {
    customerName: c.customerName ?? null,
    orderNo: c.orderNo ?? null,
    quotationId: c.quotationId ?? null,
    has_customer_po: c.has_customer_po ?? null,
    customer_rfq: c.customer_rfq ?? null,
    partNo: c.partNo ?? null,
    date: c.date ?? null,
    supplementaryInfo: c.supplementaryInfo ?? null,
    attachments: attachmentNames(c.attachments),
    finalApprovalDate: c.finalApprovalDate ?? null,
    approvedBy: c.approvedBy ?? null,
    status: c.status ?? null,
    cancellation: c.cancellation ?? null,
  };
  for (const r of CONTRACT_REVIEWS) {
    out[r.key] = stable(c[r.key]);
    out[r.dyn] = stable(c[r.dyn]);
  }
  return out;
}

/** The contract as it will be once this update body is applied. */
export function contractAfterUpdate(c: Obj, body: Obj): Record<string, unknown> {
  const merged: Obj = { ...c };
  for (const k of [
    "customerName", "orderNo", "partNo", "date", "supplementaryInfo", "finalApprovalDate",
    "approvedBy", "cancellation", "status", "attachments", "customer_rfq", "has_customer_po",
  ]) {
    if (body[k] !== undefined) merged[k] = body[k];
  }
  if (body.quotationId !== undefined) merged.quotationId = body.quotationId;
  for (const r of CONTRACT_REVIEWS) {
    if (body[r.key]) merged[r.key] = { ...(c[r.key] || {}), ...body[r.key] };
    if (body[r.dyn] !== undefined) merged[r.dyn] = body[r.dyn];
  }
  return contractTagSnapshot(merged);
}

/** A review is filled in when every checklist question is answered and it is accepted. */
export function contractReviewStep(c: Obj, r: (typeof CONTRACT_REVIEWS)[number]): StepState {
  const schema = parse(c.cr_custom_schema) as Obj | null;
  const answered = isDynamicChecklistComplete(schema?.[r.schema], parse(c[r.dyn]) as Obj | null);
  const accepted = String(c[r.key]?.isCompleted || "") === "Yes";
  const missing = [...(answered ? [] : ["Checklist questions"]), ...(accepted ? [] : ["Accept the review"])];
  return { done: missing.length === 0, missing };
}

