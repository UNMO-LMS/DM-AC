import {
  getJobSourceTypeTagMeta,
  resolveJobSourceType,
} from "../../lib/jobLifecycleRules";
import type { JobSourceType } from "../../types/job.types";

type JobLike = {
  sourceType?: string | null;
  is_fully_subcontracted?: boolean;
  item?: {
    free_issue?: boolean;
    fulfillment_mode?: string | null;
    reserve_qty?: number;
    quantity?: number;
  } | null;
  job_notes?: string | null;
};

/** Compact source-type pill — place in front of job id/number. */
export function JobSourceTypeTag({
  job,
  className = "",
}: {
  job: JobLike;
  className?: string;
}) {
  const sourceType = resolveJobSourceType(job) as JobSourceType;
  const tag = getJobSourceTypeTagMeta(sourceType);
  return (
    <span
      className={`inline-flex shrink-0 items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border ${tag.className} ${className}`}
    >
      {tag.label}
    </span>
  );
}
