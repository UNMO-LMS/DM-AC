import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import {
  workflowService,
  type SectionCatalogItem,
  type TransitionRule,
  type WorkflowTag,
} from "../../api/workflowService";
import { showConfirmModal } from "../ui/ConfirmModal";

const CATEGORY_LABELS: Record<string, string> = {
  customer: "Customers",
  quotation: "Quotation",
  sales_order: "Sale Order",
  purchase_order: "Purchase Order",
  sales_invoice: "Sales Invoice",
  contract: "Contract Review",
};

const STATUS_OPTIONS = ["draft", "ready", "pending", "approved", "in_progress", "completed", "cancelled", "sent"];

const STRATEGY_OPTIONS = [
  { value: "fields_non_empty", label: "Required fields non-empty (one section)" },
  { value: "all_sections_complete", label: "All selected sections complete" },
  { value: "has_line_items", label: "Has line items" },
  { value: "has_attachment", label: "Has attachment" },
];

function parseStrategyConfig(raw?: string | null): { sectionKey?: string; sectionKeys?: string[] } {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.sectionKeys)) {
      return { sectionKeys: parsed.sectionKeys.map(String) };
    }
    if (parsed.sectionKey) {
      return { sectionKey: String(parsed.sectionKey) };
    }
  } catch {
    /* ignore */
  }
  return {};
}

function formatStrategyConfig(strategy: string, sectionKey: string, sectionKeys: string[]): string {
  if (strategy === "all_sections_complete") {
    return JSON.stringify({ sectionKeys });
  }
  if (strategy === "fields_non_empty" || strategy === "has_section_complete") {
    return JSON.stringify({ sectionKey });
  }
  return JSON.stringify({});
}

function strategyLabel(key: string) {
  return STRATEGY_OPTIONS.find((o) => o.value === key)?.label || key.replace(/_/g, " ");
}

function sectionLabelFromCatalog(
  catalog: Record<string, SectionCatalogItem[]>,
  entityType: string,
  key: string
) {
  return catalog[entityType]?.find((s) => s.key === key)?.label || key.replace(/_/g, " ");
}

function ruleSummary(
  rule: TransitionRule,
  catalog: Record<string, SectionCatalogItem[]>
): string {
  const cfg = parseStrategyConfig(rule.strategyConfig);
  const sectionSummary = cfg.sectionKeys?.length
    ? cfg.sectionKeys.map((k) => sectionLabelFromCatalog(catalog, rule.entityType, k)).join(" + ")
    : cfg.sectionKey
      ? sectionLabelFromCatalog(catalog, rule.entityType, cfg.sectionKey)
      : null;
  const base = strategyLabel(rule.completionStrategyKey);
  return sectionSummary ? `${base} · ${sectionSummary}` : base;
}

function tagNamesForRule(rule: TransitionRule, tags: WorkflowTag[]) {
  if (!rule.notifyTagIds) return [];
  const ids = String(rule.notifyTagIds)
    .split(",")
    .map(Number)
    .filter(Boolean);
  return ids.map((id) => tags.find((t) => t.id === id)?.name).filter(Boolean) as string[];
}

