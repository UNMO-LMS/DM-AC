import React from "react";

type Props = {
  children: React.ReactNode;
  /** Jobs panel (or other production UI) rendered under the items/summary canvas. */
  jobsSlot?: React.ReactNode;
};

/**
 * Left-column summary wrapper: items canvas + Jobs underneath (quotation-style scaffold).
 */
export const SalesOrderSummaryCard: React.FC<Props> = ({ children, jobsSlot }) => {
  return (
    <div className="so-summary-stack space-y-4 min-w-0">
      <div className="so-summary-stack__items min-w-0">{children}</div>
      {jobsSlot ? <div className="so-summary-stack__jobs min-w-0">{jobsSlot}</div> : null}
    </div>
  );
};
