import React, { useCallback, useEffect, useState } from "react";
import { BookmarkPlus, Loader2, Plus, Save, Trash2, Download, X } from "lucide-react";
import toast from "react-hot-toast";
import { routingService } from "../../api/routingService";

export interface RoutingSequenceTemplateStep {
  operationName: string;
  operationSequence?: number;
}

export interface RoutingSequenceTemplate {
  id: number;
  name: string;
  description?: string | null;
  routingNotes?: string | null;
  stepCount: number;
  steps?: RoutingSequenceTemplateStep[];
  sourceItemId?: number | null;
  createdAt?: string;
}

function formatTemplateOpsLine(t: RoutingSequenceTemplate): string {
  const steps = Array.isArray(t.steps) ? t.steps : [];
  const count = t.stepCount ?? steps.length;
  const names = steps.map((s) => s.operationName).filter(Boolean);
  if (names.length === 0) {
    return `${count} op${count === 1 ? "" : "s"}`;
  }
  return `${count} ops: ${names.join(", ")}`;
}

interface RoutingTemplatePanelProps {
  itemId: number | string;
  operationCount: number;
  hasExistingRouting: boolean;
  routingNotes?: string | null;
  layout?: "default" | "quotationDrawer";
  onApplied: () => void;
  onRoutingNotesApplied?: (notes: string) => void;
}

