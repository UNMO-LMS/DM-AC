import React, { useMemo } from "react";
import {
  ArrowRight,
  Box,
  CheckCircle2,
  ClipboardList,
  Package,
  PackagePlus,
  RotateCcw,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import type {
  FreeIssueAllocationEvent,
  FreeIssueAllocationTracker,
  FreeIssueComponentTracker,
} from "../../../types/job.types";

interface Props {
  tracker: FreeIssueAllocationTracker | null | undefined;
  onAllocateReplacement?: (componentItemId: number) => void;
  allocatingReplacement?: boolean;
  onClose?: () => void;
  variant?: "sidebar" | "inline";
}

const EVENT_META: Record<
  FreeIssueAllocationEvent["type"],
  { icon: React.ReactNode; color: string; bg: string; border: string }
> = {
  initial_grn_received: {
    icon: <Truck className="w-4 h-4" />,
    color: "text-emerald-800",
    bg: "bg-emerald-50",
    border: "border-emerald-200",
  },
  allocated_to_job: {
    icon: <CheckCircle2 className="w-4 h-4" />,
    color: "text-blue-800",
    bg: "bg-blue-50",
    border: "border-blue-200",
  },
  destroyed: {
    icon: <Trash2 className="w-4 h-4" />,
    color: "text-[#A00000]",
    bg: "bg-[#fdecec]",
    border: "border-[#f5c6c6]",
  },
  blank_po_raised: {
    icon: <PackagePlus className="w-4 h-4" />,
    color: "text-amber-900",
    bg: "bg-amber-50",
    border: "border-amber-200",
  },
  blank_po_received: {
    icon: <Package className="w-4 h-4" />,
    color: "text-orange-900",
    bg: "bg-orange-50",
    border: "border-orange-200",
  },
  replacement_allocated: {
    icon: <CheckCircle2 className="w-4 h-4" />,
    color: "text-emerald-800",
    bg: "bg-emerald-50",
    border: "border-emerald-300",
  },
  returned_reusable: {
    icon: <RotateCcw className="w-4 h-4" />,
    color: "text-slate-700",
    bg: "bg-slate-50",
    border: "border-slate-200",
  },
  no_replacement_required: {
    icon: <ClipboardList className="w-4 h-4" />,
    color: "text-gray-700",
    bg: "bg-gray-50",
    border: "border-gray-200",
  },
};

function formatWhen(iso: string) {
  try {
    return new Date(iso).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function EventRow({ event }: { event: FreeIssueAllocationEvent }) {
  const meta = EVENT_META[event.type];
  return (
    <div className={`flex gap-3 rounded-xl border p-3 ${meta.bg} ${meta.border}`}>
      <div className={`shrink-0 mt-0.5 ${meta.color}`}>{meta.icon}</div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className={`text-sm font-bold ${meta.color}`}>{event.title}</p>
          <span className="text-xs font-black text-gray-800 bg-white/80 border border-gray-200 rounded-full px-2 py-0.5">
            {event.quantity} × {event.itemName}
          </span>
        </div>
        {event.detail ? <p className="text-xs text-gray-600 mt-1 leading-relaxed">{event.detail}</p> : null}
        <div className="flex flex-wrap gap-2 mt-2 text-[10px] font-semibold text-gray-500">
          <span>{formatWhen(event.occurredAt)}</span>
          {event.grnNumber ? <span>· {event.grnNumber}</span> : null}
          {event.poNumber ? (
            <span>
              ·{" "}
              {event.poId ? (
                <a
                  href={`/purchase-orders/edit/${event.poId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#A00000] hover:underline"
                >
                  {event.poNumber}
                </a>
              ) : (
                event.poNumber
              )}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function blankPoPoolLabel(comp: FreeIssueComponentTracker) {
  const received = comp.blankPoGrnReceived ?? 0;
  const remaining = comp.blankPoGrnRemaining ?? 0;
  if (received <= 0) return "not received";
  if (remaining > 0) return `${remaining} in pool`;
  const allocatedFromBlank = Math.max(0, received - remaining);
  return allocatedFromBlank > 0 ? "all allocated" : "received";
}

function ComponentSummaryCard({
  comp,
  onAllocateReplacement,
  allocatingReplacement,
  compact,
}: {
  comp: FreeIssueComponentTracker;
  onAllocateReplacement?: (id: number) => void;
  allocatingReplacement?: boolean;
  compact?: boolean;
}) {
  const blankReceived = comp.blankPoGrnReceived ?? 0;
  const extraPool = (comp.customerGrnPoolRemaining ?? 0) + (comp.blankPoGrnRemaining ?? 0);
  const canAllocate = comp.replacementReceivedPending > 0;
  const flowComplete =
    comp.allocatedOnJob >= comp.requiredQty &&
    (comp.destroyed <= 0 ||
      blankReceived >= comp.destroyed ||
      comp.events.some((e) => e.type === "replacement_allocated" || e.type === "no_replacement_required"));

  return (
    <div className={compact ? "border-b border-gray-200 pb-4" : "bg-white border border-[#f5c6c6] rounded-2xl p-4 shadow-sm"}>
      <div className={`flex items-start justify-between gap-3 ${compact ? "mb-3" : "mb-4"}`}>
        <div>
          <p className="font-bold text-gray-900">{comp.componentItemName}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="text-xs font-bold text-[#8A0000] bg-[#fdf4f6] border border-[#f5c6c6] rounded-full px-2.5 py-1">
            Required {comp.requiredQty}
          </span>
          {flowComplete ? (
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5">
              Flow complete
            </span>
          ) : null}
        </div>
      </div>

      <div className={`grid gap-3 mb-4 ${compact ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-4"}`}>
        <div className={compact ? "text-left" : "rounded-lg bg-emerald-50 border border-emerald-100 p-2 text-center"}>
          <p className="text-[10px] uppercase font-bold text-emerald-700">Customer GRN</p>
          <p className="text-lg font-black text-emerald-900">{comp.customerGrnReceived}</p>
          <p className="text-[10px] text-emerald-700">{comp.customerGrnPoolRemaining} in pool</p>
        </div>
        <div className={compact ? "text-left" : "rounded-lg bg-blue-50 border border-blue-100 p-2 text-center"}>
          <p className="text-[10px] uppercase font-bold text-blue-700">On job now</p>
          <p className="text-lg font-black text-blue-900">{comp.allocatedOnJob}</p>
        </div>
        <div className={compact ? "text-left" : "rounded-lg bg-[#fdecec] border border-[#f5c6c6] p-2 text-center"}>
          <p className="text-[10px] uppercase font-bold text-[#A00000]">Destroyed</p>
          <p className="text-lg font-black text-[#8A0000]">{comp.destroyed}</p>
        </div>
        <div className={compact ? "text-left" : "rounded-lg bg-orange-50 border border-orange-100 p-2 text-center"}>
          <p className="text-[10px] uppercase font-bold text-orange-800">Blank PO received</p>
          <p className="text-lg font-black text-orange-900">{blankReceived}</p>
          <p className="text-[10px] text-orange-800">{blankPoPoolLabel(comp)}</p>
          {comp.pendingBlankPoQty > 0 ? (
            <p className="text-[10px] text-amber-800">Awaiting PO: {comp.pendingBlankPoQty}</p>
          ) : null}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-800 mb-4">
        <p className="font-bold text-slate-900">Extra material available</p>
        <p className="mt-1">
          Pool (unallocated): <strong>{extraPool} pcs</strong>
          <span className="text-slate-500">
            {" "}
            — GRN-FREE {comp.customerGrnPoolRemaining ?? 0} · Blank PO GRN {comp.blankPoGrnRemaining ?? 0}
          </span>
        </p>
        <p className="mt-0.5">
          Allocated on job: <strong>{comp.allocatedOnJob} pcs</strong>
          {" · "}
          Allocatable now: <strong>{comp.replacementReceivedPending} pcs</strong>
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold text-gray-500 mb-4">
        <span className="px-2 py-1 rounded-full bg-emerald-100 text-emerald-800">
          GRN received {comp.customerGrnReceived}
        </span>
        <ArrowRight className="w-3 h-3" />
        <span className="px-2 py-1 rounded-full bg-blue-100 text-blue-800">On job {comp.allocatedOnJob}</span>
        {comp.destroyed > 0 ? (
          <>
            <ArrowRight className="w-3 h-3" />
            <span className="px-2 py-1 rounded-full bg-red-100 text-red-800">Destroyed {comp.destroyed}</span>
          </>
        ) : null}
        {blankReceived > 0 ? (
          <>
            <ArrowRight className="w-3 h-3" />
            <span className="px-2 py-1 rounded-full bg-orange-100 text-orange-900">
              Blank PO {blankReceived}
            </span>
          </>
        ) : null}
        {comp.blankPoGrnRemaining > 0 ? (
          <>
            <ArrowRight className="w-3 h-3" />
            <span className="px-2 py-1 rounded-full bg-amber-100 text-amber-900">
              Allocate {comp.blankPoGrnRemaining}
            </span>
          </>
        ) : null}
        {flowComplete && comp.destroyed > 0 ? (
          <>
            <ArrowRight className="w-3 h-3" />
            <span className="px-2 py-1 rounded-full bg-emerald-100 text-emerald-800">
              Back on job {comp.allocatedOnJob}
            </span>
          </>
        ) : null}
      </div>

      {canAllocate && onAllocateReplacement ? (
        <button
          type="button"
          disabled={allocatingReplacement}
          onClick={() => onAllocateReplacement(comp.componentItemId)}
          className="w-full mb-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
        >
          Allocate Replacement & Unlock
        </button>
      ) : null}

      {!compact && comp.events.length > 0 ? (
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500">Component history</p>
          {comp.events.map((e) => (
            <EventRow key={e.id} event={e} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function buildSteps(tracker: FreeIssueAllocationTracker) {
  const types = tracker.timeline.map((e) => e.type);
  const hasBlankReceived = tracker.components.some((c) => (c.blankPoGrnReceived ?? 0) > 0);
  const hasReplacementAlloc =
    types.includes("replacement_allocated") ||
    tracker.components.some(
      (c) =>
        c.destroyed > 0 &&
        c.allocatedOnJob >= c.requiredQty &&
        ((c.blankPoGrnReceived ?? 0) > 0 || types.includes("replacement_allocated"))
    );

  return [
    { key: "received", label: "Customer GRN received", done: types.includes("initial_grn_received") },
    { key: "allocated", label: "Allocated to job", done: types.includes("allocated_to_job") },
    { key: "destroyed", label: "Destroyed reported", done: types.includes("destroyed") },
    { key: "blank_po", label: "Blank PO raised", done: types.includes("blank_po_raised") },
    {
      key: "received_repl",
      label: "Replacement received",
      done: types.includes("blank_po_received") || hasBlankReceived,
    },
    { key: "repl_alloc", label: "Replacement allocated", done: hasReplacementAlloc },
  ];
}

export const JobFreeIssueAllocationTab: React.FC<Props> = ({
  tracker,
  onAllocateReplacement,
  allocatingReplacement,
  onClose,
  variant = "inline",
}) => {
  const isSidebar = variant === "sidebar";
  const steps = useMemo(() => (tracker ? buildSteps(tracker) : []), [tracker]);
  const allStepsDone = steps.length > 0 && steps.every((s) => s.done);

  if (!tracker) {
    return (
      <div className="text-center py-16 text-gray-500">
        <Box className="w-10 h-10 mx-auto mb-3 text-gray-300" />
        <p className="font-medium">No free-issue allocation data</p>
        <p className="text-sm mt-1">This view is only available for customer-supplied (free issue) jobs.</p>
      </div>
    );
  }

  const body = (
    <div className={`space-y-5 ${isSidebar ? "p-4" : "space-y-6"}`}>
      {!isSidebar ? (
        <div className="bg-gradient-to-r from-[#fdf4f6] via-white to-blue-50/40 border border-[#f5c6c6] rounded-2xl p-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#A00000] text-white flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-lg font-bold text-[#1F192F]">Resource Allocation Tracker</h3>
              <p className="text-sm text-gray-600 mt-1">
                Job {tracker.jobNumber || tracker.jobId}
                {tracker.customerName ? ` — ${tracker.customerName}` : ""}
              </p>
            </div>
          </div>
          <StepProgress steps={steps} horizontal />
        </div>
      ) : (
        <div className="space-y-3">
          {allStepsDone ? (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <p className="text-xs font-bold text-emerald-800">Full replacement flow completed</p>
            </div>
          ) : null}
          <StepProgress steps={steps} horizontal={false} />
        </div>
      )}

      <div>
        {!isSidebar ? <h4 className="text-sm font-bold text-gray-800 mb-3">By component</h4> : null}
        <div className={`grid gap-4 ${isSidebar ? "grid-cols-1" : "grid-cols-1 xl:grid-cols-2"}`}>
          {tracker.components.map((comp) => (
            <ComponentSummaryCard
              key={comp.componentItemId}
              comp={comp}
              onAllocateReplacement={onAllocateReplacement}
              allocatingReplacement={allocatingReplacement}
              compact={isSidebar}
            />
          ))}
        </div>
      </div>

      <div>
        <h4 className="text-sm font-bold text-gray-800 mb-3">Complete history</h4>
        <div className="space-y-2">
          {tracker.timeline.length === 0 ? (
            <p className="text-sm text-gray-500">No allocation events yet.</p>
          ) : (
            tracker.timeline.map((event) => <EventRow key={event.id} event={event} />)
          )}
        </div>
      </div>
    </div>
  );

  if (isSidebar) {
    return (
      <div className="h-full bg-white flex flex-col shadow-2xl">
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 border-b border-gray-100 bg-[#fdf4f6]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#A00000] text-white flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#1F192F] truncate">Allocation History</p>
              <p className="text-[11px] text-gray-500 truncate">
                Job {tracker.jobNumber || tracker.jobId}
                {tracker.customerName ? ` · ${tracker.customerName}` : ""}
              </p>
            </div>
          </div>
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-white/80 text-gray-500 hover:text-gray-800"
              aria-label="Close allocation history"
            >
              <X className="w-5 h-5" />
            </button>
          ) : null}
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto">{body}</div>
      </div>
    );
  }

  return body;
};

function StepProgress({
  steps,
  horizontal,
}: {
  steps: Array<{ key: string; label: string; done: boolean }>;
  horizontal: boolean;
}) {
  if (horizontal) {
    return (
      <div className="mt-5 flex flex-wrap gap-2">
        {steps.map((step, idx) => (
          <React.Fragment key={step.key}>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold border ${step.done
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-gray-50 text-gray-400 border-gray-200"
                }`}
            >
              {step.done ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <span className="w-3.5 h-3.5 rounded-full border border-gray-300" />
              )}
              {step.label}
            </span>
            {idx < steps.length - 1 ? (
              <ArrowRight className="w-4 h-4 text-gray-300 self-center hidden sm:block" />
            ) : null}
          </React.Fragment>
        ))}
      </div>
    );
  }

  return (
    <ol className="space-y-2">
      {steps.map((step) => (
        <li
          key={step.key}
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${step.done
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-gray-50 text-gray-400 border-gray-200"
            }`}
        >
          {step.done ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <span className="w-4 h-4 rounded-full border border-gray-300 shrink-0" />
          )}
          {step.label}
        </li>
      ))}
    </ol>
  );
}
