import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, GripVertical, Loader2, Tags, X } from "lucide-react";
import toast from "react-hot-toast";
import { workflowService, type WorkflowTag, type WorkflowTagType } from "../../api/workflowService";
import type { Employee } from "../../types/employee.types";
import type { ScheduleMachine } from "../../types/scheduling.types";
import { EmployeeSearchPicker, MemberChip } from "./EmployeeSearchPicker";

type DraftMember = {
  membershipId?: number;
  employeeId: number;
  name: string;
  avatarUrl?: string | null;
  avatarPresetId?: string | null;
};

export function InlineTagEditPanel({
  tag,
  employees,
  machines,
  onCancel,
  onSaved,
}: {
  tag: WorkflowTag;
  employees: Employee[];
  machines: ScheduleMachine[];
  onCancel: () => void;
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState(tag.name);
  const [description, setDescription] = useState(tag.description || "");
  const [tagType, setTagType] = useState<WorkflowTagType>(tag.tagType || "other");
  const [resourceId, setResourceId] = useState<number | "">(tag.resourceId ?? "");
  const [members, setMembers] = useState<DraftMember[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const ordered = [...tag.members].sort((a, b) => a.priorityOrder - b.priorityOrder);
    setMembers(
      ordered.map((m) => ({
        membershipId: m.id,
        employeeId: m.employeeId,
        name: m.employee?.name || employees.find((e) => e.id === m.employeeId)?.fullName || `User #${m.employeeId}`,
        avatarUrl: m.employee?.avatarUrl,
        avatarPresetId: m.employee?.avatarPresetId,
      }))
    );
    setName(tag.name);
    setDescription(tag.description || "");
    setTagType(tag.tagType || "other");
    setResourceId(tag.resourceId ?? "");
  }, [tag, employees]);

  const resourceOptions = useMemo(() => {
    if (tagType === "machine") return machines.filter((m) => (m.category || "machine") === "machine");
    if (tagType === "process") return machines.filter((m) => m.category === "process");
    return [];
  }, [machines, tagType]);

  const selectedIds = useMemo(() => members.map((m) => m.employeeId), [members]);

  const moveMember = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= members.length) return;
    setMembers((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const toggleEmployee = (employeeId: number) => {
    const exists = members.find((m) => m.employeeId === employeeId);
    if (exists) {
      setMembers((prev) => prev.filter((m) => m.employeeId !== employeeId));
      return;
    }
    const emp = employees.find((e) => e.id === employeeId);
    if (!emp) return;
    setMembers((prev) => [
      ...prev,
      {
        employeeId: emp.id,
        name: emp.fullName,
        avatarUrl: emp.profileImage,
        avatarPresetId: emp.avatarPresetId,
      },
    ]);
  };

  const save = async () => {
    if (!name.trim()) {
      toast.error("Tag name required");
      return;
    }
    if ((tagType === "machine" || tagType === "process") && resourceId === "") {
      toast.error(`Select a ${tagType} for this tag`);
      return;
    }
    setSaving(true);
    try {
      await workflowService.updateTag(tag.id, {
        name: name.trim(),
        description: description.trim() || null,
        tagType,
        resourceId: tagType === "other" ? null : Number(resourceId),
      });

      const originalIds = new Set(tag.members.map((m) => m.employeeId));
      const nextIds = members.map((m) => m.employeeId);

      for (const m of tag.members) {
        if (!nextIds.includes(m.employeeId)) {
          await workflowService.removeMember(tag.id, m.id);
        }
      }
      for (const id of nextIds) {
        if (!originalIds.has(id)) {
          await workflowService.addMember(tag.id, id);
        }
      }
      if (nextIds.length) {
        await workflowService.reorderMembers(tag.id, nextIds);
      }

      toast.success("Tag updated");
      await onSaved();
      onCancel();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save tag");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="px-5 py-5 bg-gray-50/50 border-b border-gray-200">
      <div className="space-y-4 max-w-4xl">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">Tags</label>
          <div className="flex flex-wrap items-center gap-2 min-h-9 px-3 py-1.5 rounded-lg border border-gray-200 bg-white">
            <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-gray-100 border border-gray-200 text-xs font-semibold text-gray-800">
              {name || "Tag"}
              <button type="button" onClick={onCancel} className="text-gray-400 hover:text-red-600">
                <X className="w-3 h-3" />
              </button>
            </span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="flex-1 min-w-[120px] text-xs outline-none border-none bg-transparent text-gray-900"
              placeholder="Tag name"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">Tag type</label>
            <select
              value={tagType}
              onChange={(e) => {
                const next = e.target.value as WorkflowTagType;
                setTagType(next);
                setResourceId("");
              }}
              className="w-full h-9 px-3 rounded-lg border border-gray-200 text-xs bg-white"
            >
              <option value="other">Other</option>
              <option value="machine">Machine</option>
              <option value="process">Process</option>
            </select>
          </div>
          {(tagType === "machine" || tagType === "process") && (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Linked {tagType}
              </label>
              <select
                value={resourceId}
                onChange={(e) => setResourceId(e.target.value ? Number(e.target.value) : "")}
                className="w-full h-9 px-3 rounded-lg border border-gray-200 text-xs bg-white"
              >
                <option value="">Select {tagType}…</option>
                {resourceOptions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                    {m.code ? ` (${m.code})` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">Description</label>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description..."
            className="w-full h-9 px-3 rounded-lg border border-gray-200 text-xs bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Members & priority</label>
          <p className="text-xs text-gray-500 mb-2.5">
            Top of the list = highest priority (#1 works first). Lower rows receive the task after{" "}
            <strong>Pass to next</strong> or when the person above is unavailable.
          </p>
          {members.length === 0 ? (
            <p className="text-xs text-gray-400 mb-2.5">No members yet — add employees below.</p>
          ) : (
            <div className="space-y-2 mb-3">
              {members.map((m, index) => (
                <div
                  key={m.employeeId}
                  className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2"
                >
                  <GripVertical className="w-3.5 h-3.5 text-gray-300 shrink-0" />
                  <span className="text-xs font-bold text-[#A00000] w-6 shrink-0">#{index + 1}</span>
                  <MemberChip
                    name={m.name}
                    avatarUrl={m.avatarUrl}
                    avatarPresetId={m.avatarPresetId}
                    onRemove={() => toggleEmployee(m.employeeId)}
                  />
                  <div className="ml-auto flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => moveMember(index, -1)}
                      className="p-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-30"
                      title="Move up (higher priority)"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === members.length - 1}
                      onClick={() => moveMember(index, 1)}
                      className="p-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-30"
                      title="Move down (lower priority)"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <EmployeeSearchPicker
            employees={employees}
            selectedIds={selectedIds}
            onToggle={toggleEmployee}
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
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
  );
}

export function TagNamePill({
  name,
  tagType,
  resourceName,
}: {
  name: string;
  tagType?: WorkflowTagType;
  resourceName?: string | null;
}) {
  return (
    <span className="inline-flex items-center justify-center gap-1.5 h-7 px-3 rounded-full bg-gray-100 border border-gray-200 text-xs font-semibold text-gray-800 shrink-0">
      <Tags className="w-3.5 h-3.5 text-[#A00000] hidden sm:inline" strokeWidth={2} />
      {name}
      {tagType && tagType !== "other" ? (
        <span className="text-[10px] uppercase text-[#A00000]/80 font-bold">{tagType}</span>
      ) : null}
      {resourceName ? <span className="text-[10px] text-gray-500 font-medium">· {resourceName}</span> : null}
    </span>
  );
}
