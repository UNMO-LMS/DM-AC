import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import stockAllocationIcon from "../../../assets/jobs/Stock Allocation Details/stockallocationbox.svg";
import {
  jobAllocModalRedHeader,
  jobAllocModalRedHeaderTitle,
  jobAllocPoppins,
  jobAllocReadyCancelBtn,
  jobAllocReadyComponentCell,
  jobAllocReadyConfirmBtn,
  jobAllocReadyNumCell,
  jobAllocReadySelectedCell,
  jobAllocReadyTableShell,
  jobAllocReadyTh,
  jobAllocReadyTotalFooter,
  jobAllocReadyTotalValue,
  jobAllocTableHeadRow,
} from "./jobStockAllocationModalUi";

export type ReadyToAllocateLine = {
  id: number;
  name: string;
  required: number;
  selected: number;
};

interface Props {
  jobLabel: string;
  lines: ReadyToAllocateLine[];
  totalQty: number;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  onOpenGrnDetails?: () => void;
}

export const JobReadyToAllocateModal: React.FC<Props> = ({
  jobLabel,
  lines,
  totalQty,
  onClose,
  onConfirm,
  onOpenGrnDetails,
}) => {
  const [saving, setSaving] = useState(false);

  const handleConfirm = async () => {
    setSaving(true);
    try {
      await onConfirm();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/20 backdrop-blur-[4px] animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ready-allocate-title"
    >
      <div
        className={`w-full max-w-[487px] bg-white rounded-[14px] shadow-xl ring-1 ring-black/5 flex flex-col overflow-hidden ${jobAllocPoppins}`}
      >
        <div className={jobAllocModalRedHeader}>
          <img src={stockAllocationIcon} alt="" className="h-9 w-9 shrink-0 object-contain" />
          <h2 id="ready-allocate-title" className={jobAllocModalRedHeaderTitle}>
            Ready to allocate resources?
          </h2>
        </div>

        <div className="px-5 sm:px-6 pt-5 pb-4">
          <p className={`${jobAllocPoppins} text-[18px] sm:text-[20px] font-bold leading-tight text-[#474747] text-center`}>
            {jobLabel}
          </p>
          <p className={`${jobAllocPoppins} mt-2 text-[12px] sm:text-[13px] font-medium leading-snug text-[#787878] text-center`}>
            Confirm to reserve and deduct the material below from the warehouse.
          </p>

          {lines.length > 0 ? (
            <div className="mt-4">
              <div className={jobAllocReadyTableShell}>
                <div className="max-h-[175px] overflow-y-auto custom-scrollbar">
                  <table className="w-full">
                    <thead>
                      <tr className={jobAllocTableHeadRow}>
                        <th className={`${jobAllocReadyTh} text-left sticky top-0 z-10 bg-[#F2F2F2]`}>Component</th>
                        <th className={`${jobAllocReadyTh} text-right w-14 sticky top-0 z-10 bg-[#F2F2F2]`}>Req</th>
                        <th className={`${jobAllocReadyTh} text-right w-16 sticky top-0 z-10 bg-[#F2F2F2]`}>
                          Selected
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F0F0] bg-white">
                      {lines.map((line) => (
                        <tr key={line.id}>
                          <td className={jobAllocReadyComponentCell} title={line.name}>
                            {line.name}
                          </td>
                          <td className={jobAllocReadyNumCell}>{line.required}</td>
                          <td className={jobAllocReadySelectedCell}>{line.selected}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className={jobAllocReadyTotalFooter}>
                <span>Total units to deduct</span>
                <span className={jobAllocReadyTotalValue}>{totalQty}</span>
              </div>
            </div>
          ) : (
            <p className={`${jobAllocPoppins} mt-4 text-sm text-center text-[#787878] py-2`}>
              No BOM components — job will be marked ready.
            </p>
          )}

          <p className={`${jobAllocPoppins} mt-3 text-[11px] text-center text-[#9B9B9B] leading-snug`}>
            Need different GRN batches? Close and edit in{" "}
            {onOpenGrnDetails ? (
              <button
                type="button"
                onClick={onOpenGrnDetails}
                className="font-semibold text-[#727272] underline-offset-2 hover:underline"
              >
                View GRNs (details)
              </button>
            ) : (
              <span className="font-semibold text-[#727272]">View GRNs (details)</span>
            )}{" "}
            first.
          </p>
        </div>

        <div className="px-5 sm:px-6 pb-5 flex flex-wrap items-center justify-center gap-3">
          <button type="button" onClick={onClose} disabled={saving} className={jobAllocReadyCancelBtn}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={saving}
            className={jobAllocReadyConfirmBtn}
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Allocate Resources"}
          </button>
        </div>
      </div>
    </div>
  );
};
