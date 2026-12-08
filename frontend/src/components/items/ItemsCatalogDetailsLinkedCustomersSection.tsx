import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Building2, Eye, Loader2 } from "lucide-react";
import linkedCustomersIcon from "../../assets/inventory/linkedCustomers.svg";
import { api } from "../../lib/api";
import { normalizeEntityImageUrl } from "../shared/EntityAvatar";
import { InventoryV2SectionCard } from "../../pages/inventory-v2/components/InventoryV2SectionCard";
import type { LinkedItemCustomer } from "./ItemLinkedCustomersDirectory";

type Props = {
  itemId: number | string;
};

export const ItemsCatalogDetailsLinkedCustomersSection: React.FC<Props> = ({ itemId }) => {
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
    <InventoryV2SectionCard
      iconSrc={linkedCustomersIcon}
      title="Linked Customers"
      subtitle="Customers whose keyword matches this item name or code"
      headerRight={
        !loading ? (
          <span className="text-xs font-bold text-gray-500 bg-gray-50 border border-gray-100 rounded-full px-2.5 py-1">
            {customers.length}
          </span>
        ) : undefined
      }
    >
      {loading ? (
        <div className="flex items-center justify-center py-10 text-gray-400">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : customers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E8E8E8] bg-[#FAFAFA] px-4 py-8 text-center text-xs text-[#6B7280]">
          No linked customers. Matching happens when the item name or code contains a customer keyword.
        </div>
      ) : (
        <ul className="divide-y divide-[#F0F0F0] max-h-80 overflow-y-auto custom-scrollbar">
          {customers.map((c) => {
            const img = normalizeEntityImageUrl(c.profilePicture);
            return (
              <li key={c.id} className="flex items-center gap-3 py-3 px-1">
                <div className="w-9 h-9 rounded-full bg-gray-100 border border-[#E8E8E8] overflow-hidden flex items-center justify-center shrink-0">
                  {img ? (
                    <img src={img} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <Building2 className="w-4 h-4 text-gray-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[#1F192F] truncate">
                    {c.customerName || "—"}
                  </div>
                  <div className="text-xs text-[#6B7280] truncate">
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
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E8E8E8] text-[11px] font-semibold text-gray-700 hover:border-[#A00000] hover:text-[#A00000] shrink-0"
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
    </InventoryV2SectionCard>
  );
};
