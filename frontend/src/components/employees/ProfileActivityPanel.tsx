import { Link } from "react-router-dom";
import type { EmployeeActivityFeed } from "../../types/employeeDetail.types";

function activityHref(a: EmployeeActivityFeed["systemActivities"][number]) {
  if (a.entityType === "quotation" && a.entityId) return `/quotations/edit/${a.entityId}`;
  if (a.entityType === "sales_order" && a.entityId) return `/sales-orders/edit/${a.entityId}`;
  if (a.entityType === "customer" && a.entityId) return `/customers/edit/${a.entityId}`;
  if (a.id.startsWith("q-")) return `/quotations/edit/${a.id.slice(2)}`;
  if (a.id.startsWith("so-")) return `/sales-orders/edit/${a.id.slice(3)}`;
  return null;
}

export function ProfileActivityPanel({ activities }: { activities: EmployeeActivityFeed["systemActivities"] }) {
  const todayActivities = activities.filter(a => {
    const d = new Date(a.timestamp);
    const today = new Date();
    return d.getDate() === today.getDate() && d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
  });
  
  const displayActivities = todayActivities.length > 0 ? todayActivities.slice(0, 7) : activities.slice(0, 7);
  
  const todayStr = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

  return (
    <div className="bg-white rounded-[12px] p-5 shadow-[0px_2px_8px_rgba(0,0,0,0.04)] border border-gray-100 flex-1 mt-6 overflow-hidden">
      <h3 className="font-semibold text-[15px] text-gray-900">Activity Today</h3>
      <p className="text-[12px] text-gray-400 mb-4">{todayStr}</p>
      
      {displayActivities.length === 0 ? (
        <p className="text-[12px] text-gray-400">No activities recorded yet.</p>
      ) : (
        <div className="space-y-3 mt-4 overflow-y-auto max-h-[300px] pr-2">
          {displayActivities.map((a, i) => {
            const href = activityHref(a);
            const timeStr = new Date(a.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            
            const inner = (
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-3 truncate pr-2">
                  <div className="w-4 h-4 rounded border border-gray-300 shrink-0" />
                  <span className="text-[13px] font-semibold text-gray-800 truncate hover:text-[#A00000]">{a.title}</span>
                </div>
                <span className="text-[12px] text-gray-400 shrink-0">{timeStr}</span>
              </div>
            );

            return href ? (
              <Link key={a.id || i} to={href} className="block group">
                {inner}
              </Link>
            ) : (
              <div key={a.id || i}>{inner}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}