import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Cpu, Loader2, Lock, PlayCircle, Clock, ListOrdered } from "lucide-react";
import type { MachinistAssignment, MachinistMachine } from "../../types/machinist.types";
import { formatOperationCode, formatProductionJobId } from "../../lib/jobUtils";

type QueueRole = "active" | "queue" | "pending" | "complete";

const ACTIVE_STATUSES = new Set(["setup_ready", "running", "paused", "setup_pending"]);

function roleOf(a: MachinistAssignment, machineAssignments: MachinistAssignment[]): QueueRole {
  const status = (a.scheduling_status || "").toLowerCase();
  if (status === "completed" || status === "cancelled") return "complete";
  if (ACTIVE_STATUSES.has(status)) return "active";

  const hasActive = machineAssignments.some((x) =>
    ACTIVE_STATUSES.has((x.scheduling_status || "").toLowerCase())
  );
  if (hasActive) return "queue";
  return "pending";
}

function rolePill(role: QueueRole, status?: string) {
  const map: Record<QueueRole, string> = {
    active: "bg-emerald-50 text-emerald-700 border-emerald-200",
    queue: "bg-indigo-50 text-indigo-700 border-indigo-200",
    pending: "bg-amber-50 text-amber-800 border-amber-200",
    complete: "bg-gray-100 text-gray-500 border-gray-200",
  };
  const labels: Record<QueueRole, string> = {
    active: status === "paused" ? "Paused" : status?.includes("setup") ? "Setup" : "Running",
    queue: "In queue",
    pending: "Pending",
    complete: "Complete",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${map[role]}`}>
      {labels[role]}
    </span>
  );
}

export function MachinistMachineTasksPanel({
  machines,
  assignments,
  loading,
  error,
  onRetry,
  title = "Tasks",
  subtitle = "One machine per tab. Start one operation — the rest stay in queue.",
}: {
  machines: MachinistMachine[];
  assignments: MachinistAssignment[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  title?: string;
  subtitle?: string;
}) {
  const navigate = useNavigate();
  const machineTabs = useMemo(() => {
    const fromAssignments = new Map<number, string>();
    for (const a of assignments) {
      if (a.machine_id) fromAssignments.set(a.machine_id, a.machine_name || `Machine #${a.machine_id}`);
    }
    const tabs = machines.length
      ? machines.map((m) => ({ id: m.id, name: m.name, code: m.code }))
      : Array.from(fromAssignments.entries()).map(([id, name]) => ({ id, name, code: undefined as string | undefined }));
    return tabs;
  }, [machines, assignments]);

  const [activeMachineId, setActiveMachineId] = useState<number | null>(null);
  const selectedId = activeMachineId ?? machineTabs[0]?.id ?? null;

  const machineScoped = useMemo(
    () =>
      selectedId
        ? assignments.filter(
            (a) =>
              a.machine_id === selectedId &&
              !["completed", "cancelled"].includes((a.scheduling_status || "").toLowerCase())
          )
        : [],
    [assignments, selectedId]
  );

  const byMachine = useMemo(() => {
    return machineScoped.slice().sort((a, b) => {
      const ra = roleOf(a, machineScoped);
      const rb = roleOf(b, machineScoped);
      const order = { active: 0, pending: 1, queue: 2, complete: 3 };
      if (order[ra] !== order[rb]) return order[ra] - order[rb];
      return (a.queue_position ?? 9999) - (b.queue_position ?? 9999);
    });
  }, [machineScoped]);

  const counts = useMemo(() => {
    let active = 0;
    let queue = 0;
    let pending = 0;
    for (const a of machineScoped) {
      const r = roleOf(a, machineScoped);
      if (r === "active") active += 1;
      else if (r === "queue") queue += 1;
      else if (r === "pending") pending += 1;
    }
    return { active, queue, pending };
  }, [machineScoped]);

  return (
    <div className="bg-white rounded-2xl border-2 border-gray-200 shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100">
        <h2 className="text-base font-semibold text-gray-900">{title}</h2>
        <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>
      </div>

      {machineTabs.length === 0 ? (
        <div className="p-10 text-center text-sm text-gray-400">
          No machines yet. Claim a machine or wait for a tagged operation to be assigned to you.
        </div>
      ) : (
        <>
          <div className="px-4 pt-3 flex flex-nowrap gap-1.5 border-b border-gray-100 overflow-x-auto custom-scrollbar">
            {machineTabs.map((m) => {
              const openCount = assignments.filter(
                (a) =>
                  a.machine_id === m.id &&
                  !["completed", "cancelled"].includes((a.scheduling_status || "").toLowerCase())
              ).length;
              const active = selectedId === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setActiveMachineId(m.id)}
                  className={`inline-flex items-center gap-2 h-9 px-3 rounded-t-lg text-xs font-semibold border border-b-0 transition-colors ${
                    active
                      ? "bg-[#A00000] text-white border-[#A00000]"
                      : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100"
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5" />
                  <span className="truncate max-w-[140px]">{m.name}</span>
                  <span
                    className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold inline-flex items-center justify-center ${
                      active ? "bg-white/20 text-white" : "bg-gray-200 text-gray-600"
                    }`}
                  >
                    {openCount}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="px-5 py-3 flex flex-wrap gap-3 text-xs text-gray-600 border-b border-gray-50 bg-[#fbfafb]">
            <span className="inline-flex items-center gap-1.5">
              <PlayCircle className="w-3.5 h-3.5 text-emerald-600" /> Active {counts.active}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ListOrdered className="w-3.5 h-3.5 text-indigo-600" /> Queue {counts.queue}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-600" /> Pending {counts.pending}
            </span>
            {counts.active === 0 ? (
              <span className="text-gray-400">Nothing started yet — all open jobs show as pending.</span>
            ) : (
              <span className="text-gray-400">One operation in progress; others wait in queue.</span>
            )}
          </div>

          {loading ? (
            <div className="flex justify-center py-14">
              <Loader2 className="w-7 h-7 text-[#A00000] animate-spin" />
            </div>
          ) : error ? (
            <div className="p-6 text-sm text-red-600">
              {error}
              {onRetry ? (
                <button type="button" onClick={onRetry} className="ml-2 underline font-semibold">
                  Retry
                </button>
              ) : null}
            </div>
          ) : byMachine.length === 0 ? (
            <div className="p-10 text-center text-sm text-gray-400">No operations on this machine.</div>
          ) : (
            <div className="divide-y divide-gray-50 max-h-[min(22rem,42vh)] overflow-y-auto overscroll-contain custom-scrollbar">
              {byMachine.map((a) => {
                const role = roleOf(a, machineScoped);
                const locked = !!a.is_locked;
                return (
                  <button
                    key={a.id}
                    type="button"
                    disabled={locked && role !== "active"}
                    onClick={() => navigate(`/machinist-portal/operations/${a.job_number || a.id}`)}
                    className={`w-full text-left px-5 py-3.5 flex flex-wrap items-center gap-3 hover:bg-gray-50 transition-colors ${
                      locked && role !== "active" ? "opacity-70" : ""
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {locked ? <Lock className="w-3.5 h-3.5 text-gray-400" /> : null}
                        <span className="text-sm font-semibold text-[#A00000]">
                          {formatProductionJobId({
                            id: a.job?.id ?? a.job_id,
                            jobNumber: a.job?.job_number,
                            parentJobId: a.parent_job_id,
                          })}
                        </span>
                        {formatOperationCode(a.operation_sequence, a.job?.job_number) ? (
                          <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 rounded">
                            {formatOperationCode(a.operation_sequence, a.job?.job_number)}
                          </span>
                        ) : null}
                        {rolePill(role, a.scheduling_status)}
                        {a.workflow_team_name ? (
                          <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-[#A00000]/10 text-[#A00000]">
                            {a.workflow_team_name}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-gray-500 mt-1 truncate">
                        {a.operation_name || a.item?.item_title || "Operation"}
                        {a.queue_position != null ? ` · Queue #${a.queue_position}` : ""}
                      </p>
                    </div>
                    <div className="text-right text-xs text-gray-500 shrink-0">
                      <p>Setup {a.setup_time_minutes ?? 0}m</p>
                      <p>Run {a.estimated_runtime_minutes ?? 0}m</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
