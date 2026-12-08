
const STYLES: Record<string, string> = {
  buy: "bg-blue-50 text-blue-700 border-blue-100",
  make: "bg-purple-50 text-purple-700 border-purple-100",
  subcontract: "bg-violet-50 text-violet-700 border-violet-100",
  free_issue: "bg-sky-50 text-sky-700 border-sky-100",
};

const LABELS: Record<string, string> = {
  buy: "Buy",
  make: "Make",
  subcontract: "Subcontract",
  free_issue: "Free issue",
};

export function SourceTypePill({ type }: { type: string }) {
  const key = type in STYLES ? type : "buy";
  return (
    <span
      className={`inline-flex mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide border ${STYLES[key]}`}
    >
      {LABELS[key] || type}
    </span>
  );
}
