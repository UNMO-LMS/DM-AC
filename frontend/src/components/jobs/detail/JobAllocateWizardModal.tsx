import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Package, Warehouse, X } from "lucide-react";
import toast from "react-hot-toast";
import { jobService } from "../../../api/jobService";
import type { JobComponentBreakdown } from "../../../types/job.types";
import stockAllocationIcon from "../../../assets/jobs/Stock Allocation Details/stockallocationbox.svg";

interface GrnOption {
  grnItemId: number;
  grnId: number;
  grnNumber: string;
  available: number;
  selectedForJob: number;
  poNumber: string;
  receivedDate: string;
  receivedAtFull: string;
}

export type StockAssignLineContext = {
  bomRequired: number;
  onJobUsable: number;
  brokenQty: number;
  qtyToAssign: number;
};

interface ComponentPlan {
  componentItemId: number;
  componentItemName: string;
  /** Full BOM required qty (display). */
  requiredQuantity: number;
  /** Qty to pick in this session (replacement / shortfall). */
  targetQty: number;
  onJobUsable: number;
  brokenQty: number;
  unitOfMeasure?: string | null;
  mode: "manual" | "fifo" | "onhand";
  options: GrnOption[];
  unbatchedOnHand: number;
  inventoryAvailable: number;
  qtyByGrnItemId: Record<number, number>;
  /** GRN qty already committed on this job (read-only when resources are allocated). */
  lockedQtyByGrnItemId: Record<number, number>;
  lockedOnhandQty: number;
  onhandQty: number;
  loading: boolean;
}

interface Props {
  jobId: number | string;
  components: JobComponentBreakdown[];
  /** When set, caps GRN selection to shortfall / replacement qty (not full BOM). */
  assignContextByItemId?: Record<number, StockAssignLineContext>;
  onClose: () => void;
  onAllocated: () => void;
  /** When false, only saves GRN/on-hand assignments — use job Allocate Resources to lock production. */
  lockResourcesOnConfirm?: boolean;
  /** When true, qty already on job from each GRN cannot be reduced or reassigned in this modal. */
  resourcesAllocated?: boolean;
  title?: string;
  subtitle?: string;
}

function mapOptions(raw: unknown[]): GrnOption[] {
  return (raw || []).map((row) => {
    const b = row as Record<string, unknown>;
    const goodsReceipt = b.goodsReceipt as Record<string, unknown> | undefined;
    const purchaseOrder = goodsReceipt?.purchaseOrder as Record<string, unknown> | undefined;
    const receivedRaw = goodsReceipt?.receivedDate || goodsReceipt?.createdAt || goodsReceipt?.created_at;
    const selectedForJob = Number(b.selectedForJob || 0);
    const batchRemaining = Number(b.remainingQty ?? b.batchRemainingQty ?? 0);
    return {
      grnItemId: Number(b.id),
      grnId: Number(b.goodsReceiptId ?? goodsReceipt?.id ?? 0),
      grnNumber: String(goodsReceipt?.grnNumber ?? goodsReceipt?.lotNumber ?? `GRN-${b.goodsReceiptId ?? b.id}`),
      available: batchRemaining + selectedForJob,
      selectedForJob,
      poNumber: String(purchaseOrder?.poNumber ?? purchaseOrder?.po_number ?? "—"),
      receivedDate: receivedRaw ? new Date(String(receivedRaw)).toLocaleDateString("en-GB") : "—",
      receivedAtFull: receivedRaw ? new Date(String(receivedRaw)).toLocaleString() : "—",
    };
  });
}

function computeFifoAllocation(p: ComponentPlan): {
  allocByGrnItemId: Record<number, number>;
  unbatchedAlloc: number;
  totalAllocated: number;
} {
  let remaining = p.targetQty;
  const allocByGrnItemId: Record<number, number> = {};
  let totalAllocated = 0;

  for (const opt of p.options) {
    if (remaining <= 0) break;
    const take = Math.min(opt.available, remaining);
    if (take > 0) {
      allocByGrnItemId[opt.grnItemId] = take;
      remaining -= take;
      totalAllocated += take;
    }
  }

  let unbatchedAlloc = 0;
  if (remaining > 0 && p.unbatchedOnHand > 0) {
    unbatchedAlloc = Math.min(p.unbatchedOnHand, remaining);
    remaining -= unbatchedAlloc;
    totalAllocated += unbatchedAlloc;
  }

  return { allocByGrnItemId, unbatchedAlloc, totalAllocated };
}

