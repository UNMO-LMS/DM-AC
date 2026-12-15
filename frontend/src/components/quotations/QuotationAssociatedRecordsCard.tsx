import React, { useEffect, useState } from "react";
import { Search, ArrowUp, Loader2, ExternalLink } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "./QuotationCollapsibleCardHeader";
import { useNavigate } from "react-router-dom";
import { quotationService } from "../../api/quotationService";
import { getQuotationStatusPillClass } from "./quotationFieldUtils";

export interface AssociatedRecordItem {
  record: string;
  type: string;
  status: string;
  lastModified: string;
  /** ISO timestamp — used for the 24h NEW badge. */
  createdAt?: string | null;
  link?: string;
}

interface Props {
  quotationId?: number | string;
  records?: AssociatedRecordItem[];
  /** Bump to refetch associated records after backend links change. */
  refreshKey?: number;
  defaultCollapsed?: boolean;
  title?: string;
  headerActions?: React.ReactNode;
  /** @deprecated Use overlayContent — keeps table visible behind inline forms. */
  belowSearch?: React.ReactNode;
  /** Floated above the records table (CoC / dispatch / etc.). */
  overlayContent?: React.ReactNode;
  useLargeTitle?: boolean;
  /** When true, NEW badge applies to any record type (e.g. jobs on sales orders). */
  newBadgeAllRecordTypes?: boolean;
  /** Custom navigation (e.g. dispatch / invoice pseudo-links). */
  onRecordClick?: (item: AssociatedRecordItem) => void;
  /** Jobs, POs, quotations open in a new browser tab. */
  openRecordLinksInNewTab?: boolean;
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/** Parse ISO, Date, or en-GB display dates like 24/11/2026 (check DMY before Date.parse so 07/12/2026 isn't misread as July 12). */
function parseRecordDate(raw?: string | null): number | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  const dmy = trimmed.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    const ts = Date.UTC(year, month - 1, day, 12, 0, 0);
    return Number.isFinite(ts) ? ts : null;
  }

  const iso = Date.parse(trimmed);
  if (Number.isFinite(iso)) return iso;

  return null;
}

function isNewWithinOneDay(createdAt?: string | null, lastModified?: string): boolean {
  const ts = parseRecordDate(createdAt) ?? parseRecordDate(lastModified);
  if (ts == null) return false;
  const ageMs = Date.now() - ts;
  return ageMs <= ONE_DAY_MS && ageMs >= -ONE_DAY_MS;
}

