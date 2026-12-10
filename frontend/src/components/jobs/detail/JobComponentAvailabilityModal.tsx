import React, { useState } from "react";
import { X, AlertTriangle, CheckCircle, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { jobService } from "../../../api/jobService";
import { openJobPurchaseOrderDraft } from "../../../lib/jobPurchaseOrderDraft";
import type { JobComponentBreakdown } from "../../../types/job.types";
import { showConfirmModal } from "../../ui/ConfirmModal";

interface Props {
  jobId: number | string;
  jobNumber?: string | null;
  salesOrderId?: number | null;
  itemTitle?: string | null;
  isFreeIssue?: boolean;
  linkedPurchaseOrders?: any[];
  onClose: () => void;
  onSuccess: () => void;
}

type AvailabilityResponse = {
  allAvailable: boolean;
  message: string;
  componentStatus: JobComponentBreakdown[];
  isResourcesAllocated?: boolean;
};

export const JobComponentAvailabilityModal: React.FC<Props> = ({
  jobId,
  jobNumber,
  salesOrderId,
  itemTitle,
  linkedPurchaseOrders = [],
  onClose,
}) => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AvailabilityResponse | null>(null);

  const openPurchaseOrderDraft = (components?: JobComponentBreakdown[]) => {
    const targets =
      components && components.length > 0
        ? components
        : shortageComponents;
    if (!targets.length) return;

    const proceed = () => {
      const lines = targets.map((comp) => {
        const req = Number(comp.requiredQuantity || 0);
        const onJob = Number(comp.allocatedQuantity || 0);
        const incoming = Number(comp.incomingQuantity || 0) + Number(comp.openBlankPoQty || 0);
        const remaining = Math.max(0, req - onJob - incoming);
        const qty = remaining > 0 ? remaining : Math.max(1, Number(comp.shortage || 0));
        return {
          componentItemId: comp.componentItemId,
          componentName: comp.componentItemName,
          quantity: qty,
          unitPrice: Number(comp.componentPrice || 0),
        };
      }).filter((l) => l.quantity > 0);
      if (!lines.length) {
        toast.error("No remaining quantity to order for the selected materials.");
        return;
      }
      openJobPurchaseOrderDraft({
        jobId,
        jobNumber,
        parentItemTitle: itemTitle,
        componentName: lines.length === 1 ? lines[0].componentName : null,
        catalogItemId: lines.length === 1 ? lines[0].componentItemId : null,
        quantity: Math.max(1, Number(lines[0].quantity || 0)),
        unitPrice: Number(lines[0].unitPrice || 0),
        salesOrderId,
        shortageLines: lines,
      });
    };

    if (linkedPurchaseOrders.length > 0) {
      showConfirmModal({
        title: "Purchase Order Already Exists",
        message: `There are already ${linkedPurchaseOrders.length} purchase order(s) linked to this job. Are you sure you want to create another one?`,
        confirmText: "Yes, Create PO",
        cancelText: "Cancel",
        type: "warning",
        onConfirm: proceed,
      });
    } else {
      proceed();
    }
  };

  React.useEffect(() => {
    jobService.checkComponentAvailability(jobId)
      .then((raw) => {
        const availability = raw?.availability ?? raw ?? {};
        const componentStatus = Array.isArray(availability.componentStatus)
          ? availability.componentStatus
          : Array.isArray(availability.components)
            ? availability.components
            : [];
        const allAvailable =
          typeof availability.allAvailable === "boolean"
            ? availability.allAvailable
            : !!availability.allComponentsAvailable;
        const isResourcesAllocated = Boolean(availability.isResourcesAllocated);
        setData({
          allAvailable,
          isResourcesAllocated,
          message:
            availability.message ||
            (isResourcesAllocated
              ? "All required components are allocated to the job and ready for production."
              : allAvailable
                ? "You have sufficient stock to produce this job."
                : "Some components do not have enough quantity on hand."),
          componentStatus,
        });
      })
      .catch((err) => {
        toast.error(err?.response?.data?.message || "Failed to check availability");
        onClose();
      })
      .finally(() => setLoading(false));
  }, [jobId, onClose]);

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#A00000]" />
      </div>
    );
  }

  const { allAvailable, message, componentStatus } = data || {};
  const shortageComponents = (componentStatus || []).filter((comp) => !comp.isAvailable && Number(comp.shortage || 0) > 0);
  const visibleComponents = componentStatus || [];
  const hasFreeIssueComponents = visibleComponents.some((c) => c.availabilitySource === "customer_free_issue_grn");
  const warehouseShortageComponents = shortageComponents.filter((c) => c.availabilitySource !== "customer_free_issue_grn");

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-900">Component Availability</h2>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
          <X className="w-6 h-6" />
        </button>
      </div>

      <div className="mb-6">
        {data?.isResourcesAllocated ? (
          <div className="flex items-center gap-3 p-4 bg-green-50 text-green-800 rounded-xl border border-green-200">
            <CheckCircle className="w-6 h-6 text-green-600 shrink-0" />
            <div>
              <p className="font-semibold text-green-900">Resources Allocated</p>
              <p className="text-sm mt-0.5">All required components are allocated to the job and ready for production.</p>
            </div>
          </div>
        ) : allAvailable ? (
          <div className="flex items-center gap-3 p-4 bg-green-50 text-green-800 rounded-xl border border-green-200">
            <CheckCircle className="w-6 h-6 text-green-600 shrink-0" />
            <div>
              <p className="font-semibold text-green-900">All Components Ready</p>
              <p className="text-sm mt-0.5">All required components are either received on job or available in warehouse stock.</p>
            </div>
          </div>
        ) : warehouseShortageComponents.length > 0 ? (
          <div className="flex items-start gap-3 p-4 bg-red-50 text-red-800 rounded-xl border border-red-200">
            <AlertTriangle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-red-900">Insufficient Warehouse Stock</p>
              <p className="text-sm mt-0.5">{message || "Some in-house components do not have enough quantity on hand."}</p>
              <button
                type="button"
                onClick={() => openPurchaseOrderDraft(warehouseShortageComponents)}
                className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#A00000] text-white text-sm font-semibold hover:bg-[#8A0E1A]"
              >
                Create Purchase Order ({warehouseShortageComponents.length} item{warehouseShortageComponents.length === 1 ? "" : "s"})
              </button>
            </div>
          </div>
        ) : hasFreeIssueComponents ? (
          <div className="flex items-center gap-3 p-4 bg-amber-50 text-amber-900 rounded-xl border border-amber-200">
            <CheckCircle className="w-6 h-6 text-amber-600 shrink-0" />
            <div>
              <p className="font-semibold text-amber-900">Customer Free Issue</p>
              <p className="text-sm mt-0.5">
                Customer-supplied materials are received via Free Issue GRN. In-house components are verified against warehouse stock.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-3 p-4 bg-red-50 text-red-800 rounded-xl border border-red-200">
            <AlertTriangle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-red-900">Insufficient Stock</p>
              <p className="text-sm mt-0.5">{message || "Some components do not have enough quantity on hand."}</p>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-3 mb-8 max-h-[40vh] overflow-y-auto">
        {visibleComponents.map((comp, idx) => {
          const isCompFreeIssue = comp.availabilitySource === "customer_free_issue_grn";
          const isAllocated = Boolean(
            data?.isResourcesAllocated ||
            comp.isAllocated ||
            (comp.allocatedQuantity != null && comp.allocatedQuantity >= comp.requiredQuantity)
          );
          const onJobQty =
            comp.allocatedQuantity != null && comp.allocatedQuantity > 0
              ? comp.allocatedQuantity
              : isAllocated
                ? comp.requiredQuantity
                : isCompFreeIssue
                  ? comp.availableQuantity
                  : 0;

          return (
            <div key={idx} className="flex items-center justify-between p-3 border border-gray-100 rounded-lg bg-white">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-gray-800">{comp.componentItemName}</p>
                  {isCompFreeIssue ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                      Customer Free Issue
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                      In-House Stock
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  Required: {comp.requiredQuantity}
                  {isAllocated || isCompFreeIssue ? (
                    <> · On job: {onJobQty} · Shortage: {comp.shortage}</>
                  ) : (
                    <> · Available: {comp.availableQuantity} · Shortage: {comp.shortage}</>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!isCompFreeIssue && !comp.isAvailable && !isAllocated && Number(comp.shortage || 0) > 0 ? (
                  <button
                    type="button"
                    onClick={() => openPurchaseOrderDraft([comp])}
                    className="px-3 py-1.5 rounded-lg border border-[#A00000]/20 text-xs font-semibold text-[#A00000] hover:bg-[#A00000]/5"
                  >
                    Create PO
                  </button>
                ) : null}
                <div className={`text-sm font-semibold ${comp.isAvailable || isAllocated ? "text-green-600" : "text-red-600"}`}>
                  {isAllocated
                    ? "On job"
                    : comp.isAvailable
                      ? isCompFreeIssue
                        ? "On job"
                        : "In Stock"
                      : isCompFreeIssue
                        ? "Awaiting Customer GRN"
                        : "Missing"}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
        <button
          onClick={onClose}
          className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
        >
          Close
        </button>
      </div>
    </div>
  );
};
