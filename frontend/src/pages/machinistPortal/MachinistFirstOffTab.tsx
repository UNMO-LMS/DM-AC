import React, { useEffect, useState } from "react";
import {
  FileCheck,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Search,
  RefreshCw,
  Loader2,
  ShieldCheck,
  ShieldAlert,
  Eye,
  Check,
  X,
} from "lucide-react";
import { MachinistLayout } from "../../components/machinist/MachinistLayout";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { useMyProfile } from "../../hooks/useMyProfile";
import { api } from "../../lib/api";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { formatOperationCode, formatProductionJobId } from "../../lib/jobUtils";
import {
  isFoReworkAwaitingSetup,
  isLegacyFoRejectedSetupReady,
  plannedSetupMinutesTotal,
} from "../../lib/operationTimePlanDisplay";

function sequenceFromNotes(notes?: string | null): number | null {
  const m = notes?.match(/Sequence:\s*(\d+)/i);
  const n = m ? Number(m[1]) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

function formatFirstOffJobLabel(a: any): string {
  if (a.display_job_label) return a.display_job_label;
  if (a.job?.display_job_label) return a.job.display_job_label;

  const job = a.job;
  const rawNum = job?.job_number?.trim();
  if (rawNum && /^\d+\.\d+$/.test(rawNum)) {
    const [parent, seq] = rawNum.split(".");
    return `Job ${parent} · OP${seq}`;
  }

  const seq = a.operation_sequence ?? sequenceFromNotes(job?.job_notes);
  const parentNum =
    (a.production_job_id != null ? String(a.production_job_id) : null) ||
    (job?.parent_job_id != null ? String(job.parent_job_id) : null) ||
    (job?.parentJobId != null ? String(job.parentJobId) : null) ||
    job?.parent_job_number;

  if (parentNum && seq) return `Job ${parentNum} · OP${seq}`;

  const base = formatProductionJobId({
    id: parentNum ? Number(parentNum) : job?.id,
    jobNumber: job?.job_number,
    parentJobId: job?.parent_job_id ?? job?.parentJobId,
  });
  const op = formatOperationCode(seq, job?.job_number);
  return op ? `${base} · ${op}` : base;
}

export const MachinistFirstOffTab: React.FC = () => {
  const { profile } = useMyProfile();
  const [loading, setLoading] = useState(true);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0, total: 0 });
  const [foRunPieceRuleEnabled, setFoRunPieceRuleEnabled] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const [search, setSearch] = useState("");

  // Modals state
  const [selectedAssignment, setSelectedAssignment] = useState<any | null>(null);
  const [modalType, setModalType] = useState<"approve" | "reject" | null>(null);
  const [actionNotes, setActionNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const role = (profile?.role || "").toLowerCase();
  const isAdminOrDirector = role === "admin" || role === "director";

  const fetchFirstOffs = async () => {
    setLoading(true);
    try {
      const [listRes, countsRes] = await Promise.all([
        api.get(`/api/first-off/list?status=${statusFilter}`),
        api.get("/api/first-off/counts"),
      ]);
      setAssignments(listRes.data?.data || []);
      if (countsRes.data?.counts) {
        setCounts(countsRes.data.counts);
      }
      if (typeof countsRes.data?.fo_run_piece_rule_enabled === "boolean") {
        setFoRunPieceRuleEnabled(countsRes.data.fo_run_piece_rule_enabled);
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.response?.data?.message || "Failed to load First-Off inspection list");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFirstOffs();
  }, [statusFilter]);

  const handleApprove = async () => {
    if (!selectedAssignment) return;
    setSubmitting(true);
    try {
      await api.post(`/api/first-off/${selectedAssignment.id}/approve`, {
        notes: actionNotes,
      });
      toast.success(`First-Off approved for Job #${selectedAssignment.job?.id || selectedAssignment.id}`);
      setSelectedAssignment(null);
      setModalType(null);
      setActionNotes("");
      fetchFirstOffs();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Approval failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!selectedAssignment) return;
    if (!actionNotes.trim()) {
      toast.error("Please provide a rejection reason so the machinist knows what to adjust.");
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/api/first-off/${selectedAssignment.id}/reject`, {
        reason: actionNotes,
      });
      toast.success("First-Off rejected. Machinist notified.");
      setSelectedAssignment(null);
      setModalType(null);
      setActionNotes("");
      fetchFirstOffs();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Rejection failed");
    } finally {
      setSubmitting(false);
    }
  };

  const visibleAssignments =
    statusFilter === "pending"
      ? assignments.filter((a) => Boolean(a.setupCompleted || a.setup_completed))
      : assignments;

  const filtered = visibleAssignments.filter((a) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const jobNum = String(
      a.display_job_label || a.job?.display_job_label || a.job?.job_number || a.production_job_id || ""
    ).toLowerCase();
    const opName = String(a.job?.job_notes || "").toLowerCase();
    const machineName = String(a.machine?.name || "").toLowerCase();
    const partName = String(a.job?.item?.part_number || a.job?.item?.name || "").toLowerCase();
    return jobNum.includes(q) || opName.includes(q) || machineName.includes(q) || partName.includes(q);
  });

  return (
    <MachinistLayout
      title="First-Off Inspections"
      subtitle="Shop-floor test piece inspections and admin sign-offs before labor runtime"
    >
      <div className="p-4 sm:p-6 max-w-[1600px] mx-auto flex flex-col gap-6">
        <TagGatedSection entityType="machinist_portal" sectionKey="machinist_first_off_request">
        {/* Role & Access Info Banner */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-amber-500 to-amber-700 text-white shadow-md shadow-amber-600/20">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-gray-900">First-Off Inspection & Approvals</h1>
                {isAdminOrDirector ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    <ShieldCheck className="w-3 h-3" /> Admin Inspector
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700 border border-gray-200">
                    <Eye className="w-3 h-3" /> Machinist (Viewer)
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Inspect test outputs after setup completes. Only Admin/Director dual roles can sign off First-Off approvals.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchFirstOffs}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-all shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#BF0B1B]" : ""}`} />
              Refresh Queue
            </button>
          </div>
        </div>

        {/* Machinist Notice Banner */}
        {!isAdminOrDirector && (
          <div className="flex items-start gap-4 p-4.5 rounded-2xl bg-amber-50/90 border-2 border-amber-200/90 text-amber-950 shadow-xs">
            <div className="p-2.5 rounded-xl bg-amber-100 border border-amber-300 text-amber-700 shrink-0 mt-0.5 shadow-2xs">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-black text-amber-950">Machinist Notice: Admin Quality Sign-Off Required</h3>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-200/80 text-[11px] font-bold text-amber-900 border border-amber-300/60">
                  Read-Only Mode
                </span>
              </div>
              <p className="text-xs text-amber-900/90 mt-1 leading-relaxed">
                As a Machinist, you can monitor first-off inspection status here. Once you complete your machine setup on your operation page, request an <strong>Admin or Quality Director</strong> to physically inspect your test piece. When they sign off approval, your <strong>Labor Runtime</strong> will unlock automatically.
              </p>
            </div>
          </div>
        )}

        {/* Status Counters */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            onClick={() => setStatusFilter("pending")}
            className={`p-4 rounded-2xl border text-left transition-all ${
              statusFilter === "pending"
                ? "bg-amber-500 text-white border-amber-600 shadow-md shadow-amber-600/20 scale-[1.02]"
                : "bg-white text-gray-800 border-gray-200 hover:border-amber-300"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-xs font-bold uppercase tracking-wider ${statusFilter === "pending" ? "text-white/80" : "text-gray-400"}`}>
                Pending Inspection
              </span>
              <Clock className="w-4 h-4 opacity-80" />
            </div>
            <div className="text-3xl font-black mt-2">{counts.pending}</div>
            <div className={`text-[11px] mt-1 ${statusFilter === "pending" ? "text-white/80" : "text-amber-600 font-semibold"}`}>
              {counts.pending > 0 ? "Requires admin sign-off" : "All setups cleared"}
            </div>
          </button>

          <button
            onClick={() => setStatusFilter("approved")}
            className={`p-4 rounded-2xl border text-left transition-all ${
              statusFilter === "approved"
                ? "bg-emerald-600 text-white border-emerald-700 shadow-md shadow-emerald-700/20 scale-[1.02]"
                : "bg-white text-gray-800 border-gray-200 hover:border-emerald-300"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-xs font-bold uppercase tracking-wider ${statusFilter === "approved" ? "text-white/80" : "text-gray-400"}`}>
                Approved First-Offs
              </span>
              <CheckCircle2 className="w-4 h-4 opacity-80" />
            </div>
            <div className="text-3xl font-black mt-2">{counts.approved}</div>
            <div className={`text-[11px] mt-1 ${statusFilter === "approved" ? "text-white/80" : "text-emerald-600 font-semibold"}`}>
              Labor unlocked & running
            </div>
          </button>

          <button
            onClick={() => setStatusFilter("rejected")}
            className={`p-4 rounded-2xl border text-left transition-all ${
              statusFilter === "rejected"
                ? "bg-rose-600 text-white border-rose-700 shadow-md shadow-rose-700/20 scale-[1.02]"
                : "bg-white text-gray-800 border-gray-200 hover:border-rose-300"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-xs font-bold uppercase tracking-wider ${statusFilter === "rejected" ? "text-white/80" : "text-gray-400"}`}>
                Rejected / Rework
              </span>
              <XCircle className="w-4 h-4 opacity-80" />
            </div>
            <div className="text-3xl font-black mt-2">{counts.rejected}</div>
            <div className={`text-[11px] mt-1 ${statusFilter === "rejected" ? "text-white/80" : "text-rose-600 font-semibold"}`}>
              Awaiting setup adjustment
            </div>
          </button>

          <button
            onClick={() => setStatusFilter("all")}
            className={`p-4 rounded-2xl border text-left transition-all ${
              statusFilter === "all"
                ? "bg-gray-900 text-white border-gray-900 shadow-md scale-[1.02]"
                : "bg-white text-gray-800 border-gray-200 hover:border-gray-400"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-xs font-bold uppercase tracking-wider ${statusFilter === "all" ? "text-white/80" : "text-gray-400"}`}>
                Total First-Off Ops
              </span>
              <FileCheck className="w-4 h-4 opacity-80" />
            </div>
            <div className="text-3xl font-black mt-2">{counts.total}</div>
            <div className={`text-[11px] mt-1 ${statusFilter === "all" ? "text-white/80" : "text-gray-500 font-medium"}`}>
              Across all machine lines
            </div>
          </button>
        </div>

        {/* Search & Filter Bar */}
        <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by Job #, Operation, Part Name, or Machine..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-xl outline-none focus:border-[#BF0B1B]"
            />
          </div>
        </div>

        {/* List of First-Off Inspections */}
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center text-gray-400 bg-white rounded-2xl border border-gray-200">
            <Loader2 className="w-8 h-8 animate-spin text-amber-500 mb-2" />
            <span className="text-sm font-medium">Loading First-Off inspection queue...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-gray-200 p-6">
            <div className="w-14 h-14 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mb-3">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h3 className="text-base font-bold text-gray-900">No First-Off Inspections in this View</h3>
            <p className="text-xs text-gray-500 max-w-sm mt-1">
              {statusFilter === "pending"
                ? "There are currently no setups waiting for First-Off inspection. All machine lines are clear."
                : "No operations found matching the selected filter."}
            </p>
          </div>
        ) : (
          <div className="max-h-[calc(100vh-260px)] overflow-y-auto overscroll-contain pr-1 custom-scrollbar">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((a) => {
              const foRuleOn = Boolean(
                a.fo_run_piece_rule_enabled ?? foRunPieceRuleEnabled
              );
              const foRework = isFoReworkAwaitingSetup({
                fo_run_piece_rule_enabled: foRuleOn,
                fo_attempt_count: a.fo_attempt_count ?? a.foAttemptCount,
                scheduling_status: a.schedulingStatus ?? a.scheduling_status,
                first_off_required: a.firstOffRequired ?? a.first_off_required,
              });
              const legacyRejected = isLegacyFoRejectedSetupReady({
                first_off_status: a.firstOffStatus ?? a.first_off_status,
                scheduling_status: a.schedulingStatus ?? a.scheduling_status,
              });
              const isPending =
                a.firstOffStatus === "pending" &&
                Boolean(a.setupCompleted || a.setup_completed) &&
                !foRework;
              const isApproved = a.firstOffStatus === "approved";
              const isRejected = a.firstOffStatus === "rejected" || foRework;
              const setupPlanMin = plannedSetupMinutesTotal({
                fo_run_piece_rule_enabled: foRuleOn,
                setup_time_minutes: a.setupTimeMinutes ?? a.setup_time_minutes,
                setup_attempt_count: a.setup_attempt_count ?? a.setupAttemptCount,
              });
              const foAttempt = Math.max(0, Number(a.fo_attempt_count ?? a.foAttemptCount ?? 0) || 0);

              return (
                <div
                  key={a.id}
                  className="bg-white rounded-2xl border border-gray-200 shadow-sm hover:shadow-md transition-all flex flex-col justify-between overflow-hidden border-t-4 border-t-amber-500"
                >
                  <div className="p-5 flex flex-col gap-3.5">
                    {/* Header: Job # and Status */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-mono font-bold text-[#BF0B1B] bg-red-50 px-2 py-0.5 rounded-md border border-red-100">
                            {formatFirstOffJobLabel(a)}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-gray-900 mt-1.5 leading-snug">
                          {a.job?.job_notes?.replace(/^Operation:\s*/, "") || "Operation Setup"}
                        </h3>
                      </div>

                      {/* Status Badge */}
                      {isPending && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 animate-pulse border border-amber-300">
                          Awaiting Admin
                        </span>
                      )}
                      {isApproved && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                          ✓ Approved
                        </span>
                      )}
                      {isRejected && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300">
                          {foRework ? "↻ Awaiting redo setup" : "✗ Rejected"}
                        </span>
                      )}
                    </div>

                    {/* Details Grid */}
                    <div className="grid grid-cols-2 gap-2.5 text-xs bg-gray-50 p-3 rounded-xl border border-gray-100">
                      <div>
                        <span className="text-gray-400 font-medium block text-[10px] uppercase">Machine</span>
                        <span className="font-bold text-gray-800 truncate block mt-0.5">
                          {a.machine?.name || "Assigned Machine"}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-400 font-medium block text-[10px] uppercase">Setup Time</span>
                        <span className="font-bold text-gray-800 block mt-0.5">
                          {setupPlanMin} min planned
                          {foAttempt > 0 ? ` · FO attempt ${foAttempt}` : ""}
                        </span>
                      </div>
                    </div>

                    {/* Sign-off details if approved/rejected */}
                    {isApproved && (
                      <div className="bg-emerald-50/80 p-3 rounded-xl border border-emerald-200 text-xs text-emerald-900 space-y-1">
                        <div className="font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          Approved by {a.firstOffApprovedByName || "Admin"}
                        </div>
                        {a.firstOffApprovedAt && (
                          <div className="text-[11px] text-emerald-700">
                            {new Date(a.firstOffApprovedAt).toLocaleString()}
                          </div>
                        )}
                        {a.firstOffNotes && (
                          <div className="text-xs italic text-emerald-800 mt-1">"{a.firstOffNotes}"</div>
                        )}
                      </div>
                    )}

                    {isRejected && (
                      <div className="bg-rose-50/80 p-3 rounded-xl border border-rose-200 text-xs text-rose-900 space-y-1">
                        <div className="font-bold flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                          {foRework
                            ? `Rejected (attempt ${foAttempt || 1}) — awaiting machinist redo setup${
                                a.firstOffRejectedByName ? ` · by ${a.firstOffRejectedByName}` : ""
                              }`
                            : `Rejected by ${a.firstOffRejectedByName || "Admin"}`}
                        </div>
                        {!foRework && legacyRejected && a.firstOffRejectedByName ? (
                          <div className="text-[11px] text-rose-700">Inspector: {a.firstOffRejectedByName}</div>
                        ) : null}
                        {a.firstOffNotes && (
                          <div className="text-xs font-semibold text-rose-800 mt-1">
                            Reason: "{a.firstOffNotes}"
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Card Actions Footer */}
                  <div className="p-3.5 bg-gray-50 border-t border-gray-100 flex items-center justify-between gap-2">
                    <Link
                      to={`/machinist-portal/operations/${a.job?.job_number || a.job?.id || a.id}`}
                      className="inline-flex items-center gap-1 text-xs font-bold text-gray-700 hover:text-gray-900 hover:underline"
                    >
                      <Eye className="w-3.5 h-3.5" /> View Operation
                    </Link>

                    {isPending && isAdminOrDirector && (() => {
                      // ── 3-state setup detection ──────────────────────────────────────
                      // State 1: Setup genuinely complete (machinist finished it)
                      const setupCompleted = Boolean(
                        a.setupCompleted ||
                        (a as any).setup_completed ||
                        (a.job as any)?.setup_completed ||
                        (a.notes && (
                          a.notes.includes("_setupCompletedAt") ||
                          a.notes.includes('"setup_completed":true') ||
                          a.notes.includes("Setup complete")
                        ))
                      );

                      // State 2: Setup has started but not finished (timer running or elapsed > 0)
                      const schedulingStatus = String(
                        a.schedulingStatus || (a as any).scheduling_status || ""
                      );
                      const setupElapsedSeconds = Number(
                        (a as any).setup_elapsed_seconds ||
                        (a as any).setupElapsedSeconds ||
                        0
                      );
                      const hasOperationStarted = Boolean(
                        a.actualOperationStartTime ||
                        (a as any).actual_operation_start_time ||
                        (a as any).actual_runtime_minutes != null ||
                        (a as any).actualRuntimeMinutes != null ||
                        schedulingStatus === "running" ||
                        schedulingStatus === "completed" ||
                        schedulingStatus === "paused" ||
                        (a.notes && a.notes.includes("_setupElapsedSeconds"))
                      );
                      const setupStarted = setupElapsedSeconds > 0 || hasOperationStarted;

                      // Derived booleans for display
                      const setupDone = setupCompleted || schedulingStatus === "running" || schedulingStatus === "completed";
                      const setupInProgress = setupStarted && !setupCompleted;
                      const setupNotStarted = !setupStarted && !setupCompleted;

                      return (
                        <div className="flex items-center gap-1.5">
                          {/* Badge: only show a meaningful state, never mislead */}
                          {setupNotStarted && (
                            <span className="text-[10px] font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded border border-gray-200">
                              Setup Not Started
                            </span>
                          )}
                          {setupInProgress && (
                            <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                              Setup In Progress
                            </span>
                          )}
                          <button
                            onClick={() => {
                              setSelectedAssignment(a);
                              setModalType("reject");
                              setActionNotes("");
                            }}
                            className="px-3 py-1.5 rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 text-xs font-bold transition-all"
                          >
                            Reject
                          </button>
                          <button
                            disabled={!setupDone}
                            title={
                              setupNotStarted
                                ? "Machinist has not started setup yet — cannot approve First-Off"
                                : setupInProgress
                                  ? "Setup must be completed by the machinist before First-Off can be approved"
                                  : "Approve First-Off Inspection"
                            }
                            onClick={() => {
                              setSelectedAssignment(a);
                              setModalType("approve");
                              setActionNotes("");
                            }}
                            className={`px-3 py-1.5 rounded-lg text-white text-xs font-bold shadow-xs transition-all flex items-center gap-1 ${
                              !setupDone
                                ? "bg-gray-400 cursor-not-allowed opacity-60"
                                : "bg-emerald-600 hover:bg-emerald-700"
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" /> Approve
                          </button>
                        </div>
                      );
                    })()}

                    {isPending && !isAdminOrDirector && (
                      <span className="text-[11px] text-amber-700 font-semibold italic">
                        Admin approval required
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          </div>
        )}

        {/* Approve / Reject Modal */}
        {modalType && selectedAssignment && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-200 flex flex-col gap-4 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`p-2 rounded-xl text-white ${
                      modalType === "approve" ? "bg-emerald-600" : "bg-rose-600"
                    }`}
                  >
                    {modalType === "approve" ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-gray-900">
                      {modalType === "approve" ? "Approve First-Off Inspection" : "Reject First-Off Inspection"}
                    </h3>
                    <p className="text-xs text-gray-500">
                      Job #{selectedAssignment.job?.job_number || selectedAssignment.id} — {selectedAssignment.machine?.name}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setModalType(null)}
                  className="p-1 rounded-lg text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                  {modalType === "approve" ? "Inspection Sign-Off Notes (Optional)" : "Reason for Rejection (Required)"}
                </label>
                <textarea
                  rows={3}
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                  placeholder={
                    modalType === "approve"
                      ? "e.g. Dimensions verified within ±0.02mm tolerance. Surface finish clean."
                      : "e.g. Bore diameter undersized by 0.05mm. Please offset tool #3 and rerun test piece."
                  }
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                />
              </div>

              <div className="bg-gray-50 p-3 rounded-xl text-xs text-gray-600 space-y-1 border border-gray-200">
                <div>
                  <strong>Inspector:</strong> {profile?.fullName || "Admin"} ({profile?.role})
                </div>
                <div>
                  <strong>Action:</strong>{" "}
                  {modalType === "approve"
                    ? "Will unlock the labor phase so the machinist can begin runtime."
                    : "Will notify the machinist to make setup adjustments."}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  onClick={() => setModalType(null)}
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-100 transition-all"
                >
                  Cancel
                </button>
                <button
                  onClick={modalType === "approve" ? handleApprove : handleReject}
                  disabled={submitting}
                  className={`px-5 py-2 rounded-xl text-white text-xs font-bold shadow-md transition-all flex items-center gap-1.5 ${
                    modalType === "approve"
                      ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-700/20"
                      : "bg-rose-600 hover:bg-rose-700 shadow-rose-700/20"
                  }`}
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {modalType === "approve" ? "Sign-Off & Approve" : "Reject First-Off"}
                </button>
              </div>
            </div>
          </div>
        )}
        </TagGatedSection>
      </div>
    </MachinistLayout>
  );
};
