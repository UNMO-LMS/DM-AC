import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Building2, Eye, Loader2, Users } from "lucide-react";
import { api } from "../../lib/api";
import { normalizeEntityImageUrl } from "../shared/EntityAvatar";

export type LinkedItemCustomer = {
  id: number;
  customerName?: string | null;
  industry?: string | null;
  company?: string | null;
  profilePicture?: string | null;
  status?: string | null;
  matchedKeyword?: string | null;
};

interface Props {
  itemId: number | string;
  compact?: boolean;
  className?: string;
}

export const ItemLinkedCustomersDirectory: React.FC<Props> = ({
  itemId,
  compact = false,
  className = "",
}) => {
  const [loading, setLoading] = useState(true);
  const [customers, setCustomers] = useState<LinkedItemCustomer[]>([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .get(`/api/items/${itemId}/customers`)
      .then((res) => {
        if (!cancelled) setCustomers(res.data?.customers || []);
      })
      .catch(() => {
        if (!cancelled) setCustomers([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [itemId]);

  return (
    <div className={`rounded-xl border border-gray-200 bg-white ${compact ? "p-4" : "p-5"} ${className}`}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-[#A00000]" />
            Linked Customers
          </h3>
          <p className="text-xs text-gray-500 mt-1">
            View-only list of customers whose keyword matches this item.
          </p>
        </div>
        {!loading && (
          <span className="text-xs font-bold text-gray-500 bg-gray-50 border border-gray-100 rounded-full px-2.5 py-1">
            {customers.length}
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8 text-gray-400">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : customers.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50 px-4 py-6 text-center text-xs text-gray-500">
          No linked customers. Matching happens when the item name or code contains a customer keyword.
        </div>
      ) : (
        <ul className={`divide-y divide-gray-100 ${compact ? "max-h-56 overflow-y-auto" : "max-h-80 overflow-y-auto"}`}>
          {customers.map((c) => {
            const img = normalizeEntityImageUrl(c.profilePicture);
            return (
              <li key={c.id} className="flex items-center gap-3 py-2.5 px-1">
                <div className="w-9 h-9 rounded-full bg-gray-100 border border-gray-200 overflow-hidden flex items-center justify-center shrink-0">
                  {img ? (
                    <img src={img} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <Building2 className="w-4 h-4 text-gray-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-gray-900 truncate">
                    {c.customerName || "—"}
                  </div>
                  <div className="text-xs text-gray-500 truncate">
                    {c.industry || c.company || "—"}
                  </div>
                </div>
                {c.matchedKeyword ? (
                  <span className="text-[10px] font-bold uppercase tracking-wide text-teal-700 bg-teal-50 border border-teal-100 rounded-md px-1.5 py-0.5 shrink-0">
                    {c.matchedKeyword}
                  </span>
                ) : null}
                <Link
                  to={`/customers/edit/${c.id}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 text-[11px] font-semibold text-gray-700 hover:border-[#A00000] hover:text-[#A00000] shrink-0"
                  title="View customer"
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
