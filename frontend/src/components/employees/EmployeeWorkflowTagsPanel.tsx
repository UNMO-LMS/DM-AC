import { Link } from "react-router-dom";
import { ChevronRight, Tags } from "lucide-react";
import type { EmployeeWorkflowTag } from "../../types/employeeDetail.types";

const PRIORITY_STYLE: Record<
  string,
  { bg: string; text: string; dot: string; border: string }
> = {
  High: { bg: "#FEF2F2", text: "#DC2626", dot: "#EF4444", border: "#FECACA" },
  Medium: { bg: "#FFFBEB", text: "#B45309", dot: "#F59E0B", border: "#FDE68A" },
  Low: { bg: "#F3F4F6", text: "#4B5563", dot: "#9CA3AF", border: "#E5E7EB" },
};

export function EmployeeWorkflowTagsPanel({ tags }: { tags: EmployeeWorkflowTag[] }) {
  return (
    <div className="bg-white rounded-[12px] border border-gray-200/90 shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-5 w-full">
      <div className="flex items-center justify-between gap-3 mb-3.5">
        <h3 className="text-[15px] font-semibold text-gray-900">Tags</h3>
        <Link
          to="/settings/tags"
          className="text-xs font-semibold text-[#9E0000] hover:underline inline-flex items-center gap-0.5"
        >
          Manage
          <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </div>
      {tags.length === 0 ? (
        <p className="text-[13px] text-gray-400">No workflow tags assigned.</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {tags.map((t) => {
            const s = PRIORITY_STYLE[t.priorityLabel] || PRIORITY_STYLE.Medium;
            return (
              <Link
                key={t.membershipId}
                to="/settings/tags"
                className="group flex items-center justify-between gap-2.5 rounded-lg border border-transparent px-2 py-1.5 -mx-2 hover:border-gray-200/80 hover:bg-gray-50/80 transition-colors"
              >
                <span className="inline-flex items-center gap-2 min-w-0 text-[13px] font-medium text-gray-800 group-hover:text-[#9E0000]">
                  <Tags className="w-4 h-4 text-[#9E0000] shrink-0" />
                  <span className="truncate">{t.tagName}</span>
                </span>
                <span
                  style={{ background: s.bg, color: s.text, borderColor: s.border }}
                  className="shrink-0 inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ background: s.dot }}
                  />
                  {t.priorityLabel}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
