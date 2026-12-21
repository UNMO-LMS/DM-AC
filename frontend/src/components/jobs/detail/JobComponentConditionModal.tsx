import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  History,
  Loader2,
  Package,
  Pause,
  SkipForward,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { jobService } from "../../../api/jobService";
import type { JobComponentConditionHistoryEntry, JobDetail } from "../../../types/job.types";

type DestroyPayloadRow = {
  componentItemId: number;
  quantity: number;
  replacementQuantity: number;
  grnItemId: number | null;
};

type Mode = "reusable" | "destroyed";

interface ComponentRow {
  componentItemId: number;
  componentItemName: string;
  remainingOnJob: number;
  requiredOnJob: number;
  returnedReusable: number;
  destroyed: number;
  breakageReusableEligible?: boolean;
  isReusableEligible?: boolean;
  isDestructionEligible?: boolean;
  tooling_regrindable?: boolean;
  consumables_reorderable?: boolean;
  inventoryCategory?: string | null;
  warehouseRemainingOnJob?: number;
  customerRemainingOnJob?: number;
}

function reusableReturnMax(row: ComponentRow): number {
  if (row.warehouseRemainingOnJob != null) {
    return Math.max(0, Number(row.warehouseRemainingOnJob) || 0);
  }
  return Math.max(0, Number(row.remainingOnJob) || 0);
}

function isReusableCategoryRow(r: ComponentRow): boolean {
  const cat = String(r.inventoryCategory || "").trim();
  if (cat === "Raw Material" || cat === "Assemblies Component") return false;
  if (cat === "Tooling") {
    return Boolean(r.tooling_regrindable ?? r.isReusableEligible ?? r.breakageReusableEligible);
  }
  if (cat === "Consumables & Hardware") {
    return Boolean(r.isReusableEligible ?? r.breakageReusableEligible ?? r.consumables_reorderable !== false);
  }
  return Boolean(r.isReusableEligible || r.breakageReusableEligible);
}

interface Props {
  job: JobDetail;
  onClose: () => void;
  onSuccess: () => void;
  onOpenGrnDetails?: () => void;
  onNavigateToRouting?: () => void;
  /** Force reusable section (e.g. after complete / at dispatch). */
  initialMode?: Mode;
  /** Only show Tooling(regrindable) + Consumables(reorder) rows. */
  reusableEligibleOnly?: boolean;
  /** Skip form and auto-return remaining eligible qty to stock. */
  allowSkip?: boolean;
  skipLabel?: string;
  onSkip?: () => void | Promise<void>;
  /** Override submit (e.g. machinist portal — cannot call /api/jobs). */
  onSubmitReusable?: (
    reusable: Array<{ componentItemId: number; quantity: number }>
  ) => Promise<{ message?: string } | void>;
}

function requiredQtyForItem(job: JobDetail, itemId: number): number {
  const comp = (job.component_breakdown || []).find((c) => c.componentItemId === itemId);
  return Number(comp?.requiredQuantity ?? 0);
}

