import type { Quotation } from "../../types/quotation.types";
import { QuotationCompletionBar } from "./QuotationCompletionBar";

const fmtDateTime = (iso?: string | null) => {
  if (!iso) return { date: "—", time: "—" };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: "—", time: "—" };
  const date = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return { date, time };
};

const STATUS_STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  draft: { bg: "#FFF3F4", text: "#A00000", dot: "#EE0505" },
  pending: { bg: "#FFFBEB", text: "#D97706", dot: "#F59E0B" },
  sent: { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  approved: { bg: "#ECFDF5", text: "#059669", dot: "#10B981" },
  completed: { bg: "#ECFDF5", text: "#059669", dot: "#10B981" },
};

function StatusPill({ status }: { status: string }) {
  const key = (status || "draft").toLowerCase();
  const s = STATUS_STYLE[key] ?? STATUS_STYLE.draft;
  const label = status ? status.charAt(0).toUpperCase() + status.slice(1) : "Draft";
  return (
    <span className="inline-flex items-center gap-2 text-sm font-semibold">
      <span className="inline-flex items-center px-3 py-1.5 rounded-full" style={{ background: s.bg, color: s.text }}>
        <span className="w-2 h-2 rounded-full mr-2" style={{ background: s.dot }} />
        {label}
      </span>
    </span>
  );
}

export function QuotationPreviewHeader({
  quote,
  completionPercentage,
}: {
  quote: Quotation;
  completionPercentage: number;
}) {
  const number = quote.quotation_number || `QT-${quote.id}`;
  const generatedAt = quote.updatedAt || quote.createdAt || quote.quoted_date || null;
  const dt = fmtDateTime(generatedAt);
  const status = quote.status ? quote.status.charAt(0).toUpperCase() + quote.status.slice(1) : "Draft";

  return (
    <div className="flex items-start justify-between gap-8 mb-6">
      <div className="min-w-0">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-[#FF0000]/10" />
          <div className="min-w-0">
            <h1 className="text-[40px] font-bold text-gray-900 leading-tight">Quotations Preview</h1>
            <p className="text-[22px] font-medium">
              Quote #<span className="text-[#A00000]">{number}</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4 mt-2 text-gray-500 text-sm flex-wrap">
          <span>📅 Generated: {dt.date}</span>
          <span>🕐 {dt.time}</span>
          <span>
            Status: <StatusPill status={status} />
          </span>
        </div>
      </div>

      <div className="flex flex-col items-end gap-3">
        <QuotationCompletionBar percentage={completionPercentage} />
      </div>
    </div>
  );
}

