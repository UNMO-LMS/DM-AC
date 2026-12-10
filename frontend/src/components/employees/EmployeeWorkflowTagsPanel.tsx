import { Link } from "react-router-dom";
import { ChevronRight, Tags } from "lucide-react";
import type { EmployeeWorkflowTag } from "../../types/employeeDetail.types";

const PRIORITY_STYLE: Record<string, string> = {
  High: "bg-red-50 text-red-700 border-red-100",
  Medium: "bg-amber-50 text-amber-700 border-amber-100",
  Low: "bg-gray-100 text-gray-600 border-gray-200",
};

export function EmployeeWorkflowTagsPanel({ tags }: { tags: EmployeeWorkflowTag[] }) {
  return (
    <div className="bg-white rounded-[8px] border border-black/10 shadow-sm p-5 w-full">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h3 className="text-[18px] font-semibold text-gray-900">Tags</h3>
        <Link
          to="/settings/tags"
          className="text-xs font-semibold text-[#A00000] hover:underline inline-flex items-center gap-1"
        >
          Manage
          <ChevronRight className="w-3 h-3" />
        </Link>
      </div>
      {tags.length === 0 ? (
        <p className="text-sm text-gray-400">No workflow tags assigned.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {tags.map((t) => (
            <Link
              key={t.membershipId}
              to="/settings/tags"
              className="group flex items-center justify-between gap-3 rounded-[6px] border border-transparent px-2 py-2 -mx-2 hover:border-black/10 hover:bg-[#fbfafb] transition-colors"
            >
              <span className="inline-flex items-center gap-2 min-w-0 text-base font-medium text-gray-900 group-hover:text-[#A00000]">
                <Tags className="w-5 h-5 text-[#A00000] shrink-0" />
                <span className="truncate">{t.tagName}</span>
              </span>
              <span
                className={`shrink-0 text-xs font-semibold px-3 py-1 rounded-full border ${
                  PRIORITY_STYLE[t.priorityLabel] || PRIORITY_STYLE.Medium
                }`}
              >
                {t.priorityLabel}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
