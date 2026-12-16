import React, { useEffect, useMemo, useState } from "react";
import { Package, X } from "lucide-react";
import { Button, InputNumber } from "antd"; /* change52 */
import { itemService } from "../../api/itemService";

type LotPick = { lotId: number; quantity: number };

type Props = {
  itemTitle: string;
  catalogItemId?: number | null;
  orderedQty: number;
  availableQty: number;
  onHandQty: number;
  reservedQty: number;
  remainderMode?: "produce" | "subcontract";
  onFulfillFromStock: (reserveQty: number, lotAllocations?: LotPick[]) => void;
  onProduceNew: () => void;
  onClose: () => void;
  /** Renders inside Lines without jobs — no extra card chrome. */
  embedded?: boolean;
};

export const SalesOrderJobStockReservePanel: React.FC<Props> = ({
  itemTitle,
  catalogItemId,
  orderedQty,
  availableQty,
  onHandQty,
  reservedQty,
  remainderMode = "produce",
  onFulfillFromStock,
  onProduceNew,
  onClose,
  embedded = false,
}) => {
  const maxUsableStock = Math.max(0, Math.min(availableQty, orderedQty));
  // Start at 0 so Reserve stays disabled until the user enters a quantity.
  const [reserveQty, setReserveQty] = useState(0);
  const [lots, setLots] = useState<
    Array<{ id: number; jobNumber: string; qtyAvailable: number }>
  >([]);
  const [lotQty, setLotQty] = useState<Record<number, number>>({});

  useEffect(() => {
    setReserveQty(0);
    setLotQty({});
  }, [maxUsableStock, catalogItemId, orderedQty]);

  useEffect(() => {
    if (!catalogItemId) {
      setLots([]);
      return;
    }
    itemService
      .getFinishedGoodsLots(catalogItemId, "available")
      .then((data) => setLots(data.lots || []))
      .catch(() => setLots([]));
  }, [catalogItemId]);

  const remainder = Math.max(0, orderedQty - reserveQty);
  const makeLabel = remainderMode === "subcontract" ? "Subcontract" : "Make";
  const lotSum = useMemo(
    () => Object.values(lotQty).reduce((s, q) => s + (Number(q) || 0), 0),
    [lotQty]
  );
  // Lots are optional: enable only when warehouse qty > 0. If the user typed lot
  // amounts, they must add up to the warehouse qty before Reserve is allowed.
  const lotsHaveAnyQty = lotSum > 0;
  const lotsMatchReserve = !lotsHaveAnyQty || lotSum === reserveQty;
  const canReserveFromStock = reserveQty > 0 && lotsMatchReserve;

  const setReserveQtyClamped = (n: number) => {
    const next = Math.min(maxUsableStock, Math.max(0, Number(n) || 0));
    setReserveQty(next);
    // Shrink lot picks so they never exceed the new warehouse amount.
    setLotQty((prev) => {
      let remaining = next;
      const out: Record<number, number> = {};
      for (const lot of lots) {
        const wanted = Math.max(0, Number(prev[lot.id] || 0));
        const allowed = Math.min(wanted, lot.qtyAvailable, remaining);
        out[lot.id] = allowed;
        remaining -= allowed;
      }
      return out;
    });
  };

  const setLotQtyClamped = (lotId: number, raw: number, lotAvailable: number) => {
    setLotQty((prev) => {
      const others = Object.entries(prev).reduce((s, [id, q]) => {
        if (Number(id) === lotId) return s;
        return s + (Number(q) || 0);
      }, 0);
      const room = Math.max(0, reserveQty - others);
      const next = Math.min(lotAvailable, room, Math.max(0, Number(raw) || 0));
      return { ...prev, [lotId]: next };
    });
  };

  const confirmFromStock = () => {
    if (reserveQty <= 0) return;
    const lotAllocations = Object.entries(lotQty)
      .map(([lotId, quantity]) => ({
        lotId: Number(lotId),
        quantity: Number(quantity) || 0,
      }))
      .filter((row) => row.quantity > 0);
    const sum = lotAllocations.reduce((s, r) => s + r.quantity, 0);
    if (sum > reserveQty) {
      window.alert(
        `Stock job quantities (${sum}) cannot exceed the warehouse amount (${reserveQty}).`
      );
      return;
    }
    if (sum > 0 && sum !== reserveQty) {
      window.alert(
        `Stock job lot quantities (${sum}) must match the warehouse amount (${reserveQty}).`
      );
      return;
    }
    onFulfillFromStock(reserveQty, sum > 0 ? lotAllocations : undefined);
  };

  const primaryLabel =
    reserveQty <= 0
      ? "Reserve from stock"
      : remainder <= 0
        ? `Reserve from stock (${reserveQty})`
        : `Reserve ${reserveQty} from stock, ${makeLabel.toLowerCase()} ${remainder}`;

  const actions = embedded ? (
    <div className="so-add-line-jobs__fulfill-actions">
      <Button onClick={onProduceNew}>
        {makeLabel} all {orderedQty} (skip warehouse)
      </Button>
      <Button
        type="primary"
        disabled={!canReserveFromStock}
        onClick={confirmFromStock}
        title={
          canReserveFromStock
            ? undefined
            : reserveQty <= 0
              ? "Enter how many units to take from warehouse before reserving"
              : `Stock job quantities (${lotSum}) must equal warehouse amount (${reserveQty})`
        }
      >
        {primaryLabel}
      </Button>
    </div>
  ) : (
    <div className="so-inline-production-panel__footer">
      <button
        type="button"
        onClick={onProduceNew}
        className={
          embedded
            ? "so-add-line-jobs__fulfill-btn so-add-line-jobs__fulfill-btn--ghost"
            : "px-4 py-2 rounded-lg border border-[#E5E7EB] bg-white text-[10px] font-semibold text-[#4B5563] hover:bg-[#F9FAFB]"
        }
      >
        {makeLabel} all {orderedQty} (skip warehouse)
      </button>
      <button
        type="button"
        disabled={!canReserveFromStock}
        onClick={confirmFromStock}
        className={
          embedded
            ? "so-add-line-jobs__fulfill-btn so-add-line-jobs__action-btn"
            : "so-add-line-jobs__action-btn"
        }
        title={
          canReserveFromStock
            ? undefined
            : reserveQty <= 0
              ? "Enter how many units to take from warehouse before reserving"
              : `Stock job quantities (${lotSum}) must equal warehouse amount (${reserveQty})`
        }
      >
        {primaryLabel}
      </button>
    </div>
  );

  if (embedded) {
    return (
      <div className="so-add-line-jobs__fulfill" role="group" aria-label={`Warehouse stock for ${itemTitle}`}>
        <div className="so-add-line-jobs__fulfill-head">
          <div className="flex items-center gap-2 min-w-0">
            {motionIcon()}
            <div className="min-w-0">
              <p className="so-add-line-jobs__fulfill-title m-0">Warehouse stock on hand</p>
              <p className="so-add-line-jobs__fulfill-meta m-0">
                Order {orderedQty} · {availableQty} free to use
                {onHandQty !== availableQty ? ` · ${onHandQty} physical` : ""}
                {reservedQty > 0 ? ` · ${reservedQty} already tied to orders` : ""}
              </p>
            </div>
          </div>
          <Button
            type="text"
            size="small"
            onClick={onClose}
            aria-label="Cancel"
            icon={<X className="w-3.5 h-3.5" />}
          />
        </div>

        <MotionQtyRow
          label="How many from warehouse?"
          hint={
            remainder > 0
              ? `${remainder} will be scheduled to ${makeLabel.toLowerCase()}`
              : `All ${orderedQty} can come from the warehouse`
          }
          reserveQty={reserveQty}
          maxUsableStock={maxUsableStock}
          onChange={setReserveQtyClamped}
        />

        {lots.length > 0 ? (
          <MotionLotsBlock
            lots={lots}
            lotQty={lotQty}
            reserveQty={reserveQty}
            lotSum={lotSum}
            onLotQtyChange={setLotQtyClamped}
          />
        ) : null}

        {actions}
      </div>
    );
  }

  return (
    <div className="so-inline-production-panel q-quotation-card q-quotation-card--flush mb-4 mt-3">
      <div className="so-inline-production-panel__header border-b border-gray-100 flex items-start gap-3">
        {motionIcon()}
        <div className="min-w-0 flex-1">
          <h3 className="q-card-title-lg m-0">Warehouse stock on hand</h3>
          <p className="text-[11px] text-gray-600 m-0 mt-0.5">
            {itemTitle} · order {orderedQty} · {availableQty} free in warehouse
          </p>
        </div>
        <button type="button" onClick={onClose} className="so-inline-form__close" aria-label="Close">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="so-inline-production-panel__body space-y-3">
        <MotionQtyRow
          label="How many from warehouse?"
          hint={
            remainder > 0
              ? `${remainder} will be scheduled to ${makeLabel.toLowerCase()}`
              : `All ${orderedQty} can come from the warehouse`
          }
          reserveQty={reserveQty}
          maxUsableStock={maxUsableStock}
          onChange={setReserveQtyClamped}
        />
        {lots.length > 0 ? (
          <MotionLotsBlock
            lots={lots}
            lotQty={lotQty}
            reserveQty={reserveQty}
            lotSum={lotSum}
            onLotQtyChange={setLotQtyClamped}
          />
        ) : null}
      </div>
      {actions}
    </div>
  );
};

