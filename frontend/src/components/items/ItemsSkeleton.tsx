import { Skeleton } from "@/components/ui/v-skeleton-8-utils/skeleton";
import "./itemsSmooth.css";

/** Items page ka skeleton: asal page wali classes, taake size aur jagah same rahe (Dashboard wala shimmer). */
export function ItemsSkeleton() {
  return (
    <div className="items-fp items-skel flex flex-col min-h-0 h-full w-full max-w-[1920px] mx-auto" role="status" aria-label="Loading items">
      <div className="px-4 sm:px-6 md:px-8 pt-5 pb-3 w-full shrink-0 flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-7 w-56" />
        <div className="flex items-center gap-3">
          <Skeleton className="h-[42px] w-36 rounded-lg" />
          <Skeleton className="h-[42px] w-36 rounded-lg" />
          <Skeleton className="h-9 w-9 rounded-lg" />
        </div>
      </div>
      <div className="px-4 sm:px-6 md:px-8 pb-4 w-full min-w-0 shrink-0">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5 w-full min-w-0">
          {[0, 1, 2, 3, 4].map((i) => (
            <div className="min-h-[124px] rounded-[12px] border border-gray-200 bg-white p-4 flex flex-col gap-2.5" key={i}>
              <div className="flex items-center gap-2.5">
                <Skeleton className="h-10 w-10 rounded-2xl shrink-0" />
                <Skeleton className="h-3.5 w-14" />
                <Skeleton className="h-3.5 w-20 ml-auto" />
              </div>
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-4 w-full mt-auto" />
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