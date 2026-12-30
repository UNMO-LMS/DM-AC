/**
 * Pure rules for "who owns this?" and "is it finished?". No database access,
 * so every decision here can be unit tested.
 */
import {
  ENTITY_SECTIONS,
  FULL_PAGE_SECTION_KEY,
  type SectionDef,
  type SectionFieldDef,
  type WorkflowEntityType,
} from "./sectionCatalog";

export type EnforcementMode = "warn" | "strict";

export type RuleTarget = {
  sectionKey: string;
  /** Empty string = whole section (or whole page). */
  fieldKey: string;
  mode: EnforcementMode;
  tagIds: number[];
  tagNames: string[];
};

export type RuleRow = {
  sectionKey: string;
  fieldKey?: string | null;
  enforcementMode?: string | null;
  requiredTagId: number;
  requiredTag?: { name?: string } | null;
};

export type TargetMap = Map<string, RuleTarget>;

export function targetKey(sectionKey: string, fieldKey = ""): string {
  return `${sectionKey}.${fieldKey}`;
}

export function groupTargets(rows: RuleRow[]): TargetMap {
  const map: TargetMap = new Map();
  for (const r of rows) {
    const fieldKey = r.fieldKey || "";
    const key = targetKey(r.sectionKey, fieldKey);
    const target = map.get(key) || {
      sectionKey: r.sectionKey,
      fieldKey,
      mode: "warn" as EnforcementMode,
      tagIds: [],
      tagNames: [],
    };
    if (r.enforcementMode === "strict") target.mode = "strict";
    if (!target.tagIds.includes(r.requiredTagId)) {
      target.tagIds.push(r.requiredTagId);
      target.tagNames.push(r.requiredTag?.name || `Tag #${r.requiredTagId}`);
    }
    map.set(key, target);
  }
  return map;
}

/** Most specific rule wins: field, then section, then whole page. */
export function resolveTarget(targets: TargetMap, sectionKey: string, fieldKey = ""): RuleTarget | null {
  return (
    (fieldKey ? targets.get(targetKey(sectionKey, fieldKey)) : undefined) ||
    targets.get(targetKey(sectionKey)) ||
    targets.get(targetKey(FULL_PAGE_SECTION_KEY)) ||
    null
  );
}

/* ------------------------------- comparing values ------------------------------- */

/** One spelling per value, so a re-save of unchanged data is not seen as an edit. */
export function canonicalValue(v: unknown): string {
  if (v == null) return "";
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return "";
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
  }
  if (typeof v === "boolean") return v ? "1" : "";
  if (typeof v === "number") return v === 0 ? "" : String(v);
  if (typeof v === "object") {
    const json = JSON.stringify(v);
    return json === "[]" || json === "{}" ? "" : json;
  }
  const s = String(v).replace(/\r\n/g, "\n").trim();
  if (s === "[]" || s === "{}" || s === "null") return "";
  if (/^\d{4}-\d{2}-\d{2}([T ].*)?$/.test(s)) return s.slice(0, 10);
  // Decimals come back from MySQL as "12.50". Leading zeros and "+" are phone numbers, not amounts.
  if (/^-?(0|[1-9]\d{0,14})\.\d+$/.test(s) || s === "0") {
    const n = Number(s);
    return n === 0 ? "" : String(n);
  }
  return s;
}

export function changedSnapshotKeys(
  before: Record<string, unknown> | null,
  after: Record<string, unknown>
): string[] {
  return Object.keys(after).filter((k) => canonicalValue(before?.[k]) !== canonicalValue(after[k]));
}

/* ------------------------------- checking an edit ------------------------------- */

export type OpenTaskRef = { assigneeId: number | null; createdBy: number | null; createdAt: Date };

export type EditFinding = {
  kind: "no_tag" | "out_of_turn";
  target: RuleTarget;
  sectionKey: string;
  fieldKeys: string[];
  /** Whose turn it is, for out_of_turn. */
  assigneeId: number | null;
};

/** The person who just created a record may finish filling it in without being "out of turn". */
const CREATOR_GRACE_MS = 2 * 60 * 1000;

function fieldForSnapshotKey(def: SectionDef, key: string): SectionFieldDef | undefined {
  return def.fieldDefs?.find((f) => (f.aliases ?? [f.key]).includes(key));
}

