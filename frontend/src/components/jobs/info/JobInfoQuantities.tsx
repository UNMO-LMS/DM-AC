import React from "react";
import { Input } from "antd";
import { Boxes, Calendar, FileText, Layers, Truck, Warehouse } from "lucide-react";
import type { JobDetail as JobDetailData } from "../../../types/job.types";
import type { JobLifecycleRules } from "../../../lib/jobLifecycleRules";
import { fmtJobDate, fmtJobDateTime } from "../../../lib/jobUtils";
import type { JobFormState } from "../JobInfoPanel";
import { Field, FieldNote, ReadOnlyInput } from "./infoShared";

interface Props {
  job: JobDetailData;
  form: JobFormState;
  onChange: (patch: Partial<JobFormState>) => void;
  lifecycle?: JobLifecycleRules;
  jobComplete: boolean;
  isStockJob: boolean;
  isHybridSubcontract: boolean;
  isFullySubcontractJob: boolean;
  primaryPo: any;
  primaryPoReceived: boolean;
  subcontractPoQty: number;
  inHouseProducedQty: number;
  reservedQty: number;
  produceQty: number;
  warehouseStockValue: number | string;
  produceLabel: string;
}

export const JobInfoQuantities: React.FC<Props> = ({
  job,
  form,
  onChange,
  lifecycle,
  jobComplete,
  isStockJob,
  isHybridSubcontract,
  isFullySubcontractJob,
  primaryPo,
  primaryPoReceived,
  subcontractPoQty,
  inHouseProducedQty,
  reservedQty,
  produceQty,
  warehouseStockValue,
  produceLabel,
}) => (
  <>
      <div className="grid grid-cols-2 gap-x-3 gap-y-3.5 pt-1">
        <Field label="Due Date" icon={<Calendar />}>
          <ReadOnlyInput value={fmtJobDate(form.due_date || job.due_date)} />
        </Field>
        <Field label="Warehouse Stock" icon={<Warehouse />}>
          <ReadOnlyInput value={String(warehouseStockValue)} />
          {lifecycle?.showAwaitingReserve ? (
            <FieldNote tone="amber">
              Awaiting reservation for SO #{job.sales_order_number || job.sales_order_id}
            </FieldNote>
          ) : lifecycle?.showReservedForSo ||
            lifecycle?.onHandShowsReservedOnly ||
            (reservedQty || 0) > 0 ? (
            <FieldNote tone="green">
              ({reservedQty || job.produced_qty || job.item?.reserve_qty || job.qty_reserved || 0} Reserved for this
              Job)
            </FieldNote>
          ) : (
            (job.item?.reserve_qty || job.qty_reserved || 0) > 0 && (
              <FieldNote tone="amber">
                ({job.item?.reserve_qty ?? job.qty_reserved} Reserved for this Job)
              </FieldNote>
            )
          )}
        </Field>
        <Field label="Total Order" icon={<FileText />}>
          <ReadOnlyInput value={String(job.total_order ?? job.item?.quantity ?? 0)}
          />
        </Field>
        <Field label="To Produce" icon={<Layers />}>
          <ReadOnlyInput value={String(
              isHybridSubcontract
                ? primaryPoReceived
                  ? 0
                  : subcontractPoQty
                : job.required_to_produce !== undefined
                  ? Math.max(0, Number(job.required_to_produce) - Number(job.produced_qty ?? 0))
                  : Math.max(0, Number(job.ordered_qty ?? 0) - Number(job.produced_qty ?? 0))
            )}
            data-orig={String(
              job.required_to_produce !== undefined
                ? job.required_to_produce
                : Math.max(0, Number(job.ordered_qty ?? 0) - Number(job.produced_qty ?? 0))
            )}
          />
        </Field>
      </div>

      {lifecycle?.showAllocationSummary ||
      (job.item?.reserve_qty !== undefined && job.item.reserve_qty > 0) ||
      job.item?.fulfillment_mode === "STOCK_RESERVED" ? (
        <div className="rounded-[12px] border border-[#e8e8ea] bg-[#fafafa] px-3.5 py-3 space-y-2 text-[12px] text-[#1c1c1e]">
          <p className="text-[13px] font-semibold text-[#1c1c1e]">Allocation Summary</p>
          <div className="flex justify-between gap-3 text-[#6b6b70]">
            <span>Reserved from Warehouse</span>
            <span className="font-semibold text-[#1c1c1e]">{reservedQty} units</span>
          </div>
          <div className="flex justify-between gap-3 text-[#6b6b70]">
            <span>To Produce / Manufacture</span>
            <span className="font-semibold text-[#1c1c1e]">
              {lifecycle?.sourceType === "reserved" ? 0 : produceQty} units
            </span>
          </div>
          <div className="flex justify-between gap-3 border-t border-[#ececee] pt-2 text-[13px]">
            <span className="font-semibold text-[#1c1c1e]">Total Order Qty</span>
            <span className="font-bold text-[#1c1c1e]">
              {job.total_order ?? job.item?.quantity ?? 0} units
            </span>
          </div>
        </div>
      ) : null}

      <Field label="Production Notes" icon={<FileText />}>
        <Input.TextArea
          value={form.job_notes}
          onChange={(e) => onChange({ job_notes: e.target.value })}
          readOnly={jobComplete}
          autoSize={{ minRows: 3, maxRows: 8 }}
          placeholder="Manufacturing notes..."
        />
      </Field>

      <div className="grid grid-cols-2 gap-x-3 gap-y-3.5">
        <Field label={produceLabel} icon={<Boxes />}>
          <ReadOnlyInput value={String(
              isHybridSubcontract
                ? inHouseProducedQty
                : isFullySubcontractJob && !primaryPoReceived
                  ? subcontractPoQty > 0
                    ? subcontractPoQty
                    : job.produced_qty ?? 0
                  : job.produced_qty ?? 0
            )}
          />
          {isHybridSubcontract && lifecycle?.showReservedForSo && !lifecycle?.showAwaitingReserve && (
            <FieldNote tone="green">
              In-house units reserved for SO #{job.sales_order_number || job.sales_order_id}
            </FieldNote>
          )}
          {isHybridSubcontract && lifecycle?.showAwaitingReserve && (
            <FieldNote tone="amber">
              In-house units reserved: vendor receipt still needs reserve for SO #
              {job.sales_order_number || job.sales_order_id}
            </FieldNote>
          )}
          {!isHybridSubcontract && lifecycle?.showAwaitingReserve && (
            <FieldNote tone="amber">
              Received from vendor: awaiting reserve for SO #{job.sales_order_number || job.sales_order_id}
            </FieldNote>
          )}
          {!isHybridSubcontract && lifecycle?.showReservedForSo && (
            <FieldNote tone="green">Reserved for SO #{job.sales_order_number || job.sales_order_id}</FieldNote>
          )}
          {isFullySubcontractJob && !isHybridSubcontract && !primaryPoReceived && primaryPo && (
            <FieldNote tone="amber">
              Awaiting vendor receipt ({primaryPo.po_number || `PO #${primaryPo.id}`})
            </FieldNote>
          )}
        </Field>
        {isHybridSubcontract ? (
          <Field label="Sub-Con Qty" icon={<Boxes />}>
            <ReadOnlyInput value={String(subcontractPoQty)} />
            {primaryPo && !primaryPoReceived ? (
              <FieldNote tone="amber">
                Not received yet: {primaryPo.po_number || `PO #${primaryPo.id}`} (
                {String(primaryPo.status || "Draft")})
              </FieldNote>
            ) : primaryPoReceived && lifecycle?.showAwaitingReserve ? (
              <FieldNote tone="amber">
                Received from vendor: use Reserve for SO above to lock the remaining units
              </FieldNote>
            ) : primaryPoReceived ? (
              <FieldNote tone="green">Received from vendor</FieldNote>
            ) : !primaryPo ? (
              <FieldNote tone="amber">
                Pending purchase order: {subcontractPoQty} units to subcontract
              </FieldNote>
            ) : null}
          </Field>
        ) : !isStockJob ? (
          <Field label="Shipped" icon={<Truck />}>
            <ReadOnlyInput value={String(job.shipped_qty ?? 0)} />
          </Field>
        ) : null}
      </div>
      {isHybridSubcontract && !isStockJob ? (
        <Field label="Shipped" icon={<Truck />}>
          <ReadOnlyInput value={String(job.shipped_qty ?? 0)} />
        </Field>
      ) : null}
      {!isStockJob && job.inventory_shipped_at ? (
        <Field label="Shipped at" icon={<Truck />}>
          <ReadOnlyInput value={fmtJobDateTime(job.inventory_shipped_at)} />
        </Field>
      ) : null}
  </>
);
