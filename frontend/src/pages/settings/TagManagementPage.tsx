import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowUpDown,
  Edit3,
  Loader2,
  Plus,
  Tags,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { EmployeeAvatar } from "../../components/shared/EmployeeAvatar";
import { EmployeeHoverCard } from "../../components/employees/EmployeeHoverCard";
import { useWorkflowTags } from "../../hooks/useWorkflowTags";
import {
  workflowService,
  type SectionRule,
  type TransitionRule,
  type WorkflowTag,
  type WorkflowTagType,
} from "../../api/workflowService";
import { employeeService } from "../../api/employeeService";
import { machineService } from "../../api/machineService";
import type { Employee } from "../../types/employee.types";
import type { ScheduleMachine } from "../../types/scheduling.types";
import { InlineTagEditPanel, TagNamePill } from "../../components/settings/InlineTagEditPanel";
import { EmployeeSearchPicker, MemberChip } from "../../components/settings/EmployeeSearchPicker";
import { SectionAssignmentPanel } from "../../components/settings/SectionAssignmentPanel";
import { StatusTransitionPanel } from "../../components/settings/StatusTransitionPanel";
import { showConfirmModal } from "../../components/ui/ConfirmModal";

type Tab = "tags" | "sections" | "transitions";

const TAB_ITEMS: { key: Tab; label: string }[] = [
  { key: "tags", label: "Tags & Hierarchy" },
  { key: "sections", label: "Section Assignment" },
  { key: "transitions", label: "Status Transition" },
];

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <label className="block text-xs font-semibold text-gray-700 mb-1.5">{children}</label>;
}

function FieldInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full h-9 px-3 rounded-lg border border-gray-200 text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000] transition-colors"
    />
  );
}

function MemberAvatarStack({ tag, max = 3 }: { tag: WorkflowTag; max?: number }) {
  const ordered = [...tag.members].sort((a, b) => a.priorityOrder - b.priorityOrder);
  const visible = ordered.slice(0, max);
  const extra = ordered.length - visible.length;

  if (ordered.length === 0) {
    return <span className="text-xs text-gray-400 italic">No members</span>;
  }

  return (
    <div className="flex items-center shrink-0">
      <div className="flex items-center -space-x-2">
        {visible.map((m) => {
          const emp = m.employee as any;
          const empData = {
            id: m.employeeId || emp?.id,
            name: emp?.name || emp?.employeeName || "Employee",
            jobTitle: emp?.designation || emp?.jobTitle || null,
            department: emp?.department || null,
            avatarUrl: emp?.avatarUrl,
            avatarPresetId: emp?.avatarPresetId,
          };
          return (
            <EmployeeHoverCard key={m.id} employee={empData} className="inline-block">
              <EmployeeAvatar
                name={empData.name}
                avatarUrl={empData.avatarUrl}
                avatarPresetId={empData.avatarPresetId}
                size="sm"
                className="ring-2 ring-white cursor-pointer hover:scale-110 transition-transform"
              />
            </EmployeeHoverCard>
          );
        })}
      </div>
      {extra > 0 && <span className="ml-1.5 text-xs font-semibold text-gray-500">+{extra}</span>}
    </div>
  );
}

