import { Link } from "react-router-dom";
import { useCallback, useEffect, useMemo, useState } from "react";
import { workflowService, type WorkflowTask } from "../../api/workflowService";
import { WorkflowTaskList } from "../workflow/WorkflowTaskList";

export function DashboardWorkflowTasks() {
  const [tasks, setTasks] = useState<WorkflowTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTag, setSelectedTag] = useState<string>("_all");

  const load = useCallback(() => {
    setLoading(true);
    workflowService
      .myTasks(false, true)
      .then((result) => {
        const list = Array.isArray(result) ? result : result.all || result.today || [];
        setTasks(list);
      })
      .catch(() => setTasks([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);

  const tagNames = useMemo(() => {
    const set = new Set<string>();
    for (const t of tasks) {
      if (t.tagName) set.add(t.tagName);
    }
    return [...set].sort();
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    if (selectedTag === "_all") return tasks;
    return tasks.filter((t) => t.tagName === selectedTag);
  }, [tasks, selectedTag]);

  const handedOffCount = useMemo(
    () => tasks.filter((t) => t.type === "handoff" || t.type === "your_turn").length,
    [tasks]
  );

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-gray-900">My workflow tasks</h3>
          <p className="text-xs text-gray-400">
            {tasks.length} pending
            {handedOffCount > 0 ? ` • ${handedOffCount} handed off to you` : ""} — pass to a team member anytime
          </p>
        </div>
        <Link to="/profile" className="text-xs font-semibold text-[#A00000] hover:underline shrink-0">
          View profile
        </Link>
      </div>

      {tagNames.length > 1 && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setSelectedTag("_all")}
            className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
              selectedTag === "_all"
                ? "bg-[#A00000] text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            All ({tasks.length})
          </button>
          {tagNames.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setSelectedTag(name)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
                selectedTag === name
                  ? "bg-[#A00000] text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      <WorkflowTaskList
        tasks={filteredTasks.slice(0, 8)}
        loading={loading}
        canUpdate
        grouped
        onRefresh={load}
      />
    </div>
  );
}
