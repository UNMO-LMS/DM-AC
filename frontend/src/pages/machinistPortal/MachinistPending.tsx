import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Lock, ChevronRight, Boxes } from "lucide-react";
import { MachinistLayout } from "../../components/machinist/MachinistLayout";
import { useMachinistPortal } from "../../hooks/useMachinistPortal";
import type { MachinistAssignment } from "../../types/machinist.types";
import { formatOperationCode, formatProductionJobId } from "../../lib/jobUtils";
import { formatMachinistRuntimeDisplay } from "../../lib/operationTimePlanDisplay";

function groupLabel(a: MachinistAssignment): string {
  const raw = a.production_due_date || a.earliest_start_date;
  if (!raw) return "Unscheduled";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "Unscheduled";
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

function isLate(a: MachinistAssignment): boolean {
  return a.production_due_date ? new Date(a.production_due_date).getTime() < Date.now() : false;
}

const fmtDate = (v?: string | null) =>
  v ? new Date(v).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "—";

const Field: React.FC<{ label: string; value: React.ReactNode; accent?: boolean }> = ({ label, value, accent }) => (
  <div className="min-w-0">
    <p className="text-[11px] text-gray-400">{label}</p>
    <p className={`text-sm font-semibold truncate ${accent ? "text-[#A00000]" : "text-gray-800"}`}>{value}</p>
  </div>
);

export const MachinistPending: React.FC = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [authChecked, setAuthChecked] = useState(false);
  const [filterRunnableOnly, setFilterRunnableOnly] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const role = data?.user?.role;
        if (!data?.ok || !(role === "machinist" || data.user?.alsoMachinistApproved || role === "admin" || role === "director")) {
          navigate("/machinist-portal");
        } else {
          setAuthChecked(true);
        }
      })
      .catch(() => navigate("/machinist-portal"));
  }, [navigate]);

  const { loading, error, assignments, statusCounts, refetch } = useMachinistPortal("pending", search);

  const runnableCount = useMemo(
    () => assignments.filter((a) => !a.is_locked && a.can_start !== false).length,
    [assignments]
  );

  const filteredAssignments = useMemo(
    () => assignments.filter((a) => (filterRunnableOnly ? !a.is_locked && a.can_start !== false : true)),
    [assignments, filterRunnableOnly]
  );

  const groups = useMemo(() => {
    const map = new Map<string, MachinistAssignment[]>();
    const sorted = [...filteredAssignments].sort((a, b) => {
      const ma = a.machine_id ?? 0;
      const mb = b.machine_id ?? 0;
      if (ma !== mb) return ma - mb;
      return (a.queue_position ?? 9999) - (b.queue_position ?? 9999);
    });
    for (const a of sorted) {
      const key = groupLabel(a);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(a);
    }
    return Array.from(map.entries());
  }, [filteredAssignments]);

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <Loader2 className="w-8 h-8 text-[#A00000] animate-spin" />
      </div>
    );
  }

  const subtitle = `${statusCounts.pending} pending jobs · ${statusCounts.complete} complete · ${statusCounts.running} running`;

  return (
    <MachinistLayout title="Pending" subtitle={subtitle} counts={statusCounts} countsPending={loading} search={search} onSearchChange={setSearch}>
      <div className="p-5 max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3 flex-wrap bg-white p-3 rounded-2xl border border-gray-100 shadow-2xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterRunnableOnly(false)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                !filterRunnableOnly ? "bg-[#A00000] text-white shadow-xs" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              All Pending ({assignments.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterRunnableOnly(true)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                filterRunnableOnly
                  ? "bg-[#059669] text-white shadow-xs"
                  : "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
              }`}
            >
              ⚡ Runnable Only ({runnableCount})
            </button>
          </div>
          {filterRunnableOnly && (
            <p className="text-xs text-emerald-700 font-medium">
              Showing {runnableCount} jobs that are ready to start right now
            </p>
          )}
        </div>
        {loading ? (
          <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 text-[#A00000] animate-spin" /></div>
        ) : error ? (
          <div className="bg-red-50 text-red-700 p-4 rounded-xl text-sm">
            {error}
            <button onClick={() => refetch()} className="ml-2 underline font-semibold">Retry</button>
          </div>
        ) : filteredAssignments.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-gray-400">No pending jobs.</div>
        ) : (
          <div className="max-h-[calc(100vh-220px)] overflow-y-auto overscroll-contain space-y-6 pr-1 custom-scrollbar">
          {groups.map(([label, rows]) => (
            <div key={label} className="space-y-3">
              <h2 className="text-sm font-semibold text-gray-700 sticky top-0 z-10 bg-[#F8FAFC]/95 backdrop-blur-sm py-1">
                {label}
              </h2>
              {rows.map((a) => {
                const late = isLate(a);
                const locked = !!a.is_locked;
                const title = a.item?.item_title || a.operation_name || `Job #${a.job_id}`;
                const jobLabel = formatProductionJobId({
                  id: a.job?.id ?? a.job_id,
                  jobNumber: a.job?.job_number,
                  parentJobId: a.parent_job_id,
                });
                const opCode = formatOperationCode(a.operation_sequence, a.job?.job_number);
                return (
                  <div
                    key={a.id}
                    onClick={() => navigate(`/machinist-portal/operations/${a.job_number || a.id}`)}
                    className={`bg-white rounded-2xl border-l-4 ${late ? "border-l-[#A00000]" : locked ? "border-l-gray-300" : "border-l-[#F59E0B]"} border border-gray-100 shadow-sm p-4 hover:shadow-md cursor-pointer transition-shadow`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-[#A00000]">{jobLabel}</span>
                        {opCode ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-100">
                            {opCode}
                          </span>
                        ) : null}
                        {a.queue_position ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700">
                            Queue #{a.queue_position}
                          </span>
                        ) : null}
                        {late && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEE2E2] text-[#B91C1C]">Late</span>}
                        {locked && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-500 inline-flex items-center gap-1"><Lock className="w-3 h-3" /> Locked</span>}
                        {!locked && a.can_start ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">Runnable</span>
                        ) : null}
                        <span className="text-sm text-gray-500">{a.sales_order?.sales_order_number || a.machine_name || "—"}</span>
                      </div>
                      <ChevronRight className="w-5 h-5 text-gray-300" />
                    </div>

                    {locked && a.locked_reason && (
                      <div className="flex items-center gap-2 text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 mb-3">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        {a.locked_reason}
                      </div>
                    )}

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                      <Field label="Make Item" value={title} />
                      <Field label="Item Description" value={a.item?.item_subtitle || title} />
                      <Field label="Operation" value={opCode ? `${opCode}${a.operation_name ? ` · ${a.operation_name}` : ""}` : a.operation_name || "—"} accent />
                      <Field label="Machine" value={a.machine_name || "—"} />
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <Field label="Setup Item" value={`${a.setup_time_minutes ?? 0} min`} />
                      <Field
                        label="Runtime"
                        value={(() => {
                          const rt = formatMachinistRuntimeDisplay(a);
                          return rt.secondary ? `${rt.primary} (${rt.secondary})` : rt.primary;
                        })()}
                      />
                      <Field label="Earliest Start (Planned)" value={fmtDate(a.earliest_start_date)} />
                      <Field label="Latest Completion (Planned)" value={fmtDate(a.latest_completion_date)} />
                    </div>

                    <div className="flex items-center gap-2 text-xs text-gray-500 mt-3 pt-3 border-t border-gray-50">
                      <Boxes className="w-3.5 h-3.5" />
                      {a.assigned_quantity ?? a.job?.ordered_qty ?? 1} units
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
          </div>
        )}
      </div>
    </MachinistLayout>
  );
};
