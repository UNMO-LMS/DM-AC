import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ListChecks } from "lucide-react";
import { workflowService, type QueueTask } from "../../api/workflowService";
import {
  ageTone,
  groupIcon,
  groupStyle,
  groupTasks,
} from "../../pages/myWork/MyWorkPage";

/** "10 quotations waiting for your Summary" at a glance, linking to My Work. */
export function MyWorkCard() {
  const [tasks, setTasks] = useState<QueueTask[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    workflowService
      .queue("mine")
      .then((t) => !cancelled && setTasks(t))
      .catch(() => !cancelled && setTasks([]));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!tasks || tasks.length === 0) return null;
  const groups = groupTasks(tasks);
  const passed = tasks.filter((t) => t.passedByName).length;
  const overdue = tasks.filter(
    (t) => ageTone(t.assignedAt).label === "Overdue",
  ).length;

  return (
    <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-4 bg-gradient-to-r from-[#A00000] to-[#6d0000] text-white">
        <ListChecks className="w-5 h-5" />
        <div className="flex-1">
          <p className="text-sm font-bold">
            {tasks.length} {tasks.length === 1 ? "task is" : "tasks are"}{" "}
            waiting for you
          </p>
          {(passed > 0 || overdue > 0) && (
            <p className="text-[11px] text-white/80">
              {[
                passed > 0 && `${passed} passed to you by a colleague`,
                overdue > 0 && `${overdue} waiting over 3 days`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
        </div>
        <Link
          to="/my-work"
          className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold"
        >
          Open My Work <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-gray-100">
        {groups.slice(0, 4).map((g, i) => {
          const st = groupStyle(i);
          const Icon = groupIcon(g.key);
          return (
            <Link
              key={g.key}
              to={`/my-work#grp-${g.key}`}
              className="px-5 py-3.5 hover:bg-gray-50 transition-colors flex items-start gap-3"
            >
              <span
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${st.bg} ${st.text}`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span>
                <p className="text-2xl font-bold text-gray-900 leading-none">
                  {g.tasks.length}
                </p>
                <p className="mt-1 text-xs text-gray-600">
                  {g.entityTypeLabel.toLowerCase()}
                  {g.tasks.length === 1 ? "" : "s"} waiting for your{" "}
                  <b className="text-gray-900">{g.title}</b>
                </p>
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
