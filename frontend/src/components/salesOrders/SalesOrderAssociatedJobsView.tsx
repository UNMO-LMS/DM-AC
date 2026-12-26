import React from "react";
import type { SalesOrderJob } from "../../types/salesOrder.types";
import {
  associatedJobsRowToneFromIconKey,
  resolveSalesOrderJobStatusIcon,
} from "../../lib/jobStatusIcon";
import { associatedJobFulfillmentStats } from "../../lib/salesOrderLineJobs";

function formatShortDate(raw?: string | null): string {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "2-digit" });
}

function clampPct(num: number, den: number): number {
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) return 0;
  return Math.min(100, Math.max(0, (num / den) * 100));
}

type Props = {
  jobs: SalesOrderJob[];
  loading?: boolean;
  itemSubtitleByJobId?: Record<number, string>;
  onNewJob?: () => void;
  newJobDisabled?: boolean;
  emptyMessage?: string;
};

export const SalesOrderAssociatedJobsView: React.FC<Props> = ({
  jobs,
  loading = false,
  itemSubtitleByJobId = {},
  onNewJob,
  newJobDisabled,
  emptyMessage = "No associated jobs yet.",
}) => {
  const showNewJob = Boolean(onNewJob);

  return (
    <div className="so-associated-jobs q-quotation-card q-quotation-card--flush">
      <div className="so-associated-jobs__header">
        <h2 className="q-card-title-lg so-associated-jobs__title">Associated Jobs</h2>
        {showNewJob ? (
          <button
            type="button"
            disabled={newJobDisabled}
            onClick={onNewJob}
            className="so-associated-jobs__new-btn"
          >
            New Job
          </button>
        ) : null}
      </div>
      <div className="so-associated-jobs__table">
        <div className="so-associated-jobs__columns" aria-hidden>
          <span className="so-associated-jobs__col so-associated-jobs__col--status">Status</span>
          <span className="so-associated-jobs__col so-associated-jobs__col--job">Job</span>
          <span className="so-associated-jobs__col so-associated-jobs__col--item">Item</span>
          <span className="so-associated-jobs__col so-associated-jobs__col--due">Due</span>
          <span className="so-associated-jobs__col so-associated-jobs__col--ordered">Ordered</span>
          <span className="so-associated-jobs__col so-associated-jobs__col--produced">Produced</span>
          <span className="so-associated-jobs__col so-associated-jobs__col--shipped">Shipped</span>
        </div>
        {loading ? (
          <div className="so-associated-jobs__loading">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-[#8B0000]" />
          </div>
        ) : jobs.length === 0 ? (
          <p className="so-associated-jobs__empty">{emptyMessage}</p>
        ) : (
          <div className="so-associated-jobs__rows">
            {jobs.map((job) => {
              const statusIcon = resolveSalesOrderJobStatusIcon(job);
              const rowTone = associatedJobsRowToneFromIconKey(statusIcon.key);
              const fulfillment = associatedJobFulfillmentStats(job);
              const ordered = fulfillment.lineQty;
              const produced = fulfillment.producedForLine;
              const shipped = fulfillment.shippedForLine;
              const producedPct = clampPct(produced, ordered);
              const shippedPct = clampPct(shipped, Math.max(produced, ordered) || ordered || 1);
              const producedTitle = fulfillment.showAllocationSplit
                ? `${fulfillment.warehouseReserved} from warehouse + ${Number(job.produced_qty ?? 0)} produced (${produced} of ${ordered} for the line)`
                : `${produced} of ${ordered || "—"} produced`;
              const itemTitle = job.item_title || "—";
              const itemSub =
                itemSubtitleByJobId[job.id] ||
                (job.priority ? String(job.priority) : "—");
              const priorityLabel = job.priority || "—";

              const jobHref = job.id ? `/jobs/edit/${job.id}` : undefined;
              const openJob = () => {
                if (!jobHref) return;
                window.open(jobHref, "_blank", "noopener,noreferrer");
              };

              return (
                <div
                  key={job.id}
                  role={jobHref ? "link" : undefined}
                  tabIndex={jobHref ? 0 : undefined}
                  className={`so-associated-jobs__row so-associated-jobs__row--${rowTone}${
                    jobHref ? " so-associated-jobs__row--clickable" : ""
                  }`}
                  data-tone={rowTone}
                  title={jobHref ? "Open job in new tab" : undefined}
                  onClick={jobHref ? openJob : undefined}
                  onKeyDown={
                    jobHref
                      ? (e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openJob();
                          }
                        }
                      : undefined
                  }
                >
                  <div className="so-associated-jobs__cell so-associated-jobs__cell--status">
                    <img
                      src={statusIcon.src}
                      alt={statusIcon.label}
                      title={statusIcon.label}
                      width={18}
                      height={18}
                      className="so-associated-jobs__icon"
                    />
                  </div>
                  <div className="so-associated-jobs__cell so-associated-jobs__cell--job">
                    <span className="so-associated-jobs__job-no">
                      {job.job_number || `Job #${job.id}`}
                    </span>
                    <span className="so-associated-jobs__job-sub">{priorityLabel}</span>
                  </div>
                  <div className="so-associated-jobs__cell so-associated-jobs__cell--item">
                    <span className="so-associated-jobs__item-title" title={itemTitle}>
                      {itemTitle}
                    </span>
                    <span className="so-associated-jobs__item-sub" title={itemSub}>
                      {itemSub}
                    </span>
                  </div>
                  <div className="so-associated-jobs__cell so-associated-jobs__cell--due">
                    <span className="so-associated-jobs__due">{formatShortDate(job.due_date)}</span>
                  </div>
                  <div className="so-associated-jobs__cell so-associated-jobs__cell--ordered">
                    <span className="so-associated-jobs__qty">{ordered || "—"}</span>
                    {fulfillment.allocationHint ? (
                      <span
                        className="so-associated-jobs__job-sub so-associated-jobs__allocation-hint"
                        title="Line total split: warehouse reserve vs job scope"
                      >
                        {fulfillment.allocationHint}
                      </span>
                    ) : null}
                  </div>
                  <div
                    className="so-associated-jobs__cell so-associated-jobs__cell--produced"
                    title={producedTitle}
                  >
                    <p className="so-associated-jobs__bar so-associated-jobs__bar--produced">
                      <span
                        className="so-associated-jobs__bar-fill so-associated-jobs__bar-fill--produced"
                        style={{ width: `${producedPct}%` }}
                      />
                    </p>
                  </div>
                  <div className="so-associated-jobs__cell so-associated-jobs__cell--shipped">
                    <p className="so-associated-jobs__bar so-associated-jobs__bar--shipped">
                      <span
                        className="so-associated-jobs__bar-fill so-associated-jobs__bar-fill--shipped"
                        style={{ width: `${shippedPct}%` }}
                      />
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};