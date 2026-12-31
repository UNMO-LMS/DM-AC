import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRightLeft, CheckCircle2, ExternalLink, Loader2 } from "lucide-react";
import { workflowService, type WorkflowTask } from "../../api/workflowService";
import { TaskMessagePreview } from "./TaskMessagePreview";
import { EmptyState } from "../shared/EmptyState";
import { WorkflowHandoffModal } from "./WorkflowHandoffModal";
import { WORKFLOW_CATEGORY_LABELS } from "../../lib/workflowCatalogFallback";

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  processing: "bg-[#A00000]/10 text-[#A00000] border-[#A00000]/25",
  completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

type Props = {
  tasks: WorkflowTask[];
  loading?: boolean;
  emptyMessage?: string;
  canUpdate?: boolean;
  onRefresh?: () => void;
  compact?: boolean;
  grouped?: boolean;
};

function getWorkflowTaskFallbackUrl(t: WorkflowTask): string | null {
  let base: string | null = t.actionUrl || null;
  if (!base && t.entityType) {
    const et = t.entityType.toLowerCase();
    if (et.includes("sales_order") || et.includes("salesorder")) base = `/sales-orders${t.entityId ? `/edit/${t.entityId}` : ""}`;
    else if (et.includes("quotation")) base = `/quotations${t.entityId ? `/edit/${t.entityId}` : ""}`;
    else if (et.includes("purchase_order") || et.includes("purchaseorder")) base = `/purchase-orders${t.entityId ? `/edit/${t.entityId}` : ""}`;
    else if (et.includes("contract")) base = `/contracts${t.entityId ? `/edit/${t.entityId}` : ""}`;
    else if (et.includes("job") || et.includes("machinist")) base = `/jobs${t.entityId ? `/edit/${t.entityId}` : ""}`;
    else if (et.includes("customer")) base = `/customers${t.entityId ? `/edit/${t.entityId}` : ""}`;
    else if (et.includes("vendor")) base = `/vendors${t.entityId ? `/edit/${t.entityId}` : ""}`;
    else if (et === "rfq") base = `/rfqs${t.entityId ? `/edit/${t.entityId}` : ""}`;
  }
  if (!base) return null;
  if (t.sectionKey && !base.includes("section=")) {
    const sep = base.includes("?") ? "&" : "?";
    return `${base}${sep}section=${encodeURIComponent(t.sectionKey)}`;
  }
  return base;
}

function groupLabelForTask(t: WorkflowTask): string {
  const mod = t.entityType
    ? WORKFLOW_CATEGORY_LABELS[t.entityType] || t.entityType.replace(/_/g, " ")
    : "General";
  const sec = t.sectionKey ? t.sectionKey.replace(/_/g, " ") : "Workflow";
  return `${mod} — ${sec}`;
}

