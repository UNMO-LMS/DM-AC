import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Loader2,
  Lock,
  Plus,
  Search,
  Tags,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  workflowService,
  type SectionCatalogItem,
  type SectionRule,
  type WorkflowEnforcementMode,
  type WorkflowTag,
} from "../../api/workflowService";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { TagNamePill } from "./InlineTagEditPanel";
import type { Employee } from "../../types/employee.types";

type BuilderTarget = {
  entityType: string;
  sectionKey: string;
  fieldKey: string;
  title: string;
  breadcrumb: string;
  kind: "full_page" | "section" | "field";
};

function ruleKey(entityType: string, sectionKey: string, fieldKey = "") {
  return `${entityType}:${sectionKey}:${fieldKey || ""}`;
}

export function WorkflowVisualBuilder({
  tags,
  employees = [],
  sectionsCatalog,
  categoryLabels,
  sectionRules,
  onRulesChange,
  onTagsChange,
}: {
  tags: WorkflowTag[];
  employees?: Employee[];
  sectionsCatalog: Record<string, SectionCatalogItem[]>;
  categoryLabels: Record<string, string>;
  sectionRules: SectionRule[];
  onRulesChange: () => Promise<void>;
  onTagsChange: () => Promise<void>;
}) {
  const modules = useMemo(() => Object.keys(sectionsCatalog), [sectionsCatalog]);
  const [selectedModule, setSelectedModule] = useState<string>(
    sectionsCatalog["quotation"] ? "quotation" : modules[0] || ""
  );
  const [configuredOnly, setConfiguredOnly] = useState(false);
  const [previewEmployeeId, setPreviewEmployeeId] = useState<number | "">("");
  const [activeTabKey, setActiveTabKey] = useState<string>("_all_tabs");
  const [target, setTarget] = useState<BuilderTarget | null>(null);

  // Right panel state
  const [tagSearch, setTagSearch] = useState("");
  const [draftTagIds, setDraftTagIds] = useState<number[]>([]);
  const [draftMode, setDraftMode] = useState<WorkflowEnforcementMode>("warn");
  const [saving, setSaving] = useState(false);

  // Inline create tag
  const [showCreateTag, setShowCreateTag] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [creatingTag, setCreatingTag] = useState(false);
  const [reorderingTagId, setReorderingTagId] = useState<number | null>(null);

  useEffect(() => {
    if (!selectedModule && modules.length) {
      setSelectedModule(sectionsCatalog["quotation"] ? "quotation" : modules[0]);
    }
  }, [modules, selectedModule, sectionsCatalog]);

  useEffect(() => {
    setActiveTabKey("_all_tabs");
    setTarget(null);
  }, [selectedModule]);

  const moduleSections = useMemo(
    () => sectionsCatalog[selectedModule] || [],
    [sectionsCatalog, selectedModule]
  );

  const fullPageSection = useMemo(
    () => moduleSections.find((s) => s.key === "_full_page"),
    [moduleSections]
  );

  const regularSections = useMemo(
    () => moduleSections.filter((s) => s.key !== "_full_page"),
    [moduleSections]
  );

  const tabs = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of regularSections) {
      const tk = s.tabKey || "details";
      const tl = s.tabLabel || "Details";
      if (!map.has(tk)) map.set(tk, tl);
    }
    return [...map.entries()].map(([key, label]) => ({ key, label }));
  }, [regularSections]);

  const visibleSections = useMemo(() => {
    if (activeTabKey === "_all_tabs") return regularSections;
    return regularSections.filter((s) => (s.tabKey || "details") === activeTabKey);
  }, [regularSections, activeTabKey]);

  const ruleMap = useMemo(() => {
    const m = new Map<string, SectionRule>();
    for (const r of sectionRules) {
      m.set(ruleKey(r.entityType, r.sectionKey, r.fieldKey || ""), r);
    }
    return m;
  }, [sectionRules]);

  const openTarget = (next: BuilderTarget) => {
    setTarget(next);
    const existing = ruleMap.get(ruleKey(next.entityType, next.sectionKey, next.fieldKey));
    setDraftTagIds(existing?.requiredTagIds || []);
    setDraftMode(existing?.enforcementMode || "warn");
    setTagSearch("");
    setShowCreateTag(false);
  };

  const toggleDraftTag = (tagId: number) => {
    setDraftTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const applyRule = async (clear = false) => {
    if (!target) return;
    setSaving(true);
    try {
      await workflowService.setSectionTags({
        entityType: target.entityType,
        sectionKey: target.sectionKey,
        fieldKey: target.fieldKey,
        enforcementMode: draftMode,
        requiredTagIds: clear ? [] : draftTagIds,
      });
      toast.success(clear ? "Tag removed" : "Saved");
      await onRulesChange();
      if (clear) setDraftTagIds([]);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateInlineTag = async () => {
    const name = newTagName.trim();
    if (!name) return;
    setCreatingTag(true);
    try {
      const res = await workflowService.createTag(name);
      await onTagsChange();
      if (res?.tag?.id) setDraftTagIds((prev) => [...prev, res.tag!.id]);
      setNewTagName("");
      setShowCreateTag(false);
      toast.success(`Tag "${name}" created`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to create tag");
    } finally {
      setCreatingTag(false);
    }
  };

  const moveMember = async (tag: WorkflowTag, index: number, dir: -1 | 1) => {
    const ordered = [...tag.members].sort((a, b) => a.priorityOrder - b.priorityOrder);
    const swapIdx = index + dir;
    if (swapIdx < 0 || swapIdx >= ordered.length) return;
    [ordered[index], ordered[swapIdx]] = [ordered[swapIdx], ordered[index]];
    setReorderingTagId(tag.id);
    try {
      await workflowService.reorderMembers(
        tag.id,
        ordered.map((m) => m.employeeId)
      );
      await onTagsChange();
    } catch {
      toast.error("Failed to reorder members");
    } finally {
      setReorderingTagId(null);
    }
  };

  const filteredTags = useMemo(() => {
    const q = tagSearch.trim().toLowerCase();
    if (!q) return tags;
    return tags.filter((t) => t.name.toLowerCase().includes(q));
  }, [tags, tagSearch]);

  const selectedTags = useMemo(
    () => tags.filter((t) => draftTagIds.includes(t.id)),
    [tags, draftTagIds]
  );

  const ruleCountsByModule = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of sectionRules) {
      counts[r.entityType] = (counts[r.entityType] || 0) + 1;
    }
    return counts;
  }, [sectionRules]);

  const displayedModules = useMemo(() => {
    if (!configuredOnly) return modules;
    const filtered = modules.filter((m) => (ruleCountsByModule[m] || 0) > 0);
    return filtered.length ? filtered : modules;
  }, [modules, configuredOnly, ruleCountsByModule]);

  const previewEmployeeTagIds = useMemo(() => {
    if (!previewEmployeeId) return null;
    const set = new Set<number>();
    for (const t of tags) {
      if (t.members.some((m) => Number(m.employeeId) === Number(previewEmployeeId))) {
        set.add(t.id);
      }
    }
    return set;
  }, [tags, previewEmployeeId]);

  const getPreviewState = (
    sectionKey: string,
    fieldKey = ""
  ): "editable" | "warn" | "locked" | null => {
    if (!previewEmployeeTagIds) return null;
    const direct = fieldKey
      ? ruleMap.get(ruleKey(selectedModule, sectionKey, fieldKey))
      : undefined;
    const secRule = ruleMap.get(ruleKey(selectedModule, sectionKey, ""));
    const pageRule = ruleMap.get(ruleKey(selectedModule, "_full_page", ""));
    const effective =
      direct && direct.requiredTagIds.length
        ? direct
        : secRule && secRule.requiredTagIds.length
          ? secRule
          : pageRule;
    if (!effective || !effective.requiredTagIds.length) return "editable";
    const hasTag = effective.requiredTagIds.some((id) => previewEmployeeTagIds.has(id));
    if (hasTag) return "editable";
    return effective.enforcementMode === "strict" ? "locked" : "warn";
  };

  const inheritedHint = useMemo(() => {
    if (!target) return null;
    if (target.kind === "field") {
      const sec = ruleMap.get(ruleKey(selectedModule, target.sectionKey, ""));
      if (sec?.requiredTagNames?.length) {
        return `Inherits from Section: ${sec.requiredTagNames.join(", ")}`;
      }
      const page = ruleMap.get(ruleKey(selectedModule, "_full_page", ""));
      if (page?.requiredTagNames?.length) {
        return `Inherits from Whole Page: ${page.requiredTagNames.join(", ")}`;
      }
    } else if (target.kind === "section") {
      const page = ruleMap.get(ruleKey(selectedModule, "_full_page", ""));
      if (page?.requiredTagNames?.length) {
        return `Inherits from Whole Page: ${page.requiredTagNames.join(", ")}`;
      }
    }
    return null;
  }, [target, ruleMap, selectedModule]);

  const moduleLabel = categoryLabels[selectedModule] || selectedModule;
  const fullPageRule = fullPageSection
    ? ruleMap.get(ruleKey(selectedModule, "_full_page", ""))
    : undefined;

  return (
    <div className="space-y-4">
      {/* Clean Header Bar */}
      <div className="bg-white rounded-xl border border-gray-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <label className="text-xs font-semibold text-gray-700">Module</label>
          <select
            value={selectedModule}
            onChange={(e) => setSelectedModule(e.target.value)}
            className="h-9 px-3 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
          >
            {displayedModules.map((m) => (
              <option key={m} value={m}>
                {categoryLabels[m] || m}
                {ruleCountsByModule[m] ? ` (${ruleCountsByModule[m]})` : ""}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={configuredOnly}
              onChange={(e) => setConfiguredOnly(e.target.checked)}
              className="rounded border-gray-300 text-[#A00000] focus:ring-[#A00000]"
            />
            Configured only
          </label>

          {employees.length > 0 && (
            <div className="flex items-center gap-1.5 pl-2 border-l border-gray-200">
              <span className="text-xs text-gray-500">Preview as:</span>
              <select
                value={previewEmployeeId}
                onChange={(e) =>
                  setPreviewEmployeeId(e.target.value ? Number(e.target.value) : "")
                }
                className="h-8 px-2.5 rounded-lg border border-gray-200 bg-white text-xs text-gray-800 focus:outline-none focus:border-[#A00000]"
              >
                <option value="">Admin View (All)</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {tabs.length > 1 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveTabKey("_all_tabs")}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeTabKey === "_all_tabs"
                  ? "bg-[#A00000] text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              All
            </button>
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTabKey(t.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  activeTabKey === t.key
                    ? "bg-[#A00000] text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className={`${target ? "lg:col-span-8" : "lg:col-span-12"} space-y-3`}>
          {/* Full Page Rule */}
          {fullPageSection && (
            <div
              onClick={() =>
                openTarget({
                  entityType: selectedModule,
                  sectionKey: "_full_page",
                  fieldKey: "",
                  title: `Whole ${moduleLabel} Page`,
                  breadcrumb: `${moduleLabel} → Whole Page`,
                  kind: "full_page",
                })
              }
              className={`group cursor-pointer rounded-xl border bg-white px-5 py-3 flex items-center justify-between transition-all ${
                target?.sectionKey === "_full_page"
                  ? "border-[#A00000] ring-2 ring-[#A00000]/15"
                  : "border-gray-200 hover:border-[#A00000]/50"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Tags className="w-4 h-4 text-[#A00000]" />
                <span className="text-xs font-semibold text-gray-900">
                  Whole {moduleLabel} Page
                </span>
                <span className="text-xs text-gray-400 hidden sm:inline">
                  (applies to all sections unless overridden)
                </span>
              </div>
              <div className="flex items-center gap-2">
                {fullPageRule?.requiredTagNames?.length ? (
                  <SimpleRulePill
                    names={fullPageRule.requiredTagNames}
                    mode={fullPageRule.enforcementMode}
                  />
                ) : (
                  <span className="text-xs font-medium text-[#A00000] opacity-80 group-hover:opacity-100">
                    + Assign tag
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Section Cards */}
          {visibleSections.map((sec) => {
            const secRule = ruleMap.get(ruleKey(selectedModule, sec.key, ""));
            const isSelectedSection = target?.sectionKey === sec.key && !target?.fieldKey;

            return (
              <div
                key={sec.key}
                className={`rounded-xl border bg-white overflow-hidden transition-all ${
                  isSelectedSection
                    ? "border-[#A00000] ring-2 ring-[#A00000]/15"
                    : "border-gray-200"
                }`}
              >
                <div
                  onClick={() =>
                    openTarget({
                      entityType: selectedModule,
                      sectionKey: sec.key,
                      fieldKey: "",
                      title: sec.label,
                      breadcrumb: `${moduleLabel} → ${sec.label}`,
                      kind: "section",
                    })
                  }
                  className="group cursor-pointer px-5 py-3 border-b border-gray-100 flex items-center justify-between gap-3 hover:bg-gray-50/70"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-semibold text-gray-900 truncate">
                      {sec.label}
                    </span>
                    {sec.tabLabel && (
                      <span className="text-[11px] text-gray-400">{sec.tabLabel}</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {getPreviewState(sec.key) && (
                      <PreviewStatusBadge state={getPreviewState(sec.key)!} />
                    )}
                    {secRule?.requiredTagNames?.length ? (
                      <SimpleRulePill
                        names={secRule.requiredTagNames}
                        mode={secRule.enforcementMode}
                      />
                    ) : (
                      <span className="text-xs font-medium text-gray-400 group-hover:text-[#A00000] transition-colors">
                        + Assign tag
                      </span>
                    )}
                  </div>
                </div>

                {/* Clean 2-Column Fields */}
                {sec.fields && sec.fields.length > 0 && (
                  <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {sec.fields.map((f) => {
                      const fRule = ruleMap.get(ruleKey(selectedModule, sec.key, f.key));
                      const isSelectedField =
                        target?.sectionKey === sec.key && target?.fieldKey === f.key;

                      return (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() =>
                            openTarget({
                              entityType: selectedModule,
                              sectionKey: sec.key,
                              fieldKey: f.key,
                              title: f.label,
                              breadcrumb: `${moduleLabel} → ${sec.label} → ${f.label}`,
                              kind: "field",
                            })
                          }
                          className={`group/field text-left rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2 transition-all ${
                            isSelectedField
                              ? "border-[#A00000] bg-[#A00000]/5"
                              : fRule?.requiredTagIds?.length
                                ? "border-[#A00000]/35 bg-[#A00000]/[0.02]"
                                : "border-gray-200 bg-gray-50/50 hover:border-[#A00000]/60 hover:bg-white"
                          }`}
                        >
                          <span className="text-xs font-medium text-gray-800 truncate">
                            {f.label}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {getPreviewState(sec.key, f.key) && (
                              <PreviewStatusBadge state={getPreviewState(sec.key, f.key)!} />
                            )}
                            {fRule?.requiredTagNames?.length ? (
                              <SimpleRulePill
                                names={fRule.requiredTagNames}
                                mode={fRule.enforcementMode}
                              />
                            ) : (
                              <span className="opacity-0 group-hover/field:opacity-100 text-[11px] font-medium text-[#A00000] transition-opacity shrink-0">
                                + Tag
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Clean Assignment Side Panel */}
        {target && (
          <div className="lg:col-span-4 bg-white rounded-xl border border-gray-200 p-5 space-y-4 sticky top-4 shadow-sm">
            <div className="flex items-start justify-between gap-2 border-b border-gray-100 pb-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-gray-900 truncate">{target.title}</h3>
                <p className="text-xs text-gray-500 mt-0.5 truncate">{target.breadcrumb}</p>
                {inheritedHint && draftTagIds.length === 0 && (
                  <p className="text-[11px] text-[#A00000] font-medium mt-1">
                    {inheritedHint}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setTarget(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Step 1: Pick Tag */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-gray-700">
                  1. Who owns this?
                </label>
                <button
                  type="button"
                  onClick={() => setShowCreateTag((v) => !v)}
                  className="text-xs font-semibold text-[#A00000] hover:underline inline-flex items-center gap-0.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New tag
                </button>
              </div>

              {showCreateTag && (
                <div className="flex items-center gap-1.5">
                  <input
                    value={newTagName}
                    onChange={(e) => setNewTagName(e.target.value)}
                    placeholder="Tag name..."
                    className="flex-1 h-9 px-3 rounded-lg border border-gray-200 text-xs focus:outline-none focus:border-[#A00000]"
                  />
                  <button
                    type="button"
                    onClick={handleCreateInlineTag}
                    disabled={creatingTag || !newTagName.trim()}
                    className="h-9 px-3 rounded-lg bg-[#A00000] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {creatingTag ? "..." : "Add"}
                  </button>
                </div>
              )}

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={tagSearch}
                  onChange={(e) => setTagSearch(e.target.value)}
                  placeholder="Search tags..."
                  className="w-full h-9 pl-8 pr-3 rounded-lg border border-gray-200 text-xs focus:outline-none focus:border-[#A00000]"
                />
              </div>

              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                {filteredTags.map((t) => {
                  const active = draftTagIds.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => toggleDraftTag(t.id)}
                      className={`w-full px-3 py-2 rounded-lg border text-left transition-colors flex items-center justify-between gap-2 ${
                        active
                          ? "border-[#A00000] bg-[#A00000]/5"
                          : "border-gray-200 bg-white hover:bg-gray-50"
                      }`}
                    >
                      <TagNamePill name={t.name} tagType={t.tagType} resourceName={t.resource?.name} />
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] text-gray-400">{t.members.length}</span>
                        {active && <Check className="w-4 h-4 text-[#A00000]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Behavior */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-gray-700 block">
                2. If someone else tries to edit
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDraftMode("strict")}
                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                    draftMode === "strict"
                      ? "border-[#A00000] bg-[#A00000]/5 text-[#A00000]"
                      : "border-gray-200 text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Lock className="w-3.5 h-3.5" />
                    Lock it
                  </div>
                  <div className="text-[11px] text-gray-500 mt-0.5">Block others</div>
                </button>
                <button
                  type="button"
                  onClick={() => setDraftMode("warn")}
                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                    draftMode === "warn"
                      ? "border-[#A00000] bg-[#A00000]/5 text-[#A00000]"
                      : "border-gray-200 text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                    Warn &amp; log
                  </div>
                  <div className="text-[11px] text-gray-500 mt-0.5">Notify owners</div>
                </button>
              </div>
            </div>

            {/* Step 3: Priority preview */}
            {selectedTags.length > 0 && (
              <div className="space-y-1.5 border-t border-gray-100 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-700">Priority Order</span>
                  {reorderingTagId !== null && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#A00000]" />
                  )}
                </div>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {selectedTags.map((tag) =>
                    [...tag.members]
                      .sort((a, b) => a.priorityOrder - b.priorityOrder)
                      .map((m, idx, arr) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-gray-50 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-bold text-[#A00000]">{idx + 1}.</span>
                            <EmployeeAvatar
                              name={m.employee?.name || "Employee"}
                              avatarUrl={m.employee?.avatarUrl}
                              avatarPresetId={m.employee?.avatarPresetId}
                              size="xs"
                            />
                            <span className="truncate text-gray-800">
                              {m.employee?.name || `User #${m.employeeId}`}
                            </span>
                          </div>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0 || reorderingTagId === tag.id}
                              onClick={() => moveMember(tag, idx, -1)}
                              className="p-0.5 rounded hover:bg-gray-200 disabled:opacity-30"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === arr.length - 1 || reorderingTagId === tag.id}
                              onClick={() => moveMember(tag, idx, 1)}
                              className="p-0.5 rounded hover:bg-gray-200 disabled:opacity-30"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))
                  )}
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => applyRule(true)}
                disabled={saving}
                className="h-9 px-3 rounded-lg border border-gray-200 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50"
              >
                Remove
              </button>
              <button
                type="button"
                onClick={() => applyRule(false)}
                disabled={saving}
                className="h-9 px-4 rounded-lg bg-[#A00000] hover:bg-[#820000] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Rule
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SimpleRulePill({
  names,
  mode,
}: {
  names: string[];
  mode?: WorkflowEnforcementMode;
}) {
  const isStrict = mode === "strict";
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
        isStrict
          ? "bg-[#A00000]/10 text-[#A00000]"
          : "bg-amber-50 text-amber-800 border border-amber-200"
      }`}
    >
      {isStrict ? <Lock className="w-3 h-3" /> : <Tags className="w-3 h-3" />}
      <span className="truncate max-w-[140px]">{names.join(", ")}</span>
    </span>
  );
}

function PreviewStatusBadge({ state }: { state: "editable" | "warn" | "locked" }) {
  if (state === "editable") {
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        Editable
      </span>
    );
  }
  if (state === "warn") {
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
        Warn
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#A00000]/10 text-[#A00000] border border-[#A00000]/25">
      Locked
    </span>
  );
}
