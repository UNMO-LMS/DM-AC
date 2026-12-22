import React, { useEffect, useMemo, useState } from "react";
import { SkeletonRows } from "./ItemTabSkeleton";
import { ChevronDown, ChevronRight, Factory, Lock, PackageCheck, Truck, Warehouse } from "lucide-react";
import { GradientCard } from "../../ui/gradient-card";
import { Link } from "react-router-dom";
import { itemService } from "../../../api/itemService";
import { formatItemDate } from "../../../lib/itemDetailUtils";
import type { CatalogItem } from "../../../types/item.types";

type LotReservation = {
  id: number;
  quantity: number;
  qtyShipped: number;
  qtyOpen: number;
  shippedAt: string | null;
  salesOrderItemId: number;
  salesOrderId: number | null;
  salesOrderNumber: string | null;
  lineTitle: string | null;
  orderedQty: number | null;
  qtyStillToReserve: number | null;
};

type LotRow = {
  id: number;
  productionJobId: number;
  jobNumber: string;
  qtyProduced: number;
  qtyAvailable: number;
  qtyReserved: number;
  qtyShipped: number;
  postedAt: string | null;
  reservations?: LotReservation[];
};

type LotSummary = {
  totalProduced: number;
  totalAvailable: number;
  totalReserved: number;
  totalShipped: number;
  onHand: number;
};

type Filter = "all" | "available" | "shipped" | "on_hand";

interface Props {
  item: CatalogItem;
}

