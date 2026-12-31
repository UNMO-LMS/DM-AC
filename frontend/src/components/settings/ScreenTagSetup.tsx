import { useEffect, useMemo, useState, type ComponentType } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Layers,
  Loader2,
  Lock,
  MonitorSmartphone,
  Plus,
  ShieldAlert,
  Tag as TagIcon,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  workflowService,
  type ScreenCatalog,
  type ScreenSection,
  type SectionRule,
  type TagSupport,
  type WorkflowEnforcementMode,
  type WorkflowTag,
} from "../../api/workflowService";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import type { SetupApi } from "../workflow/TagGate";
import { QuotationSetupMirror } from "./QuotationSetupMirror";
import { CustomerSetupMirror } from "./CustomerSetupMirror";
import { VendorSetupMirror } from "./VendorSetupMirror";
import { RfqSetupMirror } from "./RfqSetupMirror";
import { PurchaseOrderSetupMirror } from "./PurchaseOrderSetupMirror";
import { SalesOrderSetupMirror } from "./SalesOrderSetupMirror";

/** Screens whose setup page is the real screen with sample data. */
const MIRRORS: Record<string, ComponentType<{ setup: SetupApi }>> = {
  quotation: QuotationSetupMirror,
  sales_order: SalesOrderSetupMirror,
  purchase_order: PurchaseOrderSetupMirror,
  customer: CustomerSetupMirror,
  vendor: VendorSetupMirror,
  rfq: RfqSetupMirror,
};

const PAGE_KEY = "_full_page";

type Target = { sectionKey: string; fieldKey: string };
const keyOf = (t: Target) => `${t.sectionKey}.${t.fieldKey}`;

const SUPPORT_INFO: Record<TagSupport, { label: string; tone: string; text: string }> = {
  full: {
    label: "Live",
    tone: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    text: "Tag the whole page, a container or a single field. Tagged work goes to the first available person in My Work. You can warn or lock.",
  },
  sections: {
    label: "Warn only",
    tone: "bg-amber-50 text-amber-700 ring-amber-200",
    text: "Tag the whole page or a container. People outside the tag are warned on save and the tag is told. Field tags and locks come with the full rollout.",
  },
  planned: {
    label: "Coming next",
    tone: "bg-gray-100 text-gray-500 ring-gray-200",
    text: "This screen does not check tags yet. You can see its layout, and tagging opens once it is rolled out.",
  },
};

const SUPPORT_ORDER: TagSupport[] = ["full", "sections", "planned"];

