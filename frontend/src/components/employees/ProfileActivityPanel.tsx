import { Link } from "react-router-dom";
import { FileText } from "lucide-react";
import type { EmployeeActivityFeed } from "../../types/employeeDetail.types";

function activityHref(a: EmployeeActivityFeed["systemActivities"][number]) {
  if (a.entityType === "quotation" && a.entityId) return `/quotations/edit/${a.entityId}`;
  if (a.entityType === "sales_order" && a.entityId) return `/sales-orders/edit/${a.entityId}`;
  if (a.entityType === "customer" && a.entityId) return `/customers/edit/${a.entityId}`;
  if (a.id.startsWith("q-")) return `/quotations/edit/${a.id.slice(2)}`;
  if (a.id.startsWith("so-")) return `/sales-orders/edit/${a.id.slice(3)}`;
  return null;
}

function formatActivityTime(ts?: string | null): string {
  if (!ts) return "—";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function ProfileActivityPanel({
  activities,
}: {
  activities: EmployeeActivityFeed["systemActivities"];
}) {
  const todayActivities = activities.filter((a) => {
    const d = new Date(a.timestamp);
    if (Number.isNaN(d.getTime())) return false;
    const today = new Date();
    return (
      d.getDate() === today.getDate() &&
      d.getMonth() === today.getMonth() &&
      d.getFullYear() === today.getFullYear()
    );
  });

  const displayActivities =
    todayActivities.length > 0 ? todayActivities.slice(0, 7) : activities.slice(0, 7);

  const todayStr = new Date().toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div className="bg-white rounded-[12px] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] border border-gray-200/90 flex-1 overflow-hidden">
      <h3 className="font-semibold text-[15px] text-gray-900">Activity Today</h3>
      <p className="text-[12px] text-gray-400 mb-4">{todayStr}</p>

      {displayActivities.length === 0 ? (
        <p className="text-[12.5px] text-gray-400">No activities recorded yet.</p>
      ) : (
        <div className="space-y-3 mt-3 overflow-y-auto max-h-[300px] pr-1">
          {displayActivities.map((a, i) => {
            const href = activityHref(a);
            const timeStr = formatActivityTime(a.timestamp);

            const inner = (
              <div className="flex items-center justify-between w-full gap-2 py-1 px-1.5 -mx-1.5 rounded-lg hover:bg-gray-50 transition-colors">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-3.5 h-3.5 text-gray-400 shrink-0 group-hover:text-[#9E0000]" />
                  <span className="text-[13px] font-medium text-gray-800 truncate group-hover:text-[#9E0000]">
                    {a.title}
                  </span>
                </div>
                <span className="text-[11.5px] text-gray-400 shrink-0 tabular-nums">
                  {timeStr}
                </span>
              </div>
            );

            return href ? (
              <Link key={a.id || i} to={href} className="block group">
                {inner}
              </Link>
            ) : (
              <div key={a.id || i} className="group">
                {inner}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
