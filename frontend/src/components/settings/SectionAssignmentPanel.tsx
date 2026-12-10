import { useEffect, useMemo, useState } from "react";
import { ChevronDown, GripVertical, Loader2, Search, Tags, X } from "lucide-react";
import toast from "react-hot-toast";
import {
  workflowService,
  type SectionCatalogItem,
  type SectionRule,
  type WorkflowTag,
} from "../../api/workflowService";

const CATEGORY_LABELS: Record<string, string> = {
  customer: "Customer",
  quotation: "Quotation",
  vendor: "Vendor",
  contract: "Contract Review",
  sales_order: "Sale Order",
  purchase_order: "Purchase Order",
  sales_invoice: "Sales Invoice",
};

const SECTION_DESCRIPTIONS: Record<string, string> = {
  _full_page: "Assign tags to the entire page — all sections inherit these tags",
  customer_information: "Basic customer details and information",
  billing_compliance_details: "Billing address and payment information",
  point_of_contact: "Contact persons and communication details",
  quotation_information: "Quotation header and customer details",
  timeline_commercial_terms: "Dates, priority, and commercial terms",
  quotation_items: "Line items and pricing",
  quotation_send: "Email quotation to customer",
  vendor_information: "Full vendor profile — one tag can own the entire vendor record",
  contract_information: "Contract header and customer details",
  contract_commercial: "Commercial review checklist",
  contract_production: "Production review checklist",
  contract_quality: "Quality review checklist",
  contract_supply_chain: "Supply chain review checklist",
  contract_attachments: "Contract files and supporting documents",
  contract_final_approval: "Final approval and sign-off",
  sales_order_information: "Sales order header and customer details",
  sales_order_items: "Sales order line items",
  invoice_information: "Invoice header and billing details",
  invoice_lines: "Invoice line items",
};

