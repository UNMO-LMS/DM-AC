import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Package } from "lucide-react";
import { salesOrderService } from "../../api/salesOrderService";

type ReservationRow = {
  id: number;
  quantity: number;
  qtyShipped: number;
  qtyOpen: number;
  lotId: number;
  jobNumber: string | null;
  productionJobId: number | null;
};

type Props = {
  salesOrderItemId: number;
  lineTitle?: string;
  compact?: boolean;
};

export const SalesOrderLineFgReservationsStrip: React.FC<Props> = ({
  salesOrderItemId,
  lineTitle,
  compact = false,
}) => {
  const [loading, setLoading] = useState(true);
  const [payload, setPayload] = useState<{
    orderedQty: number;
    reserveQty: number;
    qtyStillToReserve: number;
    reservations: ReservationRow[];
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    salesOrderService
      .getFinishedGoodsReservations(salesOrderItemId)
      .then((data) => {
        if (cancelled) return;
        if (!data?.ok) {
          setPayload(null);
          return;
        }
        setPayload({
          orderedQty: Number(data.orderedQty || 0),
          reserveQty: Number(data.reserveQty || 0),
          qtyStillToReserve: Number(data.qtyStillToReserve || 0),
          reservations: data.reservations || [],
        });
      })
      .catch(() => {
        if (!cancelled) setPayload(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [salesOrderItemId]);

  if (loading) {
    return (
      <div className={compact ? "mt-2" : "mt-3"}>
        <Loader2 className="w-4 h-4 animate-spin text-[#9E0B14]" />
      </div>
    );
  }

  if (!payload?.reservations?.length && !(payload?.reserveQty && payload.reserveQty > 0)) {
    return null;
  }

  const { orderedQty, reserveQty, qtyStillToReserve, reservations } = payload;
  const rootClass = compact ? "mt-2 rounded-lg border border-[#e5e7eb] bg-[#fafafa]" : "mt-3 q-quotation-card q-quotation-card--flush";

  return (
    <div className={rootClass}>
      <div className="flex items-start gap-2 px-3 py-2.5 border-b border-[#f1f5f9]">
        <Package className="w-4 h-4 text-[#9E0B14] shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold text-[#111827] m-0">
            Warehouse stock from stock jobs
            {lineTitle ? <span className="font-normal text-[#6b7280]"> · {lineTitle}</span> : null}
          </p>
          <p className="text-[9px] text-[#6b7280] m-0 mt-0.5 leading-relaxed">
            Order {orderedQty} · reserved {reserveQty}
            {qtyStillToReserve > 0 ? (
              <span className="text-amber-800 font-semibold"> · still to reserve {qtyStillToReserve}</span>
            ) : (
              <span className="text-emerald-700 font-semibold"> · fully covered from warehouse</span>
            )}
          </p>
        </div>
      </div>
      {reservations.length > 0 ? (
        <ul className="m-0 p-0 list-none divide-y divide-[#f1f5f9]">
          {reservations.map((r) => (
            <li
              key={r.id}
              className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[10px]"
            >
              <span className="text-[#374151]">
                Lot #{r.lotId} · qty <strong>{r.quantity}</strong>
                {r.qtyShipped > 0 ? <span className="text-gray-500"> · shipped {r.qtyShipped}</span> : null}
                {r.qtyOpen > 0 ? <span className="text-amber-800"> · open {r.qtyOpen}</span> : null}
              </span>
              {r.productionJobId && r.jobNumber ? (
                <Link
                  to={`/jobs/edit/${r.productionJobId}`}
                  className="font-semibold text-[#A00000] hover:underline shrink-0"
                >
                  {r.jobNumber}
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};