import { useState, useEffect, useCallback } from "react";
import { workflowService, type WorkflowTask } from "../../api/workflowService";

export function ProfileTaskPanel({
  employeeId,
  canUpdate = false,
}: {
  employeeId: number;
  canUpdate?: boolean;
}) {
  const [tasks, setTasks] = useState<WorkflowTask[]>([]);
  
  const load = useCallback(() => {
    const fetcher = canUpdate
      ? () => workflowService.myTasks(false, true)
      : () => workflowService.employeeTasks(employeeId, false, true);
      
    Promise.resolve(fetcher())
      .then((result) => {
        if (Array.isArray(result)) {
          setTasks(result);
        } else {
          setTasks(result.today); // Just show today's tasks for the compact view
        }
      })
      .catch(() => setTasks([]));
  }, [employeeId, canUpdate]);

  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);

  const todayStr = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const completedCount = tasks.filter(t => t.taskStatus === "completed").length;
  const remainingCount = tasks.length - completedCount;

  return (
    <div className="bg-white rounded-[12px] p-5 shadow-[0px_2px_8px_rgba(0,0,0,0.04)] border border-gray-100">
      <div className="flex justify-between items-start mb-1">
        <h3 className="font-semibold text-[15px] text-gray-900">Today's Task</h3>
        <span className="text-[12px] text-[#A00000] font-semibold">{remainingCount} of {tasks.length} remaining</span>
      </div>
      <p className="text-[12px] text-gray-400 mb-4">{todayStr}</p>
      
      {tasks.length === 0 ? (
        <p className="text-[12px] text-gray-400 mt-4">No tasks assigned for today.</p>
      ) : (
        <div className="space-y-4 mt-4 overflow-y-auto max-h-[350px] pr-2">
          {tasks.map((t) => {
            const isCompleted = t.taskStatus === "completed";
            const priorityColors: Record<string, string> = {
              High: "text-[#A00000]",
              Medium: "text-amber-500",
              Low: "text-blue-500",
            };
            const pColor = t.tagName ? priorityColors[t.tagName] || "text-gray-500" : "text-gray-500";
            let timeStr = "";
            if (t.dueDate) {
              timeStr = new Date(t.dueDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            }

            return (
              <div key={`${t.source || "n"}-${t.id}`} className="flex items-start justify-between">
                <div className="flex items-start gap-3 truncate pr-2">
                  {isCompleted ? (
                    <div className="w-[18px] h-[18px] rounded bg-emerald-500 flex items-center justify-center shrink-0 mt-0.5" />
                  ) : (
                    <div className="w-[18px] h-[18px] rounded border border-gray-300 shrink-0 mt-0.5 cursor-pointer" />
                  )}
                  <div className="flex flex-col truncate">
                    <span className={`text-[13px] font-semibold truncate ${isCompleted ? "text-gray-400 line-through" : "text-gray-800"}`}>
                      {t.message}
                    </span>
                    <span className={`text-[10px] font-bold uppercase ${pColor}`}>{t.tagName}</span>
                  </div>
                </div>
                <span className="text-[12px] text-gray-400 mt-0.5 shrink-0">{timeStr}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}