export const QuotationAssociatedRecordsCard: React.FC<Props> = ({
  quotationId,
  records: externalRecords,
  refreshKey = 0,
  defaultCollapsed = true,
  title = "Associated Records",
  headerActions,
  belowSearch,
  overlayContent,
  useLargeTitle = false,
  newBadgeAllRecordTypes = true,
  onRecordClick,
  openRecordLinksInNewTab = false,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(false);
  const [liveRecords, setLiveRecords] = useState<AssociatedRecordItem[]>([]);
  // auto-open-filled:begin (change1) - reload par records hon to card khud open
  const autoOpenedFilledRef = React.useRef(false);
  const hasAnyRecords = liveRecords.length > 0;
  React.useEffect(() => {
    if (hasAnyRecords && !autoOpenedFilledRef.current) {
      autoOpenedFilledRef.current = true;
      setCollapsed(false);
    }
  }, [hasAnyRecords]);
  // auto-open-filled:end

  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    if (externalRecords !== undefined) {
      setLiveRecords(externalRecords);
      return;
    }

    if (quotationId) {
      if (refreshKey === 0) setLoading(true);
      quotationService
        .getAssociatedRecords(quotationId)
        .then((data) => {
          if (active) setLiveRecords(Array.isArray(data) ? data : []);
        })
        .catch(() => {
          if (active) setLiveRecords([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      setLiveRecords([]);
    }

    return () => {
      active = false;
    };
  }, [quotationId, externalRecords, refreshKey]);

  const filtered = liveRecords.filter((r) => {
    const q = searchTerm.toLowerCase();
    return (
      r.record.toLowerCase().includes(q) ||
      r.type.toLowerCase().includes(q) ||
      r.status.toLowerCase().includes(q)
    );
  });

  const handleRecordClick = (r: AssociatedRecordItem) => {
    const link = r.link || "";
    if (onRecordClick) {
      onRecordClick(r);
      if (link.startsWith("__")) return;
    }
    if (!link || link.startsWith("__")) return;
    if (openRecordLinksInNewTab) {
      window.open(link, "_blank", "noopener,noreferrer");
      return;
    }
    navigate(link);
  };

  return (
    <div className="q-quotation-card">
      <QuotationCollapsibleCardHeader
        className="so-assoc-records__header"
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        ariaLabel={collapsed ? `Expand ${title}` : `Collapse ${title}`}
        trailing={headerActions}
      >
        <div className="flex items-center gap-2 min-w-0">
          <h2 className={useLargeTitle ? "q-card-title-lg" : "q-card-title"}>{title}</h2>
          {liveRecords.length > 0 && (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-[#8B0000]">
              {liveRecords.length}
            </span>
          )}
        </div>
      </QuotationCollapsibleCardHeader>

      <div
        className={`q-quotation-card__body-wrap ${collapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}
      >
        <div className="q-quotation-card__body-inner">
          <div className="q-quotation-card__body">
          <div className="relative mb-3 flex items-center justify-between gap-2 h-9 rounded-lg border border-gray-200 bg-white px-3 transition-colors focus-within:border-[#a00000] focus-within:ring-1 focus-within:ring-[#a00000]/20">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search..."
              className="q-assoc-search w-full placeholder:text-gray-400 outline-none bg-transparent leading-none py-0 m-0"
            />
            <Search className="w-4 h-4 text-gray-400 shrink-0 pointer-events-none" />
          </div>

          {(overlayContent || belowSearch) ? (
            <div className="so-assoc-records-flow-panel mb-3" aria-live="polite">
              {overlayContent ?? belowSearch}
            </div>
          ) : null}

          <div
            className={`overflow-x-auto rounded-lg border border-gray-100 so-assoc-records-table ${
              overlayContent || belowSearch ? "so-assoc-records-table--under-form" : ""
            }`}
          >
            {loading ? (
              <div className="py-8 flex flex-col items-center justify-center gap-2 q-assoc-label text-gray-500">
                <Loader2 className="w-5 h-5 animate-spin text-[#8B0000]" />
                <span>Loading associated records...</span>
              </div>
            ) : (
              <table className="q-assoc-table w-full min-w-[480px] text-left border-collapse">
                <thead>
                  <tr className="bg-[#FFF1F2] border-b border-gray-100">
                    <th className="py-2.5 px-3.5">
                      <span className="inline-flex items-center gap-1">
                        <span>Record</span>
                        <ArrowUp className="w-3 h-3 text-gray-500" />
                      </span>
                    </th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Last Modified</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map((item) => {
                    const isSalesOrder = /sales\s*order/i.test(String(item.type || ""));
                    const showNew = newBadgeAllRecordTypes
                      ? isNewWithinOneDay(item.createdAt, item.lastModified)
                      : isSalesOrder && isNewWithinOneDay(item.createdAt, item.lastModified);
                    return (
                      <tr
                        key={`${item.type}-${item.record}`}
                        onClick={() => handleRecordClick(item)}
                        className="hover:bg-gray-50/70 transition-colors cursor-pointer group"
                      >
                        <td className="py-2.5 px-3.5 font-semibold text-[#8B0000] group-hover:underline">
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            {showNew ? (
                              <span
                                className="q-assoc-new-badge"
                                title="Created within the last day"
                                aria-label="New"
                              >
                                <span className="q-assoc-new-badge__text">NEW</span>
                              </span>
                            ) : null}
                            <span className="truncate">{item.record}</span>
                            {item.link ? (
                              <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 text-gray-400 transition-opacity shrink-0" />
                            ) : null}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 q-assoc-value">{item.type}</td>
                        <td className="py-2.5 px-3">
                          <span className={getQuotationStatusPillClass(item.status)}>
                            {item.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 q-assoc-value">{item.lastModified}</td>
                      </tr>
                    );
                  })}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center q-assoc-value-muted text-gray-400">
                        {searchTerm
                          ? `No records match "${searchTerm}"`
                          : "No associated records linked yet."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
};
