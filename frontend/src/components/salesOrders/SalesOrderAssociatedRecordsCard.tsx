import React, { useMemo, useState } from "react";
import { ExternalLink, Search, ArrowUp } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "../quotations/QuotationCollapsibleCardHeader";
import { useNavigate } from "react-router-dom";

export type SoAssociatedRecord = {
  record: string;
  type: string;
  status: string;
  lastModified?: string;
  /** ISO timestamp for the 24h NEW badge. */
  createdAt?: string | null;
  link?: string;
  /** When set, record is scoped to this sales order line id. */
  salesOrderItemId?: number | null;
};

type Props = {
  records: SoAssociatedRecord[];
  /** When set, show line-scoped rows (plus unscoped). When null, show all order-level. */
  selectedSalesOrderItemId?: number | null;
  title?: string;
  defaultCollapsed?: boolean;
  loading?: boolean;
};

/**
 * Quotation-style Associated Records card for Sales Order scaffold.
 * Order-level vs line-level filtering uses data already loaded in the form.
 */
export const SalesOrderAssociatedRecordsCard: React.FC<Props> = ({
  records,
  selectedSalesOrderItemId = null,
  title = "Associated Records",
  defaultCollapsed = true,
  loading = false,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [searchTerm, setSearchTerm] = useState("");
  const navigate = useNavigate();

  const filtered = useMemo(() => {
    const scoped =
      selectedSalesOrderItemId != null
        ? records.filter(
            (r) =>
              r.salesOrderItemId == null ||
              Number(r.salesOrderItemId) === Number(selectedSalesOrderItemId)
          )
        : records;
    const q = searchTerm.trim().toLowerCase();
    if (!q) return scoped;
    return scoped.filter(
      (r) =>
        r.record.toLowerCase().includes(q) ||
        r.type.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q)
    );
  }, [records, selectedSalesOrderItemId, searchTerm]);

  return (
    <div className="q-quotation-card so-edit-card">
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        ariaLabel={collapsed ? `Expand ${title}` : `Collapse ${title}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="q-card-title">{title}</h2>
          {filtered.length > 0 ? (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-[#8B0000]">
              {filtered.length}
            </span>
          ) : null}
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
                className="w-full text-xs text-gray-700 placeholder:text-gray-400 outline-none bg-transparent leading-none py-0 m-0"
              />
              <Search className="w-4 h-4 text-gray-400 shrink-0 pointer-events-none" />
            </div>

            <div className="overflow-x-auto rounded-lg border border-gray-100">
              {loading ? (
                <div className="py-8 text-center text-xs text-gray-500">Loading…</div>
              ) : (
                <table className="w-full min-w-[420px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FFF1F2] text-gray-600 font-semibold border-b border-gray-100">
                      <th className="py-2.5 px-3.5">
                        <span className="inline-flex items-center gap-1">
                          Record <ArrowUp className="w-3 h-3 text-gray-500" />
                        </span>
                      </th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Last Modified</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filtered.map((item) => (
                      <tr
                        key={`${item.type}-${item.record}-${item.salesOrderItemId ?? "order"}`}
                        onClick={() => item.link && navigate(item.link)}
                        className={`transition-colors ${
                          item.link ? "hover:bg-gray-50/70 cursor-pointer group" : ""
                        }`}
                      >
                        <td className="py-2.5 px-3.5 font-bold text-[#8B0000] group-hover:underline">
                          <span className="inline-flex items-center gap-1.5">
                            <span>{item.record}</span>
                            {item.link ? (
                              <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 text-gray-400" />
                            ) : null}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-gray-600">{item.type}</td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-gray-100 text-gray-700">
                            {item.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-gray-500">{item.lastModified || "—"}</td>
                      </tr>
                    ))}
                    {filtered.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-xs text-gray-400">
                          {searchTerm
                            ? `No records match "${searchTerm}"`
                            : selectedSalesOrderItemId != null
                              ? "No associated records for this line yet."
                              : "No associated records linked yet."}
                        </td>
                      </tr>
                    ) : null}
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
