// Har card ki apni shape wala shimmer skeleton
import { Skeleton } from "@/components/ui/v-skeleton-8-utils/skeleton";

const CHARTS = ["revenue", "flow", "waves", "season", "ordervalue", "heatmap"];
const RINGS = ["stock", "po", "machines", "quotes"];
const KPI_LINKS = ["/customers", "/quotations", "/sales-orders", "/purchase-orders", "/jobs", "/inventory"];

export function ListBones({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div className="flex items-center gap-3 rounded-lg border border-gray-100 px-3 py-2.5" key={i}>
          <Skeleton className="size-8 shrink-0" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
          <Skeleton className="h-5 w-14 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function ChartBones() {
  return (
    <div aria-hidden="true">
      <Skeleton className="h-8 w-28" />
      <div className="mt-4 flex h-40 items-end gap-2">
        {[45, 70, 55, 85, 60, 95, 50, 75].map((h, i) => (
          <Skeleton key={i} className="flex-1" style={{ height: `${h}%` }} />
        ))}
      </div>
    </div>
  );
}

export function CardSkeleton({ id }: { id: string }) {
  if (id === "hello") {
    return (
      <header className="dx-hero">
        <div className="space-y-2">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-4 w-72 max-w-full" />
          <Skeleton className="h-3 w-40" />
        </div>
        <div className="dx-hero-actions">
          <Skeleton className="hidden h-10 w-60 rounded-full lg:block" />
          <Skeleton className="h-10 w-28 rounded-full" />
          <Skeleton className="hidden h-10 w-28 rounded-full lg:block" />
          <Skeleton className="size-10 rounded-full" />
          <Skeleton className="size-10 rounded-full" />
        </div>
      </header>
    );
  }

  if (id === "attention") {
    return (
      <section aria-label="Needs attention">
        <h2 className="mb-3"><Skeleton className="h-4 w-32" /></h2>
        <div className="grid grid-cols-2 gap-2 rounded-3xl border border-slate-200 bg-white p-3 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <a key={i} className="dx-bone-tile flex min-h-[132px] flex-col justify-between rounded-2xl border border-slate-100 p-4">
              <span className="flex items-center gap-2">
                <Skeleton className="size-4" />
                <Skeleton className="h-3 w-24 max-w-full" />
              </span>
              <span className="block">
                <Skeleton className="h-9 w-20" />
                <Skeleton className="mt-2 h-3 w-28 max-w-full" />
              </span>
            </a>
          ))}
        </div>
      </section>
    );
  }

  if (id === "shop") {
    return (
      <section aria-label="Shop floor" className="flex flex-wrap items-center justify-between gap-6 p-6">
        <div>
          <Skeleton className="h-5 w-24" />
          <div className="mt-4 flex flex-wrap gap-6">
            {[0, 1, 2].map((i) => (
              <div className="flex items-center gap-3" key={i}>
                <Skeleton className="size-6" />
                <div className="space-y-1.5">
                  <Skeleton className="h-5 w-16" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="mx-auto flex items-center gap-5 sm:mx-0">
          <div className="space-y-3">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-3 w-32" />)}
          </div>
          <Skeleton className="size-44 rounded-full" />
        </div>
      </section>
    );
  }

  if (id === "kpis") {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {KPI_LINKS.map((href) => (
          <a key={href} href={href} tabIndex={-1} className="flex flex-col p-5">
            <div className="flex items-center gap-2">
              <Skeleton className="size-5" />
              <Skeleton className="h-3.5 w-28 max-w-full" />
            </div>
            <Skeleton className="mt-3 h-9 w-20" />
            <Skeleton className="mt-3 h-3 w-32 max-w-full" />
          </a>
        ))}
      </div>
    );
  }

  return (
    <section className="p-5">
      <Skeleton className="h-4 w-36" />
      <Skeleton className="mb-5 mt-2 h-3 w-24" />
      {CHARTS.includes(id) ? <ChartBones /> : RINGS.includes(id) ? <Skeleton className="mx-auto size-40 rounded-full" /> : <ListBones />}
    </section>
  );
}
