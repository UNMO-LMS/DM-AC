import React, { useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Clock, Cpu, Eye, Filter, Layers, Package, Search, ShieldCheck, User } from "lucide-react";
import type { ScheduleAssignment } from "../../types/scheduling.types";
import { resolveOperationSequence, productionJobKey } from "../../lib/schedulingBoardFilters";
import { formatJobIdDisplay, fmtScheduleDate, mapScheduleAssignmentToDetailInitial } from "../../lib/schedulingUtils";
import { OperationDetailModal } from "../shared/OperationDetailModal";

interface Props {
  assignments: ScheduleAssignment[];
  allAssignments: ScheduleAssignment[];
  searchQuery?: string;
  onAssignmentsChanged?: () => Promise<void>;
}

type SearchCategory = "all" | "job" | "component" | "machine" | "customer";

export const CompletedJobsBoard: React.FC<Props> = ({
  assignments,
  allAssignments,
  searchQuery = "",
}) => {
  const [selectedOp, setSelectedOp] = useState<ScheduleAssignment | null>(null);
  const [expandedJobKeys, setExpandedJobKeys] = useState<Record<string, boolean>>({});
  const [localSearch, setLocalSearch] = useState("");
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<SearchCategory>("all");

  const effectiveSearch = (searchQuery || localSearch).trim().toLowerCase();

  // Group assignments into full completed jobs
  const completedJobs = useMemo(() => {
    const jobMap = new Map<string, { representative: ScheduleAssignment; ops: ScheduleAssignment[] }>();

    for (const a of assignments) {
      const key = productionJobKey(a);
      const allOpsForJob = allAssignments.filter((item) => productionJobKey(item) === key);
      const sortedOps = [...allOpsForJob].sort((x, y) => resolveOperationSequence(x) - resolveOperationSequence(y));
      
      // Use the last completed op as representative for top-level stats
      const rep = sortedOps[sortedOps.length - 1] || a;
      jobMap.set(key, { representative: rep, ops: sortedOps });
    }

    return Array.from(jobMap.entries()).map(([key, value]) => ({
      jobKey: key,
      rep: value.representative,
      ops: value.ops,
    }));
  }, [assignments, allAssignments]);

  // Comprehensive multi-attribute search filtering (Job, Component, Machine, Customer)
  const filteredJobs = useMemo(() => {
    return completedJobs.filter(({ rep, ops }) => {
      const parentJobId = String(rep.parent_job_id ?? rep.job_id ?? "");
      const formattedJobDisplay = formatJobIdDisplay(rep, true).toLowerCase();

      // 1. Job fields
      const jobFields = [
        rep.job?.job_number,
        String(rep.job_id),
        parentJobId,
        formattedJobDisplay,
        `job ${parentJobId}`,
        `job #${parentJobId}`,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      // 2. Component / Item fields
      const componentFields = [
        rep.item?.item_title,
        rep.item?.item_subtitle,
        rep.job?.job_notes,
        ...ops.map((o) => o.operation_name),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      // 3. Machine routing fields
      const machineFields = [
        rep.machine_name,
        rep.machine_code,
        rep.previous_machine_name,
        rep.transfer_to_machine_name,
        ...ops.flatMap((o) => [o.machine_name, o.machine_code]),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      // 4. Customer & Sales Order fields
      const customerFields = [
        rep.sales_order?.customer_name,
        rep.sales_order?.sales_order_number,
        `so ${rep.sales_order?.sales_order_number}`,
        `so #${rep.sales_order?.sales_order_number}`,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      // Category specific filter when pill selected
      if (activeCategoryFilter === "job") {
        return !effectiveSearch || jobFields.includes(effectiveSearch);
      }
      if (activeCategoryFilter === "component") {
        return !effectiveSearch || componentFields.includes(effectiveSearch);
      }
      if (activeCategoryFilter === "machine") {
        return !effectiveSearch || machineFields.includes(effectiveSearch);
      }
      if (activeCategoryFilter === "customer") {
        return !effectiveSearch || customerFields.includes(effectiveSearch);
      }

      // Default "all" category search
      if (!effectiveSearch) return true;
      const combinedAll = `${jobFields} ${componentFields} ${machineFields} ${customerFields}`;
      return combinedAll.includes(effectiveSearch);
    });
  }, [completedJobs, effectiveSearch, activeCategoryFilter]);

  const toggleExpand = (jobKey: string) => {
    setExpandedJobKeys((prev) => ({ ...prev, [jobKey]: !prev[jobKey] }));
  };

  if (completedJobs.length === 0) {
    return (
      <div className="bg-white rounded-[24px] border border-gray-100 p-12 text-center text-gray-500 shadow-sm">
        <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-3">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <p className="font-bold text-gray-800 text-base mb-1">No Completed Production Jobs</p>
        <p className="text-xs text-gray-500 max-w-md mx-auto">
          When at least one operation of a production job is finished, the job will appear here to view its historical progress.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Info Bar */}
      <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 text-white rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center shrink-0 text-emerald-200">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-base sm:text-lg tracking-tight">Completed Production Jobs Archive</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/30 text-emerald-100 text-xs font-bold border border-emerald-400/20">
                  {filteredJobs.length} {filteredJobs.length === 1 ? "Job" : "Jobs"}
                </span>
              </div>
              <p className="text-xs text-emerald-200/80 mt-0.5">
                Multi-operation production jobs whose routing sequence is 100% finished across all assigned machines.
              </p>
            </div>
          </div>

          {!searchQuery && (
            <div className="relative min-w-[260px]">
              <Search className="w-4 h-4 text-white/50 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Search by Job, Component, Machine, Customer…"
                className="w-full bg-white/10 backdrop-blur-md border border-white/20 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-white/40"
              />
            </div>
          )}
        </div>

        {/* Quick Filter Chips (Job, Component, Machine, Customer) */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/10 text-xs">
          <span className="text-emerald-200/80 font-semibold flex items-center gap-1 mr-1">
            <Filter className="w-3 h-3 text-emerald-300" />
            Search Scope:
          </span>

          <button
            type="button"
            onClick={() => setActiveCategoryFilter("all")}
            className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
              activeCategoryFilter === "all"
                ? "bg-white text-emerald-950 shadow-sm"
                : "bg-white/10 hover:bg-white/20 text-emerald-100 border border-white/10"
            }`}
          >
            All Fields
          </button>

          <button
            type="button"
            onClick={() => setActiveCategoryFilter("job")}
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
              activeCategoryFilter === "job"
                ? "bg-white text-emerald-950 shadow-sm"
                : "bg-white/10 hover:bg-white/20 text-emerald-100 border border-white/10"
            }`}
          >
            <Package className="w-3 h-3 text-emerald-400" />
            Job #
          </button>

          <button
            type="button"
            onClick={() => setActiveCategoryFilter("component")}
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
              activeCategoryFilter === "component"
                ? "bg-white text-emerald-950 shadow-sm"
                : "bg-white/10 hover:bg-white/20 text-emerald-100 border border-white/10"
            }`}
          >
            <Layers className="w-3 h-3 text-emerald-400" />
            Components
          </button>

          <button
            type="button"
            onClick={() => setActiveCategoryFilter("machine")}
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
              activeCategoryFilter === "machine"
                ? "bg-white text-emerald-950 shadow-sm"
                : "bg-white/10 hover:bg-white/20 text-emerald-100 border border-white/10"
            }`}
          >
            <Cpu className="w-3 h-3 text-emerald-400" />
            Machines
          </button>

          <button
            type="button"
            onClick={() => setActiveCategoryFilter("customer")}
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
              activeCategoryFilter === "customer"
                ? "bg-white text-emerald-950 shadow-sm"
                : "bg-white/10 hover:bg-white/20 text-emerald-100 border border-white/10"
            }`}
          >
            <User className="w-3 h-3 text-emerald-400" />
            Customer
          </button>
        </div>
      </div>

      {filteredJobs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center text-gray-500 shadow-sm">
          <p className="text-sm font-semibold text-gray-800 mb-1">
            No completed jobs match your search "{effectiveSearch}"
          </p>
          <p className="text-xs text-gray-500">
            {activeCategoryFilter !== "all"
              ? `Currently searching in ${activeCategoryFilter.toUpperCase()} fields. Try switching scope to "All Fields".`
              : "Try searching with a different Job #, Component name, Machine, or Customer name."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredJobs.map(({ jobKey, rep, ops }) => {
            const isExpanded = !!expandedJobKeys[jobKey];
            const parentJobId = rep.parent_job_id ?? rep.job_id;
            const completedOpCount = ops.filter((o) => String(o.scheduling_status || "").toLowerCase() === "completed").length;
            const totalQty = rep.job?.ordered_qty || rep.ordered_qty || 0;
            const totalProduced = ops.reduce((acc, curr) => Math.max(acc, Number(curr.estimated_produced || curr.job?.produced_qty || 0)), 0) || totalQty;

            return (
              <div
                key={jobKey}
                className="bg-white rounded-2xl border border-emerald-100 shadow-sm hover:shadow-md transition-all overflow-hidden flex flex-col justify-between"
              >
                {/* Job Card Header */}
                <div className="p-4 sm:p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-extrabold border border-emerald-200/80">
                          {formatJobIdDisplay(rep, true)}
                        </span>
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold shadow-xs ${completedOpCount === ops.length ? "bg-emerald-600 text-white" : "bg-amber-500 text-white"}`}>
                          {completedOpCount === ops.length ? (
                            <><CheckCircle2 className="w-3.5 h-3.5" /> Fully Completed</>
                          ) : (
                            <><Clock className="w-3.5 h-3.5" /> Partially Complete</>
                          )}
                        </span>
                      </div>
                      <h3 className="font-bold text-gray-900 text-sm sm:text-base mt-1.5 leading-snug">
                        {rep.item?.item_title || rep.operation_name || `Job #${parentJobId}`}
                      </h3>
                      {rep.item?.item_subtitle && (
                        <p className="text-xs text-gray-500 mt-0.5">{rep.item.item_subtitle}</p>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-xs font-semibold text-gray-500">Total Produced</div>
                      <div className="text-base font-extrabold text-emerald-700">{totalProduced} pcs</div>
                    </div>
                  </div>

                  {/* Customer / SO Metadata */}
                  <div className="flex items-center gap-3 text-xs text-gray-600 flex-wrap bg-gray-50/80 rounded-xl p-2.5 border border-gray-100">
                    {rep.sales_order?.customer_name && (
                      <span className="font-medium text-gray-800 flex items-center gap-1">
                        <User className="w-3 h-3 text-emerald-600 shrink-0" />
                        Customer: <strong className="text-gray-900">{rep.sales_order.customer_name}</strong>
                      </span>
                    )}
                    {rep.sales_order?.sales_order_number && (
                      <span className="text-gray-500">
                        SO: <strong className="text-gray-700">#{rep.sales_order.sales_order_number}</strong>
                      </span>
                    )}
                    <span className="text-gray-500 ml-auto">
                      Operations: <strong className="text-emerald-700 font-bold">{completedOpCount} of {ops.length} finished</strong>
                    </span>
                  </div>

                  {/* Visual Machine Routing Sequence */}
                  <div>
                    <div className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                      <Cpu className="w-3 h-3 text-emerald-600" />
                      Production Routing Path
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {ops.map((op, idx) => {
                        const seq = resolveOperationSequence(op);
                        const displaySeq = seq < 9999 ? seq : idx + 1;
                        return (
                          <React.Fragment key={op.id}>
                            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200 text-xs font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span className="font-bold text-emerald-950">{op.machine_name || "Machine"}</span>
                              <span className="text-[10px] text-emerald-700">({parentJobId}.{displaySeq})</span>
                            </div>
                            {idx < ops.length - 1 && (
                              <span className="text-emerald-400 text-xs font-bold">➔</span>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Card Footer / Expansion Toggle */}
                <div className="border-t border-gray-100 bg-emerald-50/30 px-4 py-3 flex items-center justify-between gap-3">
                  <div className="text-xs text-gray-500 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-emerald-600" />
                    Status: {fmtScheduleDate(rep.estimated_completion_time || rep.scheduled_start_time)}
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleExpand(jobKey)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-200 bg-white text-xs font-bold text-emerald-800 hover:bg-emerald-50 transition-colors shadow-2xs cursor-pointer"
                  >
                    {isExpanded ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5 text-emerald-600" />
                        Hide Operations ({ops.length})
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5 text-emerald-600" />
                        View All Operations ({ops.length})
                      </>
                    )}
                  </button>
                </div>

                {/* Expanded Operations Breakdown */}
                {isExpanded && (
                  <div className="border-t border-emerald-100 bg-white p-4 space-y-2.5 animate-in fade-in duration-150">
                    <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5 mb-2">
                      <Layers className="w-3.5 h-3.5 text-emerald-600" />
                      Completed Operations Breakdown
                    </h4>

                    <div className="space-y-2">
                      {ops.map((op, idx) => {
                        const seq = resolveOperationSequence(op);
                        const displaySeq = seq < 9999 ? seq : idx + 1;
                        const opCode = `${parentJobId}.${displaySeq}`;
                        const prodQty = op.estimated_produced ?? op.job?.produced_qty;

                        return (
                          <div
                            key={op.id}
                            className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-gray-100 bg-gray-50/60 hover:bg-emerald-50/40 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-extrabold border border-emerald-200 shrink-0">
                                OP {opCode}
                              </span>
                              <div className="min-w-0">
                                <div className="font-semibold text-gray-900 text-xs truncate">
                                  {op.operation_name || `Operation ${displaySeq}`}
                                </div>
                                <div className="text-[11px] text-gray-500 flex items-center gap-2 flex-wrap">
                                  <span>Machine: <strong>{op.machine_name || "Unassigned"}</strong></span>
                                  {prodQty != null && (
                                    <span>· Produced: <strong className="text-emerald-700">{prodQty} pcs</strong></span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => setSelectedOp(op)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-gray-200 bg-white hover:border-emerald-300 hover:bg-emerald-50 text-xs font-semibold text-gray-700 hover:text-emerald-900 transition-colors shadow-2xs cursor-pointer ml-auto"
                            >
                              <Eye className="w-3.5 h-3.5 text-emerald-600" />
                              View Op Details
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Operation Details Modal */}
      {selectedOp && (
        <OperationDetailModal
          assignmentId={selectedOp.id}
          initialData={mapScheduleAssignmentToDetailInitial(selectedOp)}
          onClose={() => setSelectedOp(null)}
        />
      )}
    </div>
  );
};