function buildRows(job: JobDetail): ComponentRow[] {
  const summary = job.component_condition_summary || [];
  const bomBreakdown = job.component_breakdown || [];
  const bomComponentMap = new Map(
    bomBreakdown.map((component) => [Number(component.componentItemId), component])
  );
  const isBomComponent = (itemId: number) =>
    bomBreakdown.length === 0 || bomComponentMap.has(itemId);

  const getCategory = (itemId: number, fallback?: string | null): string | null => {
    const fromBom = bomComponentMap.get(itemId)?.itemCategory;
    if (fromBom) return fromBom;
    if (fallback) return fallback;
    return null;
  };

  if (summary.length > 0) {
    return summary
      .filter((s) => isBomComponent(Number(s.componentItemId)))
      .filter((s) => s.remainingOnJob > 0 || s.returnedReusable > 0 || s.destroyed > 0)
      .map((s) => ({
        componentItemId: s.componentItemId,
        componentItemName: s.componentItemName,
        remainingOnJob: Number(s.remainingOnJob || 0),
        requiredOnJob: requiredQtyForItem(job, s.componentItemId),
        returnedReusable: Number(s.returnedReusable || 0),
        destroyed: Number(s.destroyed || 0),
        breakageReusableEligible: Boolean((s as any).breakageReusableEligible || (s as any).isReusableEligible),
        isReusableEligible: Boolean((s as any).isReusableEligible ?? (s as any).breakageReusableEligible),
        isDestructionEligible: Boolean((s as any).isDestructionEligible),
        tooling_regrindable: Boolean((s as any).tooling_regrindable),
        consumables_reorderable: (s as any).consumables_reorderable !== false,
        inventoryCategory: getCategory(
          s.componentItemId,
          s.inventoryCategory || (s as any).inventory_category
        ),
        warehouseRemainingOnJob: Number((s as any).warehouseRemainingOnJob ?? 0),
        customerRemainingOnJob: Number((s as any).customerRemainingOnJob ?? 0),
      }));
  }

  const allocations = job.allocations || [];
  const byItem = new Map<number, ComponentRow>();

  for (const alloc of allocations) {
    const itemId = Number(alloc.itemId ?? alloc.item?.id ?? 0);
    if (!itemId) continue;
    if (!isBomComponent(itemId)) continue;
    const qty = Number(alloc.quantityAllocated ?? alloc.quantity ?? 0);
    const existing = byItem.get(itemId);
    if (existing) {
      existing.remainingOnJob += qty;
    } else {
      const allocItem = (alloc as any).item;
      const cat = getCategory(
        itemId,
        allocItem?.inventory_category || allocItem?.inventoryCategory || (alloc as any).itemCategory
      );
      const isTool = cat === "Tooling";
      const isCons = cat === "Consumables & Hardware";
      const isToolReusable = Boolean(allocItem?.tooling_regrindable);
      const isConsReorderable = allocItem?.consumables_reorderable !== false;
      const isEligible = isTool ? isToolReusable : isCons ? isConsReorderable : false;
      const isDestructionEligible = isTool || isCons;

      byItem.set(itemId, {
        componentItemId: itemId,
        componentItemName: alloc.item?.itemName || alloc.inventoryName || `Item #${itemId}`,
        remainingOnJob: qty,
        requiredOnJob: requiredQtyForItem(job, itemId),
        returnedReusable: 0,
        destroyed: 0,
        breakageReusableEligible: isEligible,
        isReusableEligible: isEligible,
        isDestructionEligible,
        tooling_regrindable: isToolReusable,
        consumables_reorderable: isConsReorderable,
        inventoryCategory: cat,
      });
    }
  }

  return Array.from(byItem.values());
}

