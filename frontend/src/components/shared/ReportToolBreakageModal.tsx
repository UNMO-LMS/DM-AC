import React, { useEffect, useMemo, useState } from "react";
import { X, Hammer, AlertTriangle, Loader2, Info, Pause, SkipForward, ChevronRight } from "lucide-react";
import toast from "react-hot-toast";
import { machinistPortalService } from "../../api/machinistPortalService";

interface ToolOption {
  componentItemId: number;
  componentItemName: string;
  requiredQuantity: number;
  availableQuantity: number;
  itemCategory?: string | null;
  availabilitySource?: "customer_free_issue_grn" | "warehouse";
  isFreeIssue?: boolean;
}

interface Props {
  assignmentId: number;
  assignment: any;
  isFreeIssue?: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const ReportToolBreakageModal: React.FC<Props> = ({
  assignmentId,
  assignment,
  isFreeIssue = false,
  onClose,
  onSuccess,
}) => {
  const [toolOptions, setToolOptions] = useState<ToolOption[]>([]);
  const [loadingTools, setLoadingTools] = useState(true);
  const [selectedToolItemId, setSelectedToolItemId] = useState<number | null>(null);
  const [brokenQuantity, setBrokenQuantity] = useState<number | "">("");
  const [toolBreakageNotes, setToolBreakageNotes] = useState("");
  const [toolBreakageSubmitting, setToolBreakageSubmitting] = useState(false);
  const [toolBreakageDecisionPromptOpen, setToolBreakageDecisionPromptOpen] = useState(false);
  const [checkingToolStock, setCheckingToolStock] = useState(false);
  const [toolStockInfo, setToolStockInfo] = useState<{
    qtyOnHand: number;
    qtyAvailable: number;
    remainingAllocated: number;
    isSingleQuantityOrOutOfStock: boolean;
    canContinueWithBackup: boolean;
    isFreeIssueJob?: boolean;
    isFreeIssueComponent?: boolean;
    availabilitySource?: "customer_free_issue_grn" | "warehouse";
  } | null>(null);

  const freeIssueJob = Boolean(
    isFreeIssue ||
      assignment?.job?.item?.free_issue ||
      assignment?.job?.sourceType === "free_issue"
  );

  useEffect(() => {
    let cancelled = false;
    const loadTools = async () => {
      setLoadingTools(true);
      try {
        const fromApi = await machinistPortalService.getReportableTools(assignmentId);
        if (cancelled) return;
        const isEligibleBreakageItem = (c: ToolOption) => {
          const cat = String(c.itemCategory || "").trim();
          if (cat === "Raw Material" || cat === "Assemblies Component") return false;
          if (cat === "Tooling" || cat === "Consumables & Hardware") return true;
          return (c as any).tags?.some((t: string) => /tool|consumable|hardware/i.test(t));
        };
        if (fromApi.tools.length > 0) {
          setToolOptions(fromApi.tools.filter(isEligibleBreakageItem));
          return;
        }
        const fromAssignment = (assignment?.component_availability?.components ?? []) as ToolOption[];
        setToolOptions(fromAssignment.filter((c) => c.componentItemId && isEligibleBreakageItem(c)));
      } catch {
        if (!cancelled) {
          const isEligibleBreakageItem = (c: ToolOption) => {
            const cat = String(c.itemCategory || "").trim();
            if (cat === "Raw Material" || cat === "Assemblies Component") return false;
            if (cat === "Tooling" || cat === "Consumables & Hardware") return true;
            return (c as any).tags?.some((t: string) => /tool|consumable|hardware/i.test(t));
          };
          const fromAssignment = (assignment?.component_availability?.components ?? []) as ToolOption[];
          setToolOptions(fromAssignment.filter((c) => c.componentItemId && isEligibleBreakageItem(c)));
        }
      } finally {
        if (!cancelled) setLoadingTools(false);
      }
    };
    void loadTools();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentId]);

  const selectedComponent = useMemo(
    () => toolOptions.find((c) => c.componentItemId === selectedToolItemId) ?? null,
    [toolOptions, selectedToolItemId]
  );

  const selectedIsFreeIssue = Boolean(
    selectedComponent?.isFreeIssue ||
      selectedComponent?.availabilitySource === "customer_free_issue_grn" ||
      toolStockInfo?.isFreeIssueComponent ||
      toolStockInfo?.isFreeIssueJob ||
      toolStockInfo?.availabilitySource === "customer_free_issue_grn" ||
      (freeIssueJob && selectedToolItemId)
  );

  const handleSelectTool = async (itemId: number | null) => {
    setSelectedToolItemId(itemId);
    if (!itemId) {
      setToolStockInfo(null);
      return;
    }
    setCheckingToolStock(true);
    try {
      const stock = await machinistPortalService.checkToolStock(assignmentId, itemId);
      setToolStockInfo(stock);
    } catch {
      setToolStockInfo(null);
    } finally {
      setCheckingToolStock(false);
    }
  };

  const allocatedCap = toolStockInfo
    ? Math.max(0, Math.floor(Number(toolStockInfo.remainingAllocated) || 0))
    : null;

  useEffect(() => {
    if (allocatedCap == null) return;
    setBrokenQuantity((prev) => {
      if (prev === "") return prev;
      const n = Math.floor(Number(prev) || 0);
      if (n <= allocatedCap) return n;
      return allocatedCap > 0 ? allocatedCap : "";
    });
  }, [allocatedCap, selectedToolItemId]);

  const qtyNum = Number(brokenQuantity) || 0;

  const handleSubmitToolBreakageForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedToolItemId) {
      toast.error("Please select the broken tool");
      return;
    }
    if (allocatedCap == null) {
      toast.error("Wait until the allocated quantity is loaded");
      return;
    }
    if (allocatedCap < 1) {
      toast.error("Nothing is allocated for this item on the job, so it cannot be marked destroyed.");
      return;
    }
    if (qtyNum < 1) {
      toast.error("Enter quantity damaged");
      return;
    }
    if (qtyNum > allocatedCap) {
      toast.error(`Only ${allocatedCap} allocated. Destroyed quantity cannot be higher than that.`);
      return;
    }
    setToolBreakageDecisionPromptOpen(true);
  };

  const handleExecuteToolDecision = async (decision: "stop" | "continue") => {
    const toolName = selectedComponent?.componentItemName || "Tool";
    setToolBreakageSubmitting(true);
    try {
      await machinistPortalService.reportToolBreakage(assignmentId, {
        componentItemId: selectedToolItemId || undefined,
        toolName,
        brokenQuantity: qtyNum,
        notes: toolBreakageNotes,
        userDecision: decision,
      });
      toast.success(
        decision === "stop" ? "Operation paused. Tool breakage logged." : "Breakage logged. Operation continues."
      );
      setToolBreakageDecisionPromptOpen(false);
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to log breakage");
    } finally {
      setToolBreakageSubmitting(false);
    }
  };

  const maxAllowedQuantity = allocatedCap == null ? undefined : allocatedCap;

  const inputClass =
    "w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500 bg-white text-gray-900 placeholder:text-gray-400";

  if (toolBreakageDecisionPromptOpen) {
    const continueDisabled =
      toolBreakageSubmitting ||
      (!selectedIsFreeIssue && Boolean(toolStockInfo?.isSingleQuantityOrOutOfStock)) ||
      (selectedIsFreeIssue && Number(toolStockInfo?.remainingAllocated ?? 0) < qtyNum);

    return (
      <div className="fixed inset-0 z-[9990] bg-black/50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl max-w-[420px] w-full shadow-xl overflow-hidden flex flex-col">
          {/* Red gradient header */}
          <div
            className="px-5 py-4 flex items-start gap-3"
            style={{ background: "linear-gradient(90deg, #C41E1E 0%, #8B0000 100%)" }}
          >
            <AlertTriangle className="w-6 h-6 text-white shrink-0 mt-0.5" strokeWidth={2} />
            <div className="min-w-0">
              <h3 className="text-lg font-bold text-white leading-tight">Tool Breakage</h3>
              <p className="text-sm text-white/90 mt-0.5">
                A tool breakage has been recorded
                {selectedIsFreeIssue ? " (free issue)" : " (in-house)"}
              </p>
            </div>
          </div>

          <div className="p-4 space-y-3">
            {(!selectedIsFreeIssue && toolStockInfo?.isSingleQuantityOrOutOfStock) ||
            (selectedIsFreeIssue && Number(toolStockInfo?.remainingAllocated ?? 0) < qtyNum) ? (
              <p className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {selectedIsFreeIssue
                  ? "Only allocated customer material can be destroyed. Ask Admin to allocate first, or Stop."
                  : "No warehouse backup — continuing may be blocked."}
              </p>
            ) : null}

            <div className="grid grid-cols-2 gap-3">
              {/* Stop */}
              <button
                type="button"
                disabled={toolBreakageSubmitting}
                onClick={() => handleExecuteToolDecision("stop")}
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

              {/* Continue */}
              <button
                type="button"
                disabled={continueDisabled}
                onClick={() => handleExecuteToolDecision("continue")}
                className="group flex items-center gap-2.5 text-left rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] border-l-[3px] border-l-[#16A34A] px-3 py-3.5 hover:bg-[#E8FCEC] transition-colors disabled:opacity-50"
              >
                <span className="w-9 h-9 rounded-full bg-[#16A34A] text-white flex items-center justify-center shrink-0">
                  <SkipForward className="w-4 h-4 fill-white" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-[#15803D]">Continue</span>
                  <span className="block text-[11px] text-[#4ADE80]/70 leading-snug text-emerald-700/80">
                    {selectedIsFreeIssue ? "Keep running · alert Admin" : "Run the replacement"}
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#16A34A] shrink-0 opacity-80 group-hover:translate-x-0.5 transition-transform" />
              </button>
            </div>
          </div>

          <div className="px-5 py-3 border-t border-gray-100 flex justify-end">
            <button
              type="button"
              onClick={() => setToolBreakageDecisionPromptOpen(false)}
              disabled={toolBreakageSubmitting}
              className="text-sm font-semibold text-gray-500 hover:text-gray-800"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[9990] bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-gray-100 flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#A00000] text-white flex items-center justify-center shrink-0">
              <Hammer className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-gray-900">Report Tool Breakage</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-gray-500 hover:text-gray-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmitToolBreakageForm} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-gray-900 mb-1.5">Select Broken Tool</label>
            {loadingTools ? (
              <div className={`${inputClass} flex items-center gap-2 text-gray-500`}>
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading…
              </div>
            ) : toolOptions.length > 0 ? (
              <select
                value={selectedToolItemId || ""}
                onChange={(e) => {
                  const val = e.target.value;
                  void handleSelectTool(val ? Number(val) : null);
                }}
                className={inputClass}
                required
              >
                <option value="">Select tool or component</option>
                {toolOptions.map((comp) => {
                  const fi = Boolean(
                    comp.isFreeIssue || comp.availabilitySource === "customer_free_issue_grn" || freeIssueJob
                  );
                  return (
                    <option key={comp.componentItemId} value={comp.componentItemId}>
                      {comp.componentItemName}
                      {fi ? " (Free Issue)" : " (In-House)"}
                    </option>
                  );
                })}
              </select>
            ) : (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                No tools found for this job. Ask Admin to add tools to the BOM.
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-900 mb-1.5">Quantity Damaged</label>
            <input
              type="number"
              min={allocatedCap && allocatedCap > 0 ? 1 : 0}
              max={maxAllowedQuantity}
              value={brokenQuantity}
              disabled={!selectedToolItemId || checkingToolStock || allocatedCap === 0}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "") {
                  setBrokenQuantity("");
                  return;
                }
                const n = Math.floor(Number(v));
                if (!Number.isFinite(n)) return;
                const maxVal = allocatedCap == null ? 0 : allocatedCap;
                if (maxVal < 1) {
                  setBrokenQuantity("");
                  return;
                }
                setBrokenQuantity(Math.min(Math.max(1, n), maxVal));
              }}
              placeholder={
                !selectedToolItemId
                  ? "Select an item first"
                  : checkingToolStock
                    ? "Checking allocated quantity…"
                    : allocatedCap === 0
                      ? "Nothing allocated"
                      : `Up to ${allocatedCap} allocated`
              }
              className={inputClass}
              required
            />
            {selectedToolItemId && !checkingToolStock && allocatedCap != null ? (
              <p className={`text-xs mt-1.5 ${allocatedCap < 1 ? "text-red-700" : "text-gray-500"}`}>
                {allocatedCap < 1
                  ? "No quantity is allocated for this item. You cannot destroy more than what is on the job."
                  : `Maximum destroyed quantity is ${allocatedCap} — the quantity allocated on this job.`}
              </p>
            ) : null}
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-900 mb-1.5">Breakage Reason (Optional)</label>
            <textarea
              rows={3}
              value={toolBreakageNotes}
              onChange={(e) => setToolBreakageNotes(e.target.value)}
              placeholder="e.g. Cutting edge chipped during operation..."
              className={`${inputClass} resize-none`}
            />
          </div>

          {checkingToolStock ? (
            <div className="flex items-center gap-2 text-xs text-gray-500 px-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Checking stock…
            </div>
          ) : selectedToolItemId ? (
            selectedIsFreeIssue ? (
              <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-[#FDF2F2] border border-[#F5C2C2] text-[#8A0000] text-sm">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#A00000]" />
                <span>This tool is supplied by the customer</span>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-sm">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-700" />
                <span>
                  This tool is in-house warehouse stock
                  {toolStockInfo?.isSingleQuantityOrOutOfStock
                    ? " — no backup available (may halt operation)"
                    : toolStockInfo
                      ? ` — warehouse available: ${toolStockInfo.qtyAvailable}`
                      : ""}
                </span>
              </div>
            )
          ) : freeIssueJob ? (
            <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-[#FDF2F2] border border-[#F5C2C2] text-[#8A0000] text-sm">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#A00000]" />
              <span>This is a free-issue job — select a customer-supplied tool above</span>
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={toolBreakageSubmitting}
              className="px-5 py-2.5 rounded-lg border border-gray-300 text-sm font-semibold text-gray-800 bg-white hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={toolBreakageSubmitting || loadingTools || !selectedToolItemId}
              className="px-5 py-2.5 rounded-lg bg-[#A00000] hover:bg-[#8A0000] text-white text-sm font-semibold disabled:opacity-50"
            >
              {toolBreakageSubmitting ? <Loader2 className="w-4 h-4 animate-spin inline" /> : null}{" "}
              Continue to Decision
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
