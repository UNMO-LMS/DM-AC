import { useEffect, useMemo, useState } from "react";
import { Link2 } from "lucide-react";
import { api } from "../../lib/api";
import { timeAgo } from "../ui/EditHistoryDropdown";

type HistoryRow = {
  id: number;
  action: string;
  summary?: string | null;
  updatedBy?: string | null;
  updatedAt: string;
};

const LINKAGE_ACTIONS = new Set(["manual_so_linked", "manual_so_unlinked"]);

function linkageMessage(entry: HistoryRow): string {
  if (entry.summary && String(entry.summary).trim()) {
    return String(entry.summary).trim();
  }
  const who = entry.updatedBy || "Someone";
  if (entry.action === "manual_so_unlinked") {
    return `This quotation was unlinked by ${who}.`;
  }
  return `This quotation was manually linked by ${who}.`;
}

/** Sales-order link / unlink audit lines for quotation preview. */
export function QuotationLinkageAuditPanel({ quotationId }: { quotationId: number }) {
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await api.get(`/api/record-history/quotation/${quotationId}?limit=40`);
        const history = (res.data?.history || []) as HistoryRow[];
        if (!cancelled) {
          setRows(history.filter((h) => LINKAGE_ACTIONS.has(h.action)));
        }
      } catch {
        if (!cancelled) setRows([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [quotationId]);

  const sorted = useMemo(
    () => [...rows].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [rows]
  );

  if (loading || sorted.length === 0) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-gray-100 bg-gray-50/80 px-5 py-4">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">
        <Link2 className="w-3.5 h-3.5" />
        Sales order linkage
      </div>
      <ul className="space-y-2 m-0 p-0 list-none">
        {sorted.map((entry) => (
          <li
            key={entry.id}
            className="text-sm text-gray-700 leading-snug flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5"
          >
            <span>{linkageMessage(entry)}</span>
            <span className="text-[11px] font-semibold text-gray-400 shrink-0">{timeAgo(entry.updatedAt)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
