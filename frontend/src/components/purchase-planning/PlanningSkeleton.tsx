const bar = (cls: string) => <span className={`ui-shimmer block rounded-md ${cls}`} />;

const CARDS = [
  "bg-[#F9E9E9]",
  "bg-[#EFF6FF]",
  "bg-[#F5F3FF]",
  "bg-[#FEF2F2]",
  "bg-[#FFFBEB]",
];

/** KPI cards jaisi shakal wala shimmer. */
export function PlanningKpiSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5" aria-hidden>
      {CARDS.map((tone) => (
        <div key={tone} className={`flex items-start justify-between gap-2 min-h-[124px] rounded-[12px] px-4 py-3.5 ${tone}`}>
          <div className="space-y-2.5 pt-0.5">
            {bar("h-2.5 w-24")}
            {bar("h-5 w-9")}
          </div>
          {bar("h-2.5 w-14 mt-0.5")}
        </div>
      ))}
    </div>
  );
}

/** Tabs, toolbar, table aur pagination ki jagah same layout ka shimmer. */
export function PlanningTableSkeleton({ tabs = true }: { tabs?: boolean }) {
  const columns = "grid grid-cols-[30%_15%_9%_8%_8%_9%_8%_13%] items-center";
  return (
    <div className="space-y-3" role="status" aria-busy="true" aria-label="Loading purchase planning">
      <div className={`${tabs ? "flex" : "hidden"} w-fit max-w-full gap-1 overflow-hidden rounded-xl bg-[#EEEEF1] p-1`}>
        {["w-16", "w-24", "w-28", "w-24", "w-24"].map((w, i) => (
          <span key={i} className={`ui-shimmer block h-8 rounded-lg ${w}`} />
        ))}
      </div>
      <div className="overflow-x-auto rounded-[10px] border border-[#E8E8E8] bg-white">
        <div className="min-w-[960px]">
          <div className="flex items-center gap-1.5 px-3 py-2.5">
            {bar("h-[34px] flex-1")}
            {bar("h-[34px] w-16")}
            {bar("h-[34px] w-20")}
            {bar("h-[34px] w-16")}
          </div>
          <div className={`${columns} h-[33px] border-y border-[#E7E9EB]`}>
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div key={i} className="px-2">{bar("h-2.5 w-14")}</div>
            ))}
          </div>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((row) => (
            <div key={row} className={`${columns} h-[58px] border-b border-[#E7E8EA]`}>
              <div className="flex items-center justify-between gap-3 px-2">
                <div className="space-y-2">
                  {bar(row % 2 ? "h-3 w-36" : "h-3 w-48")}
                  {bar("h-2.5 w-28")}
                </div>
                {bar("h-[35px] w-[58px] shrink-0")}
              </div>
              <div className="px-2">{bar("h-5 w-28")}</div>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="px-2">{bar("h-3 w-8")}</div>
              ))}
              <div className="px-2">{bar("h-6 w-12 !rounded-full")}</div>
              <div className="px-2">{bar("h-6 w-24 !rounded-full")}</div>
            </div>
          ))}
          <div className="flex items-center justify-between px-4 py-3">
            {bar("h-3 w-40")}
            {bar("h-8 w-48")}
          </div>
        </div>
      </div>
    </div>
  );
}
