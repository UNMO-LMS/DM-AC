import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, X } from "lucide-react";
import toast from "react-hot-toast";
import type { ScheduleAssignment } from "../../types/scheduling.types";
import type { ToolBreakageReport } from "../../types/machinist.types";
import { machinistPortalService } from "../../api/machinistPortalService";
import {
  buildJobGrnDetailsPath,
  resolveSchedulingMaterialJobId,
  shouldResolveOnJobGrn,
} from "../../lib/freeIssueSchedulingNavigation";
import { ResolveToolBreakageModal } from "../shared/ResolveToolBreakageModal";

type Props = {
  assignment: ScheduleAssignment;
  block: ToolBreakageReport;
  onClose: () => void;
  onResolved?: () => void;
};

/**
 * Scheduling "Resolve Issue" entry point.
 * Free-issue / material shortage → Job GRN Allocation (same as Job detail).
 * Tool breakage → shared ResolveToolBreakageModal (same as Operation Detail).
 */
export const ScheduleResolveToolIssueModal: React.FC<Props> = ({
  assignment,
  block,
  onClose,
  onResolved,
}) => {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<"routing" | "tool">("routing");
  const [detectedFreeIssue, setDetectedFreeIssue] = useState(false);

  const materialJobId =
    resolveSchedulingMaterialJobId({
      parent_job_id: assignment.parent_job_id,
      job_id: assignment.job_id,
      job: assignment.job as any,
    }) ??
    assignment.parent_job_id ??
    assignment.job_id;

  useEffect(() => {
    let cancelled = false;

    const openJobGrn = () => {
      if (!materialJobId) {
        toast.error("Could not find the production job for this operation.");
        onClose();
        return;
      }
      navigate(buildJobGrnDetailsPath(materialJobId));
      onClose();
    };

    const route = async () => {
      // Fast path from assignment flags / material shortage reason
      if (shouldResolveOnJobGrn(block, assignment as unknown as Record<string, unknown>)) {
        openJobGrn();
        return;
      }

      const itemId = block.toolItemId ?? block.shortageItems?.[0]?.componentItemId;
      if (itemId && assignment.id) {
        try {
          const stock = await machinistPortalService.checkToolStock(assignment.id, Number(itemId));
          if (cancelled) return;
          if (stock.isFreeIssueJob) {
            setDetectedFreeIssue(true);
            openJobGrn();
            return;
          }
        } catch {
          // Fall through to tool resolve modal
        }
      }

      if (!cancelled) setPhase("tool");
    };

    void route();
    return () => {
      cancelled = true;
    };
    // Intentional: route once when modal opens for this assignment/block
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignment.id, block?.toolItemId, block?.toolName, block?.reportedAt]);

  if (phase === "routing") {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40">
        <div className="bg-white rounded-2xl shadow-xl w-full max-w-[320px] px-5 py-8 text-center relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 text-gray-400 hover:text-gray-600 p-1"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
          <Loader2 className="w-8 h-8 text-[#A00000] animate-spin mx-auto mb-3" />
          <p className="text-sm font-semibold text-gray-800">Opening resolve workflow…</p>
          <p className="text-xs text-gray-500 mt-1">Matching Job allocation / tool replacement</p>
        </div>
      </div>
    );
  }

  const job = assignment.job as any;
  const salesOrder = assignment.sales_order as any;

  return (
    <ResolveToolBreakageModal
      assignmentId={assignment.id}
      jobId={materialJobId}
      jobNumber={String(job?.job_number || (assignment as any).job_number || "").split(" - ")[0] || undefined}
      toolBreakageBlock={block}
      isFreeIssue={detectedFreeIssue}
      customerId={
        salesOrder?.customer_id ??
        job?.item?.salesOrder?.customer_id ??
        (assignment as any).customer_id ??
        undefined
      }
      customerName={
        assignment.customer_name ||
        salesOrder?.customer_name ||
        job?.item?.salesOrder?.customer_name ||
        null
      }
      salesOrderId={salesOrder?.id ?? job?.item?.salesOrder?.id ?? null}
      onClose={onClose}
      onSuccess={() => {
        onResolved?.();
        onClose();
      }}
    />
  );
};
