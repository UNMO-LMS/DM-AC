import "../../../styles/bom-table.css";
import { InventorySkeleton } from "../../ui/inventory-reveal";
import { Skeleton as S } from "../../ui/v-skeleton-8-utils/skeleton";

// Har tab ka shimmer usi tab ke layout jaisa (cards, header, table, pagination).
const card = "overflow-hidden rounded-[10px] border border-[#CBD5E1] bg-white";
const list = (n: number) => Array.from({ length: n }, (_, i) => i);

function Head({ action = "w-36" }: { action?: string }) {
  return (
    <div className="flex min-h-[57px] items-center justify-between gap-3 border-b border-[rgba(160,0,0,0.12)] bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)] px-3.5 py-2.5">
      <div className="flex items-center gap-3">
        <S className="size-8 rounded-full" />
        <div className="space-y-1.5">
          <S className="h-4 w-36" />
          <S className="h-3 w-56 max-w-[40vw]" />
        </div>
      </div>
      {action ? <S className={`h-9 ${action}`} /> : null}
    </div>
  );
}

export function SkeletonRows({ cols = 6, rows = 5 }: { cols?: number; rows?: number }) {
  return (
    <div aria-hidden>
      {list(rows + 1).map((r) => (
        <div key={r} className={`grid gap-3 border-b border-slate-100 px-4 ${r ? "py-3.5" : "bg-slate-50 py-3"}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {list(cols).map((c) => (
            <S key={c} className={r ? "h-4" : "h-3 w-2/3"} />
          ))}
        </div>
      ))}
    </div>
  );
}

function Pager() {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] px-4 py-3">
      <S className="h-8 w-64 max-w-[50%]" />
      <S className="h-8 w-40" />
    </div>
  );
}

function TableCard({ cols }: { cols: number }) {
  return (
    <div className={card}>
      <Head />
      <SkeletonRows cols={cols} />
      <Pager />
    </div>
  );
}

function Cards({ count, className }: { count: number; className: string }) {
  return (
    <div className={`grid gap-3 ${className}`}>
      {list(count).map((i) => (
        <div key={i} className={`${card} space-y-3 p-4`}>
          <S className="h-3 w-24" />
          <S className="h-7 w-20" />
        </div>
      ))}
    </div>
  );
}

function Bom() {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* Suggestion: whole BOM (band) */}
      <div className={`${card} flex min-h-[57px] items-center gap-2 bg-[#FDF2F2] px-3.5`}>
        <S className="size-4" />
        <S className="h-4 w-52" />
      </div>
      {/* BOM Components */}
      <div className={card}>
        <Head action="w-40" />
      </div>
      {/* BOM Items */}
      <div className={card}>
        <Head action="w-72 max-w-[40%]" />
        <div className="overflow-x-auto p-3.5 sm:p-4">
          <div className="bom-grid min-w-[1040px] overflow-hidden rounded-[10px] border border-[#CBD5E1]">
            <div className="bom-head">
              {list(15).map((c) => (
                <div key={c}>{c < 14 ? <S className="h-3 w-3/4" /> : null}</div>
              ))}
            </div>
            {list(6).map((r) => (
              <div key={r} className="bom-row">
                {list(15).map((c) => (
                  <div key={c}>
                    {c === 1 ? (
                      <>
                        <S className="size-8 shrink-0 rounded-full" />
                        <span className="grid flex-1 gap-1.5">
                          <S className="h-3 w-4/5" />
                          <S className="h-2.5 w-1/2" />
                        </span>
                      </>
                    ) : c === 14 ? (
                      <>
                        <S className="size-6" />
                        <S className="size-6" />
                        <S className="size-6" />
                      </>
                    ) : (
                      <S className={c === 2 || c === 12 ? "h-5 w-4/5 rounded-full" : "h-3 w-3/4"} />
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
        <Pager />
        <div className="border-t border-[#E2E8F0] px-4 py-3">
          <S className="h-5 w-72 max-w-full" />
        </div>
      </div>
      {/* Internal notes */}
      <div className={card}>
        <Head action="w-20" />
        <div className="p-4">
          <S className="h-[140px]" />
        </div>
      </div>
    </div>
  );
}

function Details() {
  return (
    <div className="flex flex-col gap-6">
      <div className={card}>
        <Head />
        <div className="flex flex-col gap-8 p-6 lg:flex-row">
          <S className="size-48 shrink-0 rounded-xl" />
          <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-3">
            {list(9).map((i) => (
              <div key={i} className="space-y-2">
                <S className="h-3 w-24" />
                <S className="h-10" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className={card}>
        <Head action="" />
        <div className="space-y-3 p-6">
          <S className="h-10" />
          <S className="h-24" />
        </div>
      </div>
    </div>
  );
}

function Routing() {
  return (
    <div className="flex flex-col gap-6">
      <Cards count={5} className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" />
      <div className="flex justify-between gap-3">
        <S className="h-10 w-72 max-w-[60%]" />
        <S className="h-10 w-40 rounded-full" />
      </div>
      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="space-y-3 lg:w-80">
          {list(5).map((i) => (
            <S key={i} className="h-12" />
          ))}
        </div>
        <div className="flex-1 space-y-4">
          {list(3).map((i) => (
            <S key={i} className="h-36 rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}

function body(tab: string) {
  switch (tab) {
    case "bom":
      return <Bom />;
    case "inventory":
      return <InventorySkeleton />;
    case "production":
      return (
        <div className="space-y-4">
          <Cards count={4} className="grid-cols-2 lg:grid-cols-4" />
          <TableCard cols={7} />
        </div>
      );
    case "routing":
      return <Routing />;
    case "sales":
    case "purchasing":
      return <TableCard cols={9} />;
    case "quotations":
      return <TableCard cols={6} />;
    case "vendors":
      return <TableCard cols={5} />;
    case "certifications":
      return (
        <div className="flex flex-col gap-4">
          <S className="h-7 w-48" />
          {list(4).map((i) => (
            <S key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      );
    case "cadmodel":
      return (
        <div className="flex flex-col gap-4">
          <div className="flex justify-between">
            <S className="h-7 w-40" />
            <S className="h-9 w-32" />
          </div>
          <S className="h-[420px] rounded-xl" />
        </div>
      );
    default:
      return <Details />;
  }
}

export function ItemTabSkeleton({ tab }: { tab: string }) {
  return (
    <div className="min-w-0" role="status" aria-label="Loading">
      {body(tab)}
    </div>
  );
}

// Page reload: breadcrumb, tabs aur current tab ka layout.
export function ItemDetailSkeleton({ tab }: { tab: string }) {
  const plain = tab === "bom" || tab === "details" || tab === "production";
  return (
    <div className="min-h-full bg-[#f8f9fa]">
      <div className="flex items-center justify-between px-4 py-4 sm:px-6">
        <S className="h-5 w-72 max-w-[60%]" />
        <S className="h-10 w-32 rounded-lg" />
      </div>
      <div className="flex gap-6 overflow-hidden px-4 pb-5 sm:px-6">
        {list(9).map((i) => (
          <S key={i} className="h-5 w-20 shrink-0" />
        ))}
      </div>
      <div className="px-4 pb-6 sm:px-6">
        <div className={plain ? "" : "rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6"}>
          <ItemTabSkeleton tab={tab} />
        </div>
      </div>
    </div>
  );
}