function TagChip({ name, muted, locked }: { name: string; muted?: boolean; locked?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 h-5 px-2 rounded-full text-[10px] font-semibold ring-1 whitespace-nowrap ${
        muted ? "bg-gray-50 text-gray-500 ring-gray-200" : "bg-red-50 text-[#A00000] ring-red-200"
      }`}
    >
      {locked ? <Lock className="w-2.5 h-2.5" /> : <TagIcon className="w-2.5 h-2.5" />}
      {name}
    </span>
  );
}

type Props = {
  tags: WorkflowTag[];
};

export function ScreenTagSetup({ tags }: Props) {
  const [catalog, setCatalog] = useState<ScreenCatalog | null>(null);
  const [rules, setRules] = useState<SectionRule[]>([]);
  const [entity, setEntity] = useState("quotation");
  const [activeTab, setActiveTab] = useState<string>("");
  const [editing, setEditing] = useState<Target | null>(null);

  const loadRules = async () => {
    try {
      setRules(await workflowService.listSectionRules());
    } catch {
      setRules([]);
    }
  };

  useEffect(() => {
    workflowService
      .screenCatalog()
      .then(setCatalog)
      .catch(() => toast.error("Could not load screens"));
    void loadRules();
  }, []);

  const support: TagSupport = catalog?.support[entity] || "planned";
  const sections = useMemo(
    () => (catalog?.sections[entity] || []).filter((s) => s.key !== PAGE_KEY),
    [catalog, entity]
  );
  const tabs = useMemo(() => {
    const list: string[] = [];
    for (const s of sections) {
      const t = s.layout?.tab || "Sections";
      if (!list.includes(t)) list.push(t);
    }
    return list;
  }, [sections]);

  useEffect(() => {
    setActiveTab(tabs[0] || "");
    setEditing(null);
  }, [entity, tabs.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  const ruleMap = useMemo(() => {
    const m = new Map<string, SectionRule>();
    for (const r of rules) {
      if (r.entityType === entity) m.set(`${r.sectionKey}.${r.fieldKey || ""}`, r);
    }
    return m;
  }, [rules, entity]);

  const countByEntity = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rules) m.set(r.entityType, (m.get(r.entityType) || 0) + 1);
    return m;
  }, [rules]);

  /** The rule that actually applies, and where it comes from. */
  const effective = (t: Target): { rule: SectionRule; from: "own" | "section" | "page" } | null => {
    const own = ruleMap.get(keyOf(t));
    if (own) return { rule: own, from: "own" };
    if (t.fieldKey) {
      const sec = ruleMap.get(`${t.sectionKey}.`);
      if (sec) return { rule: sec, from: "section" };
    }
    if (t.sectionKey !== PAGE_KEY) {
      const page = ruleMap.get(`${PAGE_KEY}.`);
      if (page) return { rule: page, from: "page" };
    }
    return null;
  };

  const sectionLabel = (key: string) =>
    key === PAGE_KEY ? "Whole page" : sections.find((s) => s.key === key)?.label || key;
  const targetName = (t: Target) => {
    const sec = sections.find((s) => s.key === t.sectionKey);
    const field = sec?.fields?.find((f) => f.key === t.fieldKey);
    return field ? `${sectionLabel(t.sectionKey)} › ${field.label}` : sectionLabel(t.sectionKey);
  };

  const canEdit = support !== "planned";
  const canTagFields = support === "full";

  const visible = sections.filter((s) => (s.layout?.tab || "Sections") === activeTab);
  const left = visible.filter((s) => s.layout?.column === "left");
  const right = visible.filter((s) => s.layout?.column === "right");
  const full = visible.filter((s) => !s.layout || s.layout.column === "full");

  const groupedScreens = useMemo(() => {
    const keys = Object.keys(catalog?.sections || {});
    return SUPPORT_ORDER.map((level) => ({
      level,
      items: keys.filter((k) => (catalog?.support[k] || "planned") === level),
    })).filter((g) => g.items.length);
  }, [catalog]);

  if (!catalog) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-12 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#A00000]" />
      </div>
    );
  }

  const renderSection = (s: ScreenSection) => {
    const t = { sectionKey: s.key, fieldKey: "" };
    const eff = effective(t);
    const own = eff?.from === "own";
    return (
      <div
        key={s.key}
        className={`rounded-xl border bg-white transition-shadow ${
          own ? "border-[#A00000]/40 shadow-[0_0_0_3px_rgba(160,0,0,0.06)]" : "border-gray-200"
        }`}
      >
        <button
          type="button"
          disabled={!canEdit}
          onClick={() => setEditing(t)}
          className="group w-full flex items-center gap-2 px-4 py-3 border-b border-gray-100 text-left hover:bg-gray-50/70 disabled:cursor-default rounded-t-xl"
        >
          <span className="text-[13px] font-bold text-gray-900 flex-1 truncate">{s.label}</span>
          <span className="flex flex-wrap gap-1 justify-end">
            {eff ? (
              eff.rule.requiredTagNames.map((n) => (
                <TagChip
                  key={n}
                  name={eff.from === "own" ? n : `${n} · page`}
                  muted={!own}
                  locked={eff.rule.enforcementMode === "strict"}
                />
              ))
            ) : canEdit ? (
              <span className="text-[10px] text-gray-400 group-hover:text-[#A00000] inline-flex items-center gap-1">
                <Plus className="w-3 h-3" /> Assign tag
              </span>
            ) : null}
          </span>
        </button>
        <div className="p-3 space-y-1.5">
          {(s.fields || []).length === 0 ? (
            <p className="text-[11px] text-gray-400 px-1 py-2">
              {s.finishedWhen
                ? `Finished when: ${s.finishedWhen}`
                : s.key.includes("send")
                ? "Composing and sending the quotation email."
                : s.key.includes("bom")
                  ? "Bill of materials and routing for each line item."
                  : "No separate fields."}
            </p>
          ) : (
            (s.fields || []).map((f) => {
              const ft = { sectionKey: s.key, fieldKey: f.key };
              const ownField = ruleMap.get(keyOf(ft));
              return (
                <div
                  key={f.key}
                  className={`group/field flex items-center gap-2 rounded-lg px-2 py-1.5 ${
                    ownField ? "bg-red-50/60 ring-1 ring-red-100" : "hover:bg-gray-50"
                  }`}
                >
                  <span className="w-36 shrink-0 text-[11px] font-medium text-gray-600 truncate">{f.label}</span>
                  <span
                    className={`flex-1 rounded-md border border-dashed border-gray-200 bg-gray-50/50 ${
                      f.type === "textarea" || f.type === "table" ? "h-9" : "h-6"
                    }`}
                  />
                  {ownField ? (
                    <button type="button" onClick={() => setEditing(ft)} className="flex gap-1">
                      {ownField.requiredTagNames.map((n) => (
                        <TagChip key={n} name={n} locked={ownField.enforcementMode === "strict"} />
                      ))}
                    </button>
                  ) : canTagFields ? (
                    <button
                      type="button"
                      onClick={() => setEditing(ft)}
                      className="opacity-0 group-hover/field:opacity-100 focus:opacity-100 text-[10px] font-semibold text-[#A00000] inline-flex items-center gap-0.5"
                    >
                      <Plus className="w-3 h-3" /> Tag field
                    </button>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  };

  const pageRule = ruleMap.get(`${PAGE_KEY}.`);

  const setupApi: SetupApi = {
    ruleFor: (sectionKey, fieldKey) => {
      const e = effective({ sectionKey, fieldKey });
      if (!e) return null;
      return { names: e.rule.requiredTagNames, strict: e.rule.enforcementMode === "strict", from: e.from };
    },
    onPick: (t) => setEditing({ sectionKey: t.sectionKey, fieldKey: t.fieldKey }),
    selectedKey: editing ? keyOf(editing) : null,
  };
  const Mirror = MIRRORS[entity];
  const useMirror = Boolean(Mirror);

  return (
    <div className="space-y-4">
      {/* Screens */}
      <nav className="bg-white rounded-xl border border-gray-200 p-2 flex flex-wrap items-center gap-x-5 gap-y-2">
        {groupedScreens.map((g) => (
          <div key={g.level} className="flex flex-wrap items-center gap-1">
            <p className="px-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400">
              {SUPPORT_INFO[g.level].label}
            </p>
            {g.items.map((k) => {
              const active = k === entity;
              const n = countByEntity.get(k) || 0;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setEntity(k)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-left text-xs font-semibold transition-colors ${
                    active ? "bg-[#A00000] text-white" : "text-gray-700 hover:bg-gray-100"
                  }`}
                >
                  <MonitorSmartphone className={`w-3.5 h-3.5 ${active ? "text-white" : "text-gray-400"}`} />
                  <span className="truncate">{catalog.categoryLabels[k] || k}</span>
                  {n > 0 && (
                    <span
                      className={`text-[10px] px-1.5 rounded-full ${active ? "bg-white/20" : "bg-red-50 text-[#A00000]"}`}
                    >
                      {n}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Screen mirror */}
      <section className="space-y-4 min-w-0">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-gray-900">{catalog.categoryLabels[entity] || entity}</h2>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ring-1 ${SUPPORT_INFO[support].tone}`}>
              {SUPPORT_INFO[support].label}
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1 max-w-3xl">{SUPPORT_INFO[support].text}</p>

          <button
            type="button"
            disabled={!canEdit}
            onClick={() => setEditing({ sectionKey: PAGE_KEY, fieldKey: "" })}
            className={`mt-3 w-full flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors disabled:cursor-default ${
              pageRule ? "border-[#A00000]/40 bg-red-50/40" : "border-dashed border-gray-300 hover:border-[#A00000]/50"
            }`}
          >
            <Layers className="w-4 h-4 text-[#A00000]" />
            <span className="flex-1">
              <span className="block text-xs font-bold text-gray-900">Whole page</span>
              <span className="block text-[11px] text-gray-500">
                Applies to every container below unless it has its own tag.
              </span>
            </span>
            <span className="flex flex-wrap gap-1">
              {pageRule ? (
                pageRule.requiredTagNames.map((n) => (
                  <TagChip key={n} name={n} locked={pageRule.enforcementMode === "strict"} />
                ))
              ) : canEdit ? (
                <span className="text-[11px] font-semibold text-[#A00000] inline-flex items-center gap-1">
                  <Plus className="w-3 h-3" /> Assign tag
                </span>
              ) : null}
            </span>
          </button>
        </div>

        {useMirror && (
          <p className="text-xs text-gray-500 -mb-1">
            This is the real {(catalog.categoryLabels[entity] || "").toLowerCase() || "record"} screen with sample data. Hover a card or a field and click it to choose who owns it.
          </p>
        )}
        {Mirror && <Mirror setup={setupApi} />}

        {!useMirror && tabs.length > 1 && (
          <div className="flex gap-1 border-b border-gray-200">
            {tabs.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setActiveTab(t)}
                className={`h-8 px-4 rounded-t-lg text-xs font-semibold ${
                  t === activeTab ? "bg-white border border-b-white border-gray-200 -mb-px text-gray-900" : "text-gray-500 hover:text-gray-800"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        )}

        <div className={`${support === "planned" ? "opacity-60" : ""} ${useMirror ? "hidden" : ""}`}>
          {left.length || right.length ? (
            <div className="grid grid-cols-1 xl:grid-cols-[1.4fr_1fr] gap-4 items-start">
              <div className="space-y-4">{left.map(renderSection)}</div>
              <div className="space-y-4">{right.map(renderSection)}</div>
            </div>
          ) : null}
          {full.length ? (
            <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${left.length || right.length ? "mt-4" : ""}`}>
              {full.map(renderSection)}
            </div>
          ) : null}
        </div>

        {support === "sections" && (
          <SectionOrderEditor entityType={entity} sections={sections} />
        )}
      </section>

      {editing &&
        createPortal(
          <RuleDrawer
            key={keyOf(editing)}
            entityType={entity}
            target={editing}
            title={targetName(editing)}
            tags={tags}
            own={ruleMap.get(keyOf(editing)) || null}
            inherited={(() => {
              const e = effective(editing);
              return e && e.from !== "own" ? { rule: e.rule, from: e.from } : null;
            })()}
            allowLock={support === "full"}
            onClose={() => setEditing(null)}
            onSaved={async () => {
              await loadRules();
              setEditing(null);
            }}
          />,
          document.body
        )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function RuleDrawer({
  entityType,
  target,
  title,
  tags,
  own,
  inherited,
  allowLock,
  onClose,
  onSaved,
}: {
  entityType: string;
  target: Target;
  title: string;
  tags: WorkflowTag[];
  own: SectionRule | null;
  inherited: { rule: SectionRule; from: "section" | "page" } | null;
  allowLock: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [selected, setSelected] = useState<number[]>(own?.requiredTagIds || []);
  const [mode, setMode] = useState<WorkflowEnforcementMode>(own?.enforcementMode || "warn");
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const filtered = tags.filter((t) => t.name.toLowerCase().includes(query.trim().toLowerCase()));

  const save = async (ids: number[]) => {
    setSaving(true);
    try {
      await workflowService.setSectionTags({
        entityType,
        sectionKey: target.sectionKey,
        fieldKey: target.fieldKey,
        enforcementMode: allowLock ? mode : "warn",
        requiredTagIds: ids,
      });
      toast.success(ids.length ? "Tag saved. Open records are being updated." : "Tag removed");
      await onSaved();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1000] flex justify-end bg-black/30 backdrop-blur-[1px]" onMouseDown={onClose}>
      <div
        className="h-full w-full max-w-md bg-white shadow-2xl flex flex-col animate-in slide-in-from-right duration-200"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-gray-100 flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-red-50 flex items-center justify-center shrink-0">
            <TagIcon className="w-4 h-4 text-[#A00000]" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
              {target.fieldKey ? "Field" : target.sectionKey === PAGE_KEY ? "Page" : "Container"}
            </p>
            <h3 className="text-sm font-bold text-gray-900 truncate">{title}</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-md text-gray-400 hover:bg-gray-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {inherited && !own && (
            <div className="rounded-lg bg-gray-50 border border-gray-200 p-3 text-[11px] text-gray-600">
              Right now this follows the {inherited.from === "page" ? "whole page" : "container"} tag:{" "}
              <b>{inherited.rule.requiredTagNames.join(", ")}</b>. Pick tags below to give it its own owner.
            </div>
          )}

          <div>
            <p className="text-xs font-bold text-gray-800 mb-2">Who owns it</p>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tags…"
              className="w-full h-8 px-3 mb-2 rounded-lg border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
            />
            <div className="space-y-1.5">
              {filtered.map((t) => {
                const on = selected.includes(t.id);
                const members = [...t.members].sort((a, b) => a.priorityOrder - b.priorityOrder);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelected((p) => (on ? p.filter((x) => x !== t.id) : [...p, t.id]))}
                    className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${
                      on ? "border-[#A00000] bg-red-50/50" : "border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center ${
                          on ? "bg-[#A00000] border-[#A00000]" : "border-gray-300"
                        }`}
                      >
                        {on && <Check className="w-3 h-3 text-white" />}
                      </span>
                      <span className="text-xs font-semibold text-gray-900 flex-1">{t.name}</span>
                      <span className="text-[10px] text-gray-400">
                        {members.length} {members.length === 1 ? "person" : "people"}
                      </span>
                    </div>
                    {members.length > 0 && (
                      <div className="mt-1.5 ml-6 flex flex-wrap gap-x-3 gap-y-1">
                        {members.slice(0, 4).map((m, i) => (
                          <span key={m.id} className="inline-flex items-center gap-1 text-[10px] text-gray-600">
                            <span className="font-bold text-[#A00000]">#{i + 1}</span>
                            <EmployeeAvatar
                              name={m.employee?.name || "Employee"}
                              avatarUrl={m.employee?.avatarUrl}
                              avatarPresetId={m.employee?.avatarPresetId}
                              size="xs"
                            />
                            {m.employee?.name || "Employee"}
                          </span>
                        ))}
                        {members.length > 4 && (
                          <span className="text-[10px] text-gray-400">+{members.length - 4}</span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
              {!filtered.length && <p className="text-[11px] text-gray-400">No tags match.</p>}
            </div>
            {selected.length > 1 && (
              <p className="mt-2 text-[11px] text-gray-500">
                Anyone in these tags may edit it. New work goes to the first available person of{" "}
                <b>{tags.find((t) => t.id === selected[0])?.name}</b>.
              </p>
            )}
          </div>

          <div>
            <p className="text-xs font-bold text-gray-800 mb-2">People outside the tag</p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  {
                    v: "warn",
                    icon: ShieldAlert,
                    title: "Warn",
                    text: "Ask “Do you really want to edit?”, save, and tell the tag who edited.",
                  },
                  {
                    v: "strict",
                    icon: Lock,
                    title: "Lock",
                    text: "Read only. They can ask the tag for the change.",
                  },
                ] as const
              ).map((o) => {
                const disabled = o.v === "strict" && !allowLock;
                const on = mode === o.v;
                return (
                  <button
                    key={o.v}
                    type="button"
                    disabled={disabled}
                    onClick={() => setMode(o.v)}
                    className={`rounded-lg border p-3 text-left transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                      on ? "border-[#A00000] bg-red-50/50" : "border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <o.icon className={`w-4 h-4 mb-1 ${on ? "text-[#A00000]" : "text-gray-400"}`} />
                    <p className="text-xs font-bold text-gray-900">{o.title}</p>
                    <p className="text-[10px] text-gray-500 mt-0.5 leading-snug">{o.text}</p>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[10px] text-gray-400">
              Tag members working on someone else’s turn are always warned, never locked.
              {!allowLock && " Lock is not available on this screen yet."}
            </p>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-gray-100 flex items-center gap-2">
          {own && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void save([])}
              className="px-3 py-2 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              Remove tag
            </button>
          )}
          <div className="flex-1" />
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || !selected.length}
            onClick={() => void save(selected)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#A00000] text-white text-xs font-semibold hover:bg-[#800000] disabled:opacity-50"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

/** Screens still on the step-by-step flow hand work on in this order. */
function SectionOrderEditor({ entityType, sections }: { entityType: string; sections: ScreenSection[] }) {
  const [order, setOrder] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    workflowService
      .getSectionSequence(entityType)
      .then((seq) => {
        if (cancelled) return;
        const known = sections.map((s) => s.key);
        setOrder([...seq.filter((k) => known.includes(k)), ...known.filter((k) => !seq.includes(k))]);
      })
      .catch(() => !cancelled && setOrder(sections.map((s) => s.key)));
    return () => {
      cancelled = true;
    };
  }, [entityType, sections]);

  const move = (i: number, d: -1 | 1) =>
    setOrder((p) => {
      const n = [...p];
      const j = i + d;
      if (j < 0 || j >= n.length) return p;
      [n[i], n[j]] = [n[j]!, n[i]!];
      return n;
    });

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <div className="flex items-center justify-between mb-2">
        <div>
          <p className="text-xs font-bold text-gray-900">Order of work</p>
          <p className="text-[11px] text-gray-500">When one container is finished, the next tag in this order is told.</p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            try {
              await workflowService.saveSectionSequence(entityType, order);
              toast.success("Order saved");
            } catch {
              toast.error("Could not save order");
            } finally {
              setSaving(false);
            }
          }}
          className="px-3 py-1.5 rounded-lg bg-[#A00000] text-white text-xs font-semibold disabled:opacity-50"
        >
          Save order
        </button>
      </div>
      <ol className="space-y-1">
        {order.map((k, i) => (
          <li key={k} className="flex items-center gap-2 rounded-lg border border-gray-100 px-3 py-1.5">
            <span className="w-5 text-[10px] font-bold text-[#A00000]">{i + 1}</span>
            <span className="flex-1 text-xs text-gray-800">{sections.find((s) => s.key === k)?.label || k}</span>
            <button type="button" onClick={() => move(i, -1)} className="p-1 text-gray-400 hover:text-gray-700">
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => move(i, 1)} className="p-1 text-gray-400 hover:text-gray-700">
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
