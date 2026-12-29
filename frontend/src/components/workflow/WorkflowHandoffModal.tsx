import { useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, Loader2, UserCheck, X } from "lucide-react";
import toast from "react-hot-toast";
import {
  workflowService,
  type WorkflowTag,
  type WorkflowTask,
} from "../../api/workflowService";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";

export function WorkflowHandoffModal({
  task,
  onClose,
  onSuccess,
}: {
  task: WorkflowTask | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [tag, setTag] = useState<WorkflowTag | null>(null);
  const [assignableIds, setAssignableIds] = useState<Set<number>>(new Set());
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<number | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!task?.tagId) return;
    let cancelled = false;
    setLoading(true);
    setNote("");
    Promise.all([
      workflowService.listTags().catch(() => [] as WorkflowTag[]),
      workflowService.assignableMembers(task.tagId).catch(() => []),
    ])
      .then(([allTags, assignable]) => {
        if (cancelled) return;
        const found = allTags.find((t) => t.id === task.tagId) || null;
        setTag(found);
        const avail = new Set<number>(assignable.map((m) => m.employeeId));
        setAssignableIds(avail);
        const firstAvail = assignable[0]?.employeeId ?? null;
        setSelectedEmployeeId(firstAvail);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [task]);

  const orderedMembers = useMemo(() => {
    if (!tag?.members) return [];
    return [...tag.members].sort((a, b) => a.priorityOrder - b.priorityOrder);
  }, [tag]);

  if (!task) return null;

  const handleConfirm = async () => {
    if (!task.tagId || !task.entityType || !task.entityId || !task.sectionKey) {
      toast.error("This task cannot be handed off.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await workflowService.handoff({
        tagId: task.tagId,
        entityType: task.entityType,
        entityId: task.entityId,
        sectionKey: task.sectionKey,
      });
      if (res?.handedOffTo) {
        toast.success(`Task passed to ${res.handedOffToName || "the next member"}.`);
        onSuccess();
        onClose();
      } else {
        toast.error("No available member left in this tag hierarchy.");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Handoff failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white border border-gray-200 shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-100 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#A00000]/10 text-[#A00000] shrink-0">
              <ArrowRightLeft className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-gray-900 truncate">
                Hand Off Task
              </h3>
              <p className="text-[11px] text-gray-500 mt-0.5 truncate">
                {task.sectionKey ? `Section: ${task.sectionKey.replace(/_/g, " ")}` : "Workflow Task"}
                {task.tagName ? ` • Tag: ${task.tagName}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-800 mb-2">
              Select Next Member in Tag Hierarchy
            </label>
            {loading ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="w-5 h-5 animate-spin text-[#A00000]" />
              </div>
            ) : orderedMembers.length === 0 ? (
              <p className="text-xs text-gray-500 italic">
                No members configured for this tag.
              </p>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {orderedMembers.map((m, idx) => {
                  const isAvailable = assignableIds.has(m.employeeId);
                  const isSelected = selectedEmployeeId === m.employeeId;
                  const name = m.employee?.name || `Employee #${m.employeeId}`;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!isAvailable}
                      onClick={() => isAvailable && setSelectedEmployeeId(m.employeeId)}
                      className={`w-full px-3 py-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                        !isAvailable
                          ? "border-gray-200 bg-gray-50 opacity-55 cursor-not-allowed"
                          : isSelected
                            ? "border-[#A00000] bg-[#A00000]/5 ring-1 ring-[#A00000]/20"
                            : "border-gray-200 bg-white hover:border-gray-300"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-xs font-bold text-[#A00000] w-5 shrink-0">
                          #{idx + 1}
                        </span>
                        <EmployeeAvatar
                          name={name}
                          avatarUrl={m.employee?.avatarUrl}
                          avatarPresetId={m.employee?.avatarPresetId}
                          size="xs"
                        />
                        <span className="text-xs font-semibold text-gray-900 truncate">
                          {name}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                          isAvailable
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-gray-100 text-gray-500 border border-gray-200"
                        }`}
                      >
                        {isAvailable ? "Available" : idx === 0 ? "Current" : "Unavailable"}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-800 mb-1.5">
              Handoff Note (Optional)
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Add context for the next member..."
              className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#A00000]"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting || loading || assignableIds.size === 0}
            className="h-9 px-4 rounded-lg bg-[#A00000] hover:bg-[#820000] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <UserCheck className="w-3.5 h-3.5" />
            )}
            Confirm Hand Off
          </button>
        </div>
      </div>
    </div>
  );
}
