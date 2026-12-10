import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Eye, Loader2, Truck } from "lucide-react";
import linkedVendorsIcon from "../../../assets/inventory/linkedVendors.svg";
import { vendorService } from "../../../api/vendorService";
import { inventoryV2GroupService } from "../../../api/inventoryV2GroupService";
import type { CatalogItem } from "../../../types/item.types";
import { listVendorsMatchingCatalogItem } from "../../../lib/vendorTagInventoryMatch";
import { InventoryV2SectionCard } from "./InventoryV2SectionCard";

type DisplayVendor = {
  vendorId: number;
  vendorName: string;
  vendorCode?: string | null;
  speciality?: string | null;
  matchedTag: string;
};

type Props = {
  item: CatalogItem;
  isGroupParent?: boolean;
};

export const InventoryV2DetailsLinkedVendorsSection: React.FC<Props> = ({
  item,
  isGroupParent = false,
}) => {
  const [loading, setLoading] = useState(true);
  const [vendors, setVendors] = useState<DisplayVendor[]>([]);

  const identityKey = useMemo(
    () =>
      [
        item.id,
        item.itemName,
        item.itemId,
        item.material_grade,
        isGroupParent,
      ].join("|"),
    [item.id, item.itemName, item.itemId, item.material_grade, isGroupParent]
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const vendorRes = await vendorService.getAllVendors();
        const allVendors = vendorRes.vendors ?? [];

        const identities: Array<{ nameOrTitle?: string | null; code?: string | null }> = [
          { nameOrTitle: item.itemName, code: item.itemId },
          { nameOrTitle: item.material_grade, code: item.itemId },
          { nameOrTitle: item.itemTitle, code: item.itemId },
        ];

        if (isGroupParent) {
          const sizes = await inventoryV2GroupService.listGroupSizes(item.id).catch(() => []);
          for (const s of sizes) {
            identities.push({ nameOrTitle: s.itemName, code: s.itemId });
          }
        }

        const matched = listVendorsMatchingCatalogItem(allVendors, identities);
        if (!cancelled) setVendors(matched);
      } catch {
        if (!cancelled) setVendors([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [identityKey, isGroupParent, item.id]);

  return (
    <InventoryV2SectionCard
      iconSrc={linkedVendorsIcon}
      title="Linked Vendors"
      subtitle="Vendors whose 3-letter tags match this item name or code"
      headerRight={
        !loading ? (
          <span className="text-xs font-bold text-gray-500 bg-gray-50 border border-gray-100 rounded-full px-2.5 py-1">
            {vendors.length}
          </span>
        ) : undefined
      }
    >
      {loading ? (
        <div className="flex items-center justify-center py-10 text-gray-400">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : vendors.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E8E8E8] bg-[#FAFAFA] px-4 py-8 text-center text-xs text-[#6B7280]">
          No vendors match this item yet. Add 3-letter tags on a vendor (e.g. EN8) when the item name or
          catalog code starts with that tag.
        </div>
      ) : (
        <ul className="divide-y divide-[#F0F0F0] max-h-80 overflow-y-auto">
          {vendors.map((v) => (
            <li key={v.vendorId} className="flex items-center gap-3 py-2.5">
              <div className="w-9 h-9 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4 text-gray-400" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[#1F192F] truncate">{v.vendorName}</div>
                <div className="text-xs text-[#6B7280] truncate flex items-center gap-2">
                  <span>{v.speciality || v.vendorCode || "—"}</span>
                  <span className="text-[10px] font-bold uppercase tracking-wide text-teal-700 bg-teal-50 border border-teal-100 rounded-md px-1.5 py-0.5 shrink-0">
                    {v.matchedTag}
                  </span>
                </div>
              </div>
              <Link
                to={`/vendors/edit/${v.vendorId}`}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E8E8E8] text-[11px] font-semibold text-gray-700 hover:border-[#A00000] hover:text-[#A00000] shrink-0"
              >
                <Eye className="w-3.5 h-3.5" />
                View
              </Link>
            </li>
          ))}
        </ul>
      )}
    </InventoryV2SectionCard>
  );
};