export const ItemDetailProductionLotsTab: React.FC<Props> = ({ item }) => {
  const [filter, setFilter] = useState<Filter>("all");
  const [lots, setLots] = useState<LotRow[]>([]);
  const [summary, setSummary] = useState<LotSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [openLotIds, setOpenLotIds] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    itemService
      .getFinishedGoodsLots(item.id, filter)
      .then((data) => {
        if (cancelled) return;
        setLots(data.lots || []);
        setSummary(data.summary ?? null);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [item.id, filter]);

  const filters: { key: Filter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "available", label: "Available" },
    { key: "on_hand", label: "On hand" },
    { key: "shipped", label: "Shipped" },
  ];

  const totals = useMemo(() => {
    if (summary) return summary;
    return lots.reduce(
      (acc, lot) => ({
        totalProduced: acc.totalProduced + lot.qtyProduced,
        totalAvailable: acc.totalAvailable + lot.qtyAvailable,
        totalReserved: acc.totalReserved + lot.qtyReserved,
        totalShipped: acc.totalShipped + lot.qtyShipped,
        onHand: acc.onHand + lot.qtyAvailable + lot.qtyReserved,
      }),
      { totalProduced: 0, totalAvailable: 0, totalReserved: 0, totalShipped: 0, onHand: 0 }
    );
  }, [lots, summary]);

  const toggleLot = (lotId: number) => {
    setOpenLotIds((prev) => {
      const next = new Set(prev);
      if (next.has(lotId)) next.delete(lotId);
      else next.add(lotId);
      return next;
    });
  };

  return (
    <section
      className="overflow-hidden rounded-[10px] border border-[#CBD5E1] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05),0_4px_16px_rgba(15,23,42,0.04)]"
      style={{ fontFamily: "Inter, sans-serif" }}
    >
      <header className="flex min-h-[57px] flex-wrap items-center justify-between gap-3 border-b border-[rgba(160,0,0,0.12)] bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)] px-3.5 py-2.5">
        <h2 className="m-0 text-[16px] font-semibold leading-6 text-[#0F172A]">Production Lots</h2>
        <div className="flex flex-wrap gap-1 rounded-[8px] border border-[#CBD5E1] bg-white p-1" role="group" aria-label="Filter lots">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              aria-pressed={filter === f.key}
              className={`h-7 rounded-[6px] px-3 text-[13px] font-semibold transition-colors ${
                filter === f.key ? "bg-[#A00000] text-white" : "text-[#475569] hover:bg-[#FDF2F2] hover:text-[#A00000]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </header>

      <div className="grid grid-cols-1 gap-3.5 p-3.5 sm:grid-cols-2 sm:p-4 lg:grid-cols-3 xl:grid-cols-5">
        <GradientCard
          gradient="red"
          badgeColor="#A00000"
          icon={Warehouse}
          badgeText="On hand"
          title={totals.onHand}
          description="Available + reserved"
          ctaText="View on hand"
          onCtaClick={() => setFilter("on_hand")}
          className={filter === "on_hand" ? "ring-2 ring-[#A00000]" : undefined}
        />
        <GradientCard
          gradient="purple"
          badgeColor="#8B5CF6"
          icon={Factory}
          badgeText="Produced"
          title={totals.totalProduced}
          description="From jobs"
          ctaText="View all lots"
          onCtaClick={() => setFilter("all")}
        />
        <GradientCard
          gradient="green"
          badgeColor="#10B981"
          icon={PackageCheck}
          badgeText="Available"
          title={totals.totalAvailable}
          description="Free to reserve or ship"
          ctaText="View available"
          onCtaClick={() => setFilter("available")}
          className={filter === "available" ? "ring-2 ring-[#A00000]" : undefined}
        />
        <GradientCard
          gradient="orange"
          badgeColor="#F59E0B"
          icon={Lock}
          badgeText="Reserved"
          title={totals.totalReserved}
          description="For sales orders"
          ctaText="View on hand"
          onCtaClick={() => setFilter("on_hand")}
        />
        <GradientCard
          gradient="gray"
          badgeColor="#4B5563"
          icon={Truck}
          badgeText="Shipped"
          title={totals.totalShipped}
          description="Already sent out"
          ctaText="View shipped"
          onCtaClick={() => setFilter("shipped")}
          className={filter === "shipped" ? "ring-2 ring-[#A00000]" : undefined}
        />
      </div>

      <div className="border-t border-[#E2E8F0]">
        {loading ? (
          <SkeletonRows cols={7} />
        ) : failed ? (
          <p className="m-0 p-10 text-center text-[14px] text-[#A00000]">Could not load production lots. Refresh the page to try again.</p>
        ) : lots.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-10 text-center">
            <Factory className="h-8 w-8 text-[#94A3B8]" />
            <p className="m-0 text-[14px] text-[#64748B]">
              {filter === "all" ? "No production lots for this item yet." : "No lots match this filter."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-[14px] leading-[22px] text-[#0F172A]">
              <thead className="border-b border-[#CBD5E1] bg-[#F8FAFC] text-[11px] font-medium text-[#64748B]">
                <tr>
                  <th className="w-10 px-2 py-2.5" />
                  <th className="px-3.5 py-2.5 text-left font-medium">Stock job</th>
                  {["Produced", "Available", "Reserved", "Shipped"].map((h) => (
                    <th key={h} className="px-3.5 py-2.5 text-right font-medium">{h}</th>
                  ))}
                  <th className="px-3.5 py-2.5 text-right font-medium">Posted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {lots.map((lot) => {
                  const reservations = lot.reservations || [];
                  const hasRes = reservations.length > 0;
                  const expanded = openLotIds.has(lot.id);
                  return (
                    <React.Fragment key={lot.id}>
                      <tr className="tabular-nums hover:bg-[#FFFAFA]">
                        <td className="px-2 py-3 text-center">
                          {hasRes ? (
                            <button
                              type="button"
                              onClick={() => toggleLot(lot.id)}
                              className="rounded-[6px] p-1 text-[#64748B] hover:bg-[#FDF2F2] hover:text-[#A00000]"
                              aria-expanded={expanded}
                              aria-label="Toggle sales order reservations"
                            >
                              {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                            </button>
                          ) : null}
                        </td>
                        <td className="px-3.5 py-3">
                          <Link to={`/jobs/edit/${lot.productionJobId}`} className="font-medium text-[#A00000] hover:underline">
                            {lot.jobNumber}
                          </Link>
                        </td>
                        <td className="px-3.5 py-3 text-right">{lot.qtyProduced}</td>
                        <td className="px-3.5 py-3 text-right font-semibold text-emerald-700">{lot.qtyAvailable}</td>
                        <td className="px-3.5 py-3 text-right">{lot.qtyReserved}</td>
                        <td className="px-3.5 py-3 text-right">{lot.qtyShipped}</td>
                        <td className="px-3.5 py-3 text-right text-[#475569]">{formatItemDate(lot.postedAt)}</td>
                      </tr>
                      {hasRes && expanded
                        ? reservations.map((res) => (
                            <tr key={`res-${res.id}`} className="bg-[#F8FAFC]">
                              <td />
                              <td className="px-3.5 py-2 text-[13px] text-[#475569]" colSpan={6}>
                                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-l-2 border-[#A00000]/30 pl-3">
                                  {res.salesOrderId ? (
                                    <Link to={`/sales-orders/edit/${res.salesOrderId}`} className="font-medium text-[#A00000] hover:underline">
                                      {res.salesOrderNumber || `SO #${res.salesOrderId}`}
                                    </Link>
                                  ) : (
                                    <span className="font-medium text-[#0F172A]">Sales order</span>
                                  )}
                                  <span>Qty <strong>{res.quantity}</strong></span>
                                  {res.qtyShipped > 0 ? <span>Shipped <strong>{res.qtyShipped}</strong></span> : null}
                                  {res.qtyOpen > 0 ? <span className="text-amber-700">Open <strong>{res.qtyOpen}</strong></span> : null}
                                  {res.qtyStillToReserve != null && res.orderedQty != null ? (
                                    <span>Still to reserve <strong>{res.qtyStillToReserve}</strong> of {res.orderedQty}</span>
                                  ) : null}
                                  {res.lineTitle ? (
                                    <span className="max-w-[240px] truncate text-[#64748B]" title={res.lineTitle}>{res.lineTitle}</span>
                                  ) : null}
                                </div>
                              </td>
                            </tr>
                          ))
                        : null}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
