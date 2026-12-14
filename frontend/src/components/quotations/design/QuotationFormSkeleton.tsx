import React from "react";
import { Skeleton } from "@/components/ui/v-skeleton-12-utils/skeleton";

const card = "rounded-xl border border-slate-200 bg-white p-4";

const CardHead: React.FC = () => (
  <div className="flex items-center gap-3">
    <Skeleton className="h-9 w-9 rounded-lg" />
    <Skeleton className="h-4 w-40" />
  </div>
);

export const QuotationFormSkeleton: React.FC<{ label?: string }> = ({ label = "Loading quotation" }) => (
  <div className="w-full px-3 py-5 sm:px-6" role="status" aria-label={label}>
    <div className="mb-5 flex items-center justify-between gap-3 border-b border-slate-200 pb-4">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-11 w-44 rounded-lg" />
    </div>

    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <div className={card}>
          <CardHead />
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded-lg" />
            ))}
          </div>
        </div>
        <div className={card}>
          <CardHead />
          <Skeleton className="mt-4 h-10 w-full rounded-lg" />
        </div>
      </div>

      <div className="space-y-6">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className={card}>
            <CardHead />
          </div>
        ))}
      </div>
    </div>
  </div>
);
