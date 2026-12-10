import React, { useEffect, useState } from "react";
import { ArrowRight, Loader2, X } from "lucide-react";
import { machinistPortalService } from "../../api/machinistPortalService";

type Props = {
  assignmentId: number;
  defaultQuantity: number;
  onClose: () => void;
  onSuccess: (result: {
    moved_qty: number;
    remaining_on_operation?: number;
    next_operation_name?: string | null;
    merged?: boolean;
    part_label?: string;
  }) => void;
};

export const SwitchToNextOperationModal: React.FC<Props> = ({
  assignmentId,
  defaultQuantity,
  onClose,
  onSuccess,
}) => {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(String(Math.max(1, defaultQuantity)));
  const [totalQty, setTotalQty] = useState(0);
  const [nextOpName, setNextOpName] = useState<string | null>(null);
  const [switchable, setSwitchable] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const ctx = await machinistPortalService.getSwitchToNextOperationContext(assignmentId);
        if (cancelled) return;
        if (!ctx?.ok) {
          setError(ctx?.message || "Could not load switch details");
          return;
        }
        setTotalQty(ctx.assigned_quantity ?? 0);
        setSwitchable(ctx.switchable_qty ?? 0);
        setNextOpName(ctx.next_operation_name ?? null);
        const cap = Math.max(0, ctx.switchable_qty ?? 0);
        const q =
          cap > 0
            ? Math.max(1, Math.min(defaultQuantity, cap))
            : cap;
        setQuantity(String(cap > 0 ? q : 1));
        if ((ctx as any).next_error) {
          setError((ctx as any).next_error);
        } else if (cap <= 0) {
          const produced = Math.floor(ctx.produced_qty ?? 0);
          const assigned = Math.floor(ctx.assigned_quantity ?? 0);
          setError(
            assigned > 0 && produced >= assigned
              ? "All quantity on this operation is already produced. Please click Complete Job instead of switching."
              : "No units are ready to switch yet. Keep running until the progress counter shows at least one unit produced."
          );
        }
      } catch (err: any) {
        if (!cancelled) setError(err?.response?.data?.message || err?.message || "Failed to load");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [assignmentId, defaultQuantity]);

  const qtyNum = Math.trunc(Number(quantity) || 0);
  const maxMovable = Math.max(0, switchable);
  const canConfirm = !loading && !submitting && maxMovable > 0 && qtyNum > 0 && qtyNum <= maxMovable;

  const handleConfirm = async () => {
    if (qtyNum <= 0) {
      setError("Enter how many units to move.");
      return;
    }
    if (qtyNum > maxMovable) {
      setError(`Only ${maxMovable} unit(s) can be moved right now.`);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await machinistPortalService.switchToNextOperation(assignmentId, qtyNum);
      if (!res?.ok) {
        setError(res?.message || "Switch failed");
        return;
      }
      onSuccess({
        moved_qty: res.moved_qty ?? qtyNum,
        remaining_on_operation: res.remaining_on_operation,
        next_operation_name: res.next_operation_name,
        merged: res.merged,
        part_label: res.part_label,
      });
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Switch failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md border border-gray-200 overflow-hidden">
        <div className="flex items-start justify-between gap-3 p-5 border-b border-gray-100">
          <div>
            <h2 className="text-lg font-bold text-gray-900 m-0">Switch to Next Operation?</h2>
            <p className="text-sm text-gray-500 m-0 mt-1">Continue with the quantity produced so far.</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 text-gray-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-gray-500 py-6 justify-center">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading…
            </div>
          ) : (
            <>
              <label className="block">
                <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
                  Quantity to move
                </span>
                <input
                  type="number"
                  min={1}
                  max={maxMovable || undefined}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm font-semibold"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
                  Total quantity on this operation
                </span>
                <input
                  type="text"
                  readOnly
                  value={String(totalQty)}
                  className="mt-1 w-full rounded-xl border border-gray-100 bg-gray-50 px-3 py-2.5 text-sm text-gray-700"
                />
              </label>
              {maxMovable > 0 ? (
                <p className="text-sm font-semibold text-[#A00000] leading-snug">
                  {nextOpName
                    ? `Move ${qtyNum > 0 ? qtyNum : "—"} unit(s) to ${nextOpName}?`
                    : `Move ${qtyNum > 0 ? qtyNum : "—"} unit(s) to the next operation?`}
                </p>
              ) : null}
              {error ? <p className="text-sm text-red-600 m-0">{error}</p> : null}
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 p-5 border-t border-gray-100 bg-gray-50/80">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 rounded-full text-sm font-semibold border border-gray-300 text-gray-700 hover:bg-white"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => void handleConfirm()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-bold text-white bg-[#A00000] shadow-md hover:bg-[#8A0000] active:scale-[0.98] disabled:bg-gray-300 disabled:text-gray-500 disabled:shadow-none disabled:cursor-not-allowed"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Yes, Continue
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
