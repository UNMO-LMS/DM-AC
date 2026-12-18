import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Button, ConfigProvider } from "antd";
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Clock,
  Cog,
  ExternalLink,
  Hourglass,
  Loader2,
  MessageSquare,
  Package,
  Pause,
  PlayCircle,
  X,
} from "lucide-react";
import type { JobOperationJob, JobRoutingOperation } from "../../../types/job.types";
import { fmtJobCurrency, fmtJobDate, fmtJobDateTime, formatOperationCode, formatProductionJobId, isJobOperationShopFloorStarted, resolveJobOperationDisplayResource, resolveJobOperationTitleForDisplay, shouldHideCategoryOnJobOperationDisplay } from "../../../lib/jobUtils";
import { openJobPurchaseOrderDraft } from "../../../lib/jobPurchaseOrderDraft";
import { resolveAssignmentActualSeconds } from "../../../lib/schedulingUtils";
import { ScheduleOperationCard } from "../../scheduling/ScheduleOperationCard";
import { ToolConditionModal } from "./ToolConditionModal";
import { SearchableVendorSelect } from "../../shared/SearchableVendorSelect";
import { vendorService } from "../../../api/vendorService";
import "./JobManufacturing.css";

const dateFieldClass =
  "w-full rounded-[10px] border border-[#ebebeb] bg-[#f5f5f5] px-3 py-2.5 text-[13px] text-[#6b6b70]";

interface Props {
  jobId: number | string;
  parentJobNumber?: string | null;
  salesOrderId?: number | null;
  routingOperations: JobRoutingOperation[];
  operationJobs: JobOperationJob[];
  hasRouting?: boolean;

  jobStatus?: string | null;
  freeIssue?: boolean;
  orderedQty?: number;
  itemTitle?: string | null;
  vendorId?: number | null;
  onJobsRefresh?: () => void;
  onOpenGrnDetails?: () => void;
  /** Operation row ka chat icon: Chats tab kholo (us operation ki chat select) */
  onOpenChat?: (opId: JobOperationJob["id"]) => void;
}

const isComplete = (op: JobOperationJob) => {
  const s = String(op.display_status || op.scheduling_status || op.status || "").toLowerCase().trim();
  if (s.includes("setup")) return false;
  return s === "completed" || s === "done" || s === "closed" || (s.includes("complet") && !s.includes("setup"));
};

const isSubcontractedOp = (op: JobOperationJob) =>
  !!op.is_fully_subcontracted ||
  String(op.display_status || op.status || "").toLowerCase().includes("subcontract");

const opStartLabel = (op: JobOperationJob) => {
  if (isSubcontractedOp(op)) {
    const created = op.linked_po?.created_at || op.earliest_start_date;
    return {
      label: "Purchase Order Created Date",
      value: created ? fmtJobDate(created) : "—",
    };
  }
  return op.actual_start_time
    ? { label: "Actual start", value: fmtJobDateTime(op.actual_start_time) }
    : op.scheduled_start_time
      ? { label: "Scheduled start", value: fmtJobDateTime(op.scheduled_start_time) }
      : { label: "Earliest start", value: fmtJobDate(op.earliest_start_date) };
};

const opEndLabel = (op: JobOperationJob): { label: string; value: string; multi?: string[] } => {
  if (isSubcontractedOp(op)) {
    const dates = (op.linked_po?.received_dates || []).filter(Boolean);
    if (dates.length > 1) {
      return {
        label: "Items Received Date",
        value: dates.map((d) => fmtJobDate(d)).join(" · "),
        multi: dates.map((d) => fmtJobDate(d)),
      };
    }
    if (dates.length === 1) {
      return { label: "Items Received Date", value: fmtJobDate(dates[0]) };
    }
    // Fallback: actual end if completed / single receive without GRN date list
    if (op.actual_end_time) {
      return { label: "Items Received Date", value: fmtJobDateTime(op.actual_end_time) };
    }
    return { label: "Items Received Date", value: "—" };
  }
  return op.actual_end_time
    ? { label: "Actual end", value: fmtJobDateTime(op.actual_end_time) }
    : op.scheduled_end_time
      ? { label: "Scheduled end", value: fmtJobDateTime(op.scheduled_end_time) }
      : { label: "Latest completion", value: fmtJobDate(op.latest_completion_date) };
};

