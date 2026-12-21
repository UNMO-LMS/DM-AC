import { Skeleton } from "@/components/ui/v-skeleton-8-utils/skeleton";

/** Items page ka skeleton: asal page wali classes, taake size aur jagah same rahe (Dashboard wala shimmer). */
export function ItemsSkeleton() {
  return (
    <div className="items-fp items-skel flex flex-col min-h-0 h-full w-full max-w-[1920px] mx-auto" role="status" aria-label="Loading items">
      <div className="px-4 sm:px-6 md:px-8 pt-4 sm:pt-6 pb-4 w-full min-w-0 shrink-0">
        <div className="fp-cards grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 w-full min-w-0">
          {[0, 1, 2, 3, 4].map((i) => (
            <div className="fp-card min-h-[77px] flex items-center gap-3" key={i}>
              <Skeleton className="fp-card-icon shrink-0" />
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-14" />
                <Skeleton className="h-6 w-16" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-1 min-h-0 px-4 sm:px-6 md:px-8 pb-4 w-full">
        <div className="fp-list flex-1 min-w-0 overflow-hidden bg-white border border-[#E8E8E8] rounded-[10px]">
          <div className="flex items-center gap-1.5 px-3 py-2.5">
            <Skeleton className="h-[34px] flex-1" />
            <Skeleton className="h-[34px] w-[72px]" />
            <Skeleton className="h-[34px] w-[84px]" />
            <Skeleton className="h-[34px] w-[76px]" />
          </div>
          <div className="px-3">
            <table className="w-full table-fixed border-collapse">
              <thead>
                <tr>
                  {["w-20", "w-16", "w-10", "w-16", "w-24", "w-10", "w-4"].map((w, i) => (
                    <th key={i}><Skeleton className={`h-3.5 ${w}`} /></th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 12 }, (_, row) => (
                  <tr key={row}>
                    <td>
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="space-y-1.5 flex-1">
                          <Skeleton className="h-3.5 w-1/2" />
                          <Skeleton className="h-3 w-1/3" />
                        </div>
                        <Skeleton className="h-10 w-16 shrink-0" />
                      </div>
                    </td>
                    <td><Skeleton className="h-3.5 w-6" /></td>
                    <td>
                      <div className="flex gap-1.5">
                        <Skeleton className="h-[22px] w-14" />
                        <Skeleton className="h-[22px] w-12" />
                      </div>
                    </td>
                    <td><Skeleton className="h-3.5 w-16" /></td>
                    <td><Skeleton className="h-5 w-10" /></td>
                    <td><Skeleton className="h-4 w-10 rounded-full" /></td>
                    <td><Skeleton className="h-4 w-5" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}