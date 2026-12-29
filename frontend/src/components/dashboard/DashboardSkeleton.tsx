import { DashboardBoardSkeleton } from "./DashboardBoard";
import "./boardSkeleton.css";

/** Page loading: saved layout jaisa shimmer skeleton */
export function DashboardSkeleton() {
  return (
    <div className="dash-page-root dash-soft mx-auto max-w-[1600px] p-4 sm:p-6" role="status" aria-label="Loading dashboard">
      <DashboardBoardSkeleton />
    </div>
  );
}
