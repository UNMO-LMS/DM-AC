import React from "react";
import { getExportStatus, getJobStatusKey } from "../../lib/jobUtils";
import type { JobListItem } from "../../types/job.types";

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-[#FEF3C7] text-[#B45309]",
  "in-progress": "bg-[#DBEAFE] text-[#1D4ED8]",
  "on-hold": "bg-[#EDE9FE] text-[#6D28D9]",
  completed: "bg-[#D1FAE5] text-[#047857]",
  cancelled: "bg-[#F3F4F6] text-[#6B7280]",
  "waiting for reserve": "bg-amber-50 text-amber-900 border border-amber-200",
};

interface Props {
  job: JobListItem;
  useExportStatus?: boolean;
}

export const JobStatusPill: React.FC<Props> = ({ job, useExportStatus = true }) => {
  const label = useExportStatus ? getExportStatus(job) : job.status || "Pending";
  const key = useExportStatus
    ? label === "In Progress"
      ? "in-progress"
      : label === "Completed"
        ? "completed"
        : "pending"
    : getJobStatusKey(job.status);
  const style = STATUS_STYLES[key] || STATUS_STYLES.pending;

  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${style}`}>
      {label}
    </span>
  );
};
