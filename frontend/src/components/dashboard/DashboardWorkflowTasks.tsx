import { Link } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import { workflowService, type WorkflowTask } from "../../api/workflowService";
import { WorkflowTaskList } from "../workflow/WorkflowTaskList";

export function DashboardWorkflowTasks() {
  const [tasks, setTasks] = useState<WorkflowTask[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    workflowService
      .myTasks(false, true)
      .then((result) => {
        const tasks = Array.isArray(result) ? result : result.today;
        setTasks(tasks);
      })
      .catch(() => setTasks([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-base font-semibold text-gray-900">My workflow tasks</h3>
          <p className="text-xs text-gray-400">Assigned to you — pass to a junior when you are busy</p>
        </div>
        <Link to="/profile" className="text-xs font-semibold text-[#A00000] hover:underline">
          View profile
        </Link>
      </div>
      <WorkflowTaskList
        tasks={tasks.slice(0, 6)}
        loading={loading}
        canUpdate
        onRefresh={load}
      />
    </div>
  );
}
