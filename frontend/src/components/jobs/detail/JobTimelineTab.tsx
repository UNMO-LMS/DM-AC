import React, { useMemo } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Factory,
  Map,
  MapPin,
  Package,
  Timer,
  Truck,
  Warehouse,
} from "lucide-react";
import { fmtJobDate, fmtJobDateTime } from "../../../lib/jobUtils";
import type { JobDetail } from "../../../types/job.types";

interface Props {
  job: JobDetail;
}

type StepState = "done" | "current" | "upcoming";

type StepDef = {
  label: string;
  date: string;
  kind:
    | "order"
    | "reserved"
    | "start"
    | "progress"
    | "completed"
    | "shipBy"
    | "shipped"
    | "delivery";
};

function MilestoneIcon({ kind, className }: { kind: StepDef["kind"]; className?: string }) {
  const cn = className || "w-5 h-5";
  switch (kind) {
    case "order":
      return <ClipboardList className={cn} />;
    case "reserved":
      return <Warehouse className={cn} />;
    case "start":
      return <Factory className={cn} />;
    case "progress":
      return <Timer className={cn} />;
    case "completed":
      return <CheckCircle2 className={cn} />;
    case "shipBy":
      return <Truck className={cn} />;
    case "shipped":
      return <Package className={cn} />;
    case "delivery":
      return <MapPin className={cn} />;
    default:
      return <Package className={cn} />;
  }
}

const nodeClass = (state: StepState) => {
  if (state === "current") {
    return "border-[3px] border-[#f5a524] bg-[#fff7e8] text-[#c47a00] shadow-[0_0_0_4px_rgba(245,165,36,0.18)]";
  }
  if (state === "done") {
    return "border-2 border-[#22c55e] bg-[#ecfdf5] text-[#16a34a]";
  }
  return "border-2 border-[#e5e5e7] bg-[#f5f5f5] text-[#9a9aa0]";
};

const labelClass = (state: StepState) => {
  if (state === "current") return "text-[#c47a00]";
  if (state === "done") return "text-[#16a34a]";
  return "text-[#8a8a90]";
};

const connectorClass = (left: StepState, right: StepState) => {
  if (left === "done" && right === "done") return "bg-[#22c55e]";
  if (left === "done" && right === "current") return "bg-[#f5a524]";
  if (left === "current") return "border-t-2 border-dashed border-[#d1d1d6] bg-transparent h-0";
  return "border-t-2 border-dashed border-[#d1d1d6] bg-transparent h-0";
};

