import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ExternalLink, Loader2, Search } from "lucide-react";
import { workflowService, type OverrideEntry } from "../../api/workflowService";

function timeAgo(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}

function hrefFor(r: OverrideEntry) {
  if (r.entityType === "quotation") {
    if (r.sectionKey === "quotation_send") return `/quotations/edit/${r.entityId}/email`;
    return `/quotations/edit/${r.entityId}${r.sectionKey ? `?section=${encodeURIComponent(r.sectionKey)}` : ""}`;
  }
  return null;
}

/** Every edit made outside a tag or out of turn, for everyone, newest first. */
export function WorkflowOverridesLog() {
  const [rows, setRows] = useState<OverrideEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  useEffect(() => {
    workflowService
      .overrides()
      .then(setRows)
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((r) =>
      [r.userName, r.recordLabel, r.sectionLabel, r.summary].some((v) => v?.toLowerCase().includes(needle))
    );
  }, [rows, q]);

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-10 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#A00000]" />
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <div className="px-5 py-3.5 border-b border-gray-100 flex flex-wrap items-center gap-3 justify-between">
        <div>
          <h3 className="text-sm font-bold text-gray-900">Edits outside the tag</h3>
          <p className="text-xs text-gray-500">
            Who changed tagged work they do not own, or work assigned to someone else. Latest 200.
          </p>
        </div>
        <label className="relative">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search person or record…"
            className="h-8 pl-8 pr-3 rounded-lg border border-gray-200 text-xs w-60 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
          />
        </label>
      </div>
      {shown.length === 0 ? (
        <p className="px-5 py-10 text-center text-xs text-gray-400">
          {rows.length ? "Nothing matches." : "No one has edited outside their tag yet."}
        </p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {shown.map((r) => {
            const href = hrefFor(r);
            return (
              <li key={r.id} className="px-5 py-3 flex items-start gap-3">
                <span className="mt-0.5 w-7 h-7 rounded-full bg-amber-50 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-gray-900">
                    <b>{r.userName || "Someone"}</b> {r.summary}
                  </p>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    {r.recordLabel} · {timeAgo(r.at)}
                  </p>
                </div>
                {href && (
                  <Link
                    to={href}
                    className="text-[11px] font-semibold text-[#A00000] inline-flex items-center gap-1 hover:underline shrink-0"
                  >
                    Open <ExternalLink className="w-3 h-3" />
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