export function StatusTransitionPanel({
  tags,
  sectionsCatalog,
  rules,
  onSaved,
}: {
  tags: WorkflowTag[];
  sectionsCatalog: Record<string, SectionCatalogItem[]>;
  rules: TransitionRule[];
  onSaved: () => Promise<void>;
}) {
  const categories = Object.keys(sectionsCatalog);
  const [entityType, setEntityType] = useState(categories[0] || "customer");
  const [sectionKey, setSectionKey] = useState("");
  const [sectionKeys, setSectionKeys] = useState<string[]>([]);
  const [fromStatus, setFromStatus] = useState("draft");
  const [toStatus, setToStatus] = useState("ready");
  const [strategy, setStrategy] = useState("fields_non_empty");
  const [description, setDescription] = useState("");
  const [notifyTagIds, setNotifyTagIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);

  const sections = sectionsCatalog[entityType] || [];
  const visibleSections = sections.filter((s) => s.key !== "_full_page");

  const filteredRules = useMemo(
    () => rules.filter((r) => r.entityType === entityType),
    [rules, entityType]
  );

  useEffect(() => {
    if (visibleSections.length && !visibleSections.find((s) => s.key === sectionKey)) {
      setSectionKey(visibleSections[0]?.key || "");
    }
  }, [entityType, visibleSections, sectionKey]);

  const loadRule = (rule: TransitionRule) => {
    setEditingRuleId(rule.id);
    setEntityType(rule.entityType);
    setFromStatus(rule.fromStatus);
    setToStatus(rule.toStatus);
    setStrategy(rule.completionStrategyKey);
    setDescription(rule.notificationMessage || "");
    const cfg = parseStrategyConfig(rule.strategyConfig);
    if (cfg.sectionKeys?.length) {
      setSectionKeys(cfg.sectionKeys);
    } else if (cfg.sectionKey) {
      setSectionKey(cfg.sectionKey);
      setSectionKeys([cfg.sectionKey]);
    } else {
      setSectionKeys([]);
    }
    if (rule.notifyTagIds) {
      setNotifyTagIds(
        String(rule.notifyTagIds)
          .split(",")
          .map(Number)
          .filter(Boolean)
      );
    } else {
      setNotifyTagIds([]);
    }
  };

  const resetForm = (nextEntityType?: string) => {
    const et = nextEntityType ?? entityType;
    setEditingRuleId(null);
    setFromStatus("draft");
    setToStatus("ready");
    setStrategy(et === "quotation" ? "all_sections_complete" : "fields_non_empty");
    setDescription("");
    setNotifyTagIds([]);
    setSectionKeys([]);
    if (nextEntityType) setEntityType(nextEntityType);
    const nextSections = (sectionsCatalog[et] || []).filter((s) => s.key !== "_full_page");
    setSectionKey(nextSections[0]?.key || "");
    if (et === "quotation" && nextSections.length >= 2) {
      setSectionKeys(nextSections.slice(0, 2).map((s) => s.key));
    }
  };

  useEffect(() => {
    if (strategy === "all_sections_complete" && sectionKeys.length === 0 && visibleSections.length >= 2) {
      setSectionKeys(visibleSections.slice(0, 2).map((s) => s.key));
    }
  }, [strategy, visibleSections, sectionKeys.length]);

  const toggleSectionKey = (key: string) => {
    setSectionKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const save = async () => {
    if (strategy === "all_sections_complete" && sectionKeys.length < 2) {
      toast.error("Select at least two sections for the all-sections-complete strategy.");
      return;
    }

    const duplicate = rules.find(
      (r) =>
        r.entityType === entityType &&
        r.fromStatus === fromStatus &&
        r.toStatus === toStatus &&
        r.id !== editingRuleId
    );
    if (duplicate) {
      toast.error(
        `A rule for ${fromStatus} → ${toStatus} already exists. Edit it from the list below or delete it first.`
      );
      return;
    }

    setSaving(true);
    try {
      const keysForSave =
        strategy === "all_sections_complete" ? sectionKeys : sectionKey ? [sectionKey] : [];

      await workflowService.upsertTransitionRule({
        id: editingRuleId ?? undefined,
        entityType,
        fromStatus,
        toStatus,
        completionStrategyKey: strategy,
        strategyConfig: formatStrategyConfig(strategy, sectionKey, keysForSave),
        notificationMessage: description || `${entityType} ${fromStatus} → ${toStatus}`,
        notifyTagIds: notifyTagIds,
      });
      toast.success(editingRuleId ? "Rule updated" : "Rule added");
      setEditingRuleId(null);
      await onSaved();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const deleteRule = (rule: TransitionRule) => {
    showConfirmModal({
      title: "Delete transition rule?",
      message: `Remove ${CATEGORY_LABELS[rule.entityType] || rule.entityType}: ${rule.fromStatus} → ${rule.toStatus}?`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        setDeletingId(rule.id);
        try {
          await workflowService.deleteTransitionRule(rule.id);
          toast.success("Rule deleted");
          if (editingRuleId === rule.id) resetForm(rule.entityType);
          await onSaved();
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to delete");
        } finally {
          setDeletingId(null);
        }
      },
    });
  };

  const isEditing = editingRuleId != null;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4 text-xs text-blue-900">
        <p className="font-semibold mb-1">Section unlock vs status transition</p>
        <p className="text-blue-800/90 leading-relaxed">
          <strong>Status transitions</strong> (below) change record status when conditions are met — e.g. Draft →
          Ready when Quotation Information + Timeline are complete.{" "}
          <strong>Section unlock</strong> (separate, built-in for quotations) controls when{" "}
          <em>Quotation Items</em> becomes editable — it unlocks only after both Information and Timeline sections
          are complete on that quotation.
        </p>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-sm font-bold text-gray-900">
              {isEditing ? "Edit transition rule" : "Add transition rule"}
            </h2>
            <p className="text-xs text-gray-500 mt-0.5 max-w-3xl">
              Each rule is one step in the flow (e.g. Draft → Ready, then Ready → Pending). Add as many rules as
              you need for the selected category.
            </p>
          </div>
          {isEditing && (
            <button
              type="button"
              onClick={() => resetForm()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 bg-white hover:bg-gray-50 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              New rule instead
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">Select Category</label>
            <div className="relative">
              <select
                value={entityType}
                onChange={(e) => resetForm(e.target.value)}
                className="w-full h-9 px-3 pr-8 rounded-lg border border-gray-200 appearance-none bg-white text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-[#A00000]/20 focus:border-[#A00000]"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c] || c}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
            </div>
          </div>

          {strategy === "all_sections_complete" ? (
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Sections required for transition
              </label>
              <div className="flex flex-wrap gap-1.5">
                {visibleSections.map((s) => {
                  const on = sectionKeys.includes(s.key);
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => toggleSectionKey(s.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        on
                          ? "bg-[#A00000] text-white border-[#A00000]"
                          : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-gray-500 mt-1.5">
                All selected sections must have their required fields filled before the status changes.
              </p>
            </div>
          ) : strategy === "fields_non_empty" ? (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Select Section</label>
              <div className="relative">
                <select
                  value={sectionKey}
                  onChange={(e) => setSectionKey(e.target.value)}
                  className="w-full h-9 px-3 pr-8 rounded-lg border border-gray-200 appearance-none bg-white text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-[#A00000]/20 focus:border-[#A00000]"
                >
                  {visibleSections.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              </div>
            </div>
          ) : null}

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">From Status</label>
            <div className="relative">
              <select
                value={fromStatus}
                onChange={(e) => setFromStatus(e.target.value)}
                className="w-full h-9 px-3 pr-8 rounded-lg border border-gray-200 appearance-none bg-white text-xs text-gray-900 capitalize focus:outline-none focus:ring-1 focus:ring-[#A00000]/20 focus:border-[#A00000]"
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">To Status</label>
            <div className="relative">
              <select
                value={toStatus}
                onChange={(e) => setToStatus(e.target.value)}
                className="w-full h-9 px-3 pr-8 rounded-lg border border-gray-200 appearance-none bg-white text-xs text-gray-900 capitalize focus:outline-none focus:ring-1 focus:ring-[#A00000]/20 focus:border-[#A00000]"
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">Completion Strategy</label>
            <div className="relative">
              <select
                value={strategy}
                onChange={(e) => setStrategy(e.target.value)}
                className="w-full h-9 px-3 pr-8 rounded-lg border border-gray-200 appearance-none bg-white text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-[#A00000]/20 focus:border-[#A00000]"
              >
                {STRATEGY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">Description (Optional)</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description"
              className="w-full h-9 px-3 rounded-lg border border-gray-200 text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-[#A00000]/20 focus:border-[#A00000]"
            />
          </div>
        </div>

        <div className="mb-5">
          <p className="text-xs font-semibold text-gray-700 mb-1.5">Notify tags</p>
          <div className="flex flex-wrap gap-1.5">
            {tags.map((t) => {
              const on = notifyTagIds.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() =>
                    setNotifyTagIds((prev) =>
                      on ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                    )
                  }
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                    on ? "bg-[#A00000] text-white border-[#A00000]" : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
                  }`}
                >
                  {t.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end gap-2.5">
          <button
            type="button"
            onClick={() => resetForm()}
            className="px-4 py-2 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 bg-white hover:bg-gray-50 transition-colors"
          >
            Clear form
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void save()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#A00000] text-white text-xs font-semibold hover:bg-[#800000] disabled:opacity-50 transition-colors"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            {isEditing ? "Update rule" : "Add rule"}
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 h-11 bg-gray-50/80 border-b border-gray-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-bold text-gray-900">
              Saved rules — {CATEGORY_LABELS[entityType] || entityType}
            </h3>
          </div>
        </div>

        {filteredRules.length === 0 ? (
          <div className="px-5 py-8 text-center text-gray-400 text-xs">
            No rules for {CATEGORY_LABELS[entityType] || entityType} yet. Use the form above to add a rule.
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {filteredRules.map((r) => {
              const notifyNames = tagNamesForRule(r, tags);
              const active = editingRuleId === r.id;
              return (
                <div
                  key={r.id}
                  className={`px-5 py-3 flex flex-wrap items-center gap-3 ${active ? "bg-red-50/30" : "hover:bg-gray-50/50"}`}
                >
                  <div className="flex-1 min-w-[200px]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-gray-100 text-[11px] font-bold capitalize text-gray-700">
                        {r.fromStatus}
                      </span>
                      <span className="text-gray-400 text-xs">→</span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#A00000]/10 text-[11px] font-bold capitalize text-[#A00000]">
                        {r.toStatus}
                      </span>
                      {active ? (
                        <span className="text-[11px] font-semibold text-[#A00000]">Editing</span>
                      ) : null}
                    </div>
                    <p className="text-xs text-gray-600 mt-1">{ruleSummary(r, sectionsCatalog)}</p>
                    {notifyNames.length > 0 ? (
                      <p className="text-[11px] text-gray-400 mt-0.5">Notify: {notifyNames.join(", ")}</p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => loadRule(r)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === r.id}
                      onClick={() => deleteRule(r)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-100 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50 transition-colors"
                    >
                      {deletingId === r.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {entityType === "quotation" && filteredRules.length > 0 && filteredRules.length < 2 && (
        <div className="rounded-xl border border-amber-100 bg-amber-50 p-4 text-xs text-amber-900">
          <p className="font-semibold mb-1">Tip: add your second quotation rule</p>
          <p>
            Click <strong>Add new rule</strong>, set <strong>From: ready</strong> → <strong>To: pending</strong>,
            strategy <strong>Has line items</strong>, and notify Sales/Admin — so the quotation moves to Pending
            after items are added.
          </p>
        </div>
      )}
    </div>
  );
}