export function findEditProblems(params: {
  entityType: WorkflowEntityType;
  targets: TargetMap;
  changedKeys: string[];
  userId: number;
  userTagIds: Set<number>;
  openTasks: Map<string, OpenTaskRef>;
  /** Sections with no saved fields of their own (email, BOM). */
  touchedSections?: string[];
  now?: number;
}): EditFinding[] {
  const { entityType, targets, changedKeys, userId, userTagIds, openTasks } = params;
  const now = params.now ?? Date.now();
  const found = new Map<string, EditFinding>();

  const check = (sectionKey: string, fieldKey: string) => {
    const target = resolveTarget(targets, sectionKey, fieldKey);
    if (!target) return;
    const add = (kind: EditFinding["kind"], assigneeId: number | null) => {
      const key = `${kind}|${targetKey(target.sectionKey, target.fieldKey)}|${sectionKey}`;
      const f = found.get(key) || { kind, target, sectionKey, fieldKeys: [], assigneeId };
      if (fieldKey && !f.fieldKeys.includes(fieldKey)) f.fieldKeys.push(fieldKey);
      found.set(key, f);
    };
    if (!target.tagIds.some((id) => userTagIds.has(id))) return add("no_tag", null);

    const task = openTasks.get(targetKey(target.sectionKey, target.fieldKey));
    if (!task || task.assigneeId == null || task.assigneeId === userId) return;
    const justCreatedByMe =
      task.createdBy === userId && now - new Date(task.createdAt).getTime() < CREATOR_GRACE_MS;
    if (!justCreatedByMe) add("out_of_turn", task.assigneeId);
  };

  for (const def of ENTITY_SECTIONS[entityType] || []) {
    for (const key of changedKeys) {
      const field = fieldForSnapshotKey(def, key);
      if (field) check(def.key, field.key);
      // A key the section owns without a field of its own (PO status on the Status step).
      else if (def.fields.includes(key)) check(def.key, "");
    }
  }
  for (const sectionKey of params.touchedSections || []) check(sectionKey, "");
  return [...found.values()];
}

/* ------------------------------- details to check ------------------------------- */

export type ReviewChange = {
  /** Labels of fields filled from the customer by someone outside the tag. */
  add: string[];
  /** A tag member saved this part themselves, so nothing is left to check. */
  clear: boolean;
};

/** Per target key: what changes on its "check these" list after one save. */
export function reviewChanges(params: {
  entityType: WorkflowEntityType;
  targets: TargetMap;
  copiedKeys: string[];
  editedKeys: string[];
  userTagIds: Set<number>;
}): Map<string, ReviewChange> {
  const { entityType, targets, userTagIds } = params;
  const copied = new Set(params.copiedKeys);
  const out = new Map<string, ReviewChange>();
  for (const def of ENTITY_SECTIONS[entityType] || []) {
    for (const key of new Set([...params.copiedKeys, ...params.editedKeys])) {
      const field = fieldForSnapshotKey(def, key);
      if (!field) continue;
      const target = resolveTarget(targets, def.key, field.key);
      if (!target) continue;
      const tk = targetKey(target.sectionKey, target.fieldKey);
      const change = out.get(tk) || { add: [], clear: false };
      if (target.tagIds.some((id) => userTagIds.has(id))) change.clear = true;
      else if (copied.has(key) && !change.add.includes(field.label)) change.add.push(field.label);
      out.set(tk, change);
    }
  }
  for (const [k, c] of out) if (!c.add.length && !c.clear) out.delete(k);
  return out;
}

/* ------------------------------- is the work finished? ------------------------------- */

export type RecordState = {
  /** Snapshot values, plus `items` = number of real line items. */
  values: Record<string, unknown>;
  /** The email step is finished. */
  sent: boolean;
  /**
   * For sections with completion "step", keyed by section key.
   * Missing or null = the step does not apply yet (no task until it does).
   */
  steps?: Record<string, StepState | null>;
};

export type StepState = { done: boolean; missing: string[] };

export type TargetProgress = { complete: boolean; missing: string[] };

function fieldIsFilled(field: SectionFieldDef, state: RecordState): boolean {
  return (field.aliases ?? [field.key]).some((k) => canonicalValue(state.values[k]) !== "");
}

function sectionMissing(def: SectionDef, targets: TargetMap, state: RecordState): string[] | null {
  if (def.completion === "manual") return null;
  if (def.completion === "sent") return state.sent ? [] : ["Not sent yet"];
  if (def.completion === "step") {
    const step = state.steps?.[def.key];
    if (!step) return null;
    return step.done ? [] : step.missing.length ? step.missing : ["Not finished"];
  }
  // A field with its own rule is its own task, so it does not hold up the section.
  const own = (def.fieldDefs || []).filter((f) => f.tracked && !targets.has(targetKey(def.key, f.key)));
  if (!own.length) return null;
  return own.filter((f) => !fieldIsFilled(f, state)).map((f) => f.label);
}

/** Null = there is nothing to wait for (an optional field such as Discount). */
export function targetProgress(
  entityType: WorkflowEntityType,
  target: Pick<RuleTarget, "sectionKey" | "fieldKey">,
  targets: TargetMap,
  state: RecordState
): TargetProgress | null {
  const defs = ENTITY_SECTIONS[entityType] || [];
  if (target.sectionKey === FULL_PAGE_SECTION_KEY) {
    const missing: string[] = [];
    let counted = false;
    for (const def of defs) {
      if (targets.has(targetKey(def.key))) continue;
      const m = sectionMissing(def, targets, state);
      if (!m) continue;
      counted = true;
      if (m.length) missing.push(def.label);
    }
    return counted ? { complete: missing.length === 0, missing } : null;
  }

  const def = defs.find((d) => d.key === target.sectionKey);
  if (!def) return null;
  if (target.fieldKey) {
    const field = def.fieldDefs?.find((f) => f.key === target.fieldKey);
    if (!field?.tracked) return null;
    const filled = fieldIsFilled(field, state);
    return { complete: filled, missing: filled ? [] : [field.label] };
  }
  if (def.completion === "manual") return { complete: false, missing: ["Mark done when finished"] };
  const missing = sectionMissing(def, targets, state);
  return missing ? { complete: missing.length === 0, missing } : null;
}
