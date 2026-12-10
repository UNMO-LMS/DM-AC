import React from "react";
import { Skeleton } from "@/components/ui/v-skeleton-12-utils/skeleton";

const COLS = "grid grid-cols-[28px_minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-3";
const ROW_WIDTHS = ["w-40", "w-52", "w-32", "w-44", "w-36", "w-48"];

/** Shimmer placeholder shown while BOM and routing data loads (mirrors the real overlay layout). */
export const QuotationBomRoutingSkeleton: React.FC = () => (
  <div className="w-full" role="status" aria-busy="true" aria-label="Loading BOM and routing">
    <span className="sr-only">Loading BOM and routing</span>

    {/* intro */}
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
      <div className="min-w-0 space-y-2">
        <Skeleton className="h-5 w-64" />
        <Skeleton className="h-3 w-80 max-w-full" />
      </div>
      <div className="ml-auto flex items-center gap-2.5">
        <Skeleton className="h-8 w-28 rounded-lg" />
        <Skeleton className="h-8 w-28 rounded-lg" />
      </div>
    </div>

    {/* assembly card */}
    <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-3">
      <Skeleton className="h-14 w-14 rounded-lg" />
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-3 w-72 max-w-full" />
        <Skeleton className="h-3 w-40" />
      </div>
      <div className="flex items-center gap-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-5 w-20" />
          </div>
        ))}
      </div>
    </div>

    {/* tabs */}
    <div className="mt-4 flex items-center gap-2">
      <Skeleton className="h-8 w-28 rounded-full" />
      <Skeleton className="h-8 w-24 rounded-full" />
      <Skeleton className="h-8 w-28 rounded-full" />
    </div>

    {/* BOM table */}
    <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className={`${COLS} border-b border-slate-200 bg-slate-50 px-3 py-2.5`}>
        <span />
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-3 w-20" />
        ))}
      </div>
      {Array.from({ length: 6 }, (_, r) => (
        <div key={r} className={`${COLS} border-b border-slate-100 px-3 py-3 last:border-b-0`}>
          <Skeleton className="h-4 w-4 rounded" />
          <div className="space-y-1.5">
            <Skeleton className={`h-4 ${ROW_WIDTHS[r % ROW_WIDTHS.length]} max-w-full`} />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-4 w-12" />
          <Skeleton className="h-4 w-14" />
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  </div>
);

export default QuotationBomRoutingSkeleton;