function formatHistoryDate(iso: string) {
  try {
    return new Date(iso).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function clampQtyInput(raw: string, max: number): string {
  if (raw === "" || raw === undefined) return "";
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return "0";
  if (max >= 0 && n > max) return String(max);
  return raw.replace(/^0+(\d)/, "$1");
}

const CC_ANIM_CSS = `
.cc-overlay{animation:cc-fade .22s ease-out both}
.cc-panel{animation:cc-pop .32s cubic-bezier(.22,1,.36,1) both}
.cc-body>*:not(.cc-skel){animation:cc-up .38s ease-out both}
.cc-body>*:nth-child(3){animation-delay:.06s}
.cc-body>*:nth-child(4){animation-delay:.12s}
.cc-body>*:nth-child(5){animation-delay:.18s}
.cc-body>*:nth-child(6){animation-delay:.24s}
.cc-title{animation:cc-up .4s .08s ease-out both}
.cc-body[data-loading="true"]>*:not(.cc-skel){display:none}
.cc-shimmer{border-radius:10px;background:linear-gradient(90deg,#f0f0f0 25%,#fafafa 40%,#f0f0f0 60%);background-size:300% 100%;animation:cc-shine 1.1s linear infinite}
.cc-overlay.cc-closing{animation:cc-fade-out .22s ease-in forwards;pointer-events:none}
.cc-closing .cc-panel{animation:cc-pop-out .22s ease-in forwards}
@keyframes cc-fade-out{to{opacity:0}}
@keyframes cc-pop-out{to{opacity:0;transform:translateY(16px) scale(.96)}}
@keyframes cc-fade{from{opacity:0}to{opacity:1}}
@keyframes cc-pop{from{opacity:0;transform:translateY(16px) scale(.96)}to{opacity:1;transform:none}}
@keyframes cc-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes cc-shine{from{background-position:100% 0}to{background-position:0 0}}
@media (prefers-reduced-motion:reduce){.cc-overlay,.cc-panel,.cc-title,.cc-shimmer,.cc-body>*{animation:none!important}}
`;

export const JobComponentConditionModal: React.FC<Props> = ({
  job,
  onClose,
  onSuccess,
  onOpenGrnDetails,
  onNavigateToRouting,
  initialMode,
  reusableEligibleOnly = false,
  allowSkip = false,
  skipLabel = "Skip — return all to stock",
  onSkip,
  onSubmitReusable,
}) => {
  const history = job.component_condition_history || [];
  const allRows = useMemo(() => buildRows(job), [job]);
  const isCompleted = job.status === "Completed";
  const hasDestructionEligible = useMemo(() => {
    return allRows.some((r) => {
      const cat = String(r.inventoryCategory || "").trim();
      if (cat === "Raw Material" || cat === "Assemblies Component") return false;
      if (cat === "Tooling" || cat === "Consumables & Hardware") return true;
      return Boolean(r.isDestructionEligible);
    });
  }, [allRows]);
  const [mode, setMode] = useState<Mode>(
    initialMode || (!hasDestructionEligible || isCompleted ? "reusable" : "destroyed")
  );

  useEffect(() => {
    if (!hasDestructionEligible && mode === "destroyed") {
      setMode("reusable");
    }
  }, [hasDestructionEligible, mode]);
  const rows = useMemo(() => {
    if (mode === "destroyed") {
      // Destroying materials in a Job:
      // Both Tooling and Consumables & Hardware materials appear when destroying an item during a Job.
      // Raw Material and Assemblies Component inventory items included in the Job's BOM must NOT appear.
      return allRows.filter((r) => {
        const cat = String(r.inventoryCategory || "").trim();
        if (cat === "Raw Material" || cat === "Assemblies Component") return false;
        if (cat === "Tooling" || cat === "Consumables & Hardware") return true;
        return Boolean(r.isDestructionEligible);
      });
    }

    if (mode === "reusable" || reusableEligibleOnly) {
      // Warehouse stock only — customer free-issue stays on the customer pool (no warehouse return).
      return allRows.filter((r) => isReusableCategoryRow(r) && reusableReturnMax(r) > 0);
    }

    return allRows;
  }, [allRows, mode, reusableEligibleOnly]);
  const totalDestroyed = useMemo(() => rows.reduce((acc, r) => acc + (r.destroyed || 0), 0), [rows]);

  const allCustomerFreeIssueReusable = useMemo(() => {
    if (mode !== "reusable" && !reusableEligibleOnly) return false;
    const eligible = allRows.filter((r) => isReusableCategoryRow(r) && r.remainingOnJob > 0);
    if (eligible.length === 0) return false;
    return eligible.every((r) => reusableReturnMax(r) <= 0);
  }, [allRows, mode, reusableEligibleOnly]);

  const [reusableQty, setReusableQty] = useState<Record<number, string>>(() => {
    const initial: Record<number, string> = {};
    for (const r of allRows) {
      const max = reusableReturnMax(r);
      if (max > 0) {
        initial[r.componentItemId] = String(max);
      }
    }
    return initial;
  });

  // Keep reusableQty prefilled when rows change, preserving any manual user edits
  useEffect(() => {
    setReusableQty((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const r of rows) {
        const max = reusableReturnMax(r);
        if (max > 0 && next[r.componentItemId] === undefined) {
          next[r.componentItemId] = String(max);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [rows]);
  const [destroyedQty, setDestroyedQty] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(false);
  const [destroyDecisionOpen, setDestroyDecisionOpen] = useState(false);
  const [pendingDestroyed, setPendingDestroyed] = useState<DestroyPayloadRow[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 450);
    return () => window.clearTimeout(timer);
  }, []);

  const requestClose = (e: React.MouseEvent<HTMLElement>) => {
    const overlay = e.currentTarget.closest(".cc-overlay");
    if (!overlay) {
      onClose();
      return;
    }
    overlay.classList.add("cc-closing");
    window.setTimeout(onClose, 220);
  };

  const handleSkip = async () => {
    if (!allowSkip) return;
    setSaving(true);
    try {
      if (onSkip) {
        await onSkip();
      } else {
        const res = await jobService.returnAllReusableEligible(job.id);
        toast.success(res.message || "Remaining items returned to stock");
        onSuccess();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to return items to stock");
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async () => {
    if (mode === "reusable") {
      if (!isCompleted) {
        toast.error("Reusable components can only be logged when the job is completed.");
        return;
      }
      const reusable = rows
        .map((row) => {
          const raw = reusableQty[row.componentItemId];
          const qty = Number(
            raw !== undefined && raw !== ""
              ? raw
              : reusableReturnMax(row) > 0
                ? reusableReturnMax(row)
                : 0
          );
          return {
            componentItemId: row.componentItemId,
            quantity: qty,
          };
        })
        .filter((r) => r.quantity > 0);

      if (reusable.length === 0) {
        toast.error("Enter at least one reusable quantity to return");
        return;
      }

      for (const row of reusable) {
        const meta = rows.find((r) => r.componentItemId === row.componentItemId);
        const max = meta ? reusableReturnMax(meta) : 0;
        if (row.quantity > max) {
          toast.error(`Reusable quantity cannot exceed ${max} from warehouse stock on this job.`);
          return;
        }
      }

      setSaving(true);
      try {
        const res = onSubmitReusable
          ? await onSubmitReusable(reusable)
          : await jobService.submitComponentCondition(job.id, { reusable });
        toast.success((res as any)?.message || "Reusable components returned to stock");
        onSuccess();
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Failed to record reusable components");
      } finally {
        setSaving(false);
      }
      return;
    }

    if (isCompleted) {
      toast.error("The job has ended. The destroy task cannot happen at all.");
      return;
    }

    const destroyed = rows
      .map((row) => {
        const qty = Number(destroyedQty[row.componentItemId] || 0);
        if (qty <= 0) return null;
        return {
          componentItemId: row.componentItemId,
          quantity: qty,
          replacementQuantity: 0,
          grnItemId: null,
        };
      })
      .filter(Boolean) as DestroyPayloadRow[];

    if (destroyed.length === 0) {
      toast.error("Enter at least one destroyed quantity");
      return;
    }

    for (const row of destroyed) {
      const meta = rows.find((r) => r.componentItemId === row.componentItemId);
      if (meta && row.quantity > meta.remainingOnJob) {
        toast.error(`Destroyed quantity cannot exceed ${meta.remainingOnJob} still on this job`);
        return;
      }
    }

    // Same as tool breakage: ask Stop vs Continue before recording.
    setPendingDestroyed(destroyed);
    setDestroyDecisionOpen(true);
  };

  const handleExecuteDestroyDecision = async (decision: "stop" | "continue") => {
    if (pendingDestroyed.length === 0) return;
    setSaving(true);
    try {
      const haltJob = decision === "stop";
      const res = await jobService.submitComponentCondition(job.id, {
        destroyed: pendingDestroyed,
        haltJob,
      });
      toast.success(
        res.message ||
          (haltJob
            ? "Destroyed recorded. Operation paused — replacement required."
            : "Destroyed recorded. Operation continues.")
      );
      setDestroyDecisionOpen(false);
      setPendingDestroyed([]);
      if (haltJob && onOpenGrnDetails) {
        onOpenGrnDetails();
      } else {
        onSuccess();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to record destroyed components");
    } finally {
      setSaving(false);
    }
  };

  const headerSubtitle =
    mode === "destroyed"
      ? "Raw Material and Assemblies Component are not available for destruction"
      : "Reusable Tools and Reorderable Hardware & Consumables";

  const categoryBadgeLabel = (cat?: string | null) => {
    const c = String(cat || "").trim();
    if (c === "Tooling") return "Tooling";
    if (c === "Consumables & Hardware") return "Hardware";
    return c || null;
  };

  if (destroyDecisionOpen) {
    const destroyedCount = pendingDestroyed.reduce((s, r) => s + Number(r.quantity || 0), 0);
    return (
      <div className="flex flex-col min-h-0 flex-1 bg-white items-center justify-center p-4">
        <div className="bg-white rounded-2xl max-w-[420px] w-full shadow-xl overflow-hidden flex flex-col border border-gray-100">
          <div
            className="px-5 py-4 flex items-start gap-3"
            style={{ background: "linear-gradient(90deg, #C41E1E 0%, #8B0000 100%)" }}
          >
            <AlertTriangle className="w-6 h-6 text-white shrink-0 mt-0.5" strokeWidth={2} />
            <div className="min-w-0">
              <h3 className="text-lg font-bold text-white leading-tight">Component Destroyed</h3>
              <p className="text-sm text-white/90 mt-0.5">
                {destroyedCount} unit{destroyedCount === 1 ? "" : "s"} marked destroyed — halt or continue?
              </p>
            </div>
          </div>

          <div className="p-4 space-y-3">
            <p className="text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
              Stop pauses machine operations until Assign / PO replacement is arranged. Continue keeps the shop floor
              running and still records the destruction.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleExecuteDestroyDecision("stop")}
                className="group flex items-center gap-2.5 text-left rounded-xl bg-[#FDF2F2] border border-[#F5C2C2] border-l-[3px] border-l-[#A00000] px-3 py-3.5 hover:bg-[#FCE8E8] transition-colors disabled:opacity-60"
              >
                <span className="w-9 h-9 rounded-full bg-[#A00000] text-white flex items-center justify-center shrink-0">
                  <Pause className="w-4 h-4 fill-white" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-[#A00000]">Stop</span>
                  <span className="block text-[11px] text-[#B45454] leading-snug">Pause the operation</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#A00000] shrink-0 opacity-80 group-hover:translate-x-0.5 transition-transform" />
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => handleExecuteDestroyDecision("continue")}
                className="group flex items-center gap-2.5 text-left rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] border-l-[3px] border-l-[#16A34A] px-3 py-3.5 hover:bg-[#E8FCEC] transition-colors disabled:opacity-50"
              >
                <span className="w-9 h-9 rounded-full bg-[#16A34A] text-white flex items-center justify-center shrink-0">
                  <SkipForward className="w-4 h-4 fill-white" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-[#15803D]">Continue</span>
                  <span className="block text-[11px] text-emerald-700/80 leading-snug">Keep running · alert Admin</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#16A34A] shrink-0 opacity-80 group-hover:translate-x-0.5 transition-transform" />
              </button>
            </div>
          </div>

          <div className="px-5 py-3 border-t border-gray-100 flex justify-end gap-3">
            {saving ? (
              <span className="inline-flex items-center gap-1.5 text-sm text-gray-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                Saving…
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDestroyDecisionOpen(false);
                  setPendingDestroyed([]);
                }}
                className="text-sm font-semibold text-gray-500 hover:text-gray-800"
              >
                Back
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-0 flex-1 bg-white">
      <style>{CC_ANIM_CSS}</style>
      {/* Figma red header */}
      <div className="shrink-0 bg-[#A00000] px-6 py-5 flex items-start justify-between gap-3">
        <div className="cc-title min-w-0">
          <h2 className="m-0 text-[18px] font-semibold text-white leading-6 tracking-tight">Component Condition</h2>
          <p className="m-0 mt-1 text-[13px] leading-5 text-white/80">{headerSubtitle}</p>
        </div>
        <button
          type="button"
          onClick={requestClose}
          className="text-white/90 hover:text-white p-1 rounded-lg hover:bg-white/10 shrink-0"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="cc-body flex-1 overflow-y-auto px-6 py-5 space-y-4" data-loading={!ready}>
        {!ready && (
          <div className="cc-skel space-y-4" aria-hidden="true">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="cc-shimmer h-[52px]" />
              <div className="cc-shimmer h-[52px]" />
            </div>
            <div className="cc-shimmer h-16" />
            <div className="cc-shimmer h-20" />
            <div className="cc-shimmer h-28" />
          </div>
        )}
        {/* Mode tabs */}
        <div className={`grid gap-2.5 ${hasDestructionEligible ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}>
          <button
            type="button"
            onClick={() => {
              if (!isCompleted) {
                toast.error("Reusable section is locked. It will only unlock when the job is completed.");
                return;
              }
              setMode("reusable");
            }}
            className={`min-h-[52px] flex items-center justify-center gap-1 px-4 py-2 rounded-[10px] text-[13px] leading-5 font-semibold border text-center transition-colors ${
              mode === "reusable"
                ? "bg-[#ecfdf5] border-[#86efac] text-[#047857]"
                : "bg-[#f5f5f5] border-[#e5e5e7] text-[#6b6b70] hover:bg-[#efefef]"
            } ${!isCompleted ? "opacity-55 cursor-not-allowed" : ""}`}
          >
            Reusable (Tools, Hardware & Consumables)
            {!isCompleted ? " (Locked)" : ""}
          </button>
          {hasDestructionEligible && (
            <button
              type="button"
              onClick={() => {
                if (isCompleted) {
                  toast.error("The job has ended. The destroy task cannot happen at all.");
                  return;
                }
                setMode("destroyed");
              }}
              className={`min-h-[52px] flex items-center justify-center gap-1 px-4 py-2 rounded-[10px] text-[13px] leading-5 font-semibold border text-center transition-colors ${
                mode === "destroyed"
                  ? "bg-[#fdecec] border-[#A00000] text-[#A00000]"
                  : "bg-[#f5f5f5] border-[#e5e5e7] text-[#6b6b70] hover:bg-[#efefef]"
              } ${isCompleted ? "opacity-55 cursor-not-allowed" : ""}`}
            >
              Destroyed (Tools, Hardware & Consumables)
              {isCompleted ? " (Locked)" : ""}
            </button>
          )}
        </div>

        {!isCompleted && mode === "reusable" && (
          <div className="p-3 bg-[#fffbeb] border border-[#fde68a] rounded-[12px] text-[#92400e] text-[13px] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Reusable components can only be logged when the job is completed.
          </div>
        )}
        {isCompleted && mode === "destroyed" && (
          <div className="p-3 bg-[#fffbeb] border border-[#fde68a] rounded-[12px] text-[#92400e] text-[13px] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            This job has ended. The destroy task cannot happen.
          </div>
        )}

        {totalDestroyed > 0 && (onOpenGrnDetails || onNavigateToRouting) && (
          <div className="px-4 py-3 bg-[#fdf3f3] border border-[#f1cccc] rounded-[10px] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle className="w-4 h-4 text-[#A00000] shrink-0" />
              <div>
                <p className="m-0 text-[13px] leading-5 font-semibold text-[#7a1a1a]">
                  {totalDestroyed} destroyed component{totalDestroyed > 1 ? "s" : ""} recorded
                </p>
                <p className="m-0 text-[12px] leading-4 text-[#8a4b4b]">
                  Assign replacement stock and resolve the operation from View GRN details.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenGrnDetails || onNavigateToRouting}
              className="shrink-0 inline-flex items-center gap-1.5 h-9 px-4 bg-[#A00000] text-white text-[13px] font-semibold rounded-full hover:bg-[#8A0E1A]"
            >
              View GRN details →
            </button>
          </div>
        )}

        {rows.length === 0 ? (
          <div className="rounded-[12px] border border-dashed border-[#d1d1d6] bg-[#fafafa] p-8 text-center text-[13px] text-[#8a8a90]">
            {mode === "destroyed"
              ? "No Tooling or Consumables & Hardware allocated on this job. (Raw Material and Assemblies Component cannot be destroyed during a job)."
              : mode === "reusable" && allCustomerFreeIssueReusable
                ? "All reusable materials on this job were customer free-issue (or Blank PO). Nothing needs returning to warehouse stock — you can close this step."
                : mode === "reusable"
                  ? "No warehouse reusable stock to return. Only Tooling (Reusable = Yes) and Consumables & Hardware (Reorder = Yes) from warehouse assignments appear here."
                  : "No allocated components found for this job. Allocate resources first to manage component condition."}
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[42vh] overflow-y-auto">
            {rows.map((row) => {
              const badge = categoryBadgeLabel(row.inventoryCategory);
              const reusableMax = reusableReturnMax(row);
              return (
                <div
                  key={row.componentItemId}
                  className="bg-white border border-[#e8e8e8] rounded-[10px] px-4 py-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-[10px] bg-[#f4f4f5] flex items-center justify-center shrink-0">
                      <Package className="w-5 h-5 text-[#6b6b70]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="m-0 text-[14px] leading-5 font-semibold text-[#1c1c1e] truncate">
                          {row.componentItemName}
                        </p>
                        {badge ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] leading-4 font-semibold bg-[#fdecec] text-[#A00000]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#A00000]" />
                            {badge}
                          </span>
                        ) : null}
                      </div>
                      <p className="m-0 mt-1.5 text-[12px] leading-4 tabular-nums text-[#71717a]">
                        On job: <strong className="text-[#1c1c1e]">{row.remainingOnJob}</strong>
                        {row.requiredOnJob > 0 ? (
                          <>
                            {" "}
                            | BOM Required: <strong className="text-[#1c1c1e]">{row.requiredOnJob}</strong>
                          </>
                        ) : null}
                        {row.returnedReusable > 0 ? (
                          <>
                            {" "}
                            | Returned: <strong className="text-[#047857]">{row.returnedReusable}</strong>
                          </>
                        ) : null}
                        {row.destroyed > 0 ? (
                          <>
                            {" "}
                            | Destroyed: <strong className="text-[#A00000]">{row.destroyed}</strong>
                          </>
                        ) : null}
                      </p>
                      {mode === "reusable" && Number(row.customerRemainingOnJob) > 0 ? (
                        <p className="text-[11px] text-[#c47a00] mt-1">
                          Customer free-issue on job: <strong>{row.customerRemainingOnJob}</strong> (not returned to
                          warehouse)
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="sm:border-l sm:border-[#ececee] sm:pl-4 sm:self-stretch flex flex-col justify-center shrink-0 w-full sm:w-[180px]">
                    {mode === "reusable" ? (
                      reusableMax > 0 ? (
                        <div>
                          <p className="text-[12px] font-semibold text-[#1c1c1e]">Reusable quantity</p>
                          <p className="text-[11px] text-[#8a8a90] mb-1.5">Max {reusableMax} on job</p>
                          <input
                            type="number"
                            min={0}
                            max={reusableMax}
                            value={reusableQty[row.componentItemId] ?? String(reusableMax)}
                            onChange={(e) =>
                              setReusableQty((prev) => ({
                                ...prev,
                                [row.componentItemId]: clampQtyInput(e.target.value, reusableMax),
                              }))
                            }
                            className="w-full rounded-[10px] border border-[#d9d9d9] bg-white px-3 py-2 text-[13px] tabular-nums text-[#1c1c1e] focus:outline-none focus:ring-2 focus:ring-[#A00000]/20"
                            placeholder="0"
                          />
                        </div>
                      ) : row.returnedReusable > 0 ? (
                        <div className="inline-flex items-center gap-1.5 text-[12px] text-[#047857] font-medium">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          {row.returnedReusable} returned
                        </div>
                      ) : (
                        <p className="m-0 text-[12px] text-center text-[#8a8a90]">Nothing left to return</p>
                      )
                    ) : row.remainingOnJob <= 0 ? (
                      <p className="m-0 text-[12px] text-center text-[#8a8a90]">Nothing left to destroy</p>
                    ) : (
                      <div>
                        <p className="text-[12px] font-semibold text-[#1c1c1e]">Destroyed quantity</p>
                        <p className="text-[11px] text-[#8a8a90] mb-1.5">Max {row.remainingOnJob} on job</p>
                        <input
                          type="number"
                          min={0}
                          max={row.remainingOnJob}
                          value={destroyedQty[row.componentItemId] ?? "0"}
                          onChange={(e) =>
                            setDestroyedQty((prev) => ({
                              ...prev,
                              [row.componentItemId]: clampQtyInput(e.target.value, row.remainingOnJob),
                            }))
                          }
                          className="w-full rounded-[10px] border border-[#d9d9d9] bg-white px-3 py-2 text-[13px] tabular-nums text-[#1c1c1e] focus:outline-none focus:ring-2 focus:ring-[#A00000]/20"
                          placeholder="0"
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {history.length > 0 ? (
          <div className="rounded-[10px] border border-[#e8e8e8] bg-white overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[#f0f0f0] bg-[#fafafa]">
              <History className="w-4 h-4 text-[#6b6b70]" />
              <p className="m-0 text-[13px] font-semibold text-[#1c1c1e]">History</p>
            </div>
            <div className="max-h-[160px] overflow-y-auto divide-y divide-[#f0f0f2]">
              {history.map((entry: JobComponentConditionHistoryEntry) => (
                <div key={entry.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="m-0 text-[13px] leading-5 font-medium text-[#1c1c1e]">
                      {entry.quantity} × {entry.itemName}
                    </p>
                    <p className="m-0 text-[12px] leading-4 text-[#8a8a90]">{formatHistoryDate(entry.createdAt)}</p>
                  </div>
                  <span
                    className={`shrink-0 inline-flex px-2 py-0.5 rounded-full text-[11px] leading-4 font-semibold uppercase tracking-wide ${
                      entry.conditionType === "reusable"
                        ? "bg-[#ecfdf5] text-[#047857]"
                        : "bg-[#fdecec] text-[#A00000]"
                    }`}
                  >
                    {entry.conditionType}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <div className="shrink-0 flex items-center justify-between gap-3 px-6 py-4 border-t border-[#f0f0f0] bg-white">

        <div className="flex items-center gap-2.5 ml-auto">
          {allowSkip && mode === "reusable" ? (
            <button
              type="button"
              onClick={handleSkip}
              disabled={saving}
              className="px-4 py-2.5 text-[13px] font-semibold text-[#92400e] bg-[#fffbeb] hover:bg-[#fef3c7] border border-[#fde68a] rounded-[10px] disabled:opacity-50"
            >
              {skipLabel}
            </button>
          ) : null}
          <button
            type="button"
            onClick={requestClose}
            className="h-10 px-5 text-[13px] font-semibold text-[#3f3f46] bg-white border border-[#d9d9d9] hover:border-[#A00000] hover:text-[#A00000] rounded-full"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => handleSubmit()}
            disabled={
              saving ||
              rows.length === 0 ||
              (mode === "reusable" && rows.every((r) => r.remainingOnJob <= 0))
            }
            className="inline-flex items-center gap-2 h-10 px-5 bg-[#A00000] text-white text-[13px] font-semibold rounded-full hover:bg-[#8A0E1A] disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {mode === "reusable"
              ? rows.length > 0 && rows.every((r) => r.remainingOnJob <= 0)
                ? "All Returned"
                : "Return to Stock"
              : "Record Destruction"}
          </button>
        </div>
      </div>
    </div>
  );
};