function opStatusLook(status: string) {
  const s = status.toLowerCase();
  if (s.includes("first")) return { color: "purple", Icon: Hourglass, tint: "#7c3aed" };
  if (s.includes("pause") || s.includes("hold")) return { color: "default", Icon: Pause, tint: "#6b7280" };
  if (s.includes("setup")) return { color: "gold", Icon: Clock, tint: "#d97706" };
  if (s.includes("complet")) return { color: "blue", Icon: CheckCircle2, tint: "#1677ff" };
  if (s.includes("running") || s.includes("progress")) return { color: "green", Icon: PlayCircle, tint: "#16a34a" };
  if (s.includes("ready")) return { color: "cyan", Icon: CircleDot, tint: "#0d9488" };
  return { color: "orange", Icon: Clock, tint: "#f59e0b" };
}

export const JobRoutingTab: React.FC<Props> = ({
  jobId,
  parentJobNumber,
  salesOrderId,
  routingOperations,
  operationJobs,
  hasRouting,

  jobStatus,
  freeIssue,
  orderedQty = 1,
  itemTitle,
  vendorId,
  onOpenGrnDetails,
  onOpenChat,
}) => {
  const [toolModalOpen, setToolModalOpen] = useState(false);
  const [opsOpen, setOpsOpen] = useState(true);
  const [selectedOpId, setSelectedOpId] = useState<JobOperationJob["id"] | null>(() => operationJobs[0]?.id ?? null);

  const totalOps = operationJobs.length || routingOperations.length;
  const doneOps = operationJobs.filter(isComplete).length;
  const inProgressOps = operationJobs.filter((o) => {
    if (isComplete(o)) return false;
    const s = String(o.display_status || o.scheduling_status || o.status || "").toLowerCase();
    const hasElapsed = (o.setup_elapsed_seconds || 0) > 0 || (o.runtime_elapsed_seconds || 0) > 0;
    return (
      hasElapsed ||
      s.includes("running") ||
      s.includes("in progress") ||
      s.includes("active") ||
      s.includes("paused") ||
      s.includes("setup")
    );
  }).length;

  const [missingVendorOp, setMissingVendorOp] = useState<JobOperationJob | null>(null);
  const [allVendors, setAllVendors] = useState<any[]>([]);
  const [promptVendorId, setPromptVendorId] = useState<number | null>(null);

  const triggerPoCreation = (op: JobOperationJob, vId: number) => {
    openJobPurchaseOrderDraft({
      jobId: op.id,
      jobNumber: parentJobNumber || String(jobId),
      parentItemTitle: itemTitle,
      componentName: op.operation_name ? `Subcontract — ${op.operation_name}` : "Subcontract work",
      quantity: orderedQty,
      unitPrice: 0,
      vendorId: vId,
      salesOrderId,
      subcontractOperation: {
        operationJobId: op.id,
        operationName: op.operation_name,
        sequence: op.sequence,
        parentJobId: jobId,
        parentJobNumber: parentJobNumber || String(jobId),
      },
    });
  };

  const openSubcontractPo = (op: JobOperationJob) => {
    const routingMatch = routingOperations.find(
      (r) => r.sequence === op.sequence || r.name === op.operation_name
    );
    const resolvedVendorId = op.vendor_id ?? routingMatch?.vendor_id ?? vendorId ?? null;
    if (!resolvedVendorId) {
      setMissingVendorOp(op);
      setPromptVendorId(null);
      vendorService
        .getAllVendors()
        .then((res) => setAllVendors(res.vendors || []))
        .catch(() => {});
      return;
    }
    triggerPoCreation(op, resolvedVendorId);
  };

  if (!hasRouting && !routingOperations.length && !operationJobs.length) {
    return (
      <div className="text-center py-12 text-gray-500">
        <Cog className="w-10 h-10 mx-auto mb-3 text-gray-300" />
        <p className="font-medium">No routing defined</p>
        <p className="text-sm mt-1">Add routing operations on the catalog item to see them here.</p>
      </div>
    );
  }

  return (
    <ConfigProvider theme={{ token: { colorPrimary: "#a00000" } }}>
    <div className="space-y-5">
      {orderedQty === 0 && !freeIssue && (
        <div className="rounded-[12px] border border-[#d1fae5] bg-[#f0fdf4] px-3.5 py-3 flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0 mt-0.5" />
          <div>
            <h4 className="font-semibold text-[13px] text-[#166534]">Fulfilled from Warehouse Stock</h4>
            <p className="text-[12px] text-[#15803d] mt-0.5 leading-relaxed">
              All required units for this job were reserved and fulfilled directly from uncommitted warehouse stock (0
              units remaining to produce). Shop floor machine scheduling and operation tracking are not required.
            </p>
          </div>
        </div>
      )}

      {(freeIssue || jobStatus === "Waiting for Free Issue Material") && (
        <div className="rounded-[12px] border border-[#fde68a] bg-[#fffbeb] px-3.5 py-3 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-semibold text-[#c47a00] bg-[#fff7e8] px-2.5 py-0.5 rounded-full">
              Operation #0 (Implicit Routing Step)
            </span>
            <span
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                jobStatus === "Waiting for Free Issue Material"
                  ? "bg-[#fff7e8] text-[#c47a00]"
                  : "bg-[#ecfdf5] text-[#047857]"
              }`}
            >
              {jobStatus === "Waiting for Free Issue Material"
                ? "Pending Client Material Delivery"
                : "Material Received & Verified"}
            </span>
          </div>
          <h4 className="text-[13px] font-bold text-[#1c1c1e]">Free Issue Customer Material Receipt</h4>
          <p className="text-[12px] text-[#6b6b70]">
            {jobStatus === "Waiting for Free Issue Material"
              ? "This Job execution is held in material waiting status. Once client goods arrive, receive them in the BOM Components tab to unlock downstream production operations."
              : "Customer materials have been successfully received via GRN-FREE receipt and allocated to this Job."}
          </p>
        </div>
      )}

      {routingOperations.length > 0 && (
        <div className="bg-white border border-[#e8e8ea] rounded-[16px] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#ececee]">
            <p className="job-ops-template text-[13px] font-semibold text-[#1c1c1e]">Catalog routing template</p>
            <p className="text-[12px] text-[#8a8a90] mt-0.5">
              Standard times from the item — subcontracted steps are marked below
            </p>
          </div>
          <div className="divide-y divide-[#f3f3f4]">
            {routingOperations.map((op) => {
              const hourly = Number(op.hourly_cost_per_hour ?? 0);
              const isFo = Boolean(op.first_off_required ?? (op as any).firstOffRequired);
              const liveOp = operationJobs.find(
                (o) => o.sequence === op.sequence || o.operation_name === op.name
              );
              const started = liveOp ? isJobOperationShopFloorStarted(liveOp) : false;
              const hideCategory = liveOp
                ? shouldHideCategoryOnJobOperationDisplay(
                    {
                      machine_work_category_id: liveOp.machine_work_category_id,
                      machine_name: (liveOp as any).machine_name,
                    },
                    started
                  )
                : false;
              const catalogResource = hideCategory && (liveOp as any).machine_name
                ? String((liveOp as any).machine_name)
                : liveOp
                  ? resolveJobOperationDisplayResource(liveOp, started)
                  : op.machine_work_category_name
                    ? `${op.machine_work_category_name} (auto-assign)`
                    : op.machine_type || op.name || "Any machine";
              return (
                <div key={op.id} className="px-4 py-3.5 flex items-center gap-3.5 text-sm">
                  <span className="w-8 h-8 rounded-full bg-[#fdecec] text-[#A00000] font-bold flex items-center justify-center text-xs shrink-0">
                    {op.sequence ?? "—"}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-[#1c1c1e] text-[14px]">{op.name || "Operation"}</p>
                    <p className="text-[12px] text-[#8a8a90] mt-0.5">
                      {op.is_subcontracted ? (
                        <>
                          <strong className="text-[#1c1c1e] font-semibold">Subcontractor</strong> · Subcon Lead Time:{" "}
                          <strong className="text-[#1c1c1e] font-semibold">
                            {op.expected_lead_time_days ?? (op as any).expectedLeadTimeDays ?? 0} Days (ETA)
                          </strong>
                        </>
                      ) : (
                        <>
                          {catalogResource}{" "}
                          – Setup {op.setup_time ?? 0}m – Run {op.runtime_per_unit ?? 0}m/unit
                          {hourly > 0 ? ` – ${fmtJobCurrency(hourly)}/hr` : ""}
                        </>
                      )}
                      {isFo ? " · First-Off required" : ""}
                    </p>
                  </div>
                  {op.is_subcontracted && (
                    <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#f3f0ff] text-[#5b21b6]">
                      Vendor step
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {operationJobs.length > 0 && (
        <div className={`job-ops ${operationJobs.some((o) => o.id === selectedOpId) ? "has-panel" : ""}`}>
        <div className="job-ops-list">
          <button type="button" className="jm-group" aria-expanded={opsOpen} onClick={() => setOpsOpen((v) => !v)}>
            <span>
              {opsOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              {itemTitle || "Operations"}
            </span>
            <small>{doneOps}/{totalOps} Completed{inProgressOps > 0 ? `, ${inProgressOps} active` : ""}</small>
          </button>
          {opsOpen && (
            <ul className="jm-ops">
              {operationJobs.map((o) => {
                const status = String(o.display_status || o.scheduling_status || o.status || "Pending");
                const { Icon, tint } = opStatusLook(status);
                const who = o.active_operator_name || (o as any).responsible_user_name || "";
                const selected = o.id === selectedOpId;
                const toggle = () => setSelectedOpId(selected ? null : o.id);
                const estimateSec = Number((o as any).estimated_runtime_minutes ?? o.runtime_minutes ?? 0) * 60;
                const pctDone = isComplete(o)
                  ? 100
                  : estimateSec > 0
                    ? Math.min(99, Math.round((Number(o.runtime_elapsed_seconds || 0) / estimateSec) * 100))
                    : 0;
                return (
                  <li key={o.id} className={`jm-op ${selected ? "is-selected" : ""}`} onClick={toggle}>
                    <button type="button" className="jm-name" aria-expanded={selected}>
                      <span className="jm-icon" style={{ color: tint, background: `${tint}1a` }}>
                        <Icon size={13} />
                      </span>
                      {o.operation_name || "Operation"}
                      {selected ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    </button>
                    <span className="jm-who">
                      {who ? (
                        <i aria-hidden="true">
                          {who.split(/\s+/).filter(Boolean).slice(0, 2).map((w: string) => w[0].toUpperCase()).join("")}
                        </i>
                      ) : null}
                      {who || "Unassigned"}
                    </span>
                    <span className="jm-status" style={{ "--tone": tint } as React.CSSProperties}>{status}</span>
                    <span className="jm-pct" title="Runtime ke hisab se andaza">{pctDone}%</span>
                    <button
                      type="button"
                      className={`jm-note ${o.latest_comment ? "has-note" : ""}`}
                      aria-label={`Comments: ${o.operation_name || "Operation"}`}
                      title={o.latest_comment ? "Open chat (Comment available)" : "Open chat"}
                      onClick={(e) => { e.stopPropagation(); onOpenChat?.(o.id); }}
                    >
                      <MessageSquare size={13} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {operationJobs.some((o) => o.id === selectedOpId) && (
        <div className="bg-white border border-[#e8e8ea] rounded-[16px] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#ececee]">
            <Button htmlType="button" onClick={() => setSelectedOpId(null)} aria-label="Close">{"\u00d7"}</Button>
            <p className="text-[13px] font-semibold text-[#1c1c1e]">Operation Jobs</p>
            <p className="text-[12px] text-[#8a8a90] mt-0.5">
              Live status — subcontracted ops wait on Purchase Order receipt
            </p>
          </div>
          <div className="p-3 space-y-3">
            {operationJobs.filter((x) => x.id === selectedOpId).map((op) => {
              const start = opStartLabel(op);
              const end = opEndLabel(op);
              const routingMatch = routingOperations.find(
                (r) => r.sequence === op.sequence || r.name === op.operation_name
              );
              const label = op.display_status || op.scheduling_status || op.status || "Pending";
              const subcontracted = isSubcontractedOp(op);
              const completed = isComplete(op);
              const productionJobLabel = formatProductionJobId({
                id: jobId,
                jobNumber: parentJobNumber,
              });
              const opCode = formatOperationCode(op.sequence, op.job_number);
              const foRequired = Boolean(op.first_off_required || (op as any).firstOffRequired);
              const foStatus = String(
                op.first_off_status || (op as any).firstOffStatus || (foRequired ? "pending" : "not_required")
              );

              const resolvedActual = resolveAssignmentActualSeconds({
                setup_elapsed_seconds: op.setup_elapsed_seconds,
                runtime_elapsed_seconds: op.runtime_elapsed_seconds,
                actual_setup_minutes: op.actual_setup_minutes,
                actual_runtime_minutes: op.actual_runtime_minutes,
              });
              const sessions = Array.isArray((op as any).time_sessions_log)
                ? ((op as any).time_sessions_log as Array<{ phase?: string; durationSeconds?: number }>)
                : [];
              let sessionSetupSec = 0;
              let sessionRunSec = 0;
              for (const sess of sessions) {
                const dur = Math.max(0, Number(sess.durationSeconds) || 0);
                const phase = String(sess.phase || "").toLowerCase();
                if (phase === "setup") sessionSetupSec += dur;
                else if (phase === "labor" || phase === "runtime" || phase === "run") sessionRunSec += dur;
              }
              const setupElapsedSeconds = Math.max(resolvedActual.setupSec, sessionSetupSec);
              const runtimeElapsedSeconds = Math.max(resolvedActual.runtimeSec, sessionRunSec);
              const shopFloorStarted = isJobOperationShopFloorStarted({
                ...op,
                scheduling_status: op.scheduling_status,
              });
              const hideCategory = shouldHideCategoryOnJobOperationDisplay(
                {
                  machine_work_category_id: (op as any).machine_work_category_id,
                  machine_name: (op as any).machine_name,
                },
                shopFloorStarted
              );
              const resourceSubtitle = hideCategory
                ? String((op as any).machine_name || "")
                : resolveJobOperationDisplayResource(
                    {
                      display_resource: (op as any).display_resource,
                      machine_name: (op as any).machine_name,
                      machine_type: op.machine_type,
                      machine_work_category_name: (op as any).machine_work_category_name,
                      machine_work_category_id: (op as any).machine_work_category_id,
                    },
                    shopFloorStarted
                  );
              const cardTitle = resolveJobOperationTitleForDisplay(
                {
                  operation_name: op.operation_name,
                  machine_name: (op as any).machine_name,
                  machine_work_category_id: (op as any).machine_work_category_id,
                },
                shopFloorStarted
              );

              return (
                <div key={op.id} className="space-y-3">
                  {subcontracted && !op.linked_po && !completed && (
                    <div className="rounded-[12px] border border-[#fde68a] bg-[#fffbeb] px-3.5 py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-[10px] bg-[#f5a524] text-white font-bold flex items-center justify-center text-xs shrink-0">
                          PO
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-[#92400e] text-[13px]">
                            Subcontractor Stage — Purchase Order Required
                          </div>
                          <div className="text-[12px] text-[#b45309] mt-0.5 truncate">
                            {op.operation_name || `OP ${op.sequence}`} is a vendor step. No Purchase Order has been
                            raised for this operation yet.
                          </div>
                        </div>
                      </div>
                      <Button htmlType="button" type="primary"
                        onClick={() => openSubcontractPo(op)}
                      >
                        Raise Purchase Order Now
                      </Button>
                    </div>
                  )}

                  <ScheduleOperationCard
                    statusCardTheme
                    data={{
                      jobId: op.id,
                      parentJobId: Number(jobId),
                      assignmentId:
                        op.assignment_id ?? (op as any).assignmentId ?? undefined,
                      jobIdLabel: `${productionJobLabel}${opCode ? ` · ${opCode}` : ""}`,
                      title: cardTitle,
                      subtitle:
                        !hideCategory &&
                        resourceSubtitle &&
                        resourceSubtitle !== op.operation_name &&
                        resourceSubtitle !== cardTitle
                          ? resourceSubtitle
                          : hideCategory
                            ? undefined
                            : op.machine_type && op.machine_type !== op.operation_name
                              ? op.machine_type
                              : undefined,
                      machineName: hideCategory
                        ? ((op as any).machine_name ?? undefined)
                        : shopFloorStarted
                          ? ((op as any).machine_name ?? undefined)
                          : undefined,
                      operationName: hideCategory ? undefined : op.operation_name,
                      schedulingStatus: op.scheduling_status || op.status,
                      displayStatus: label,
                      originalStatusLabel: op.original_status_label || "Pending",
                      activeOperatorName: op.active_operator_name,
                      activeOperatorAvatarUrl: op.active_operator_avatar_url,
                      activeOperatorAvatarPresetId: op.active_operator_avatar_preset_id,
                      latestComment: op.latest_comment,
                      qty: orderedQty,
                      setupMinutes: op.setup_time_minutes ?? routingMatch?.setup_time ?? 0,
                      runtimeMinutes:
                        (op as any).estimated_runtime_minutes ??
                        op.runtime_minutes ??
                        routingMatch?.runtime_per_unit ??
                        0,
                      runtimePerUnitMinutes:
                        (op as any).runtime_per_unit_minutes ??
                        routingMatch?.runtime_per_unit ??
                        undefined,
                      foRunPieceRuleEnabled: (op as any).fo_run_piece_rule_enabled,
                      setupAttemptCount: (op as any).setup_attempt_count,
                      foAttemptCount: (op as any).fo_attempt_count,
                      foPlanAssumesApproved: (op as any).fo_plan_assumes_approved,
                      setupElapsedSeconds,
                      runtimeElapsedSeconds,
                      setupCompleted:
                        op.setup_completed ?? (op as any).setupCompleted ?? label === "Setup Complete",
                      timerPhase: op.timer_phase ?? null,
                      firstOffRequired: foRequired,
                      firstOffStatus: foStatus,
                      firstOffApprovedByName: op.first_off_approved_by_name ?? null,
                      firstOffApprovedAt: op.first_off_approved_at ?? null,
                      firstOffNotes: op.first_off_notes ?? null,
                      workflowTeamName: (op as any).workflow_team_name ?? null,
                      workflowTeamMembers: (op as any).workflow_team_members ?? [],
                      responsibleUserName: (op as any).responsible_user_name ?? null,
                      setupCompletedByName: (op as any).setup_completed_by_name ?? null,
                      activeMachineIssue: op.active_machine_issue || (op as any).activeMachineIssue || null,
                      activeMachineIssues: op.active_machine_issues || (op as any).activeMachineIssues || [],
                      activeToolBreakageBlock:
                        op.active_tool_breakage_block || (op as any).activeToolBreakageBlock || null,
                      activeToolBreakageAlert:
                        op.active_tool_breakage_alert || (op as any).activeToolBreakageAlert || null,
                      estimatedCompletionTime: op.scheduled_end_time,
                      completed,
                      hideTiming: subcontracted,
                    }}
                    headerRight={
                      subcontracted && op.linked_po ? (
                        <Link
                          to={`/purchase-orders/edit/${op.linked_po.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#f3f0ff] border border-[#ddd6fe] text-[11px] font-bold text-[#5b21b6] hover:bg-[#ede9fe] shrink-0"
                          title="Open subcontract purchase order"
                        >
                          <Package className="w-3 h-3" />
                          {op.linked_po.po_number || `PO #${op.linked_po.id}`}
                          <ExternalLink className="w-3 h-3 opacity-60" />
                        </Link>
                      ) : subcontracted ? (
                        <Button htmlType="button" type="primary"
                          onClick={() => openSubcontractPo(op)}
                        >
                          Raise PO
                        </Button>
                      ) : null
                    }
                  />
                  {(() => {
                    const coded = Number((op as any).coded_hourly_rate ?? 0);
                    const actual = Number((op as any).actual_hourly_rate ?? 0);
                    if (coded <= 0 && actual <= 0) return null;
                    const delta = actual > 0 && coded > 0 ? actual - coded : 0;
                    return (
                      <p className="text-[11px] text-[#6b6b70] px-1">
                        {coded > 0 ? `Coded ${fmtJobCurrency(coded)}/hr` : null}
                        {actual > 0 ? ` · Actual ${fmtJobCurrency(actual)}/hr` : null}
                        {delta !== 0 ? ` · Δ ${fmtJobCurrency(delta)}/hr` : null}
                      </p>
                    );
                  })()}
                  {Array.isArray((op as any).time_sessions_log) && (op as any).time_sessions_log.length > 0 ? (
                    <div className="mx-1 rounded-[12px] border border-[#e8e8ea] bg-[#fafafa] px-3 py-2.5">
                      <p className="text-[11px] font-bold text-[#1c1c1e] mb-1.5">Setup & labor sessions</p>
                      <div className="space-y-1">
                        {(op as any).time_sessions_log.map((sess: any, idx: number) => (
                          <div
                            key={sess.id || idx}
                            className="text-[10px] text-[#6b6b70] flex flex-wrap gap-x-2 gap-y-0.5"
                          >
                            <span className="font-semibold uppercase text-[#8a8a90]">
                              {sess.phase || "session"}
                            </span>
                            <span>{sess.operatorName || "Operator"}</span>
                            <span>
                              {sess.startedAt ? new Date(sess.startedAt).toLocaleString() : "—"}
                              {sess.endedAt ? ` → ${new Date(sess.endedAt).toLocaleString()}` : " (active)"}
                            </span>
                            {sess.durationSeconds ? (
                              <span className="text-[#8a8a90]">
                                ({Math.round(sess.durationSeconds / 60)}m)
                              </span>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  {subcontracted && !completed && (
                    <div
                      className={`mx-1 rounded-[12px] border px-3.5 py-3 ${
                        op.needs_subcontract_po
                          ? "border-[#fde68a] bg-[#fffbeb]"
                          : "border-[#e8e8ea] bg-[#fafafa]"
                      }`}
                    >
                      {op.needs_subcontract_po ? (
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-[#92400e]">
                              Subcontract PO required
                              {op.sequence != null ? ` — Operation ${op.sequence}` : ""}
                            </p>
                            <p className="text-[12px] text-[#b45309] mt-0.5">
                              Create a purchase order for this subcontracted step. The next operation can proceed once
                              goods are received on the PO.
                            </p>
                          </div>
                          <Button htmlType="button" type="primary"
                            onClick={() => openSubcontractPo(op)}
                          >
                            <Package className="w-3.5 h-3.5" />
                            Create Subcontract PO
                          </Button>
                        </div>
                      ) : op.linked_po ? (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-[13px] font-semibold text-[#1c1c1e]">Subcontract purchase order</p>
                            <p className="text-[12px] text-[#6b6b70] mt-0.5">
                              {String(op.linked_po.receiving_status || op.linked_po.status || "")
                                .toLowerCase()
                                .includes("partial")
                                ? "Partially received — this operation stays In Progress until all items arrive."
                                : String(op.linked_po.receiving_status || op.linked_po.status || "")
                                      .toLowerCase()
                                      .includes("received")
                                  ? (
                                      <span>
                                        PO Received.{" "}
                                        <Button htmlType="button"
                                          onClick={(e) => {
                                            e.preventDefault();
                                            if (onOpenGrnDetails) onOpenGrnDetails();
                                          }}
                                        >
                                          Open View GRN Details...
                                        </Button>
                                      </span>
                                    )
                                  : "Waiting on vendor delivery. Status updates when goods are received."}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <Link
                              to={`/purchase-orders/edit/${op.linked_po.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#e8e8ea] text-xs font-bold text-[#1c1c1e] hover:bg-[#fafafa]"
                            >
                              {op.linked_po.po_number || `PO #${op.linked_po.id}`}
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                            <span className="inline-flex px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white border border-[#e8e8ea] text-[#6b6b70]">
                              {op.linked_po.receiving_status || op.linked_po.status || "Draft"}
                            </span>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 px-1">
                    <div>
                      <label className="flex items-center gap-1.5 text-[13px] font-semibold text-[#1c1c1e] mb-1.5">
                        <Calendar className="w-[15px] h-[15px]" />
                        {start.label}
                      </label>
                      <div className={dateFieldClass}>{start.value}</div>
                    </div>
                    <div>
                      <label className="flex items-center gap-1.5 text-[13px] font-semibold text-[#1c1c1e] mb-1.5">
                        <Calendar className="w-[15px] h-[15px]" />
                        {end.label}
                      </label>
                      {"multi" in end && end.multi && end.multi.length > 1 ? (
                        <div className={`${dateFieldClass} space-y-0.5`}>
                          {end.multi.map((d) => (
                            <div key={d}>{d}</div>
                          ))}
                        </div>
                      ) : (
                        <div className={dateFieldClass}>{end.value}</div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        )}
        </div>
      )}

      {routingOperations.length === 0 && operationJobs.length > 0 && (
        <p className="text-xs text-gray-400 flex items-center gap-2">
          <Loader2 className="w-3 h-3 animate-spin" />
          Operations generated from sales order conversion
        </p>
      )}

      {toolModalOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            <ToolConditionModal
              jobId={jobId}
              onClose={() => setToolModalOpen(false)}
              onSuccess={() => setToolModalOpen(false)}
            />
          </div>
        </div>
      )}

      {missingVendorOp && (
        <div className="fixed inset-0 z-[120] bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-gray-100 overflow-hidden">
            <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Select Subcontractor Vendor</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Choose a vendor for operation: {missingVendorOp.operation_name || `Step #${missingVendorOp.sequence}`}
                </p>
              </div>
              <Button htmlType="button"
                onClick={() => setMissingVendorOp(null)}
              >
                <X className="w-5 h-5" />
              </Button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Vendor
              </label>
              <SearchableVendorSelect
                vendors={allVendors}
                value={promptVendorId}
                onChange={(vId) => setPromptVendorId(vId)}
                placeholder="Search vendor for subcontract PO..."
              />
            </div>
            <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
              <Button htmlType="button"
                onClick={() => setMissingVendorOp(null)}
              >
                Cancel
              </Button>
              <Button htmlType="button" type="primary"
                disabled={!promptVendorId}
                onClick={() => {
                  if (!promptVendorId || !missingVendorOp) return;
                  const op = missingVendorOp;
                  const vId = promptVendorId;
                  setMissingVendorOp(null);
                  triggerPoCreation(op, vId);
                }}
              >
                Create Purchase Order
              </Button>
            </div>
          </div>
        </div>
      )}

    </div>
    </ConfigProvider>
  );
};
