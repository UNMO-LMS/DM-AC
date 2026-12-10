import { Link } from "react-router-dom";
import type { EmployeeActivityFeed } from "../../types/employeeDetail.types";

const PRIORITY_STYLE: Record<string, string> = {
  High: "bg-red-50 text-red-700 border-red-100",
  Medium: "bg-amber-50 text-amber-700 border-amber-100",
  Low: "bg-gray-100 text-gray-600 border-gray-200",
};

function activityHref(a: EmployeeActivityFeed["systemActivities"][number]) {
  if (a.entityType === "quotation" && a.entityId) return `/quotations/edit/${a.entityId}`;
  if (a.entityType === "sales_order" && a.entityId) return `/sales-orders/edit/${a.entityId}`;
  if (a.entityType === "customer" && a.entityId) return `/customers/edit/${a.entityId}`;
  if (a.id.startsWith("q-")) return `/quotations/edit/${a.id.slice(2)}`;
  if (a.id.startsWith("so-")) return `/sales-orders/edit/${a.id.slice(3)}`;
  return null;
}

export function EmployeeSystemActivitiesPanel({
  activities,
}: {
  activities: EmployeeActivityFeed["systemActivities"];
}) {
  return (
    <div className="bg-white rounded-[8px] border border-black/10 shadow-sm p-5 w-full">
      <h3 className="text-[18px] font-semibold text-gray-900 mb-5">Last 5 System Activities</h3>
      {activities.length === 0 ? (
        <p className="text-sm text-gray-400">No active system activities.</p>
      ) : (
        <div className="space-y-3">
          {activities.slice(0, 5).map((a) => {
            const href = activityHref(a);
            const inner = (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2 mb-1">
                  <div className="font-semibold text-gray-900 group-hover:text-[#A00000]">{a.title}</div>
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    <span>{a.category}</span>
                    {a.dueDate ? <span>Due: {a.dueDate}</span> : null}
                  </div>
                </div>
                {a.machine ? <div className="text-sm text-gray-500 mb-2">{a.machine}</div> : null}
                <div className="flex items-center justify-between gap-3">
                  {a.priority ? (
                    <span
                      className={`text-xs font-semibold px-3 py-0.5 rounded-full border ${
                        PRIORITY_STYLE[a.priority] || PRIORITY_STYLE.Medium
                      }`}
                    >
                      {a.priority}
                    </span>
                  ) : (
                    <span />
                  )}
                  {a.progress != null ? (
                    <div className="flex items-center gap-2 flex-1 max-w-[180px]">
                      <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#A00000] rounded-full"
                          style={{ width: `${Math.min(100, a.progress)}%` }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-gray-600">{a.progress}%</span>
                    </div>
                  ) : null}
                </div>
              </>
            );

            return href ? (
              <Link
                key={a.id}
                to={href}
                className="group block rounded-[6px] border border-black/10 bg-[#fbfafb] p-4 hover:border-[#A00000]/30 hover:shadow-sm transition-all cursor-pointer"
              >
                {inner}
              </Link>
            ) : (
              <div key={a.id} className="rounded-[6px] border border-black/10 bg-[#fbfafb] p-4">
                {inner}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
