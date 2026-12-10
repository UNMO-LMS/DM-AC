import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { workflowService } from "../../api/workflowService";
import type { EmployeeWorkflowTag } from "../../types/employeeDetail.types";

export function EmployeeAssignTaskPanel({
  employeeId,
  employeeName,
  tags,
  assignableTagIds,
  canAssign,
}: {
  employeeId: number;
  employeeName: string;
  tags: EmployeeWorkflowTag[];
  assignableTagIds: number[];
  canAssign: boolean;
}) {
  const [tagId, setTagId] = useState<number | "">("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const sharedTags = useMemo(
    () => tags.filter((t) => assignableTagIds.includes(t.tagId)),
    [tags, assignableTagIds]
  );

  useEffect(() => {
    if (sharedTags.length && !tagId) setTagId(sharedTags[0].tagId);
  }, [sharedTags, tagId]);

  if (!canAssign || sharedTags.length === 0) return null;

  const submit = async () => {
    if (!tagId || !title.trim()) {
      toast.error("Select a tag and enter a task title");
      return;
    }
    setSaving(true);
    try {
      await workflowService.assignTask({
        tagId: Number(tagId),
        assigneeId: employeeId,
        title: title.trim(),
        description: description.trim() || undefined,
      });
      toast.success(`Task assigned to ${employeeName}`);
      setTitle("");
      setDescription("");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to assign task");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-[#fbfafb] rounded-[8px] border border-black/10 p-5 mb-4">
      <h3 className="text-[18px] font-semibold text-gray-900 mb-3">Assign Task</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
        <div>
          <label className="text-sm font-medium text-gray-600 mb-1 block">Workflow tag</label>
          <select
            value={tagId}
            onChange={(e) => setTagId(Number(e.target.value))}
            className="w-full h-[40px] px-3 rounded-[6px] border border-black/20 bg-white text-sm"
          >
            {sharedTags.map((t) => (
              <option key={t.tagId} value={t.tagId}>
                {t.tagName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-gray-600 mb-1 block">Assign to</label>
          <input
            value={employeeName}
            readOnly
            className="w-full h-[40px] px-3 rounded-[6px] border border-black/20 bg-gray-50 text-sm"
          />
        </div>
      </div>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Task title"
        className="w-full h-[40px] px-3 rounded-[6px] border border-black/20 mb-2 text-sm"
      />
      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Description (optional)"
        rows={2}
        className="w-full px-3 py-2 rounded-[6px] border border-black/20 mb-3 text-sm resize-none"
      />
      <button
        type="button"
        disabled={saving}
        onClick={() => void submit()}
        className="inline-flex items-center gap-2 px-5 py-2 rounded-[6px] bg-[#A00000] text-white text-sm font-semibold hover:bg-[#800000] disabled:opacity-50"
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
        Assign Task
      </button>
    </div>
  );
}