function motionIcon() {
  return (
    <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center shrink-0">
      <Package className="w-4 h-4 text-[#9E0B14]" strokeWidth={1.75} />
    </div>
  );
}

function MotionQtyRow({
  label,
  hint,
  reserveQty,
  maxUsableStock,
  onChange,
}: {
  label: string;
  hint: string;
  reserveQty: number;
  maxUsableStock: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="so-add-line-jobs__fulfill-qty">
      <div className="min-w-0">
        <p className="so-add-line-jobs__fulfill-qty-label m-0">{label}</p>
        <p className="so-add-line-jobs__fulfill-qty-hint m-0">{hint}</p>
      </div>
      <InputNumber
        min={0}
        max={maxUsableStock}
        value={reserveQty}
        onChange={(v) => onChange(Number(v) || 0)}
        className="so-add-line-jobs__fulfill-qty-input"
      />
    </div>
  );
}

function MotionLotsBlock({
  lots,
  lotQty,
  reserveQty,
  lotSum,
  onLotQtyChange,
}: {
  lots: Array<{ id: number; jobNumber: string; qtyAvailable: number }>;
  lotQty: Record<number, number>;
  reserveQty: number;
  lotSum: number;
  onLotQtyChange: (lotId: number, raw: number, lotAvailable: number) => void;
}) {
  return (
    <div className="so-add-line-jobs__fulfill-lots">
      <p className="so-add-line-jobs__fulfill-lots-title m-0">
        From stock jobs (optional)
        {reserveQty > 0 ? (
          <span className="font-normal text-[#6B7280]">
            {" "}
            · {lotSum}/{reserveQty} assigned
          </span>
        ) : null}
      </p>
      {lots.map((lot) => {
        const current = Number(lotQty[lot.id] || 0);
        const others = lotSum - current;
        const room = Math.max(0, reserveQty - others);
        const maxForLot = Math.min(lot.qtyAvailable, room);
        return (
          <div key={lot.id} className="so-add-line-jobs__fulfill-lot-row">
            <span className="text-[10px] font-semibold text-[#111827]">
              {lot.jobNumber}{" "}
              <span className="font-normal text-[#6B7280]">({lot.qtyAvailable} avail.)</span>
            </span>
            <InputNumber
              min={0}
              max={maxForLot}
              value={current}
              disabled={reserveQty <= 0}
              onChange={(v) => onLotQtyChange(lot.id, Number(v) || 0, lot.qtyAvailable)}
              className="so-add-line-jobs__fulfill-lot-input"
            />
          </div>
        );
      })}
    </div>
  );
}
