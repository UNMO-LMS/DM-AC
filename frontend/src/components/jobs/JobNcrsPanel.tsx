import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ChevronDown, ChevronUp, Loader2, Search, X } from "lucide-react";
import { jobService } from "../../api/jobService";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { useTagPermission } from "../../hooks/useTagPermission";
import { WorkflowTagBadge } from "../shared/WorkflowTagBadge";
import type { JobNcrSummary } from "../../lib/jobNcrApi";

type Props = {
  jobId: number;
};

const COLLAPSE_THRESHOLD = 5;

function classBadgeTone(ncClass?: string | null): string {
  const normalized = (ncClass || "").trim().toLowerCase();
  if (normalized === "critical") return "bg-red-50 text-[#a00000] border-red-200";
  if (normalized === "major") return "bg-amber-50 text-amber-800 border-amber-200";
  if (normalized === "minor") return "bg-slate-100 text-slate-700 border-slate-200";
  return "bg-slate-50 text-slate-600 border-slate-200";
}

/** Lists raised NCRs in a bounded, collapsible panel — use header **Create an NCR** to add new ones. */
export const JobNcrsPanel: React.FC<Props> = ({ jobId }) => {
  const navigate = useNavigate();
  const { user } = useCurrentUser();
  const { hasPermission, enforcementMode, requiredTagNames, requiredTagIds } = useTagPermission(
    "job_ncr",
    "_full_page"
  );
  const [loading, setLoading] = useState(true);
  const [ncrs, setNcrs] = useState<JobNcrSummary[]>([]);
  const [expanded, setExpanded] = useState(true);
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const rows = await jobService.listNcrs(jobId);
      setNcrs(rows);
      setExpanded(rows.length <= COLLAPSE_THRESHOLD);
      setQuery("");
    } catch {
      setNcrs([]);
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredNcrs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ncrs;
    return ncrs.filter((ncr) =>
      [ncr.ncrNo, ncr.ncrType, ncr.ncClass, ncr.raisedDate, ncr.raisedBy]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [ncrs, query]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-500 py-1">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        Loading NCRs…
      </div>
    );
  }

  if (ncrs.length === 0) {
    return null;
  }

  const latestNcr = ncrs[0];

  return (
    <div className="bg-white rounded-[8px] border border-[#e8e8e8] shadow-[0_2px_5px_rgba(0,0,0,0.04)] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#fafafa] border-b border-[#e8e8e8]">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex items-center gap-2 text-left min-w-0 group"
          aria-expanded={expanded}
        >
          <AlertTriangle className="w-3.5 h-3.5 text-[#a00000] shrink-0" />
          <span className="text-xs font-bold text-[#25282d] group-hover:text-[#a00000] transition-colors">
            Raised NCRs
          </span>
          <span className="inline-flex items-center justify-center px-2 py-0.5 text-[11px] font-semibold rounded-full bg-red-50 text-[#a00000] border border-red-200">
            {ncrs.length}
          </span>
          {requiredTagNames.length > 0 && (
            <WorkflowTagBadge
              tagNames={requiredTagNames}
              hasPermission={hasPermission}
              enforcementMode={enforcementMode}
              compact
            />
          )}
          {!expanded && latestNcr && (
            <span className="text-[11px] text-[#85888d] truncate">
              Latest: NCR {latestNcr.ncrNo}
              {latestNcr.raisedDate ? ` · ${latestNcr.raisedDate}` : ""}
            </span>
          )}
        </button>

        <div className="flex items-center gap-2 ml-auto">
          {expanded && ncrs.length > COLLAPSE_THRESHOLD && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#85888d] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter NCRs…"
                aria-label="Filter raised NCRs"
                className="h-7 w-44 sm:w-56 pl-8 pr-7 text-xs rounded-md border border-[#e8e8e8] bg-white text-[#25282d] placeholder:text-[#85888d] focus:outline-none focus:border-[#a00000]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear NCR filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#85888d] hover:text-[#25282d]"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-[#e8e8e8] bg-white text-[11px] font-medium text-[#25282d] hover:border-[#a00000] hover:text-[#a00000] transition-colors"
          >
            {expanded ? (
              <>
                Collapse
                <ChevronUp className="w-3.5 h-3.5" />
              </>
            ) : (
              <>
                Show all
                <ChevronDown className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="max-h-[260px] overflow-y-auto overflow-x-auto">
          {filteredNcrs.length === 0 ? (
            <div className="px-4 py-4 text-xs text-[#85888d] flex items-center justify-between">
              <span>No NCRs match &ldquo;{query}&rdquo;.</span>
              <button
                type="button"
                onClick={() => setQuery("")}
                className="text-[#a00000] font-semibold hover:underline"
              >
                Clear filter
              </button>
            </div>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-[#fafafa] border-b border-[#e8e8e8]">
                <tr className="text-left text-[#85888d]">
                  <th className="py-2 pl-4 pr-3 font-semibold whitespace-nowrap">NCR No.</th>
                  <th className="py-2 pr-3 font-semibold whitespace-nowrap">Type</th>
                  <th className="py-2 pr-3 font-semibold whitespace-nowrap">Class</th>
                  <th className="py-2 pr-3 font-semibold whitespace-nowrap">Raised</th>
                  <th className="py-2 pl-3 pr-4 font-semibold text-right whitespace-nowrap">Open</th>
                </tr>
              </thead>
              <tbody>
                {filteredNcrs.map((ncr) => (
                  <tr
                    key={ncr.id}
                    className="border-b border-slate-100 last:border-0 hover:bg-[#fafafa] transition-colors"
                  >
                    <td className="py-2 pl-4 pr-3 font-semibold text-[#25282d] whitespace-nowrap">
                      {ncr.ncrNo}
                    </td>
                    <td className="py-2 pr-3 text-[#25282d] whitespace-nowrap">{ncr.ncrType}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {ncr.ncClass ? (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${classBadgeTone(
                            ncr.ncClass
                          )}`}
                        >
                          {ncr.ncClass}
                        </span>
                      ) : (
                        <span className="text-[#85888d]">—</span>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-[#85888d] whitespace-nowrap">
                      {[ncr.raisedDate, ncr.raisedBy].filter(Boolean).join(" · ") || "—"}
                    </td>
                    <td className="py-2 pl-3 pr-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => navigate(`/jobs/edit/${jobId}/ncr/${ncr.id}`)}
                        className="text-[#a00000] font-semibold hover:underline"
                      >
                        {(requiredTagIds.length > 0
                          ? hasPermission || enforcementMode !== "strict"
                          : user?.id != null &&
                            ncr.raisedByUserId != null &&
                            Number(ncr.raisedByUserId) === Number(user.id))
                          ? "View / Edit"
                          : "View"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
};
