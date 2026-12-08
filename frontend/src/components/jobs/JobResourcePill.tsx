import React from "react";
import type { JobResourceAllocationStatus } from "../../lib/jobLifecycleRules";

interface Props {
  /** @deprecated Prefer `status` from getJobResourceAllocationStatus */
  allocated?: boolean;
  status?: JobResourceAllocationStatus;
}

const STYLE: Record<
  JobResourceAllocationStatus,
  { className: string; label: string }
> = {
  allocated: {
    className: "bg-[#D1FAE5] text-[#047857]",
    label: "Allocated",
  },
  not_allocated: {
    className: "bg-[#FEE2E2] text-[#B91C1C]",
    label: "Not Allocated",
  },
  not_required: {
    className: "bg-slate-100 text-slate-600",
    label: "Not required",
  },
};

export const JobResourcePill: React.FC<Props> = ({ allocated, status }) => {
  const resolved: JobResourceAllocationStatus =
    status ?? (allocated ? "allocated" : "not_allocated");
  const s = STYLE[resolved];
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${s.className}`}
      title={
        resolved === "not_required"
          ? "This job type does not use warehouse material allocation"
          : undefined
      }
    >
      {s.label}
    </span>
  );
};
