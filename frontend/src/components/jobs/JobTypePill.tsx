import React from "react";
import { getJobCategory } from "../../lib/jobUtils";
import type { JobListItem } from "../../types/job.types";

const STYLE: Record<string, { bg: string; text: string }> = {
  operation: { bg: "#F3F4F6", text: "#4B5563" },
  subcontract: { bg: "#FEF3C7", text: "#B45309" },
  calculator: { bg: "#EFF6FF", text: "#1D4ED8" },
  manual: { bg: "#F5F3FF", text: "#6D28D9" },
  stock: { bg: "#EAF6F8", text: "#0F766E" },
};

interface Props {
  job: JobListItem;
}

export const JobTypePill: React.FC<Props> = ({ job }) => {
  const { label, key } = getJobCategory(job);
  const s = STYLE[key] || STYLE.calculator;

  return (
    <span
      className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap"
      style={{ background: s.bg, color: s.text }}
    >
      {label}
    </span>
  );
};