export const RoutingTemplatePanel: React.FC<RoutingTemplatePanelProps> = ({
  itemId,
  operationCount,
  hasExistingRouting,
  routingNotes,
  layout = "default",
  onApplied,
  onRoutingNotesApplied,
}) => {
  const drawerLayout = layout === "quotationDrawer";
  const [templates, setTemplates] = useState<RoutingSequenceTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [applyingId, setApplyingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [showApplyModal, setShowApplyModal] = useState<RoutingSequenceTemplate | null>(null);
  const [saveName, setSaveName] = useState("");
  const [saveDescription, setSaveDescription] = useState("");
  const [includeRoutingNotes, setIncludeRoutingNotes] = useState(true);
  const [applyMode, setApplyMode] = useState<"replace" | "append">("replace");
  const [applyRoutingNotes, setApplyRoutingNotes] = useState(false);
  const [appliedTemplateIds, setAppliedTemplateIds] = useState<Set<number>>(new Set());

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const list = await routingService.listSequenceTemplates();
      setTemplates(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load routing templates");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const handleSave = async () => {
    const name = saveName.trim();
    if (!name) {
      toast.error("Enter a template name");
      return;
    }
    if (operationCount === 0) {
      toast.error("Add at least one routing operation before saving");
      return;
    }
    setSaving(true);
    try {
      await routingService.saveSequenceTemplateFromItem(itemId, {
        name,
        description: saveDescription.trim() || undefined,
        includeRoutingNotes,
      });
      toast.success("Routing saved as template");
      setShowSaveModal(false);
      setSaveName("");
      setSaveDescription("");
      await loadTemplates();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save template");
    } finally {
      setSaving(false);
    }
  };

  const handleApply = async () => {
    if (!showApplyModal) return;
    setApplyingId(showApplyModal.id);
    try {
      const result = await routingService.applySequenceTemplate(showApplyModal.id, itemId, {
        mode: hasExistingRouting ? applyMode : "replace",
        applyRoutingNotes,
      });
      toast.success(`Applied ${result?.appliedSteps ?? showApplyModal.stepCount} operation(s)`);
      if (result?.routingNotesApplied && showApplyModal.routingNotes && onRoutingNotesApplied) {
        onRoutingNotesApplied(showApplyModal.routingNotes);
      }
      setShowApplyModal(null);
      onApplied();
      setAppliedTemplateIds((prev) => new Set(prev).add(showApplyModal.id));
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to apply template");
    } finally {
      setApplyingId(null);
    }
  };

  const handleDelete = async (template: RoutingSequenceTemplate) => {
    if (!confirm(`Delete template "${template.name}"? This cannot be undone.`)) return;
    setDeletingId(template.id);
    try {
      await routingService.deleteSequenceTemplate(template.id);
      toast.success("Template deleted");
      await loadTemplates();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to delete template");
    } finally {
      setDeletingId(null);
    }
  };

  const openSaveModal = () => {
    setSaveName("");
    setSaveDescription("");
    setIncludeRoutingNotes(Boolean(routingNotes?.trim()));
    setShowSaveModal(true);
  };

  const openApplyModal = (template: RoutingSequenceTemplate) => {
    setApplyMode(hasExistingRouting ? "replace" : "replace");
    setApplyRoutingNotes(Boolean(template.routingNotes?.trim()));
    setShowApplyModal(template);
  };

  const applyTemplateNow = async (template: RoutingSequenceTemplate, mode: "replace" | "append" = "replace") => {
    setApplyingId(template.id);
    try {
      const result = await routingService.applySequenceTemplate(template.id, itemId, {
        mode,
        applyRoutingNotes,
      });
      toast.success(`Applied ${result?.appliedSteps ?? template.stepCount} operation(s)`);
      if (result?.routingNotesApplied && template.routingNotes && onRoutingNotesApplied) {
        onRoutingNotesApplied(template.routingNotes);
      }
      onApplied();
      setAppliedTemplateIds((prev) => new Set(prev).add(template.id));
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to apply template");
    } finally {
      setApplyingId(null);
    }
  };

  const handleApplyClick = (template: RoutingSequenceTemplate) => {
    if (hasExistingRouting) {
      openApplyModal(template);
      return;
    }
    void applyTemplateNow(template, "replace");
  };

  const modals = (
    <>
      {showSaveModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/40">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#1F192F]">Save routing template</h3>
              <button type="button" onClick={() => setShowSaveModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-gray-500 mb-4">
              Save all {operationCount} operation{operationCount === 1 ? "" : "s"} from this item for use on future
              items.
            </p>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Template name</label>
                <input
                  type="text"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  placeholder="e.g. x1 Puma lathe x1 milling op"
                  className="mt-1 w-full px-3 py-2 text-sm border border-gray-200 rounded-xl focus:border-[#BF0B1B] focus:ring-1 focus:ring-[#BF0B1B] outline-none"
                  autoFocus
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Description (optional)</label>
                <input
                  type="text"
                  value={saveDescription}
                  onChange={(e) => setSaveDescription(e.target.value)}
                  placeholder="Short note for your team"
                  className="mt-1 w-full px-3 py-2 text-sm border border-gray-200 rounded-xl focus:border-[#BF0B1B] focus:ring-1 focus:ring-[#BF0B1B] outline-none"
                />
              </div>
              {routingNotes?.trim() && (
                <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeRoutingNotes}
                    onChange={(e) => setIncludeRoutingNotes(e.target.checked)}
                    className="rounded border-gray-300 text-[#BF0B1B] focus:ring-[#BF0B1B]"
                  />
                  Include internal routing notes
                </label>
              )}
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="px-4 py-2 text-sm font-semibold rounded-full border border-gray-200 text-gray-600 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 text-sm font-semibold rounded-full text-white bg-[#BF0B1B] hover:bg-[#8A0000] disabled:opacity-50 inline-flex items-center gap-2"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Save template
              </button>
            </div>
          </div>
        </div>
      )}

      {showApplyModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/40">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#1F192F]">Apply template</h3>
              <button type="button" onClick={() => setShowApplyModal(null)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-gray-700 font-medium">{showApplyModal.name}</p>
            <p className="text-sm text-gray-500 mt-1 mb-4">
              This will add {showApplyModal.stepCount} operation{showApplyModal.stepCount === 1 ? "" : "s"} to this item.
            </p>

            {hasExistingRouting && (
              <div className="space-y-2 mb-4">
                <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide">How to apply</p>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="radio"
                    name="applyMode"
                    checked={applyMode === "replace"}
                    onChange={() => setApplyMode("replace")}
                    className="text-[#BF0B1B] focus:ring-[#BF0B1B]"
                  />
                  Replace existing routing
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="radio"
                    name="applyMode"
                    checked={applyMode === "append"}
                    onChange={() => setApplyMode("append")}
                    className="text-[#BF0B1B] focus:ring-[#BF0B1B]"
                  />
                  Append after current steps
                </label>
              </div>
            )}

            {showApplyModal.routingNotes?.trim() && (
              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer mb-4">
                <input
                  type="checkbox"
                  checked={applyRoutingNotes}
                  onChange={(e) => setApplyRoutingNotes(e.target.checked)}
                  className="rounded border-gray-300 text-[#BF0B1B] focus:ring-[#BF0B1B]"
                />
                Apply template routing notes to this item
              </label>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowApplyModal(null)}
                className="px-4 py-2 text-sm font-semibold rounded-full border border-gray-200 text-gray-600 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApply}
                disabled={applyingId === showApplyModal.id}
                className="px-4 py-2 text-sm font-semibold rounded-full text-white bg-[#BF0B1B] hover:bg-[#8A0000] disabled:opacity-50 inline-flex items-center gap-2"
              >
                {applyingId === showApplyModal.id && <Loader2 className="w-4 h-4 animate-spin" />}
                Apply template
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  if (drawerLayout) {
    return (
      <>
        <div className="q-bom-routing-overlay__drawer-templates">
          {loading ? (
            <div className="q-bom-routing-overlay__drawer-template-loading">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            </div>
          ) : templates.length === 0 ? (
            <p className="q-bom-routing-overlay__drawer-template-empty">No saved templates yet.</p>
          ) : (
            <ul className="q-bom-routing-overlay__drawer-template-list">
              {templates.map((t) => (
                <li key={t.id}>
                  <div className="q-bom-routing-overlay__drawer-template-card">
                    <div className="q-bom-routing-overlay__drawer-template-card-text">
                      <p className="q-bom-routing-overlay__drawer-template-title">{t.name}</p>
                      <p className="q-bom-routing-overlay__drawer-template-subtitle">{formatTemplateOpsLine(t)}</p>
                    </div>
                    {appliedTemplateIds.has(t.id) ? (
                      <span className="q-bom-routing-overlay__drawer-template-apply is-applied" aria-live="polite">
                        Applied
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="q-bom-routing-overlay__drawer-template-apply"
                        disabled={applyingId === t.id}
                        onClick={() => handleApplyClick(t)}
                      >
                        {applyingId === t.id ? (
                          <Loader2 className="q-bom-routing-overlay__drawer-template-apply-spin" aria-hidden />
                        ) : (
                          <Plus
                            className="q-bom-routing-overlay__drawer-template-apply-icon"
                            strokeWidth={2.5}
                            aria-hidden
                          />
                        )}
                        <span>Apply</span>
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          <button
            type="button"
            className="q-bom-routing-overlay__drawer-template-save"
            disabled={operationCount === 0}
            onClick={openSaveModal}
            title={operationCount === 0 ? "Add routing operations first" : undefined}
          >
            <Save className="q-bom-routing-overlay__drawer-template-save-icon" strokeWidth={2} aria-hidden />
            Save Current Sequence as Template
          </button>
        </div>
        {modals}
      </>
    );
  }

  return (
    <>
      <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-[#1F192F]">Routing Templates</h4>
          <button
            type="button"
            onClick={openSaveModal}
            disabled={operationCount === 0}
            className="px-3 py-1 text-xs font-semibold rounded-full text-white bg-[#BF0B1B] hover:bg-[#8A0000] transition-colors disabled:opacity-40 inline-flex items-center gap-1"
            title={operationCount === 0 ? "Add operations first" : "Save current routing as template"}
          >
            <BookmarkPlus className="w-3 h-3" />
            Save
          </button>
        </div>
        <p className="text-xs text-gray-400">
          Save this item&apos;s routing for reuse, or apply a saved template to build the sequence faster.
        </p>

        {loading ? (
          <div className="flex items-center justify-center py-6 text-gray-400">
            <Loader2 className="w-4 h-4 animate-spin" />
          </div>
        ) : templates.length === 0 ? (
          <p className="text-xs text-gray-500 py-4 text-center border border-dashed border-gray-200 rounded-xl">
            No saved templates yet.
          </p>
        ) : (
          <div className="flex flex-col gap-2 max-h-56 overflow-y-auto pr-1">
            {templates.map((t) => (
              <div
                key={t.id}
                className="flex items-start gap-2 p-2.5 rounded-xl border border-gray-100 bg-gray-50/80 hover:border-gray-200 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#1F192F] truncate">{t.name}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {t.stepCount} step{t.stepCount === 1 ? "" : "s"}
                    {t.description ? ` · ${t.description}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openApplyModal(t)}
                    disabled={applyingId === t.id}
                    className="p-1.5 rounded-lg text-[#BF0B1B] hover:bg-red-50 disabled:opacity-50"
                    title="Apply template"
                  >
                    {applyingId === t.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(t)}
                    disabled={deletingId === t.id}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-50"
                    title="Delete template"
                  >
                    {deletingId === t.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {modals}
    </>
  );
};
