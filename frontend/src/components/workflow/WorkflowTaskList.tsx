import { Link } from "react-router-dom";
import { CheckCircle2, ExternalLink, Loader2, UserPlus } from "lucide-react";
import toast from "react-hot-toast";
import { workflowService, type WorkflowTask } from "../../api/workflowService";
import { TaskMessagePreview } from "./TaskMessagePreview";
import { EmptyState } from "../shared/EmptyState";

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-amber-50 text-amber-700 border-amber-100",
  processing: "bg-blue-50 text-blue-700 border-blue-100",
  completed: "bg-emerald-50 text-emerald-700 border-emerald-100",
};

type Props = {
  tasks: WorkflowTask[];
  loading?: boolean;
  emptyMessage?: string;
  canUpdate?: boolean;
  onRefresh?: () => void;
  compact?: boolean;
};

function getWorkflowTaskFallbackUrl(t: WorkflowTask): string | null {
  if (t.actionUrl) return t.actionUrl;
  if (!t.entityType) return null;
  const et = t.entityType.toLowerCase();
  if (et.includes("sales_order") || et.includes("salesorder")) return `/sales-orders${t.entityId ? `/edit/${t.entityId}` : ""}`;
  if (et.includes("quotation")) return `/quotations${t.entityId ? `/edit/${t.entityId}` : ""}`;
  if (et.includes("purchase_order") || et.includes("purchaseorder")) return `/purchase-orders${t.entityId ? `/edit/${t.entityId}` : ""}`;
  if (et.includes("contract")) return `/contracts${t.entityId ? `/edit/${t.entityId}` : ""}`;
  if (et.includes("job") || et.includes("machinist")) return `/machinist-portal/jobs${t.entityId ? `/${t.entityId}` : ""}`;
  if (et.includes("customer")) return `/customers${t.entityId ? `/view/${t.entityId}` : ""}`;
  if (et.includes("vendor")) return `/vendors${t.entityId ? `/view/${t.entityId}` : ""}`;
  return null;
}

export function WorkflowTaskList({
  tasks,
  loading = false,
  emptyMessage = "No pending tasks right now.",
  canUpdate = false,
  onRefresh,
  compact = false,
}: Props) {

  const handoff = async (t: WorkflowTask) => {
    if (!t.tagId || !t.entityType || !t.entityId || !t.sectionKey) {
      toast.error("This task cannot be handed off.");
      return;
    }
    try {
      const res = await workflowService.handoff({
        tagId: t.tagId,
        entityType: t.entityType,
        entityId: t.entityId,
        sectionKey: t.sectionKey,
      });
      if (res?.handedOffTo) {
        toast.success(`Task passed to ${res.handedOffToName || "the next person"}.`);
        onRefresh?.();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Handoff failed.");
    }
  };

  const setStatus = async (id: number, taskStatus: "pending" | "processing" | "completed") => {
    await workflowService.updateTaskStatus(id, taskStatus);
    onRefresh?.();
  };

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
    <div className={`space-y-3 ${compact ? "" : "max-h-[280px] overflow-y-auto"}`}>
      {tasks.map((t) => {
        const targetUrl = getWorkflowTaskFallbackUrl(t);
        const handleTaskClick = () => {
          if (targetUrl) {
            window.open(targetUrl, "_blank", "noopener,noreferrer");
          }
        };
        return (
          <div
            key={t.id}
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
            className={`rounded-lg border border-gray-100 bg-[#fbfafb] flex flex-col sm:flex-row sm:items-center gap-3 ${
              compact ? "p-2.5" : "px-4 py-3"
            } ${targetUrl ? "cursor-pointer hover:border-[#A00000]/30 hover:bg-[#FDF4F6] transition-colors" : ""}`}
          >
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              {t.isLate ? (
                <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                  Late
                </span>
              ) : null}
              {!compact && t.tagName ? (
                <span className="text-[10px] font-semibold text-gray-500">{t.tagName}</span>
              ) : null}
            </div>
            <TaskMessagePreview message={t.message} compact={compact} />
            {t.pendingSectionKeys && t.pendingSectionKeys.length > 1 ? (
              <p className="text-[11px] text-gray-500 mt-1">
                {t.pendingSectionKeys.length} sections pending in sequence
              </p>
            ) : null}
            {!compact && (
              <div className="text-xs text-gray-500 mt-1 flex flex-wrap gap-2">
                {t.tagName ? <span>{t.tagName}</span> : null}
                {t.sectionKey ? <span>{t.sectionKey.replace(/_/g, " ")}</span> : null}
              </div>
            )}
          </div>
          {!compact && (
            <span
              className={`text-xs font-semibold px-3 py-1 rounded-full border capitalize shrink-0 ${
                STATUS_STYLE[t.taskStatus] || STATUS_STYLE.pending
              }`}
            >
              {t.taskStatus}
            </span>
          )}
          <div className="flex items-center gap-2 shrink-0 flex-wrap" onClick={(e) => e.stopPropagation()}>
            {canUpdate && t.taskStatus === "pending" && (
              <button
                type="button"
                onClick={() => void setStatus(t.id, "processing")}
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                Start
              </button>
            )}
            {canUpdate && t.taskStatus === "processing" && (
              <button
                type="button"
                onClick={() => void setStatus(t.id, "completed")}
                className="text-xs font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1"
              >
                <CheckCircle2 className="w-3 h-3" /> Complete
              </button>
            )}
            {canUpdate && t.canHandoff && t.tagId && t.sectionKey && t.taskStatus === "pending" && (
              <button
                type="button"
                onClick={() => void handoff(t)}
                className="text-xs font-semibold text-gray-700 hover:underline inline-flex items-center gap-1"
              >
                <UserPlus className="w-3 h-3" /> Pass to next
              </button>
            )}
            {t.actionUrl ? (
              <Link
                to={t.actionUrl}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#A00000] hover:underline"
              >
                Open <ExternalLink className="w-3 h-3" />
              </Link>
            ) : null}
          </div>
        </div>
      );
    })}
    </div>
  );
}
