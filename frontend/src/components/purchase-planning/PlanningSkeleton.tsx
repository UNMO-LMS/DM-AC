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
    <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-5 gap-2" aria-hidden>
      {CARDS.map((tone) => (
        <div key={tone} className={`flex items-start justify-between gap-2 min-h-[66px] rounded-[9px] px-3 py-2 ${tone}`}>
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

/** Tabs, search, table aur footer ki jagah same layout ka shimmer. */
export function PlanningTableSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-busy="true" aria-label="Loading purchase planning">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1 p-1 rounded-xl bg-[#EEEEF1]">
          {["w-16", "w-24", "w-28", "w-24", "w-24"].map((w, i) => (
            <span key={i} className={`ui-shimmer block h-8 rounded-lg ${w}`} />
          ))}
        </div>
        {bar("h-9 w-full sm:w-[260px]")}
      </div>
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-x-auto">
        <div className="min-w-[940px]">
          <div className="grid grid-cols-[34%_12%_9%_10%_12%_10%_13%] items-center h-11 bg-[#FAFAFB] border-b border-[#E5E7EB]">
            <div className="pl-5">{bar("h-2.5 w-20")}</div>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="px-3 flex justify-end">{bar("h-2.5 w-14")}</div>
            ))}
            <div className="flex justify-center">{bar("h-2.5 w-16")}</div>
            <div className="flex justify-center">{bar("h-2.5 w-12")}</div>
          </div>
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="grid grid-cols-[34%_12%_9%_10%_12%_10%_13%] items-center h-[76px] border-b border-[#F0F1F3] last:border-0">
              <div className="flex items-center gap-3 pl-5">
                {bar("h-10 w-10 shrink-0 !rounded-lg")}
                <div className="space-y-2">
                  {bar(row % 2 ? "h-3 w-44" : "h-3 w-56")}
                  {bar("h-2.5 w-32")}
                  {bar("h-4 w-20 !rounded-full")}
                </div>
              </div>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="px-3 flex justify-end">{bar("h-3 w-8")}</div>
              ))}
              <div className="flex justify-center">{bar("h-6 w-10 !rounded-full")}</div>
              <div className="flex justify-center">{bar("h-7 w-24 !rounded-full")}</div>
            </div>
          ))}
        </div>
      </div>
      {bar("h-2.5 w-72")}
    </div>
  );
}
