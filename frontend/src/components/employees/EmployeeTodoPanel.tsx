import { useCallback, useEffect, useState } from "react";
import { workflowService, type WorkflowTask } from "../../api/workflowService";
import { WorkflowTaskList } from "../workflow/WorkflowTaskList";

type TabKey = "today" | "late";

export function EmployeeTodoPanel({
  employeeId,
  canUpdate = false,
}: {
  employeeId: number;
  canUpdate?: boolean;
}) {
  const [tab, setTab] = useState<TabKey>("today");
  const [todayTasks, setTodayTasks] = useState<WorkflowTask[]>([]);
  const [lateTasks, setLateTasks] = useState<WorkflowTask[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    const fetcher = canUpdate
      ? () => workflowService.myTasks(false, true)
      : () => workflowService.employeeTasks(employeeId, false, true);
    Promise.resolve(fetcher())
      .then((result) => {
        if (Array.isArray(result)) {
          setTodayTasks(result);
          setLateTasks([]);
        } else {
          setTodayTasks(result.today);
          setLateTasks(result.late);
        }
      })
      .catch(() => {
        setTodayTasks([]);
        setLateTasks([]);
      })
      .finally(() => setLoading(false));
  }, [employeeId, canUpdate]);

  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);

  const activeTasks = tab === "today" ? todayTasks : lateTasks;

  return (
    <div className="bg-white rounded-[8px] border border-black/10 shadow-sm p-5 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h3 className="text-[18px] font-semibold text-gray-900">Tasks</h3>
        <div className="inline-flex rounded-full border border-gray-200 p-0.5 bg-gray-50">
          <button
            type="button"
            onClick={() => setTab("today")}
            className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors ${
              tab === "today" ? "bg-white text-[#A00000] shadow-sm" : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Today&apos;s Tasks
            {todayTasks.length > 0 ? (
              <span className="ml-1.5 text-[10px] bg-[#A00000]/10 text-[#A00000] px-1.5 py-0.5 rounded-full">
                {todayTasks.length}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => setTab("late")}
            className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors ${
              tab === "late" ? "bg-white text-amber-700 shadow-sm" : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Pending / Late
            {lateTasks.length > 0 ? (
              <span className="ml-1.5 text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded-full">
                {lateTasks.length}
              </span>
            ) : null}
          </button>
        </div>
      </div>
      <WorkflowTaskList
        tasks={activeTasks}
        loading={loading}
        canUpdate={canUpdate}
        onRefresh={load}
        emptyMessage={
          tab === "today"
            ? "No tasks due today."
            : "No overdue or pending tasks from previous days."
        }
      />
    </div>
  );
}
