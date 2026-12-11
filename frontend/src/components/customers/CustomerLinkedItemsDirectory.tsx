import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Box, Eye, Loader2, Package } from "lucide-react";
import { api } from "../../lib/api";
import { itemDisplayCode, meaningfulItemCode } from "../../lib/itemFilters";
import { normalizeEntityImageUrl } from "../shared/EntityAvatar";

export type LinkedCustomerItem = {
  id: number;
  itemId?: string | null;
  itemName?: string | null;
  itemSubtitle?: string | null;
  itemImage?: string | null;
  status?: string | null;
  item_type?: string | null;
  matchedKeyword?: string | null;
  source?: string | null;
};

interface Props {
  customerId: number | string;
  keyword?: string | null;
  compact?: boolean;
  className?: string;
  /** Read-only directory (default). Links open item view only. */
  readOnly?: boolean;
}

function itemPrimaryLabel(item: LinkedCustomerItem): string {
  return itemDisplayCode(item);
}

function itemSecondaryLabel(item: LinkedCustomerItem): string {
  const primary = itemPrimaryLabel(item);
  const name = (item.itemName || "").trim();
  const code = meaningfulItemCode(item.itemId);
  // If primary is the name, show real catalog code (if any) underneath — never IT#…
  if (name && primary === name && code && code !== name) return code;
  if (name && primary !== name) return name;
  return item.itemSubtitle || item.item_type || "—";
}

export const CustomerLinkedItemsDirectory: React.FC<Props> = ({
  customerId,
  keyword,
  compact = false,
  className = "",
  readOnly = true,
}) => {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<LinkedCustomerItem[]>([]);
  const [resolvedKeyword, setResolvedKeyword] = useState<string | null>(keyword || null);

  useEffect(() => {
    if (keyword !== undefined) {
      setResolvedKeyword(keyword || null);
    }
  }, [keyword]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .get(`/api/customers/${customerId}/items`)
      .then((res) => {
        if (cancelled) return;
        setItems(res.data?.items || []);
        if (res.data?.keyword != null) setResolvedKeyword(res.data.keyword);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [customerId]);

  return (
    <div
      className={`rounded-xl border border-gray-200 bg-white ${compact ? "p-4" : "p-5"} ${className}`}
      aria-readonly={readOnly || undefined}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
            <Package className="w-4 h-4 text-[#A00000]" />
            Linked Items
          </h3>
          <p className="text-xs text-gray-500 mt-1">
            View-only directory of items matched by Customer Keyword
            {resolvedKeyword ? (
              <>
                {" "}
                (<span className="font-semibold text-gray-700">{resolvedKeyword}</span>)
              </>
            ) : null}
            .
          </p>
        </div>
        {!loading && (
          <span className="text-xs font-bold text-gray-500 bg-gray-50 border border-gray-100 rounded-full px-2.5 py-1">
            {items.length}
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8 text-gray-400">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50 px-4 py-6 text-center text-xs text-gray-500">
          No linked items yet. Set a Customer Keyword (e.g. WEA) and create items whose name includes that code.
        </div>
      ) : (
        <ul className={`divide-y divide-gray-100 ${compact ? "max-h-56 overflow-y-auto" : "max-h-80 overflow-y-auto"}`}>
          {items.map((item) => {
            const img = normalizeEntityImageUrl(item.itemImage);
            const primary = itemPrimaryLabel(item);
            const secondary = itemSecondaryLabel(item);
            return (
              <li key={item.id} className="flex items-center gap-3 py-2.5 px-1">
                <div className="w-9 h-9 rounded-lg bg-gray-100 border border-gray-200 overflow-hidden flex items-center justify-center shrink-0">
                  {img ? (
                    <img src={img} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <Box className="w-4 h-4 text-gray-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-gray-900 truncate tracking-tight">
                    {primary}
                  </div>
                  <div className="text-xs text-gray-500 truncate">{secondary}</div>
                </div>
                {item.matchedKeyword ? (
                  <span className="text-[10px] font-bold uppercase tracking-wide text-teal-700 bg-teal-50 border border-teal-100 rounded-md px-1.5 py-0.5 shrink-0">
                    {item.matchedKeyword}
                  </span>
                ) : null}
                <Link
                  to={`/items/view/${item.id}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 text-[11px] font-semibold text-gray-700 hover:border-[#A00000] hover:text-[#A00000] shrink-0"
                  title="View item"
                >
                  <Eye className="w-3.5 h-3.5" />
                  View
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
