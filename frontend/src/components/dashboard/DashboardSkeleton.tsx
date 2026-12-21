import { Skeleton } from "@/components/ui/v-skeleton-8-utils/skeleton";

const card = "rounded-2xl border-2 border-gray-200 bg-white p-5 shadow-sm";

function ListCard({ className = "" }: { className?: string }) {
  return (
    <div className={`${card} ${className}`}>
      <Skeleton className="h-4 w-36" />
      <Skeleton className="mt-2 h-3 w-24" />
      <div className="mt-5 space-y-3">
        {[0, 1, 2, 3].map((i) => (
          <div className="flex items-center gap-3" key={i}>
            <Skeleton className="size-8" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3.5 w-3/5" />
              <Skeleton className="h-3 w-2/5" />
            </div>
            <Skeleton className="h-5 w-14 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6" role="status" aria-label="Loading dashboard">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Skeleton className="h-7 w-40 rounded-full" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div className={card} key={i}>
            <div className="flex items-center justify-between">
              <Skeleton className="size-11 rounded-full" />
              <Skeleton className="h-5 w-12 rounded-full" />
            </div>
            <Skeleton className="mt-4 h-7 w-20" />
            <Skeleton className="mt-2 h-3 w-28 max-w-full" />
            <Skeleton className="mt-5 h-9 w-full" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        <div className={`${card} lg:col-span-2`}>
          <Skeleton className="h-4 w-32" />
          <Skeleton className="mt-2 h-3 w-48" />
          <Skeleton className="mt-5 h-52 w-full rounded-xl" />
          <div className="mt-5 flex justify-between">
            {[0, 1, 2].map((i) => (
              <Skeleton className="h-8 w-20" key={i} />
            ))}
          </div>
        </div>
        <div className={card}>
          <Skeleton className="h-4 w-24" />
          <div className="mt-6 space-y-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <div className="space-y-2" key={i}>
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-2 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>
        <div className={card}>
          <Skeleton className="h-4 w-32" />
          <Skeleton className="mx-auto mt-6 size-36 rounded-full" />
          <div className="mt-6 grid grid-cols-2 gap-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton className="h-3" key={i} />
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <ListCard />
        <ListCard />
        <ListCard />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ListCard />
        <ListCard />
      </div>
    </div>
  );
}