import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Check, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { workflowService, type WorkflowTask } from "../../../api/workflowService";

type TaskFilter = "all" | "pending" | "done";

const FILTER_TABS: { id: TaskFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pending", label: "Pending" },
  { id: "done", label: "Done" },
];

export interface TaskStats {
  total: number;
  completed: number;
  open: number;
}

interface ProfileTasksCardProps {
  employeeId: number;
  canUpdate?: boolean;
  onStatsChange?: (stats: TaskStats) => void;
}

export const ProfileTasksCard: React.FC<ProfileTasksCardProps> = ({
  employeeId,
  canUpdate = false,
  onStatsChange,
}) => {
  const [tasks, setTasks] = useState<WorkflowTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<TaskFilter>("all");
  const [togglingKey, setTogglingKey] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    const fetcher = canUpdate
      ? () => workflowService.myTasks(false, true)
      : () => workflowService.employeeTasks(employeeId, false, true);

    Promise.resolve(fetcher())
      .then((result) => {
        if (Array.isArray(result)) {
          setTasks(result);
        } else {
          setTasks(result?.today ?? []);
        }
      })
      .catch(() => setTasks([]))
      .finally(() => setLoading(false));
  }, [employeeId, canUpdate]);

  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);

  const completedCount = useMemo(
    () => tasks.filter((t) => t.taskStatus === "completed").length,
    [tasks]
  );
  const openCount = tasks.length - completedCount;

  useEffect(() => {
    onStatsChange?.({ total: tasks.length, completed: completedCount, open: openCount });
  }, [tasks.length, completedCount, openCount, onStatsChange]);

  const filteredTasks = useMemo(() => {
    if (filter === "pending") return tasks.filter((t) => t.taskStatus !== "completed");
    if (filter === "done") return tasks.filter((t) => t.taskStatus === "completed");
    return tasks;
  }, [tasks, filter]);

  const handleToggle = async (task: WorkflowTask) => {
    if (!canUpdate) return;
    const key = `${task.source || "n"}-${task.id}`;
    const nextStatus = task.taskStatus === "completed" ? "pending" : "completed";
    setTogglingKey(key);
    try {
      await workflowService.updateTaskStatus(task.id, nextStatus, task.source);
      setTasks((prev) =>
        prev.map((t) =>
          `${t.source || "n"}-${t.id}` === key ? { ...t, taskStatus: nextStatus } : t
        )
      );
    } catch {
      toast.error("Failed to update task status");
    } finally {
      setTogglingKey(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
      className="bg-white rounded-[16px] border border-[#E2E8F0] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col h-full"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-[16px] font-bold text-[#0F172A] leading-tight">Today&apos;s Tasks</h3>
          <p className="text-[12px] text-[#64748B] mt-0.5">
            {openCount} of {tasks.length} remaining
          </p>
        </div>

        {/* Segmented Filter matching Figma */}
        <div className="inline-flex items-center rounded-[10px] bg-[#F1F5F9] border border-[#E2E8F0]/70 p-1">
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`relative z-10 px-3 py-1 rounded-[7px] text-[12px] font-semibold transition-colors cursor-pointer ${
                  active ? "text-[#0F172A]" : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="profile-tasks-filter-pill"
                    transition={{ type: "spring", stiffness: 450, damping: 34 }}
                    className="absolute inset-0 rounded-[7px] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.08)] -z-10"
                  />
                )}
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center py-12 text-gray-400">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="flex-1 flex items-center justify-center py-12 text-[13px] text-[#94A3B8] rounded-[12px] border border-[#E2E8F0] bg-[#FCFDFE]">
          {filter === "all"
            ? "No tasks assigned for today."
            : filter === "pending"
              ? "All tasks are completed!"
              : "No completed tasks yet."}
        </div>
      ) : (
        <div className="rounded-[12px] border border-[#E2E8F0] overflow-hidden overflow-y-auto max-h-[380px] divide-y divide-[#E2E8F0] bg-white">
          {filteredTasks.map((t) => {
            const key = `${t.source || "n"}-${t.id}`;
            const isCompleted = t.taskStatus === "completed";
            const isBusy = togglingKey === key;
            const category = (t.tagName || t.entityType || "TASK").toString().toUpperCase();
            const isHigh =
              t.tagName?.toLowerCase() === "high" ||
              (t as any).priority?.toString().toLowerCase() === "high";

            return (
              <div
                key={key}
                className="flex items-start gap-3 px-4 py-3.5 hover:bg-[#F8FAFC]/70 transition-colors group"
              >
                <button
                  type="button"
                  disabled={!canUpdate || isBusy}
                  onClick={() => void handleToggle(t)}
                  aria-label={isCompleted ? "Mark task pending" : "Mark task done"}
                  className={`mt-0.5 flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-[5px] border transition-all ${
                    isCompleted
                      ? "bg-[#990F0F] border-[#990F0F] text-white"
                      : "bg-white border-[#E2E8F0] group-hover:border-[#990F0F]"
                  } ${canUpdate ? "cursor-pointer" : "cursor-default opacity-80"}`}
                >
                  {isBusy ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : isCompleted ? (
                    <Check className="w-3 h-3" strokeWidth={3} />
                  ) : null}
                </button>

                <div className="min-w-0 flex-1">
                  <p
                    className={`text-[13px] font-semibold leading-snug ${
                      isCompleted ? "text-[#94A3B8] line-through" : "text-[#0F172A]"
                    }`}
                  >
                    {t.message}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <span className="text-[10.5px] font-semibold tracking-[0.03em] text-[#64748B] uppercase">
                      {category}
                    </span>
                    {isHigh && (
                      <span className="inline-flex items-center rounded-full bg-[#FEE2E2] px-2 py-0.5 text-[10px] font-bold text-[#DC2626]">
                        High
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
};
