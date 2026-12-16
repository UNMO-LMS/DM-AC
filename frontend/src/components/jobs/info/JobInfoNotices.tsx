import React from "react";
import { Button } from "antd";
import { AlertCircle, CheckCircle2, Info, Package } from "lucide-react";
import type { JobDetail as JobDetailData } from "../../../types/job.types";
import type { JobLifecycleRules } from "../../../lib/jobLifecycleRules";
import { Notice } from "./Notice";

interface Props {
  job: JobDetailData;
  lifecycle?: JobLifecycleRules;
  jobComplete: boolean;
  isFreeIssueReceived: boolean;
  isFullySubcontractJob: boolean;
  isPartiallySubcontractJob: boolean;
  linkedPurchaseOrders: any[];
  inHouseProduced: number;
  onReserveClick?: () => void;
}

export const JobInfoNotices: React.FC<Props> = ({
  job,
  lifecycle,
  jobComplete,
  isFreeIssueReceived,
  isFullySubcontractJob,
  isPartiallySubcontractJob,
  linkedPurchaseOrders,
  inHouseProduced,
  onReserveClick,
}) => (
  <>
      {jobComplete && (
        <div className="flex items-start gap-2 text-[13px] text-[#16a34a] leading-snug">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>This job is complete and read-only. Status and assignments cannot be changed.</span>
        </div>
      )}

      {isFreeIssueReceived && (
        <div className="flex items-start gap-2 text-[13px] text-[#2563eb] leading-snug">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Free Issue Material Received</span>
        </div>
      )}

      {lifecycle?.lockStatus && (
        <div className="flex items-start gap-2 text-[13px] text-[#16a34a] leading-snug">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Status locked: reserved from warehouse (no production run).</span>
        </div>
      )}

      {lifecycle?.sourceType === "subcontract_full" && lifecycle.showSubcontractPoBanner && (
        <Notice
          tone="action"
          icon={<AlertCircle className="w-4 h-4" />}
          title="Action needed: Create Purchase Order"
        >
          This subcontracted job needs a purchase order. Use the{" "}
          <span className="font-semibold">Create Purchase Order</span> button in the banner above to create a Draft
          PO.
          {lifecycle.customerFreeIssuePending
            ? " Keep it in Draft until customer free-issue material is received."
            : ""}
        </Notice>
      )}
      {lifecycle?.customerFreeIssuePending && (
        <Notice
          tone="rose"
          icon={<AlertCircle className="w-4 h-4" />}
          title="Customer free-issue material"
        >
          Material is sourced from the customer
          {lifecycle.freeIssueExpectedDate ? ` (ETA: ${lifecycle.freeIssueExpectedDate})` : ""}. Use the{" "}
          <span className="font-semibold">Receive Material</span> button above. Create Purchase Order unlocks after
          that.
        </Notice>
      )}
      {lifecycle?.freeIssueMaterialReceived && lifecycle?.sourceType === "subcontract_full" && (
        <Notice
          tone="green"
          icon={<CheckCircle2 className="w-4 h-4" />}
          title="Customer free-issue received"
        >
          Material is in the warehouse and resources are allocated. Subcontract purchase order can now progress past
          Draft.
        </Notice>
      )}
      {isFullySubcontractJob &&
        !lifecycle?.showSubcontractPoBanner &&
        linkedPurchaseOrders.length > 0 && (
          <Notice
            tone="neutral"
            icon={<Info className="w-4 h-4" />}
            title={`Fully Subcontracted Job - ${
              linkedPurchaseOrders[0].po_number || `PO #${linkedPurchaseOrders[0].id}`
            }`}
          >
            {lifecycle?.customerFreeIssuePending
              ? "Linked PO must stay Draft until customer free-issue material arrives."
              : "Linked purchase order is ready for this subcontracted job."}
          </Notice>
        )}

      {isPartiallySubcontractJob &&
        linkedPurchaseOrders.length > 0 && (
          <Notice
            tone="neutral"
            icon={<Info className="w-4 h-4" />}
            title={`Partially Subcontracted Job - ${
              linkedPurchaseOrders[0].po_number || `PO #${linkedPurchaseOrders[0].id}`
            }`}
          >
            {`${inHouseProduced} unit(s) produced in-house. Remaining units are tracked via subcontract PO.`}
          </Notice>
        )}

      {Boolean(job.is_blank_so || (job as any).is_blank_po) &&
        Boolean(
          lifecycle?.needsBlankSoWarehouseRelease ??
            (job.status === "Completed" || Number(job.produced_qty || 0) > 0)
        ) && (
          <Notice
            tone="action"
            icon={<Package className="w-4 h-4" />}
            title="Ready to release into warehouse"
            action={
              onReserveClick ? (
                <Button block htmlType="button" onClick={onReserveClick} className="job-notice-btn" type="primary">
                  <Package className="w-4 h-4" />
                  Release into Warehouse
                </Button>
              ) : null
            }
          >
            Internal sub-assembly manufacturing is complete. Release finished units into warehouse stock pool so they
            can be consumed by parent assemblies.
          </Notice>
        )}

      {!job.is_blank_so && !(job as any).is_blank_po && lifecycle?.showAwaitingReserve && (
        <Notice
          tone="amber"
          icon={<AlertCircle className="w-4 h-4" />}
          title="Awaiting reservation for sales order"
          action={
            onReserveClick ? (
              <Button block htmlType="button" onClick={onReserveClick} className="job-notice-btn job-notice-btn--green" type="primary">
                <Package className="w-4 h-4" />
                Reserve resources
              </Button>
            ) : null
          }
        >
          Finished goods are in stock (vendor receipt or skip-operations completion). Reserve them for{" "}
          <span className="font-semibold">SO #{job.sales_order_number || job.sales_order_id || "-"}</span> so shipping
          can deduct against this order.
        </Notice>
      )}
  </>
);