export const JobAllocateWizardModal: React.FC<Props> = ({
  jobId,
  components,
  assignContextByItemId,
  onClose,
  onAllocated,
  lockResourcesOnConfirm = false,
  resourcesAllocated = false,
  title = "Choose stock & assign",
  subtitle: _subtitle,
}) => {
  const [plans, setPlans] = useState<ComponentPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const next: ComponentPlan[] = [];
        for (const c of components) {
          if (!c.componentItemId) continue;
          let options: GrnOption[] = [];
          let unbatchedOnHand = 0;
          let inventoryAvailable = Number(c.availableQuantity ?? 0);
          let unbatchedSelected = 0;
          try {
            const data = await jobService.getAllocationOptions(jobId, c.componentItemId);
            options = mapOptions(data?.data ?? data?.options ?? []).filter((o) => o.available > 0);
            unbatchedSelected = Number(data?.unbatchedSelected ?? 0);
            unbatchedOnHand = Number(data?.unbatchedOnHand ?? 0) + unbatchedSelected;
            inventoryAvailable = Number(data?.inventoryAvailable ?? inventoryAvailable);
          } catch {
            options = [];
          }

          const ctx = assignContextByItemId?.[c.componentItemId];
          const bomRequired = Number(c.requiredQuantity) || 0;
          const onJobUsable = ctx?.onJobUsable ?? 0;
          const brokenQty = ctx?.brokenQty ?? 0;

          // Pre-populate selections from current allocations on this job
          const initialQtyByGrn: Record<number, number> = {};
          let totalPreselectedGrn = 0;
          for (const opt of options) {
            if (opt.selectedForJob > 0) {
              initialQtyByGrn[opt.grnItemId] = opt.selectedForJob;
              totalPreselectedGrn += opt.selectedForJob;
            }
          }

          const hasCurrentAllocations = totalPreselectedGrn > 0 || unbatchedSelected > 0;
          const fullCoverageOnJob = onJobUsable >= bomRequired && bomRequired > 0;
          const replacementSession =
            resourcesAllocated &&
            onJobUsable > 0 &&
            onJobUsable < bomRequired &&
            (brokenQty > 0 || (ctx?.qtyToAssign ?? 0) > 0);

          const lockedQtyByGrnItemId: Record<number, number> = {};
          if (resourcesAllocated && onJobUsable > 0) {
            for (const opt of options) {
              if (opt.selectedForJob > 0) {
                lockedQtyByGrnItemId[opt.grnItemId] = opt.selectedForJob;
              }
            }
          }
          const lockedOnhandQty =
            resourcesAllocated && onJobUsable > 0 && unbatchedSelected > 0 ? unbatchedSelected : 0;

          let targetQty: number;
          if (replacementSession && ctx && ctx.qtyToAssign > 0) {
            targetQty = Math.min(
              ctx.qtyToAssign,
              Math.max(0, bomRequired - onJobUsable)
            );
          } else if (fullCoverageOnJob && hasCurrentAllocations) {
            targetQty = bomRequired;
          } else if (hasCurrentAllocations && !resourcesAllocated) {
            targetQty = bomRequired;
          } else if (ctx && ctx.qtyToAssign > 0) {
            targetQty = ctx.qtyToAssign;
          } else if (ctx && ctx.bomRequired > 0) {
            targetQty = Math.max(0, ctx.bomRequired - onJobUsable);
          } else {
            targetQty = bomRequired;
          }

          const defaultMode: ComponentPlan["mode"] =
            totalPreselectedGrn > 0 ? "manual" : unbatchedSelected > 0 ? "onhand" : "manual";

          next.push({
            componentItemId: c.componentItemId,
            componentItemName: c.componentItemName || `Inventory #${c.componentItemId}`,
            requiredQuantity: bomRequired,
            targetQty: targetQty > 0 ? targetQty : bomRequired,
            onJobUsable,
            brokenQty,
            unitOfMeasure: c.unitOfMeasure,
            mode: defaultMode,
            options,
            unbatchedOnHand,
            inventoryAvailable,
            qtyByGrnItemId: initialQtyByGrn,
            lockedQtyByGrnItemId,
            lockedOnhandQty,
            onhandQty: unbatchedSelected,
            loading: false,
          });
        }
        if (!cancelled) setPlans(next);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [jobId, components, assignContextByItemId, resourcesAllocated]);

  const lockedGrnTotal = (p: ComponentPlan) =>
    Object.values(p.lockedQtyByGrnItemId || {}).reduce((s, v) => s + (Number(v) || 0), 0);

  const setQty = (componentItemId: number, grnItemId: number, value: string, maxAvailable: number) => {
    const num = parseInt(value, 10);
    setPlans((prev) =>
      prev.map((p) => {
        if (p.componentItemId !== componentItemId) return p;
        const locked = p.lockedQtyByGrnItemId?.[grnItemId] ?? 0;
        const pickingReplacement =
          lockedGrnTotal(p) > 0 && p.targetQty < p.requiredQuantity;
        // How much is already selected in OTHER GRN rows (excluding the one being edited)
        const selectedElsewhere = Object.entries(p.qtyByGrnItemId)
          .filter(([id]) => Number(id) !== grnItemId)
          .reduce((s, [, v]) => s + (Number(v) || 0), 0);
        const lockedElsewhere = Object.entries(p.lockedQtyByGrnItemId || {})
          .filter(([id]) => Number(id) !== grnItemId)
          .reduce((s, [, v]) => s + (Number(v) || 0), 0);
        const editableElsewhere = Math.max(0, selectedElsewhere - lockedElsewhere);
        const remainingNeeded = Math.max(0, p.targetQty - editableElsewhere);

        if (locked > 0 && pickingReplacement) {
          const batchRemaining = Math.max(0, Math.floor(maxAvailable) - locked);
          const cap = Math.min(batchRemaining, remainingNeeded);
          const extra = Number.isNaN(num) || num < 0 ? 0 : Math.min(num, cap);
          return {
            ...p,
            qtyByGrnItemId: { ...p.qtyByGrnItemId, [grnItemId]: locked + extra },
          };
        }
        if (locked > 0) return p;

        const cap = Math.min(Math.floor(maxAvailable), remainingNeeded);
        const finalVal = Number.isNaN(num) || num < 0 ? 0 : Math.min(num, cap);
        return { ...p, qtyByGrnItemId: { ...p.qtyByGrnItemId, [grnItemId]: finalVal } };
      })
    );
  };

  const setMode = (componentItemId: number, mode: ComponentPlan["mode"]) => {
    setPlans((prev) =>
      prev.map((p) => {
        if (p.componentItemId !== componentItemId) return p;
        if (mode === "onhand") {
          return {
            ...p,
            mode,
            onhandQty: Math.min(p.targetQty, p.unbatchedOnHand),
          };
        }
        return { ...p, mode };
      })
    );
  };

  const selectedTotals = useMemo(() => {
    const map: Record<number, number> = {};
    for (const p of plans) {
      if (p.mode === "manual") {
        map[p.componentItemId] = Object.values(p.qtyByGrnItemId).reduce(
          (s, v) => s + (Number(v) || 0),
          0
        );
      } else if (p.mode === "onhand") {
        map[p.componentItemId] = Number(p.onhandQty) || 0;
      } else if (p.mode === "fifo") {
        map[p.componentItemId] = computeFifoAllocation(p).totalAllocated;
      }
    }
    return map;
  }, [plans]);

  const editablePickTotal = (p: ComponentPlan) => {
    const total = selectedTotals[p.componentItemId] || 0;
    if (p.mode === "onhand") return Math.max(0, total - (p.lockedOnhandQty || 0));
    return Math.max(0, total - lockedGrnTotal(p));
  };

  const validationError = useMemo(() => {
    for (const p of plans) {
      if (p.mode === "manual") {
        const total = selectedTotals[p.componentItemId] || 0;
        const locked = lockedGrnTotal(p);
        const editable = Math.max(0, total - locked);
        const replacementPick = locked > 0 && p.targetQty < p.requiredQuantity;
        if (p.options.length > 0 && total <= 0 && p.unbatchedOnHand <= 0) {
          return `Select at least one GRN quantity for ${p.componentItemName}, or use FIFO / on-hand.`;
        }
        if (replacementPick) {
          if (editable > p.targetQty + 0.01) {
            return `${p.componentItemName}: new selection ${editable} exceeds ${p.targetQty} still to assign.`;
          }
        } else if (total > p.targetQty + 0.01) {
          return `${p.componentItemName}: selected ${total} exceeds ${p.targetQty} to assign.`;
        }
      }
      if (p.mode === "onhand") {
        if (p.unbatchedOnHand <= 0) {
          return `${p.componentItemName}: no warehouse on-hand without a GRN.`;
        }
        if (p.onhandQty <= 0) {
          return `${p.componentItemName}: enter an on-hand quantity to allocate.`;
        }
        if (p.onhandQty > p.unbatchedOnHand + 0.01) {
          return `${p.componentItemName}: only ${p.unbatchedOnHand} on-hand without GRN.`;
        }
      }
      if (p.mode === "fifo") {
        const fifo = computeFifoAllocation(p);
        if (fifo.totalAllocated <= 0) {
          return `${p.componentItemName}: no warehouse stock available to allocate via FIFO.`;
        }
      }
    }
    return null;
  }, [plans, selectedTotals]);

  const canSave = useMemo(() => {
    if (saving || loading) return false;
    if (plans.length === 0) return true;
    if (validationError) return false;
    return plans.some((p) => {
      if (p.mode === "fifo") return computeFifoAllocation(p).totalAllocated > 0;
      if (p.mode === "onhand") {
        const extra = Math.max(0, (p.onhandQty || 0) - (p.lockedOnhandQty || 0));
        return extra > 0 || (p.targetQty < p.requiredQuantity && lockedGrnTotal(p) > 0);
      }
      const locked = lockedGrnTotal(p);
      const editable = Math.max(0, (selectedTotals[p.componentItemId] || 0) - locked);
      if (p.targetQty < p.requiredQuantity && locked > 0) return editable > 0;
      return (selectedTotals[p.componentItemId] || 0) > 0;
    });
  }, [saving, loading, plans, validationError, selectedTotals]);

  const handleConfirm = async () => {
    if (validationError) {
      toast.error(validationError);
      return;
    }
    setSaving(true);
    try {
      const payload: { itemId: number; grnItemId: number | null; quantity: number }[] = [];
      for (const p of plans) {
        const incrementalLine =
          p.onJobUsable > 0 && p.targetQty < p.requiredQuantity;
        if (p.mode === "manual") {
          for (const [grnItemId, qty] of Object.entries(p.qtyByGrnItemId)) {
            const gid = Number(grnItemId);
            const locked = p.lockedQtyByGrnItemId?.[gid] ?? 0;
            const sendQty = incrementalLine ? Math.max(0, Number(qty) - locked) : Number(qty);
            if (sendQty > 0) {
              payload.push({
                itemId: p.componentItemId,
                grnItemId: gid,
                quantity: sendQty,
              });
            }
          }
        } else if (p.mode === "onhand" && p.onhandQty > 0) {
          const sendQty = incrementalLine
            ? Math.max(0, Number(p.onhandQty) - (p.lockedOnhandQty || 0))
            : Number(p.onhandQty);
          if (sendQty > 0) {
            payload.push({
              itemId: p.componentItemId,
              grnItemId: null,
              quantity: sendQty,
            });
          }
        } else if (p.mode === "fifo") {
          await jobService.warehouseFifoAllocate(jobId, {
            itemId: p.componentItemId,
            quantity: Number(p.targetQty),
          });
        }
      }

      if (payload.length > 0) {
        const incrementalAssign = plans.some(
          (p) => p.onJobUsable > 0 && p.targetQty < p.requiredQuantity
        );
        await jobService.saveManualAllocations(jobId, payload, { incremental: incrementalAssign });
      } else if (
        plans.some((p) => p.onJobUsable > 0 && p.targetQty < p.requiredQuantity)
      ) {
        toast.error("Select replacement quantity from a GRN (committed on-job stock is not re-sent).");
        setSaving(false);
        return;
      }

      if (lockResourcesOnConfirm) {
        const res = await jobService.toggleResourceAllocation(jobId, true);
        toast.success(res?.message || "Resources allocated and stock deducted");
      } else {
        toast.success(
          payload.length > 0
            ? "Material assigned to this job. Use Allocate Resources when every BOM line is covered."
            : "No new quantities to save."
        );
      }
      onAllocated();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to allocate resources");
    } finally {
      setSaving(false);
    }
  };

  const hasAnyUnbatched = plans.some((p) => p.unbatchedOnHand > 0);

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Red Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#A00000] shadow-[inset_0_4px_11px_4px_#0000001F] rounded-t-2xl">
          <div className="flex items-center gap-3">
            <img src={stockAllocationIcon} alt="" className="w-6 h-6 shrink-0" />
            <h2 className="text-xl font-bold text-white tracking-wide">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white hover:text-white/80 p-1 transition-colors"
            aria-label="Close"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {hasAnyUnbatched && (
          <div className="mx-6 mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 flex gap-2">
            <Warehouse className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">On-hand without GRN detected</p>
              <p className="text-xs mt-0.5 text-amber-800">
                Some components have warehouse quantity that was not received through a goods receipt. You can allocate
                that stock using <span className="font-semibold">Use on-hand</span>. This will be recorded in the job
                notes.
              </p>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="w-8 h-8 animate-spin text-[#A00000]" />
            </div>
          ) : plans.length === 0 ? (
            <div className="text-center py-10 px-6 rounded-2xl bg-emerald-50/70 border-2 border-emerald-200/80 my-2">
              <div className="w-14 h-14 rounded-2xl bg-emerald-100 border border-emerald-300 text-emerald-700 mx-auto flex items-center justify-center mb-3.5 shadow-xs">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-base font-black text-emerald-950">No Material BOM Components Required</h3>
              <p className="text-sm font-medium text-emerald-800 max-w-md mx-auto mt-1.5 leading-relaxed">
                This item has no Bill of Materials configured or is a labor/machining-only process. No physical raw materials need to be deducted from stock.
              </p>
              <div className="mt-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-200/60 text-xs font-bold text-emerald-900">
                <span>✓ Ready for scheduling & production</span>
              </div>
            </div>
          ) : (
            plans.map((p) => {
              const total = selectedTotals[p.componentItemId] || 0;
              const lockedOnJob = lockedGrnTotal(p);
              const pickingReplacement = lockedOnJob > 0 && p.targetQty < p.requiredQuantity;
              const progressQty = pickingReplacement ? editablePickTotal(p) : total;
              const ok =
                p.mode === "fifo" ||
                (p.mode === "onhand" && editablePickTotal(p) >= p.targetQty - 0.001) ||
                (p.mode === "manual" && progressQty >= p.targetQty - 0.001);
              const replacementMode = p.targetQty < p.requiredQuantity || p.brokenQty > 0;
              const pct =
                p.targetQty > 0 ? Math.min(100, Math.round((progressQty / p.targetQty) * 100)) : 0;
              const over = progressQty > p.targetQty;

              return (
                <div key={p.componentItemId} className="space-y-3.5">
                  {replacementMode && p.brokenQty > 0 ? (
                    <div className="px-4 py-2.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2 text-xs text-red-900">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                      <p>
                        <span className="font-bold">{p.brokenQty}</span> reported broken on the shop floor.
                        Assign <span className="font-bold">{p.targetQty}</span> from stock to restore BOM coverage
                        {p.onJobUsable > 0 ? (
                          <>
                            {" "}
                            ({p.onJobUsable} usable on job of {p.requiredQuantity} required — only{" "}
                            {Math.max(0, p.requiredQuantity - p.onJobUsable)} more can be added to this line)
                          </>
                        ) : null}
                        .
                        {p.brokenQty > p.targetQty ? (
                          <span className="block mt-1 text-red-800/90">
                            Break count can exceed BOM headroom; allocation is limited to what the job line still
                            needs.
                          </span>
                        ) : null}
                      </p>
                    </div>
                  ) : null}

                  {/* Top Bar: Title & Meta on left, Mode Switcher & Progress on right */}
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-lg font-bold text-gray-900 truncate">
                        {p.componentItemName}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 mt-1 font-medium">
                        <span>
                          BOM required: <strong className="font-bold text-gray-900">{p.requiredQuantity}</strong>
                        </span>
                        <span>
                          On job: <strong className="font-bold text-gray-900">{p.onJobUsable} {p.unitOfMeasure || "Pieces"}</strong>
                        </span>
                        <span>
                          Warehouse: <strong className="font-bold text-gray-900">{p.inventoryAvailable}</strong>
                        </span>
                        {p.unbatchedOnHand > 0 && (
                          <span>
                            No GRN: <strong className="font-bold text-amber-700">{p.unbatchedOnHand}</strong>
                          </span>
                        )}
                        <span>
                          {pickingReplacement ? (
                            <>
                              New selection:{" "}
                              <strong className={`font-bold ${ok ? "text-green-600" : "text-[#A00000]"}`}>
                                {progressQty}
                              </strong>
                              <span className="text-gray-400"> / {p.targetQty}</span>
                            </>
                          ) : (
                            <>
                              Selected:{" "}
                              <strong className={`font-bold ${ok ? "text-green-600" : "text-[#A00000]"}`}>
                                {total}
                              </strong>
                            </>
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0">
                      <div className="inline-flex rounded-xl border border-gray-200 bg-white p-0.5 text-xs font-semibold">
                        <button
                          type="button"
                          disabled={p.options.length === 0}
                          onClick={() => setMode(p.componentItemId, "manual")}
                          className={`px-4 py-1.5 rounded-lg transition-colors disabled:opacity-40 ${
                            p.mode === "manual" ? "bg-[#A00000] text-white" : "text-gray-600 hover:text-gray-900"
                          }`}
                        >
                          Select GRN
                        </button>
                        <button
                          type="button"
                          onClick={() => setMode(p.componentItemId, "fifo")}
                          className={`px-4 py-1.5 rounded-lg transition-colors ${
                            p.mode === "fifo" ? "bg-[#A00000] text-white" : "text-gray-600 hover:text-gray-900"
                          }`}
                        >
                          Use FIFO
                        </button>
                        <button
                          type="button"
                          disabled={p.unbatchedOnHand <= 0}
                          onClick={() => setMode(p.componentItemId, "onhand")}
                          className={`px-4 py-1.5 rounded-lg transition-colors disabled:opacity-40 ${
                            p.mode === "onhand" ? "bg-[#A00000] text-white" : "text-gray-600 hover:text-gray-900"
                          }`}
                        >
                          Use on-hand
                        </button>
                      </div>

                      {(p.mode === "manual" || p.mode === "fifo") && (
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-medium text-gray-500">
                            {p.mode === "fifo" ? "FIFO allocated" : "Select across GRNs"}
                          </span>
                          <div className="w-24 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                over ? "bg-red-500" : "bg-[#A00000]"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className={`font-bold text-[11px] ${over ? "text-red-600" : "text-[#A00000]"}`}>
                            {progressQty}/{p.targetQty}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bordered Card for GRN List */}
                  <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-xs">
                    {p.mode === "fifo" ? (
                      <div>
                        <div className="px-6 py-3 bg-[#FFE4E4]/30 border-b border-[#FFE4E4] flex flex-wrap items-center justify-between gap-2 text-xs text-gray-700">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-[#A00000] shrink-0" />
                            <span>
                              Oldest GRN stock is used first.{" "}
                              <strong className="font-semibold text-gray-900">
                                {computeFifoAllocation(p).totalAllocated} of {p.targetQty}
                              </strong>{" "}
                              auto-allocated from the batches below.
                            </span>
                          </div>
                          <span className="font-bold text-[11px] text-[#A00000] bg-[#FFE4E4] border border-[#A00000]/20 px-2.5 py-0.5 rounded-full">
                            FIFO Auto-Select
                          </span>
                        </div>

                        <div className="divide-y divide-gray-100">
                          {p.options.map((opt) => {
                            const fifo = computeFifoAllocation(p);
                            const fifoQty = fifo.allocByGrnItemId[opt.grnItemId] || 0;
                            const isUsed = fifoQty > 0;

                            return (
                              <div
                                key={opt.grnItemId}
                                className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                                  isUsed ? "bg-[#FFE4E4]/10 hover:bg-[#FFE4E4]/20" : "opacity-45 hover:opacity-75"
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <p className="text-sm font-bold text-gray-900">{opt.grnNumber}</p>
                                    {isUsed && (
                                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFE4E4] text-[#A00000] border border-[#A00000]/20">
                                        Used in FIFO
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-4 text-xs text-gray-500 mt-1 font-medium">
                                    <span>
                                      Available: <strong className="text-gray-800">{opt.available}</strong>
                                    </span>
                                    <span>PO#{opt.poNumber}</span>
                                    <span>Received: {opt.receivedDate}</span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-3 shrink-0">
                                  <label className="text-sm font-semibold text-gray-600">Allocate</label>
                                  {isUsed ? (
                                    <div className="w-28 h-10 px-3 flex items-center justify-center text-sm font-bold border border-[#A00000] bg-[#FFE4E4]/40 text-[#A00000] rounded-xl shadow-xs">
                                      {fifoQty}
                                    </div>
                                  ) : (
                                    <div className="w-28 h-10 px-3 flex items-center justify-center text-sm font-medium border border-gray-200 bg-gray-50 text-gray-400 rounded-xl">
                                      0
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}

                          {computeFifoAllocation(p).unbatchedAlloc > 0 && (
                            <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-amber-50/50 border-t border-amber-100">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <p className="text-sm font-bold text-gray-900">Warehouse On-Hand (No GRN)</p>
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFE4E4] text-[#A00000] border border-[#A00000]/20">
                                    Used in FIFO
                                  </span>
                                </div>
                                <p className="text-xs text-gray-500 mt-1">
                                  Non-batched opening stock / warehouse inventory ({p.unbatchedOnHand} available)
                                </p>
                              </div>
                              <div className="flex items-center gap-3 shrink-0">
                                <label className="text-sm font-semibold text-gray-600">Allocate</label>
                                <div className="w-28 h-10 px-3 flex items-center justify-center text-sm font-bold border border-[#A00000] bg-[#FFE4E4]/40 text-[#A00000] rounded-xl shadow-xs">
                                  {computeFifoAllocation(p).unbatchedAlloc}
                                </div>
                              </div>
                            </div>
                          )}

                          {p.options.length === 0 && computeFifoAllocation(p).unbatchedAlloc === 0 && (
                            <div className="px-6 py-8 text-center text-sm text-gray-500">
                              No warehouse stock available to allocate via FIFO.
                            </div>
                          )}
                        </div>
                      </div>
                    ) : p.mode === "onhand" ? (
                      <div className="px-6 py-4 space-y-3">
                        <div className="flex items-start gap-2 text-sm text-amber-900 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
                          <Warehouse className="w-4 h-4 shrink-0 mt-0.5" />
                          <p>
                            This quantity is in the warehouse but was never recorded on a GRN (for example opening stock
                            when the item was created). Allocating it will deduct inventory and add a note on this job.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="text-sm text-gray-700">
                            Available without GRN: <span className="font-bold text-gray-900">{p.unbatchedOnHand}</span>
                          </p>
                          <div className="flex items-center gap-3">
                            <label className="text-sm font-semibold text-gray-600">Allocate</label>
                            <input
                              type="number"
                              min={0}
                              max={p.unbatchedOnHand}
                              step="1"
                              value={p.onhandQty || ""}
                              onChange={(e) => {
                                const num = parseInt(e.target.value, 10);
                                const finalVal = Number.isNaN(num) || num < 0 ? 0 : Math.min(num, Math.floor(p.unbatchedOnHand));
                                setPlans((prev) =>
                                  prev.map((row) =>
                                    row.componentItemId === p.componentItemId
                                      ? { ...row, onhandQty: finalVal }
                                      : row
                                  )
                                );
                              }}
                              className="w-28 h-10 px-3 text-center text-sm font-semibold border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
                            />
                            <button
                              type="button"
                              className="text-sm font-bold text-[#A00000] hover:underline"
                              onClick={() =>
                                setPlans((prev) =>
                                  prev.map((row) =>
                                    row.componentItemId === p.componentItemId
                                      ? {
                                          ...row,
                                          onhandQty: Math.min(row.targetQty, row.unbatchedOnHand),
                                        }
                                      : row
                                  )
                                )
                              }
                            >
                              Max
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : p.options.length === 0 ? (
                      <div className="px-6 py-8 text-sm text-gray-500 text-center space-y-2">
                        <p>No GRN stock with remaining quantity for this component.</p>
                        {p.unbatchedOnHand > 0 ? (
                          <button
                            type="button"
                            onClick={() => setMode(p.componentItemId, "onhand")}
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold hover:bg-amber-100"
                          >
                            <Warehouse className="w-3.5 h-3.5" />
                            Use {p.unbatchedOnHand} on-hand (no GRN)
                          </button>
                        ) : null}
                      </div>
                    ) : (
                      <div className="divide-y divide-gray-100">
                        {p.options.map((opt) => {
                          const lockedQty = p.lockedQtyByGrnItemId?.[opt.grnItemId] ?? 0;
                          const isCommittedOnJob = lockedQty > 0;
                          const thisGrnSelected = p.qtyByGrnItemId[opt.grnItemId] || 0;
                          const totalSelected = selectedTotals[p.componentItemId] || 0;
                          const lockedTotal = lockedGrnTotal(p);
                          const pickingReplacement = lockedTotal > 0 && p.targetQty < p.requiredQuantity;
                          const editableTotal = pickingReplacement
                            ? Math.max(0, totalSelected - lockedTotal)
                            : totalSelected;
                          const requirementMet = editableTotal >= p.targetQty;
                          const rowLocked = !isCommittedOnJob && requirementMet && thisGrnSelected === 0;
                          const extraOnThisRow = isCommittedOnJob
                            ? Math.max(0, thisGrnSelected - lockedQty)
                            : thisGrnSelected;
                          const editableElsewhere = editableTotal - extraOnThisRow;
                          const remainingNeeded = Math.max(0, p.targetQty - editableElsewhere);
                          const batchRemaining = Math.max(0, opt.available - lockedQty);
                          const maxForThisGrn = isCommittedOnJob && pickingReplacement
                            ? Math.min(batchRemaining, remainingNeeded)
                            : Math.min(opt.available, remainingNeeded);

                          return (
                            <div
                              key={opt.grnItemId}
                              className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                                rowLocked ? "opacity-40 bg-gray-50/50" : "hover:bg-gray-50/60"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <p className="text-sm font-bold text-gray-900">{opt.grnNumber}</p>
                                  {opt.selectedForJob > 0 && (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#FFE4E4] text-[#A00000] border border-[#A00000]/20">
                                      On job: {opt.selectedForJob}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-4 text-xs text-gray-500 mt-1 font-medium">
                                  <span>Available: <strong className="text-gray-800">{opt.available}</strong></span>
                                  <span>PO#{opt.poNumber}</span>
                                  <span>Received: {opt.receivedDate}</span>
                                </div>
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                {isCommittedOnJob && pickingReplacement ? (
                                  <>
                                    <span className="text-xs font-semibold text-gray-600">On job</span>
                                    <div
                                      className="w-16 h-10 px-2 flex items-center justify-center text-sm font-bold text-gray-800 bg-gray-100 border border-gray-200 rounded-xl"
                                      title="Committed on this job (not editable)"
                                    >
                                      {lockedQty}
                                    </div>
                                    <label className="text-sm font-semibold text-gray-600">Add</label>
                                    <input
                                      type="number"
                                      min={0}
                                      max={maxForThisGrn}
                                      step="1"
                                      value={extraOnThisRow || ""}
                                      onChange={(e) =>
                                        setQty(p.componentItemId, opt.grnItemId, e.target.value, opt.available)
                                      }
                                      className="w-20 h-10 px-2 text-center text-sm font-semibold border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
                                      placeholder="0"
                                      title={`Additional from this GRN batch (up to ${maxForThisGrn})`}
                                    />
                                    <button
                                      type="button"
                                      disabled={maxForThisGrn <= 0}
                                      className="text-sm font-bold text-[#A00000] hover:underline disabled:opacity-40 disabled:cursor-not-allowed ml-1"
                                      onClick={() =>
                                        setQty(
                                          p.componentItemId,
                                          opt.grnItemId,
                                          String(maxForThisGrn),
                                          opt.available
                                        )
                                      }
                                    >
                                      Max
                                    </button>
                                  </>
                                ) : isCommittedOnJob ? (
                                  <>
                                    <span className="text-xs font-semibold text-gray-600">On job</span>
                                    <div
                                      className="w-28 h-10 px-3 flex items-center justify-center text-sm font-bold text-gray-800 bg-gray-100 border border-gray-200 rounded-xl"
                                      title="Already allocated to this job"
                                    >
                                      {lockedQty}
                                    </div>
                                  </>
                                ) : rowLocked ? (
                                  <span className="text-xs font-semibold text-gray-600 bg-gray-100 border border-gray-200 px-2.5 py-1 rounded-full">
                                    Requirement met
                                  </span>
                                ) : (
                                  <>
                                    <label className="text-sm font-semibold text-gray-600">Allocate</label>
                                    <input
                                      type="number"
                                      min={0}
                                      max={maxForThisGrn}
                                      step="1"
                                      value={p.qtyByGrnItemId[opt.grnItemId] ?? ""}
                                      onChange={(e) =>
                                        setQty(p.componentItemId, opt.grnItemId, e.target.value, opt.available)
                                      }
                                      className="w-28 h-10 px-3 text-center text-sm font-semibold border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
                                      placeholder="0"
                                      title={`Max you can take from this GRN: ${maxForThisGrn}`}
                                    />
                                    <button
                                      type="button"
                                      disabled={maxForThisGrn <= 0}
                                      className="text-sm font-bold text-[#A00000] hover:underline disabled:opacity-40 disabled:cursor-not-allowed ml-1"
                                      onClick={() =>
                                        setQty(
                                          p.componentItemId,
                                          opt.grnItemId,
                                          String(maxForThisGrn),
                                          opt.available
                                        )
                                      }
                                    >
                                      Max
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}

                        {p.unbatchedOnHand > 0 && (
                          <div className="px-6 py-3 bg-amber-50/60 flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs text-amber-900">
                              Also available without GRN: <span className="font-bold">{p.unbatchedOnHand}</span>
                            </p>
                            <button
                              type="button"
                              onClick={() => setMode(p.componentItemId, "onhand")}
                              className="text-xs font-bold text-amber-900 hover:underline"
                            >
                              Switch to Use on-hand
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Area with Footnote and Action Buttons */}
        <div className="px-6 py-4 flex flex-col gap-3.5 bg-white">
          <p className="text-xs text-gray-500 font-medium">
            {lockResourcesOnConfirm
              ? "Confirming deducts stock and marks the job ready for production."
              : "Saves GRN assignments to this job only. Use Allocate Resources when every BOM line shows the full required qty on job."}
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-8 py-2.5 text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 border border-gray-200 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canSave}
              onClick={handleConfirm}
              className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white transition-colors ${
                !canSave
                  ? "bg-[#F8B4BB] cursor-not-allowed"
                  : "bg-[#A00000] hover:bg-[#8A0E1A]"
              }`}
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Package className="w-4 h-4" />
              )}
              {plans.length === 0
                ? lockResourcesOnConfirm
                  ? "Confirm & Mark as Ready"
                  : "Close"
                : lockResourcesOnConfirm
                  ? "Allocate & Deduct Stock"
                  : "Save Assignments"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
