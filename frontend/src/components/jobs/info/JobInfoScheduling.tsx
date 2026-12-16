import React from "react";
import { Checkbox } from "antd";
import { Calendar, CalendarCheck, Clock, Hourglass } from "lucide-react";
import type { JobDetail as JobDetailData } from "../../../types/job.types";
import type { JobLifecycleRules } from "../../../lib/jobLifecycleRules";
import { fmtJobDate } from "../../../lib/jobUtils";
import { formatTimer } from "../../../lib/schedulingUtils";
import type { JobFormState } from "../JobInfoPanel";
import { Field, ReadOnlyInput } from "./infoShared";

/** Plan duration display: fractional minutes -> seconds (e.g. 0.5 -> 30 sec). */
function formatPlanDuration(minutes: number | null | undefined): string {
  const m = Number(minutes) || 0;
  if (m <= 0) return "0 min";
  const totalSec = Math.round(m * 60);
  if (totalSec < 60) return `${totalSec} sec`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (secs === 0) return `${mins} min`;
  return `${mins} min ${secs} sec`;
}

function formatTrackedDuration(
  seconds?: number | null,
  minutes?: number | null
): string {
  if ((seconds ?? 0) > 0) return formatTimer(seconds || 0);
  if ((minutes ?? 0) > 0) return formatTimer((minutes || 0) * 60);
  return "\u2014";
}

interface Props {
  job: JobDetailData;
  form: JobFormState;
  onChange: (patch: Partial<JobFormState>) => void;
  lifecycle?: JobLifecycleRules;
  jobComplete: boolean;
  hideScheduling: boolean;
  produceQty: number;
}

export const JobInfoScheduling: React.FC<Props> = ({
  job,
  form,
  onChange,
  lifecycle,
  jobComplete,
  hideScheduling,
  produceQty,
}) => (
  <>
    {!hideScheduling &&
        !job.is_fully_subcontracted &&
        lifecycle?.sourceType !== "subcontract_full" &&
        lifecycle?.sourceType !== "reserved" &&
        job.sourceType !== "reserved" &&
        job.item?.fulfillment_mode !== "STOCK_RESERVED" && (
          <div className="rounded-[14px] border border-[#e5e5e7] bg-white p-4 space-y-3.5">
            <p className="text-[15px] font-bold text-[#1c1c1e]">
              Scheduling Information
              {lifecycle?.sourceType === "reserved_partial" ? (
                <span className="font-normal text-[#8a8a90] text-[12px]">
                  {" "}
                  (for {produceQty} units to produce)
                </span>
              ) : null}
            </p>
            <div className="grid grid-cols-2 gap-x-3 gap-y-3.5">
              <Field label="Setup Time" hint="(plan)" icon={<Clock />}>
                <ReadOnlyInput value={formatPlanDuration(
                    job.total_setup_time_minutes ?? job.estimated_setup_time_minutes
                  )}
                />
              </Field>
              <Field label="Runtime" hint="(plan)" icon={<Hourglass />}>
                <ReadOnlyInput value={formatPlanDuration(
                    job.total_runtime_minutes ?? job.estimated_runtime_minutes
                  )}
                />
              </Field>
              <Field label="Setup Time" hint="(Tracked)" icon={<Clock />}>
                <ReadOnlyInput value={formatTrackedDuration(job.actual_setup_seconds, job.actual_setup_minutes)}
                />
              </Field>
              <Field label="Runtime" hint="(Tracked)" icon={<Hourglass />}>
                <ReadOnlyInput value={formatTrackedDuration(job.actual_runtime_seconds, job.actual_runtime_minutes)}
                />
              </Field>
              <Field label="Start Date" icon={<Calendar />}>
                <ReadOnlyInput value={fmtJobDate(job.earliest_start_date)}
                />
              </Field>
              <Field label="Completion Date" icon={<CalendarCheck />}>
                <ReadOnlyInput value={fmtJobDate(job.latest_completion_date)}
                />
              </Field>
            </div>
            <Checkbox
              checked={form.can_split}
              disabled={jobComplete}
              onChange={(e) => onChange({ can_split: e.target.checked })}
            >
              Allow splitting this job across multiple machines
            </Checkbox>
          </div>
        )}
  </>
);
