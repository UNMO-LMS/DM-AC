import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Factory, Loader2 } from "lucide-react";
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
  const [openLotIds, setOpenLotIds] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    itemService
      .getFinishedGoodsLots(item.id, filter)
      .then((data) => {
        if (cancelled) return;
        setLots(data.lots || []);
        setSummary(data.summary ?? null);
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
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Factory className="w-5 h-5 text-teal-700" />
          <h2 className="text-lg font-bold text-gray-900 m-0">Production receipts (by job)</h2>
        </div>
        <p className="text-sm text-gray-600 m-0">
          On hand (available + reserved on lots):{" "}
          <span className="font-bold text-gray-900">{totals.onHand}</span>
        </p>
      </div>

      <div className="px-5 py-3 border-b border-gray-100 grid grid-cols-2 sm:grid-cols-4 gap-2">
        <SummaryChip label="Produced (jobs)" value={totals.totalProduced} />
        <SummaryChip label="Available" value={totals.totalAvailable} accent="emerald" />
        <SummaryChip label="Reserved for SOs" value={totals.totalReserved} accent="amber" />
        <SummaryChip label="Shipped" value={totals.totalShipped} accent="slate" />
      </div>

      <div className="px-5 py-3 border-b border-gray-100 flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border ${
              filter === f.key
                ? "bg-[#A00000] text-white border-[#A00000]"
                : "bg-white text-gray-700 border-gray-200"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="p-12 flex justify-center">
          <Loader2 className="w-8 h-8 text-[#A00000] animate-spin" />
        </div>
      ) : lots.length === 0 ? (
        <p className="p-8 text-center text-sm text-gray-500">No production lots for this item yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-3 font-bold w-8" />
                <th className="px-4 py-3 font-bold">Stock job</th>
                <th className="px-4 py-3 font-bold">Produced</th>
                <th className="px-4 py-3 font-bold">Available</th>
                <th className="px-4 py-3 font-bold">Reserved</th>
                <th className="px-4 py-3 font-bold">Shipped</th>
                <th className="px-4 py-3 font-bold">Posted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {lots.map((lot) => {
                const reservations = lot.reservations || [];
                const hasRes = reservations.length > 0;
                const expanded = openLotIds.has(lot.id);
                return (
                  <React.Fragment key={lot.id}>
                    <tr className="hover:bg-gray-50/80">
                      <td className="px-2 py-3 align-top">
                        {hasRes ? (
                          <button
                            type="button"
                            onClick={() => toggleLot(lot.id)}
                            className="p-1 rounded hover:bg-gray-100 text-gray-500"
                            aria-expanded={expanded}
                            aria-label="Toggle sales order reservations"
                          >
                            {expanded ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </button>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          to={`/jobs/edit/${lot.productionJobId}`}
                          className="font-semibold text-[#A00000] hover:underline"
                        >
                          {lot.jobNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3">{lot.qtyProduced}</td>
                      <td className="px-4 py-3 font-semibold text-emerald-700">{lot.qtyAvailable}</td>
                      <td className="px-4 py-3">{lot.qtyReserved}</td>
                      <td className="px-4 py-3">{lot.qtyShipped}</td>
                      <td className="px-4 py-3 text-gray-600">{formatItemDate(lot.postedAt)}</td>
                    </tr>
                    {hasRes && expanded
                      ? reservations.map((res) => (
                          <tr key={`res-${res.id}`} className="bg-[#fafafa]">
                            <td />
                            <td className="px-4 py-2 text-xs text-gray-700" colSpan={6}>
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pl-2 border-l-2 border-[#A00000]/30">
                                {res.salesOrderId ? (
                                  <Link
                                    to={`/sales-orders/edit/${res.salesOrderId}`}
                                    className="font-semibold text-[#A00000] hover:underline"
                                  >
                                    {res.salesOrderNumber || `SO #${res.salesOrderId}`}
                                  </Link>
                                ) : (
                                  <span className="font-semibold text-gray-800">Sales order</span>
                                )}
                                <span>
                                  Qty <strong>{res.quantity}</strong>
                                  {res.qtyShipped > 0 ? (
                                    <span className="text-gray-500">
                                      {" "}
                                      · shipped <strong>{res.qtyShipped}</strong>
                                    </span>
                                  ) : null}
                                  {res.qtyOpen > 0 ? (
                                    <span className="text-amber-800">
                                      {" "}
                                      · open <strong>{res.qtyOpen}</strong>
                                    </span>
                                  ) : null}
                                </span>
                                {res.qtyStillToReserve != null && res.orderedQty != null ? (
                                  <span className="text-gray-600">
                                    Line still to reserve from warehouse:{" "}
                                    <strong>{res.qtyStillToReserve}</strong> of {res.orderedQty}
                                  </span>
                                ) : null}
                                {res.lineTitle ? (
                                  <span className="text-gray-500 truncate max-w-[200px]" title={res.lineTitle}>
                                    {res.lineTitle}
                                  </span>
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
  );
};

function SummaryChip({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent?: "emerald" | "amber" | "slate";
}) {
  const valueClass =
    accent === "emerald"
      ? "text-emerald-700"
      : accent === "amber"
        ? "text-amber-800"
        : accent === "slate"
          ? "text-slate-700"
          : "text-gray-900";
  return (
    <div className="rounded-lg border border-gray-100 bg-gray-50/80 px-3 py-2">
      <p className="text-[10px] uppercase font-bold text-gray-500 m-0 tracking-wide">{label}</p>
      <p className={`text-lg font-bold m-0 mt-0.5 ${valueClass}`}>{value}</p>
    </div>
  );
}