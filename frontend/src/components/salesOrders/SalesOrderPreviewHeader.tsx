import type { SalesOrder } from "../../types/salesOrder.types";
import { QuotationCompletionBar } from "../quotations/QuotationCompletionBar";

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
  "in progress": { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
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

function computeCompletionPercentage(order: SalesOrder): number {
  const checks: boolean[] = [
    Boolean(order.sales_order_number),
    Boolean(order.customer?.customerName || order.customer_name),
    Boolean(order.customer_email || order.customer?.emailAddress),
    Boolean(order.customer_phone || order.customer?.phoneNo),
    Boolean(order.customer_address || order.customer?.address),
    Boolean(order.payment_terms),
    Boolean(order.items && order.items.length > 0),
    Boolean(order.total_amount != null || order.subtotal != null),
    Boolean(order.payment_status),
    Boolean(order.shipped_status),
  ];
  const done = checks.filter(Boolean).length;
  return Math.round((done / checks.length) * 100);
}

export function SalesOrderPreviewHeader({
  order,
  completionPercentage,
}: {
  order: SalesOrder;
  completionPercentage: number;
}) {
  const number = order.sales_order_number || `SO-${order.id}`;
  const generatedAt = order.updated_at || order.created_at || null;
  const dt = fmtDateTime(generatedAt);
  const status = order.status ? order.status.charAt(0).toUpperCase() + order.status.slice(1) : "Draft";

  return (
    <div className="flex items-start justify-between gap-8 mb-6">
      <div className="min-w-0">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-[#FF0000]/10" />
          <div className="min-w-0">
            <h1 className="text-[40px] font-bold text-gray-900 leading-tight">Sales Order Preview</h1>
            <p className="text-[22px] font-medium">
              Order #<span className="text-[#A00000]">{number}</span>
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

export { computeCompletionPercentage };