export function WorkflowTaskList({
  tasks,
  loading = false,
  emptyMessage = "No pending tasks right now.",
  canUpdate = false,
  onRefresh,
  compact = false,
  grouped = false,
}: Props) {
  const [handoffTask, setHandoffTask] = useState<WorkflowTask | null>(null);

  const setStatus = async (t: WorkflowTask, taskStatus: "pending" | "processing" | "completed") => {
    await workflowService.updateTaskStatus(t.id, taskStatus, t.source);
    onRefresh?.();
  };

  const groups = useMemo(() => {
    if (!grouped) return [{ label: "", items: tasks }];
    const map = new Map<string, WorkflowTask[]>();
    for (const t of tasks) {
      const lbl = groupLabelForTask(t);
      const arr = map.get(lbl) || [];
      arr.push(t);
      map.set(lbl, arr);
    }
    return [...map.entries()].map(([label, items]) => ({ label, items }));
  }, [tasks, grouped]);

  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="w-6 h-6 animate-spin text-[#A00000]" />
      </div>
    );
  }

  if (tasks.length === 0) {
    return <EmptyState message={emptyMessage} subtext="New assignments will appear here" compact={compact} />;
  }

  return (
    <>
      <div className={`space-y-4 ${compact ? "" : "max-h-[420px] overflow-y-auto pr-1"}`}>
        {groups.map((grp) => (
          <div key={grp.label || "_ungrouped"} className="space-y-2">
            {grouped && grp.label && (
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold text-gray-800 capitalize">
                  {grp.label}
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  {grp.items.length} Pending
                </span>
              </div>
            )}

            <div className="space-y-2">
              {grp.items.map((t) => {
                const targetUrl = getWorkflowTaskFallbackUrl(t);
                const handleTaskClick = () => {
                  if (targetUrl) {
                    window.open(targetUrl, "_blank", "noopener,noreferrer");
                  }
                };
                return (
                  <div
                    key={`${t.source || "n"}-${t.id}`}
                    role={targetUrl ? "link" : undefined}
                    tabIndex={targetUrl ? 0 : undefined}
                    onClick={targetUrl ? handleTaskClick : undefined}
                    onKeyDown={
                      targetUrl
                        ? (e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleTaskClick();
                            }
                          }
                        : undefined
                    }
                    className={`rounded-xl border border-gray-200 bg-white flex flex-col sm:flex-row sm:items-center gap-3 ${
                      compact ? "p-2.5" : "px-4 py-3"
                    } ${
                      targetUrl
                        ? "cursor-pointer hover:border-[#A00000]/40 hover:bg-[#A00000]/[0.02] transition-colors"
                        : ""
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        {t.isLate ? (
                          <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-[#A00000]/10 text-[#A00000] border border-[#A00000]/25">
                            Late
                          </span>
                        ) : null}
                        {t.tagName ? (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 border border-gray-200">
                            {t.tagName}
                          </span>
                        ) : null}
                        {t.sectionKey ? (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 capitalize">
                            Missing: {t.sectionKey.replace(/_/g, " ")}
                          </span>
                        ) : null}
                        {t.type === "handoff" ? (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                            Handed Off
                          </span>
                        ) : null}
                      </div>
                      <TaskMessagePreview message={t.message} compact={compact} />
                      {t.pendingSectionKeys && t.pendingSectionKeys.length > 1 ? (
                        <p className="text-[11px] text-gray-500 mt-1">
                          {t.pendingSectionKeys.length} sections pending in sequence
                        </p>
                      ) : null}
                    </div>

                    {!compact && (
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border capitalize shrink-0 ${
                          STATUS_STYLE[t.taskStatus] || STATUS_STYLE.pending
                        }`}
                      >
                        {t.taskStatus}
                      </span>
                    )}

                    <div
                      className="flex items-center gap-2 shrink-0 flex-wrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {canUpdate && t.taskStatus === "pending" && (
                        <button
                          type="button"
                          onClick={() => void setStatus(t, "processing")}
                          className="h-7 px-2.5 rounded-lg border border-gray-200 bg-white text-[11px] font-semibold text-gray-700 hover:border-[#A00000] hover:text-[#A00000]"
                        >
                          Start
                        </button>
                      )}
                      {canUpdate && t.taskStatus === "processing" && (
                        <button
                          type="button"
                          onClick={() => void setStatus(t, "completed")}
                          className="h-7 px-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Complete
                        </button>
                      )}
                      {canUpdate &&
                        t.canHandoff &&
                        t.tagId &&
                        t.sectionKey &&
                        t.taskStatus === "pending" && (
                          <button
                            type="button"
                            onClick={() => setHandoffTask(t)}
                            className="h-7 px-2.5 rounded-lg bg-[#A00000] hover:bg-[#820000] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <ArrowRightLeft className="w-3 h-3" /> Hand Off
                          </button>
                        )}
                      {targetUrl ? (
                        <Link
                          to={targetUrl}
                          className="h-7 px-2.5 rounded-lg border border-gray-200 bg-white inline-flex items-center gap-1 text-[11px] font-semibold text-[#A00000] hover:border-[#A00000]"
                        >
                          Open <ExternalLink className="w-3 h-3" />
                        </Link>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <WorkflowHandoffModal
        task={handoffTask}
        onClose={() => setHandoffTask(null)}
        onSuccess={() => onRefresh?.()}
      />
    </>
  );
}