export function SectionAssignmentPanel({
  tags,
  sectionsCatalog,
  sectionRules,
  onRulesChange,
}: {
  tags: WorkflowTag[];
  sectionsCatalog: Record<string, SectionCatalogItem[]>;
  sectionRules: SectionRule[];
  onRulesChange: () => Promise<void>;
}) {
  const categories = Object.keys(sectionsCatalog);
  const [selectedCategory, setSelectedCategory] = useState(categories[0] || "customer");
  const [selectedSection, setSelectedSection] = useState("");
  const [categorySearch, setCategorySearch] = useState("");
  const [tagSearch, setTagSearch] = useState("");
  const [tagDropdownOpen, setTagDropdownOpen] = useState(false);
  const [draftTagIds, setDraftTagIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [orderedKeys, setOrderedKeys] = useState<string[]>([]);
  const [sequenceLoading, setSequenceLoading] = useState(false);
  const [savingSequence, setSavingSequence] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const sections = sectionsCatalog[selectedCategory] || [];
  const fullPageSection = sections.find((s) => s.key === "_full_page");
  const workflowSections = sections.filter((s) => s.key !== "_full_page");

  const loadSequence = async (entityType: string) => {
    setSequenceLoading(true);
    try {
      const seq = await workflowService.getSectionSequence(entityType);
      const catalogKeys = workflowSections.map((s) => s.key);
      const merged = [
        ...seq.filter((k) => catalogKeys.includes(k)),
        ...catalogKeys.filter((k) => !seq.includes(k)),
      ];
      setOrderedKeys(merged);
    } catch {
      setOrderedKeys(workflowSections.map((s) => s.key));
    } finally {
      setSequenceLoading(false);
    }
  };

  useEffect(() => {
    void loadSequence(selectedCategory);
  }, [selectedCategory, sectionsCatalog]);

  useEffect(() => {
    const first = fullPageSection?.key || orderedKeys[0] || workflowSections[0]?.key || "";
    if (first && !sections.find((s) => s.key === selectedSection)) {
      setSelectedSection(first);
    }
  }, [selectedCategory, sections, selectedSection, orderedKeys, fullPageSection?.key, workflowSections]);

  const orderedSections = useMemo(() => {
    return orderedKeys
      .map((key) => workflowSections.find((s) => s.key === key))
      .filter(Boolean) as SectionCatalogItem[];
  }, [orderedKeys, workflowSections]);

  const rulesForSection = useMemo(() => {
    const rule = sectionRules.find(
      (r) => r.entityType === selectedCategory && r.sectionKey === selectedSection
    );
    return rule?.requiredTagIds || [];
  }, [sectionRules, selectedCategory, selectedSection]);

  useEffect(() => {
    setDraftTagIds(rulesForSection);
  }, [rulesForSection.join(",")]);

  const filteredCategories = categories.filter((c) =>
    (CATEGORY_LABELS[c] || c).toLowerCase().includes(categorySearch.toLowerCase())
  );

  const availableTags = tags.filter(
    (t) =>
      !draftTagIds.includes(t.id) &&
      t.name.toLowerCase().includes(tagSearch.toLowerCase())
  );

  const tagNamesForSection = (sectionKey: string) => {
    const rule = sectionRules.find(
      (r) => r.entityType === selectedCategory && r.sectionKey === sectionKey
    );
    return rule?.requiredTagNames || [];
  };

  const addTag = (tagId: number) => {
    if (!draftTagIds.includes(tagId)) setDraftTagIds((prev) => [...prev, tagId]);
    setTagSearch("");
  };

  const removeTag = (tagId: number) => {
    setDraftTagIds((prev) => prev.filter((id) => id !== tagId));
  };

  const save = async () => {
    if (!selectedCategory || !selectedSection) return;
    setSaving(true);
    try {
      await workflowService.setSectionTags({
        entityType: selectedCategory,
        sectionKey: selectedSection,
        requiredTagIds: draftTagIds,
      });
      toast.success(
        draftTagIds.length
          ? `Saved ${draftTagIds.length} tag(s) for ${selectedSectionLabel}`
          : `Cleared tags for ${selectedSectionLabel}`
      );
      await onRulesChange();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const saveSequence = async () => {
    setSavingSequence(true);
    try {
      await workflowService.saveSectionSequence(selectedCategory, orderedKeys);
      toast.success("Workflow section order saved");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save order");
    } finally {
      setSavingSequence(false);
    }
  };

  const handleDrop = (targetIdx: number) => {
    if (dragIdx === null || dragIdx === targetIdx) return;
    const next = [...orderedKeys];
    const [moved] = next.splice(dragIdx, 1);
    next.splice(targetIdx, 0, moved);
    setOrderedKeys(next);
    setDragIdx(null);
  };

  const selectedSectionLabel =
    sections.find((s) => s.key === selectedSection)?.label || selectedSection;

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="grid grid-cols-1 xl:grid-cols-[280px_360px_1fr] min-h-[600px]">
        {/* Category column */}
        <div className="border-r border-gray-200 p-4">
          <h3 className="text-sm font-bold text-gray-900 mb-3">Category</h3>
          <div className="relative mb-2.5">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
            <input
              value={categorySearch}
              onChange={(e) => setCategorySearch(e.target.value)}
              placeholder="Search..."
              className="w-full h-8 pl-8 pr-3 rounded-lg border border-gray-200 text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-[#A00000]/20 focus:border-[#A00000]"
            />
          </div>
          <div className="space-y-1 max-h-[500px] overflow-y-auto">
            {filteredCategories.map((cat) => {
              const active = cat === selectedCategory;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    active ? "bg-red-50 text-[#A00000]" : "text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  {CATEGORY_LABELS[cat] || cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sections + workflow order */}
        <div className="border-r border-gray-200 p-4">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                Sections ({CATEGORY_LABELS[selectedCategory] || selectedCategory})
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Drag to set workflow order. Each section unlocks after all sections above it are complete.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={savingSequence || sequenceLoading}
            onClick={() => void saveSequence()}
            className="w-full mb-3 h-8 rounded-lg border border-[#A00000]/30 text-[#A00000] text-xs font-semibold hover:bg-red-50/50 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            {savingSequence ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            Save workflow order
          </button>

          {sequenceLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="w-5 h-5 animate-spin text-[#A00000]" />
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
              {fullPageSection ? (
                <button
                  type="button"
                  onClick={() => setSelectedSection(fullPageSection.key)}
                  className={`w-full text-left rounded-lg border transition-all ${
                    selectedSection === fullPageSection.key
                      ? "border-[#A00000] border-l-4 bg-red-50/20"
                      : "border-gray-200 bg-white hover:border-gray-300"
                  }`}
                >
                  <div className="px-3.5 py-3">
                    <p className="text-xs font-bold text-gray-900">{fullPageSection.label}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{SECTION_DESCRIPTIONS._full_page}</p>
                  </div>
                </button>
              ) : null}

              {orderedSections.map((sec, index) => {
                const active = sec.key === selectedSection;
                const assigned = tagNamesForSection(sec.key);
                return (
                  <div
                    key={sec.key}
                    draggable
                    onDragStart={() => setDragIdx(index)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDrop(index)}
                    onDragEnd={() => setDragIdx(null)}
                    className={`rounded-lg border transition-all cursor-grab active:cursor-grabbing ${
                      dragIdx === index ? "opacity-60" : ""
                    } ${active ? "border-[#A00000] border-l-4 bg-red-50/20" : "border-gray-200 bg-white"}`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedSection(sec.key)}
                      className="w-full text-left px-3.5 py-3"
                    >
                      <div className="flex items-start gap-2">
                        <GripVertical className="w-3.5 h-3.5 text-gray-300 shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-bold text-gray-900">
                              <span className="text-xs font-bold text-[#A00000] mr-1.5">Step {index + 1}</span>
                              {sec.label}
                            </p>
                            {assigned.length > 0 ? (
                              <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#A00000]/10 text-[#A00000]">
                                {assigned.length} tag{assigned.length > 1 ? "s" : ""}
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs text-gray-500 mt-0.5">
                            {sec.description || SECTION_DESCRIPTIONS[sec.key] || sec.key}
                          </p>
                          {index > 0 ? (
                            <p className="text-[10px] text-gray-400 mt-0.5">
                              Unlocks after step {index} is complete
                            </p>
                          ) : null}
                          {assigned.length > 0 ? (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {assigned.map((name) => (
                                <span
                                  key={name}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 border border-gray-200"
                                >
                                  <Tags className="w-3 h-3 text-[#A00000]" />
                                  {name}
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Assign tags column */}
        <div className="p-5 bg-gray-50/40 flex flex-col">
          <h3 className="text-sm font-bold text-gray-900">Assign Tags to Section</h3>
          <p className="text-xs text-gray-500 mt-0.5 mb-4">
            Select one or more tags responsible for this section.
          </p>

          <label className="text-xs font-semibold text-gray-700 mb-1">Section</label>
          <div className="relative mb-4">
            <div className="w-full h-9 px-3 flex items-center rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700">
              {selectedSectionLabel}
            </div>
          </div>

          <label className="text-xs font-semibold text-gray-700 mb-1">Add Tags</label>
          <div className="relative mb-4">
            <input
              value={tagSearch}
              onChange={(e) => setTagSearch(e.target.value)}
              onFocus={() => setTagDropdownOpen(true)}
              onBlur={() => setTimeout(() => setTagDropdownOpen(false), 150)}
              placeholder="Select or search tag"
              className="w-full h-9 px-3 pr-8 rounded-lg border border-gray-200 bg-white text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-[#A00000]/20 focus:border-[#A00000]"
            />
            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
            {tagDropdownOpen && availableTags.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 z-20 bg-white border border-gray-200 rounded-lg shadow-lg max-h-[200px] overflow-y-auto">
                {availableTags.slice(0, 12).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      addTag(t.id);
                      setTagDropdownOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-gray-50 text-xs font-medium text-gray-800 flex items-center gap-2"
                  >
                    <Tags className="w-3.5 h-3.5 text-[#A00000]" />
                    {t.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <p className="text-xs font-semibold text-gray-700 mb-2">Assigned Tags</p>
          <div className="space-y-1.5 flex-1 overflow-y-auto mb-4">
            {draftTagIds.length === 0 ? (
              <p className="text-xs text-gray-400 py-3">No tags assigned yet.</p>
            ) : (
              draftTagIds.map((id) => {
                const t = tags.find((tag) => tag.id === id);
                return (
                  <div
                    key={id}
                    className="flex items-center justify-between h-9 px-3 rounded-lg border border-gray-200 bg-white"
                  >
                    <span className="flex items-center gap-2 text-xs font-semibold text-gray-800">
                      <Tags className="w-3.5 h-3.5 text-[#A00000]" />
                      {t?.name || `Tag #${id}`}
                    </span>
                    <button type="button" onClick={() => removeTag(id)} className="text-gray-400 hover:text-red-600">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className="rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2 text-xs text-blue-900 mb-4">
            Documents, Comments, Preview, and Download PDF are always unrestricted — they are not part of the
            workflow sequence.
          </div>

          <div className="flex justify-end gap-2 mt-auto pt-3 border-t border-gray-200">
            <button
              type="button"
              onClick={() => setDraftTagIds(rulesForSection)}
              className="px-4 py-2 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 bg-white hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void save()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#A00000] text-white text-xs font-semibold hover:bg-[#800000] disabled:opacity-50 transition-colors"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