export const JobTimelineTab: React.FC<Props & { variant?: "strip" }> = ({ job, variant }) => { /* change58 */
  const exportStatus = job.export_job_status || job.status || "";
  const isInProgress = /in.?progress|active/i.test(exportStatus);
  const isCompleted = /completed|done/i.test(exportStatus) && !/partial/i.test(exportStatus);
  const isStockJob = Boolean(
    (job as any).is_stock_job || (job as any).job_origin === "stock"
  );
  const isReserved =
    !isStockJob &&
    (job.sourceType === "reserved" ||
      job.item?.fulfillment_mode === "STOCK_RESERVED");

  const steps = useMemo(() => {
    const parseTs = (dStr?: string | null): number | null => {
      if (!dStr) return null;
      const t = new Date(dStr).getTime();
      return Number.isNaN(t) ? null : t;
    };

    const orderTs = parseTs(job.ordered_date) || parseTs(job.created_at);

    const ensureNotBefore = (rawTs: number | null, minTs?: number | null): number | null => {
      if (!rawTs) return null;
      let bounded = rawTs;
      if (orderTs && bounded < orderTs) bounded = orderTs;
      if (minTs && bounded < minTs) bounded = minTs;
      return bounded;
    };

    let rawStartTs: number | null = null;
    if (job.operation_jobs && job.operation_jobs.length > 0) {
      const starts = job.operation_jobs
        .map((op) => parseTs(op.actual_start_time))
        .filter((t): t is number => t !== null);
      if (starts.length > 0) {
        starts.sort((a, b) => a - b);
        rawStartTs = starts[0];
      }
    }
    if (!rawStartTs) {
      rawStartTs =
        parseTs(job.allocation_date || job.allocationDate) ||
        parseTs(job.earliest_start_date) ||
        parseTs(job.created_at);
    }
    const boundedStartTs = ensureNotBefore(rawStartTs);
    const startDateStr = boundedStartTs
      ? fmtJobDate(new Date(boundedStartTs).toISOString())
      : fmtJobDate(job.earliest_start_date);

    const productionDueStr =
      fmtJobDate(job.production_due_date || job.due_date || job.latest_completion_date) || "—";

    const deliveryDueDateRaw =
      job.delivery_due_date ||
      (job.item as any)?.delivery_due_date ||
      (job as any).deliveryDueDate ||
      (job as any).estimated_low_priority_date ||
      (job as any).estimated_moderate_priority_date ||
      null;
    const deliveryDueStr = fmtJobDate(deliveryDueDateRaw) || "—";

    const stockProduction: StepDef[] = [
      { label: "Job Created", date: fmtJobDate(job.created_at), kind: "order" },
      {
        label: "Production Start",
        date: isInProgress || isCompleted ? startDateStr : fmtJobDate(job.earliest_start_date),
        kind: "start",
      },
      {
        label: "In Progress",
        date: isInProgress ? "Now" : isCompleted ? startDateStr : "—",
        kind: "progress",
      },
      { label: "Completed", date: productionDueStr, kind: "completed" },
    ];

    const base: StepDef[] = isStockJob
      ? stockProduction
      : isReserved
      ? [
          { label: "Order Date", date: fmtJobDate(job.ordered_date), kind: "order" },
          {
            label: "Reserved",
            date: fmtJobDate(job.inventory_reserved_at || job.created_at) || "Done",
            kind: "reserved",
          },
          { label: "Ship By", date: fmtJobDate(job.ship_by_date), kind: "shipBy" },
          {
            label: "Shipped",
            date: job.inventory_shipped_at ? fmtJobDateTime(job.inventory_shipped_at) : "—",
            kind: "shipped",
          },
          { label: "Delivery Due", date: deliveryDueStr, kind: "delivery" },
        ]
      : [
          { label: "Order Date", date: fmtJobDate(job.ordered_date), kind: "order" },
          {
            label: "Production Start",
            date: isInProgress || isCompleted ? startDateStr : fmtJobDate(job.earliest_start_date),
            kind: "start",
          },
          {
            label: "In Progress",
            date: isInProgress ? "Now" : isCompleted ? startDateStr : "—",
            kind: "progress",
          },
          { label: "Completed", date: productionDueStr, kind: "completed" },
          { label: "Ship By", date: fmtJobDate(job.ship_by_date), kind: "shipBy" },
          {
            label: "Shipped",
            date: job.inventory_shipped_at ? fmtJobDateTime(job.inventory_shipped_at) : "—",
            kind: "shipped",
          },
          { label: "Delivery Due", date: deliveryDueStr, kind: "delivery" },
        ];

    const isPastDue = Boolean(
      deliveryDueDateRaw &&
        job.inventory_shipped_at &&
        new Date(deliveryDueDateRaw).getTime() <= Date.now()
    );

    const isDelivered =
      /delivered|closed/i.test(exportStatus) ||
      Boolean((job as any).delivered_at || (job as any).deliveredAt) ||
      isPastDue;

    let currentIdx = 0;
    if (isStockJob) {
      if (job.created_at) currentIdx = 1;
      if (job.earliest_start_date) currentIdx = 2;
      if (isInProgress) currentIdx = 2;
      if (isCompleted) currentIdx = stockProduction.length - 1;
    } else if (isReserved) {
      currentIdx = 2;
      const totalOrderQty = Number(job.total_order ?? job.ordered_qty ?? job.item?.quantity ?? 0);
      const shippedQty = Number(job.shipped_qty ?? 0);
      const isFullyShipped = Boolean(job.inventory_shipped_at) && (totalOrderQty > 0 ? shippedQty >= totalOrderQty : isCompleted);
      if (isFullyShipped) {
        currentIdx = isDelivered ? base.length : 4;
      }
    } else {
      if (job.ordered_date) currentIdx = 1;
      if (job.earliest_start_date) currentIdx = 2;
      if (isInProgress) currentIdx = 2;
      if (isCompleted) currentIdx = 5;
      const totalOrderQty = Number(job.total_order ?? job.ordered_qty ?? job.item?.quantity ?? 0);
      const shippedQty = Number(job.shipped_qty ?? 0);
      const isFullyShipped = Boolean(job.inventory_shipped_at) && (totalOrderQty > 0 ? shippedQty >= totalOrderQty : isCompleted);
      if (isFullyShipped) {
        currentIdx = isDelivered ? base.length : 6;
      }
    }

    return base.map((step, i) => {
      let state: StepState = "upcoming";
      if (i < currentIdx) state = "done";
      else if (i === currentIdx) state = "current";
      return { ...step, state };
    });
  }, [job, isInProgress, isCompleted, isReserved, isStockJob, exportStatus]);

  /* change58: upar wali patli progress line (naya design), data wahi */
  if (variant === "strip") {
    return (
      <div className="job-progress-strip">
        <ol>
          {steps.map((step, i) => (
            <li key={`${step.label}-${i}`} data-state={step.state}>
              <span className="job-progress-strip__dot">{step.state === "done" ? <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2l2.3 2.3 4.7-4.9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg> : ""}{/* change60 */}</span>
              <span className="job-progress-strip__label">{step.label}</span>
              <span className="job-progress-strip__date">{step.date}</span>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  return (
    <div className="rounded-[16px] border border-[#e8e8ea] bg-white p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Map className="w-5 h-5 text-[#1c1c1e]" />
          <h3 className="text-[17px] font-bold text-[#1c1c1e]">Production Roadmap</h3>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold uppercase tracking-wide">
          <span className="inline-flex items-center gap-1.5 text-[#16a34a]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#22c55e]" /> Completed
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#c47a00]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#f5a524]" /> Active
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#8a8a90]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#d1d1d6]" /> Upcoming
          </span>
        </div>
      </div>

      <div className="overflow-x-auto min-w-0 max-w-full pb-1">
        <div className="flex items-start min-w-[720px] px-1">
          {steps.map((step, i) => (
            <React.Fragment key={`${step.label}-${i}`}>
              <div className="flex-1 min-w-[96px] text-center">
                <div
                  className={`mx-auto w-12 h-12 rounded-full flex items-center justify-center transition-colors ${nodeClass(
                    step.state
                  )}`}
                >
                  <MilestoneIcon kind={step.kind} className="w-5 h-5" />
                </div>
                <p className={`text-[12px] font-semibold mt-2.5 leading-tight ${labelClass(step.state)}`}>
                  {step.label}
                </p>
                <p className="text-[11px] text-[#9a9aa0] mt-1">{step.date}</p>
              </div>
              {i < steps.length - 1 ? (
                <div className="flex items-center pt-5 shrink-0 w-6 sm:w-8 md:w-10">
                  <div
                    className={`w-full h-1 rounded-full ${connectorClass(
                      step.state,
                      steps[i + 1].state
                    )}`}
                  />
                </div>
              ) : null}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
};
