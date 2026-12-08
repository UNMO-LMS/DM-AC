import React, { useState, useEffect } from "react";
import { CheckCircle2, PackagePlus, X, AlertTriangle, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { machinistPortalService } from "../../api/machinistPortalService";
import { jobService } from "../../api/jobService";
import type { ToolBreakageReport } from "../../types/machinist.types";
import type { JobComponentBreakdown } from "../../types/job.types";
import { showConfirmModal } from "../ui/ConfirmModal";

import {
  buildRemainingJobMaterialPoLines,
  openJobPurchaseOrderDraft,
} from "../../lib/jobPurchaseOrderDraft";

interface ResolveToolBreakageModalProps {
  assignmentId: number;
  jobId: number | string;
  jobNumber?: string;
  toolBreakageBlock?: ToolBreakageReport | null;
  isFreeIssue?: boolean;
  customerId?: number;
  customerName?: string | null;
  salesOrderId?: number | null;
  componentBreakdown?: JobComponentBreakdown[];
  onClose: () => void;
  onSuccess: () => void;
}

export const ResolveToolBreakageModal: React.FC<ResolveToolBreakageModalProps> = ({
  assignmentId,
  jobId,
  jobNumber,
  toolBreakageBlock,
  isFreeIssue,
  customerId,
  customerName,
  salesOrderId,
  componentBreakdown,
  onClose,
  onSuccess,
}) => {
  const [toolBlockReplacementNotes, setToolBlockReplacementNotes] = useState("");
  const [resolvingToolBlock, setResolvingToolBlock] = useState(false);
  const [resolveCheckingStock, setResolveCheckingStock] = useState(false);

  const [showEmailForm, setShowEmailForm] = useState(false);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");

  const [showReceiveForm, setShowReceiveForm] = useState(false);
  const [receiveDate, setReceiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [receiveNotes, setReceiveNotes] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  /** Prefer live stock API flag when prop is missing (e.g. scheduling board). */
  const [detectedFreeIssue, setDetectedFreeIssue] = useState(Boolean(isFreeIssue));
  const effectiveFreeIssue = Boolean(isFreeIssue) || detectedFreeIssue;

  const [itemsToResolve, setItemsToResolve] = useState<Array<{
    itemId: number;
    itemName: string;
    requiredQty: number;
    allocatedOnJob: number;
    freeIssueGrnRemaining: number;
    blankPoGrnRemaining: number;
    replacementReceivedPendingAllocation: number;
    totalAvailable: number;
    pendingBlankPoQty: number;
    replacementResolved: boolean;
    isFreeIssueGrn?: boolean;
  }>>([]);

  const openBlankPo = (item: {
    itemId: number;
    itemName: string;
    requiredQty: number;
    pendingBlankPoQty: number;
  }) => {
    if (item.pendingBlankPoQty <= 0) {
      toast("A Blank PO already covers this replacement (or none is pending). Open the job to review.", {
        icon: "ℹ️",
      });
      return;
    }
    const shortageQty = Math.max(1, item.pendingBlankPoQty || item.requiredQty);
    openJobPurchaseOrderDraft({
      jobId,
      jobNumber,
      quantity: shortageQty,
      salesOrderId,
      is_free_issue: true,
      isReplacement: true,
      customer_id: customerId ?? null,
      customer_name: customerName ?? null,
      shortageLines: [
        {
          componentItemId: item.itemId,
          componentName: item.itemName,
          quantity: shortageQty,
          unitPrice: 0,
        },
      ],
    });
  };

  const openVendorPo = async (item: {
    itemId: number;
    itemName: string;
    requiredQty: number;
  }) => {
    try {
      const job = await jobService.getById(jobId);
      const remaining = buildRemainingJobMaterialPoLines(job);
      const line = remaining.find((l) => Number(l.componentItemId) === Number(item.itemId));
      if (!line || line.quantity <= 0) {
        toast("This shortage is already covered by an open PO or on-job allocation.", {
          icon: "ℹ️",
        });
        return;
      }
      const linkedPos =
        (job as any).job_linked_purchase_orders || (job as any).linked_purchase_orders || [];
      const proceed = () => {
        openJobPurchaseOrderDraft({
          jobId,
          jobNumber: jobNumber || (job as any).job_number,
          parentItemTitle: (job as any).item_title ?? null,
          quantity: line.quantity,
          salesOrderId: salesOrderId ?? (job as any).sales_order_id ?? null,
          isReplacement: true,
          shortageLines: [line],
          componentName: line.componentName,
        });
      };
      if (Array.isArray(linkedPos) && linkedPos.length > 0) {
        showConfirmModal({
          title: "Purchase order already linked?",
          message: `This job already has ${linkedPos.length} linked purchase order${
            linkedPos.length === 1 ? "" : "s"
          }. Create another PO for the remaining shortage?`,
          confirmText: "Create PO",
          onConfirm: proceed,
        });
        return;
      }
      proceed();
    } catch {
      openJobPurchaseOrderDraft({
        jobId,
        jobNumber,
        quantity: Math.max(1, item.requiredQty),
        salesOrderId,
        isReplacement: true,
        shortageLines: [
          {
            componentItemId: item.itemId,
            componentName: item.itemName,
            quantity: Math.max(1, item.requiredQty),
          },
        ],
        componentName: item.itemName,
      });
    }
  };

  // Stabilize references that might change on parent re-renders (like 15s polling)
  const toolBreakageBlockStr = JSON.stringify(toolBreakageBlock || null);
  const componentBreakdownStr = JSON.stringify(componentBreakdown || []);

  useEffect(() => {
    setDetectedFreeIssue(Boolean(isFreeIssue));
  }, [isFreeIssue]);

  useEffect(() => {
    let isMounted = true;
    const fetchStock = async () => {
      setResolveCheckingStock(true);
      try {
        let requiredItems: Array<{ itemId: number; itemName: string; requiredQty: number }> = [];

        if (toolBreakageBlock?.shortageItems && toolBreakageBlock.shortageItems.length > 0) {
          requiredItems = toolBreakageBlock.shortageItems.map((item) => ({
            itemId: item.componentItemId,
            itemName: item.componentName,
            requiredQty: item.quantity,
          }));
        } else if (toolBreakageBlock?.toolItemId) {
          requiredItems = [{
            itemId: toolBreakageBlock.toolItemId,
            itemName: toolBreakageBlock.toolName,
            requiredQty: toolBreakageBlock.brokenQuantity || 1,
          }];
        }

        const itemsWithStock: typeof itemsToResolve = [];
        const parsedBreakdown = JSON.parse(componentBreakdownStr);
        let sawFreeIssue = Boolean(isFreeIssue);

        for (const item of requiredItems) {
          const breakdownRow = parsedBreakdown?.find((c: any) => c.componentItemId === item.itemId);
          const breakdownGrnRemaining = Number(breakdownRow?.freeIssueGrnRemainingQty ?? 0);
          const breakdownBlankPoRemaining = Number(breakdownRow?.blankPoGrnRemainingQty ?? 0);
          const breakdownAllocatable = Number(breakdownRow?.replacementReceivedPendingAllocation ?? 0);

          try {
            const stock = await machinistPortalService.checkToolStock(assignmentId, item.itemId);
            if ((stock as any).isFreeIssueJob) sawFreeIssue = true;
            const allocatedOnJob = Number(
              (stock as any).allocatedOnJob ?? (stock as any).remainingAllocated ?? 0
            );
            const freeIssueGrnRemaining = Number((stock as any).freeIssueGrnRemaining ?? 0);
            const blankPoGrnRemaining = Number(
              (stock as any).blankPoGrnRemaining ?? breakdownBlankPoRemaining
            );
            const replacementReceivedPendingAllocation = Number(
              (stock as any).replacementReceivedPendingAllocation ?? breakdownAllocatable
            );
            const useFi = sawFreeIssue || Boolean(isFreeIssue);
            const totalAvailable = useFi
              ? Number(
                  (stock as any).qtyAvailable ??
                    allocatedOnJob + freeIssueGrnRemaining + blankPoGrnRemaining
                )
              : Number(stock.qtyAvailable || 0);

            itemsWithStock.push({
              itemId: item.itemId,
              itemName: stock.itemName || item.itemName,
              requiredQty: item.requiredQty,
              allocatedOnJob,
              freeIssueGrnRemaining,
              blankPoGrnRemaining,
              replacementReceivedPendingAllocation,
              totalAvailable,
              pendingBlankPoQty: Number((stock as any).pendingBlankPoQty ?? 0),
              replacementResolved: Boolean((stock as any).replacementResolved),
              isFreeIssueGrn: useFi,
            });
          } catch {
            itemsWithStock.push({
              itemId: item.itemId,
              itemName: item.itemName,
              requiredQty: item.requiredQty,
              allocatedOnJob: 0,
              freeIssueGrnRemaining: breakdownGrnRemaining,
              blankPoGrnRemaining: 0,
              replacementReceivedPendingAllocation: 0,
              totalAvailable: Boolean(isFreeIssue) ? breakdownGrnRemaining : 0,
              pendingBlankPoQty: 0,
              replacementResolved: false,
              isFreeIssueGrn: Boolean(isFreeIssue),
            });
          }
        }

        if (isMounted) {
          if (sawFreeIssue) setDetectedFreeIssue(true);
          setItemsToResolve(itemsWithStock);
        }
      } finally {
        if (isMounted) {
          setResolveCheckingStock(false);
        }
      }
    };

    fetchStock();

    if (customerId) {
      import("../../api/quotationService").then((mod) => {
        mod.quotationService.getCustomer(customerId).then((c: any) => {
          if (!isMounted) return;
          if (c?.email) {
            setCustomerEmail(c.email);
          } else if (c?.customer_email) {
            setCustomerEmail(c.customer_email);
          }
        });
      });
    }
    return () => {
      isMounted = false;
    };
  }, [assignmentId, toolBreakageBlockStr, customerId, isFreeIssue, componentBreakdownStr]);

  const itemHasEnough = (item: (typeof itemsToResolve)[0]) => {
    if (effectiveFreeIssue) {
      if (item.allocatedOnJob >= item.requiredQty) return true;
      return item.replacementReceivedPendingAllocation > 0;
    }
    return item.allocatedOnJob >= item.requiredQty || item.totalAvailable >= item.requiredQty;
  };

  const allStockAvailable =
    itemsToResolve.length > 0 && itemsToResolve.every((item) => itemHasEnough(item));

  const allAlreadyOnJob =
    itemsToResolve.length > 0 &&
    itemsToResolve.every((item) => item.allocatedOnJob >= item.requiredQty);

  const missingItems = itemsToResolve.filter((item) => !itemHasEnough(item));

  const needsBlankPo = (item: (typeof itemsToResolve)[0]) =>
    effectiveFreeIssue &&
    item.pendingBlankPoQty > 0 &&
    item.allocatedOnJob < item.requiredQty &&
    item.blankPoGrnRemaining <= 0 &&
    item.freeIssueGrnRemaining < item.requiredQty;

  const handleRequestCustomerReplacement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailSubject || !emailBody) {
      toast.error("Please fill in email subject and body.");
      return;
    }
    setResolvingToolBlock(true);
    try {
      const res = await (machinistPortalService as any).requestCustomerReplacement(assignmentId, {
        emailSubject,
        emailBody,
        toEmail: customerEmail || "",
        toolName: toolBreakageBlock?.toolName || "Material",
        toolId: toolBreakageBlock?.toolItemId || 0,
      });
      toast.success(res.message || "Email request sent.");
      setShowEmailForm(false);
      onSuccess();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to send email request");
    } finally {
      setResolvingToolBlock(false);
    }
  };

  const handleReceiveCustomerReplacement = async (e: React.FormEvent) => {
    e.preventDefault();
    setResolvingToolBlock(true);
    try {
      const replacements = itemsToResolve.map((item) => ({
        replacementItemId: item.itemId,
        replacementQuantity: item.requiredQty,
      }));
      const res = await (machinistPortalService as any).receiveCustomerReplacement(assignmentId, {
        receiveDate,
        receiveNotes,
        replacements,
        quantityReceived: 1,
        toolId: toolBreakageBlock?.toolItemId || 0,
      });
      toast.success(res.message || "Free Issue items received.");
      setShowReceiveForm(false);
      onSuccess();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to receive replacement");
    } finally {
      setResolvingToolBlock(false);
    }
  };

  const handleResolveToolBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (itemsToResolve.length === 0) return;

    if (!allStockAvailable) {
      toast.error(
        effectiveFreeIssue
          ? "Replacement not ready yet. Receive the Blank PO or customer GRN first, then unlock the operation."
          : "Insufficient stock for one or more items."
      );
      return;
    }

    setResolvingToolBlock(true);
    try {
      const replacements = itemsToResolve.map((item) => {
        const needed = Math.max(0, item.requiredQty - item.allocatedOnJob);
        const quantityToAdd = effectiveFreeIssue
          ? Math.min(needed, item.replacementReceivedPendingAllocation || 0)
          : Math.min(needed, item.totalAvailable || 0);
        return {
          replacementItemId: item.itemId,
          quantityToAdd,
        };
      });

      const res = await machinistPortalService.resolveToolBlock(assignmentId, {
        replacementNotes: toolBlockReplacementNotes,
        replacements,
      });

      toast.success(res.message || "Block resolved successfully");
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to resolve tool block");
    } finally {
      setResolvingToolBlock(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[99999] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-gray-100">
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-[#A00000] text-white text-xs font-bold font-mono">
                Job #{jobNumber || assignmentId}
              </span>
              <span className="text-xs font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-md">
                Tool Breakage Resolution
              </span>
            </div>
            <h3 className="text-base font-bold text-gray-900 mt-2">Assign Replacement Materials</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Verify replacement inventory to clear the breakage block and unlock this operation.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleResolveToolBlock} className="space-y-4 max-h-[70vh] overflow-y-auto pr-0.5">
          {resolveCheckingStock ? (
            <div className="flex flex-col items-center justify-center p-6 text-gray-500 gap-3">
              <div className="w-8 h-8 border-4 border-[#A00000]/30 border-t-[#A00000] rounded-full animate-spin"></div>
              <p className="text-sm font-semibold">
                {effectiveFreeIssue ? "Checking customer GRN stock…" : "Checking warehouse inventory…"}
              </p>
            </div>
          ) : (
            <>
              {itemsToResolve.length > 0 && (
                <div className="space-y-3">
                  <p className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                    Replacement Validation
                  </p>

                  {itemsToResolve.map((item, idx) => {
                    const hasEnough = itemHasEnough(item);
                    const onJobReady = item.allocatedOnJob >= item.requiredQty;
                    return (
                      <div key={idx} className="bg-gray-50/70 border border-gray-200/90 rounded-2xl p-4 space-y-3">
                        <p className="text-xs font-bold text-gray-900 truncate">
                          {item.itemName}
                        </p>
                        {effectiveFreeIssue ? (
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                            <div className="bg-white border border-gray-200/80 rounded-xl p-2 text-center shadow-2xs">
                              <p className="text-[10px] uppercase font-bold text-gray-400 mb-0.5">Required</p>
                              <p className="text-base font-black text-gray-900">{item.requiredQty}</p>
                            </div>
                            <div className={`bg-white border rounded-xl p-2 text-center shadow-2xs ${onJobReady ? "border-emerald-200 bg-emerald-50/30" : "border-gray-200/80"}`}>
                              <p className={`text-[10px] uppercase font-bold mb-0.5 ${onJobReady ? "text-emerald-700" : "text-gray-400"}`}>On job</p>
                              <p className={`text-base font-black ${onJobReady ? "text-emerald-700" : "text-gray-900"}`}>{item.allocatedOnJob}</p>
                            </div>
                            <div className="bg-white border border-gray-200/80 rounded-xl p-2 text-center shadow-2xs">
                              <p className="text-[10px] uppercase font-bold text-gray-400 mb-0.5">GRN-FREE</p>
                              <p className="text-base font-black text-gray-900">{item.freeIssueGrnRemaining}</p>
                            </div>
                            <div className={`bg-white border rounded-xl p-2 text-center shadow-2xs ${item.blankPoGrnRemaining > 0 ? "border-blue-200 bg-blue-50/30" : "border-gray-200/80"}`}>
                              <p className={`text-[10px] uppercase font-bold mb-0.5 ${item.blankPoGrnRemaining > 0 ? "text-blue-700" : "text-gray-400"}`}>Blank PO</p>
                              <p className={`text-base font-black ${item.blankPoGrnRemaining > 0 ? "text-blue-700" : "text-gray-900"}`}>{item.blankPoGrnRemaining}</p>
                            </div>
                            <div className={`bg-white border rounded-xl p-2 text-center shadow-2xs ${item.replacementReceivedPendingAllocation > 0 ? "border-emerald-200 bg-emerald-50/30" : "border-gray-200/80"}`}>
                              <p className={`text-[10px] uppercase font-bold mb-0.5 ${item.replacementReceivedPendingAllocation > 0 ? "text-emerald-700" : "text-gray-400"}`}>Allocatable</p>
                              <p className={`text-base font-black ${item.replacementReceivedPendingAllocation > 0 ? "text-emerald-700" : "text-gray-900"}`}>{item.replacementReceivedPendingAllocation}</p>
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-3">
                            <div className="bg-white border border-gray-200/80 rounded-xl p-2.5 text-center shadow-2xs">
                              <p className="text-[10px] uppercase font-bold text-gray-400 tracking-wider mb-0.5">Required Qty</p>
                              <p className="text-lg font-black text-gray-900">{item.requiredQty}</p>
                            </div>
                            <div className={`bg-white border rounded-xl p-2.5 text-center shadow-2xs ${hasEnough ? "border-emerald-200 bg-emerald-50/20" : "border-amber-200 bg-amber-50/30"}`}>
                              <p className={`text-[10px] uppercase font-bold tracking-wider mb-0.5 ${hasEnough ? "text-emerald-700" : "text-amber-700"}`}>
                                Available in Warehouse
                              </p>
                              <p className={`text-lg font-black ${hasEnough ? "text-emerald-700" : "text-amber-800"}`}>
                                {item.totalAvailable}
                              </p>
                            </div>
                          </div>
                        )}

                        {onJobReady && (
                          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200/80 px-3 py-2 text-xs text-emerald-800 font-medium">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            Replacement is already allocated on this job — click <strong>Unlock Operation</strong> below.
                          </div>
                        )}

                        {!hasEnough && needsBlankPo(item) && (
                          <div className="flex items-center justify-between gap-3 bg-amber-50/90 text-amber-900 p-2.5 rounded-xl text-xs border border-amber-200/90">
                            <span className="flex items-center gap-1.5 font-semibold">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              Awaiting Blank PO from customer
                            </span>
                            <button
                              type="button"
                              onClick={() => openBlankPo(item)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#A00000] hover:bg-[#8B0000] text-white rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer"
                            >
                              <PackagePlus className="w-3.5 h-3.5" />
                              Create Blank PO
                            </button>
                          </div>
                        )}

                        {!hasEnough && !needsBlankPo(item) && effectiveFreeIssue && item.replacementReceivedPendingAllocation > 0 && (
                          <div className="flex flex-col gap-2 rounded-xl bg-blue-50 border border-blue-200/80 px-3 py-2.5 text-xs text-blue-900 font-medium">
                            <span>
                              <strong>Replacement received:</strong> {item.replacementReceivedPendingAllocation}
                            </span>
                            <span>
                              Customer-owned replacement stock is on the Blank PO GRN. Click{" "}
                              <strong>Allocate &amp; Unlock</strong> below to assign it to this job.
                            </span>
                          </div>
                        )}

                        {!hasEnough && !needsBlankPo(item) && effectiveFreeIssue && item.replacementReceivedPendingAllocation <= 0 && (
                          <div className="rounded-xl bg-amber-50 border border-amber-200/80 px-3 py-2 text-xs text-amber-900 font-medium">
                            Receive the Blank PO (or extra customer GRN-FREE stock), then return here to unlock the operation.
                          </div>
                        )}

                        {!hasEnough && !effectiveFreeIssue && (
                          <div className="flex items-center justify-between gap-3 bg-amber-50/90 text-amber-900 p-2.5 rounded-xl text-xs border border-amber-200/90">
                            <span className="flex items-center gap-1.5 font-semibold">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              Insufficient Stock
                            </span>
                            <button
                              type="button"
                              onClick={() => void openVendorPo(item)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#A00000] hover:bg-[#8B0000] text-white rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer"
                            >
                              <PackagePlus className="w-3.5 h-3.5" />
                              Create PO
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {effectiveFreeIssue && missingItems.length > 0 && (
                    <div className="flex flex-col gap-3 mt-2">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowEmailForm(true);
                            setShowReceiveForm(false);
                            setEmailSubject(`Material Shortage for Job ${jobNumber}`);
                            setEmailBody(
                              `Dear Customer,\n\nWe need replacement free-issue material for Job ${jobNumber}:\n${missingItems
                                .map((m) => `- ${m.itemName}: ${Math.max(1, m.requiredQty - m.totalAvailable)}x`)
                                .join("\n")}\n\nPlease advise when this will be provided.\n\nThank you.`
                            );
                          }}
                          className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-2xs transition-all cursor-pointer"
                        >
                          Request Customer Replacement
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowReceiveForm(true);
                            setShowEmailForm(false);
                          }}
                          className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-2xs transition-all cursor-pointer"
                        >
                          Receive Free Issue Stock
                        </button>
                      </div>

                      {showEmailForm && (
                        <div className="bg-blue-50 border border-blue-200/80 p-4 rounded-2xl space-y-3">
                          <h4 className="text-xs font-bold text-blue-900 mb-2">Send Email Request</h4>
                          <div className="text-xs text-blue-800 mb-2 font-medium">
                            To: {customerEmail || customerName || "No customer email found on job."}
                          </div>
                          <input
                            type="text"
                            value={emailSubject}
                            onChange={(e) => setEmailSubject(e.target.value)}
                            placeholder="Email Subject"
                            className="w-full px-3 py-2 text-xs border border-blue-300 rounded-xl outline-none bg-white font-medium"
                          />
                          <textarea
                            rows={4}
                            value={emailBody}
                            onChange={(e) => setEmailBody(e.target.value)}
                            placeholder="Email Body"
                            className="w-full px-3 py-2 text-xs border border-blue-300 rounded-xl outline-none bg-white font-medium resize-none"
                          />
                          <button
                            type="button"
                            onClick={handleRequestCustomerReplacement}
                            disabled={resolvingToolBlock || !customerEmail}
                            className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-2xs transition-all disabled:opacity-50 cursor-pointer"
                          >
                            Send Email
                          </button>
                        </div>
                      )}

                      {showReceiveForm && (
                        <div className="bg-emerald-50 border border-emerald-200/80 p-4 rounded-2xl space-y-3">
                          <h4 className="text-xs font-bold text-emerald-900 mb-2">Receive Stock from Customer</h4>
                          <p className="text-[11px] text-emerald-800">
                            Log extra customer material on a GRN-FREE receipt. Unallocated qty can then be used to unlock this job.
                          </p>
                          <div>
                            <label className="block text-[10px] font-bold text-emerald-800 uppercase mb-1">Receive Date</label>
                            <input
                              type="date"
                              value={receiveDate}
                              onChange={(e) => setReceiveDate(e.target.value)}
                              className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl outline-none bg-white font-medium"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-emerald-800 uppercase mb-1">Notes</label>
                            <input
                              type="text"
                              value={receiveNotes}
                              onChange={(e) => setReceiveNotes(e.target.value)}
                              placeholder="Tracking / Courier ref..."
                              className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl outline-none bg-white font-medium"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={handleReceiveCustomerReplacement}
                            disabled={resolvingToolBlock}
                            className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-2xs transition-all disabled:opacity-50 cursor-pointer"
                          >
                            Create Free Issue GRN & Increase Stock
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {!effectiveFreeIssue && missingItems.length > 1 && (
                    <div className="bg-red-50/80 p-3 rounded-2xl border border-red-200/80 mt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-red-800 font-medium">
                        <strong>{missingItems.length} items</strong> have insufficient stock.
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void (async () => {
                            try {
                              const job = await jobService.getById(jobId);
                              const remaining = buildRemainingJobMaterialPoLines(job).filter((l) =>
                                missingItems.some((m) => Number(m.itemId) === Number(l.componentItemId))
                              );
                              if (!remaining.length) {
                                toast("All missing items are already covered by open POs or allocation.", {
                                  icon: "ℹ️",
                                });
                                return;
                              }
                              openJobPurchaseOrderDraft({
                                jobId,
                                jobNumber: jobNumber || (job as any).job_number,
                                parentItemTitle: (job as any).item_title ?? null,
                                quantity: remaining[0].quantity,
                                salesOrderId: salesOrderId ?? (job as any).sales_order_id ?? null,
                                isReplacement: true,
                                shortageLines: remaining,
                              });
                            } catch {
                              openJobPurchaseOrderDraft({
                                jobId,
                                jobNumber,
                                quantity: 1,
                                salesOrderId,
                                isReplacement: true,
                                shortageLines: missingItems.map((m) => ({
                                  componentItemId: m.itemId,
                                  componentName: m.itemName,
                                  quantity: Math.max(1, m.requiredQty - m.totalAvailable),
                                  unitPrice: 0,
                                })),
                              });
                            }
                          })();
                        }}
                        className="shrink-0 px-3 py-1.5 bg-[#A00000] hover:bg-[#8B0000] text-white text-xs font-bold rounded-xl shadow-2xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <PackagePlus className="w-3.5 h-3.5" />
                        Create Combined PO
                      </button>
                    </div>
                  )}

                  {effectiveFreeIssue ? (
                    <div className="bg-amber-50 text-amber-900 p-3 rounded-xl text-xs border border-amber-200/90 font-medium">
                      <strong>Free Issue job:</strong> replacement comes from material <strong>on the job</strong>, unallocated{" "}
                      <strong>GRN-FREE</strong>, or received <strong>Blank PO</strong> batches — not warehouse stock.
                      {customerName ? ` Customer: ${customerName}.` : ""}
                      {allAlreadyOnJob
                        ? " Replacement is on the job — unlock the operation to restart."
                        : allStockAvailable
                          ? " Allocate replacement and unlock below."
                          : " Receive Blank PO or customer GRN first if quantities are still zero."}
                    </div>
                  ) : !allStockAvailable ? (
                    <div className="flex items-center gap-2.5 bg-red-50/80 text-red-800 p-3 rounded-xl text-xs border border-red-200/80 font-medium">
                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                      <span>
                        <strong>Cannot unlock:</strong> Create a Purchase Order and receive the missing items before resolving this block.
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5 bg-emerald-50 text-emerald-800 p-3 rounded-xl text-xs border border-emerald-200/80 font-medium">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        <strong>All stock available:</strong> Click below to deduct from warehouse and unlock the machine.
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5 mt-2">
                  Replacement Notes / PO Reference <span className="text-gray-400 font-normal lowercase">(optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={toolBlockReplacementNotes}
                  onChange={(e) => setToolBlockReplacementNotes(e.target.value)}
                  placeholder="e.g. Verified deduction / GRN #108."
                  className="w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] placeholder:text-gray-400 resize-none transition-all"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={resolvingToolBlock}
                  className="px-4 py-2 bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer shadow-2xs disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resolvingToolBlock || itemsToResolve.length === 0 || !allStockAvailable}
                  className="px-5 py-2 bg-[#A00000] hover:bg-[#8B0000] text-white rounded-xl text-xs font-bold shadow-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
                >
                  {resolvingToolBlock ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Processing…</span>
                    </>
                  ) : (
                    <span>
                      {allAlreadyOnJob
                        ? "Unlock Operation"
                        : effectiveFreeIssue && itemsToResolve.some((i) => i.replacementReceivedPendingAllocation > 0)
                          ? "Allocate & Unlock Operation"
                          : effectiveFreeIssue
                            ? "Allocate & Unlock"
                            : "Deduct & Unlock"}
                    </span>
                  )}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