export function TagManagementPage() {
  const { tags, loading, error, refetch } = useWorkflowTags();
  const [tab, setTab] = useState<Tab>("tags");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [machines, setMachines] = useState<ScheduleMachine[]>([]);
  const [sectionsCatalog, setSectionsCatalog] = useState<
    Record<string, Array<{ key: string; label: string; description?: string }>>
  >({});
  const [sectionRules, setSectionRules] = useState<SectionRule[]>([]);
  const [transitionRules, setTransitionRules] = useState<TransitionRule[]>([]);
  const [newTagName, setNewTagName] = useState("");
  const [newTagDesc, setNewTagDesc] = useState("");
  const [newTagType, setNewTagType] = useState<WorkflowTagType>("other");
  const [newTagResourceId, setNewTagResourceId] = useState<number | "">("");
  const [newTagMemberIds, setNewTagMemberIds] = useState<number[]>([]);
  const [creating, setCreating] = useState(false);
  const [sortAsc, setSortAsc] = useState(true);
  const [editingTagId, setEditingTagId] = useState<number | null>(null);

  useEffect(() => {
    employeeService.getAll().then((data) => setEmployees(data || [])).catch(() => setEmployees([]));
    machineService.getAll().then((data) => setMachines(data || [])).catch(() => setMachines([]));
    workflowService.listSections().then(setSectionsCatalog).catch(() => setSectionsCatalog({}));
    refreshRules();
    workflowService.listTransitionRules().then(setTransitionRules).catch(() => setTransitionRules([]));
  }, []);

  const refreshRules = async () => {
    try {
      setSectionRules(await workflowService.listSectionRules());
    } catch {
      setSectionRules([]);
    }
  };

  const createResourceOptions = useMemo(() => {
    if (newTagType === "machine") return machines.filter((m) => (m.category || "machine") === "machine");
    if (newTagType === "process") return machines.filter((m) => m.category === "process");
    return [];
  }, [machines, newTagType]);

  const sortedTags = useMemo(() => {
    const list = [...tags];
    list.sort((a, b) => {
      const cmp = a.name.localeCompare(b.name);
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [tags, sortAsc]);

  const editingTag = useMemo(
    () => tags.find((t) => t.id === editingTagId) || null,
    [tags, editingTagId]
  );

  const createTag = async () => {
    if (!newTagName.trim()) {
      toast.error("Tag name required");
      return;
    }
    if ((newTagType === "machine" || newTagType === "process") && newTagResourceId === "") {
      toast.error(`Select a ${newTagType} for this tag`);
      return;
    }
    setCreating(true);
    try {
      const res = await workflowService.createTag(newTagName.trim(), newTagDesc.trim() || undefined, {
        tagType: newTagType,
        resourceId: newTagType === "other" ? null : Number(newTagResourceId),
      });
      const createdId = res?.tag?.id;
      if (createdId && newTagMemberIds.length > 0) {
        for (const employeeId of newTagMemberIds) {
          await workflowService.addMember(createdId, employeeId);
        }
        await workflowService.reorderMembers(createdId, newTagMemberIds);
      }
      toast.success("Workflow tag created");
      setNewTagName("");
      setNewTagDesc("");
      setNewTagType("other");
      setNewTagResourceId("");
      setNewTagMemberIds([]);
      await refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to create tag");
    } finally {
      setCreating(false);
    }
  };

  const deleteTag = (tag: WorkflowTag) => {
    showConfirmModal({
      title: `Delete tag "${tag.name}"?`,
      message: "This will remove the tag from all assigned sections and employees.",
      confirmText: "Delete Tag",
      onConfirm: async () => {
        try {
          await workflowService.deleteTag(tag.id);
          toast.success("Tag deleted");
          if (editingTagId === tag.id) setEditingTagId(null);
          await refetch();
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to delete tag");
        }
      },
    });
  };

  const seedDefaults = async () => {
    try {
      const sales = tags.find((t) => t.name.toLowerCase() === "sales");
      const admin = tags.find((t) => t.name.toLowerCase() === "admin");

      if (sales) {
        await workflowService.setSectionTags({
          entityType: "quotation",
          sectionKey: "quotation_items",
          requiredTagIds: [sales.id],
        });
      }
      if (admin) {
        await workflowService.setSectionTags({
          entityType: "quotation",
          sectionKey: "quotation_send",
          requiredTagIds: [admin.id],
        });
      }

      await refreshRules();
      setTransitionRules(await workflowService.listTransitionRules());
      toast.success("Default Sales/Admin rules seeded");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Seed failed");
    }
  };

  return (
    <DashboardLayout hideHeader>
      <div className="p-4 md:p-6 max-w-[1400px] mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-red-50 flex items-center justify-center shrink-0">
              <Tags className="w-4 h-4 text-[#A00000]" strokeWidth={2} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">Workflow Tag</h1>
              <p className="text-xs text-gray-500 mt-0.5">
                Organize teams, assign responsibilities, and manage workflow hierarchy with smart tags.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void seedDefaults()}
            className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
          >
            Seed defaults
          </button>
        </div>

        <div className="flex flex-wrap gap-1 border-b border-gray-200">
          {TAB_ITEMS.map(({ key, label }) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`h-9 px-4 rounded-t-lg text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[#A00000] text-white shadow-sm"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-900"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {tab === "tags" && (
          <div className="space-y-5">
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
                <div>
                  <FieldLabel>Tag Name</FieldLabel>
                  <FieldInput value={newTagName} onChange={setNewTagName} placeholder="Name e.g. sales" />
                </div>
                <div>
                  <FieldLabel>Add People</FieldLabel>
                  <p className="text-[11px] text-gray-500 mb-2">
                    Select one or more employees. Order = priority (#1 first).
                  </p>
                  {newTagMemberIds.length > 0 ? (
                    <div className="flex flex-wrap gap-2 mb-2">
                      {newTagMemberIds.map((id, index) => {
                        const emp = employees.find((e) => e.id === id);
                        if (!emp) return null;
                        return (
                          <div key={id} className="inline-flex items-center gap-1">
                            <span className="text-[10px] font-bold text-[#A00000]">#{index + 1}</span>
                            <MemberChip
                              name={emp.fullName}
                              avatarUrl={emp.profileImage}
                              avatarPresetId={emp.avatarPresetId}
                              onRemove={() =>
                                setNewTagMemberIds((prev) => prev.filter((x) => x !== id))
                              }
                            />
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                  <EmployeeSearchPicker
                    employees={employees}
                    selectedIds={newTagMemberIds}
                    onToggle={(employeeId) =>
                      setNewTagMemberIds((prev) =>
                        prev.includes(employeeId)
                          ? prev.filter((x) => x !== employeeId)
                          : [...prev, employeeId]
                      )
                    }
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
                <div>
                  <FieldLabel>Tag Type</FieldLabel>
                  <select
                    value={newTagType}
                    onChange={(e) => {
                      setNewTagType(e.target.value as WorkflowTagType);
                      setNewTagResourceId("");
                    }}
                    className="w-full h-9 px-3 rounded-lg border border-gray-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
                  >
                    <option value="other">Other</option>
                    <option value="machine">Machine</option>
                    <option value="process">Process</option>
                  </select>
                </div>
                {(newTagType === "machine" || newTagType === "process") && (
                  <div>
                    <FieldLabel>Linked {newTagType === "machine" ? "Machine" : "Process"}</FieldLabel>
                    <select
                      value={newTagResourceId}
                      onChange={(e) => setNewTagResourceId(e.target.value ? Number(e.target.value) : "")}
                      className="w-full h-9 px-3 rounded-lg border border-gray-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
                    >
                      <option value="">Select {newTagType}…</option>
                      {createResourceOptions.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                          {m.code ? ` (${m.code})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div className="mb-4">
                <FieldLabel>Tag Description</FieldLabel>
                <FieldInput value={newTagDesc} onChange={setNewTagDesc} placeholder="Description..." />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => void createTag()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#A00000] text-white text-xs font-semibold hover:bg-[#800000] disabled:opacity-50 transition-colors"
                >
                  {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  Add Tag
                </button>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="flex items-center justify-between px-5 h-11 bg-gray-50/80 border-b border-gray-200">
                <p className="text-xs font-bold text-gray-700">
                  {tags.length} Tag{tags.length === 1 ? "" : "s"}
                </p>
                <button
                  type="button"
                  onClick={() => setSortAsc((v) => !v)}
                  className="p-1 rounded-md text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition-colors"
                  title={sortAsc ? "Sort Z–A" : "Sort A–Z"}
                >
                  <ArrowUpDown className="w-4 h-4" />
                </button>
              </div>

              {editingTag && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm overflow-y-auto">
                  <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full p-6 border border-gray-200 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
                    <InlineTagEditPanel
                      tag={editingTag}
                      employees={employees}
                      machines={machines}
                      onCancel={() => setEditingTagId(null)}
                      onSaved={refetch}
                    />
                  </div>
                </div>
              )}

              {loading ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="w-6 h-6 text-[#A00000] animate-spin" />
                </div>
              ) : error ? (
                <p className="text-xs text-red-600 px-5 py-6">{error}</p>
              ) : sortedTags.length === 0 ? (
                <p className="text-xs text-gray-400 px-5 py-8 text-center">
                  No workflow tags yet. Create one above or seed defaults.
                </p>
              ) : (
                <div className="divide-y divide-gray-100 pb-24">
                  {sortedTags.map((tag) => (
                    <div
                      key={tag.id}
                      className={`flex flex-wrap items-center gap-4 px-5 py-3 min-h-[50px] hover:bg-gray-50/50 transition-colors ${
                        editingTagId === tag.id ? "bg-red-50/30" : ""
                      }`}
                    >
                      <TagNamePill
                        name={tag.name}
                        tagType={tag.tagType}
                        resourceName={tag.resource?.name}
                      />
                      <div className="w-[120px] shrink-0">
                        <MemberAvatarStack tag={tag} />
                      </div>
                      <p className="flex-1 min-w-[200px] text-xs text-gray-600 line-clamp-2">
                        {tag.description || "—"}
                      </p>
                      <div className="flex items-center gap-1 shrink-0 ml-auto">
                        <button
                          type="button"
                          title="Edit tag"
                          onClick={() => setEditingTagId(tag.id)}
                          className="p-1.5 text-gray-400 hover:text-[#A00000] hover:bg-gray-100 rounded-md transition-colors"
                        >
                          <Edit3 className="w-4 h-4" strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          title="Delete tag"
                          onClick={() => void deleteTag(tag)}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "sections" && (
          <div>
            <SectionAssignmentPanel
              tags={tags}
              sectionsCatalog={sectionsCatalog}
              sectionRules={sectionRules}
              onRulesChange={refreshRules}
            />
          </div>
        )}

        {tab === "transitions" && (
          <div>
            <StatusTransitionPanel
              tags={tags}
              sectionsCatalog={sectionsCatalog}
              rules={transitionRules}
              onSaved={async () => setTransitionRules(await workflowService.listTransitionRules())}
            />
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
