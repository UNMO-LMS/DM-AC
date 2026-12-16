import React from "react";
import { Button, Switch } from "antd";
import { Info, RotateCcw } from "lucide-react";
import type { JobLifecycleRules } from "../../../lib/jobLifecycleRules";
import { Notice } from "./Notice";

interface Props {
  showSubcontractToggle: boolean;
  subcontracted: boolean;
  jobComplete: boolean;
  lifecycle?: JobLifecycleRules;
  isPartiallySubcontractJob: boolean;
  isFullySubcontractJob: boolean;
  inHouseProduced: number;
  converting: boolean;
  onConvert: () => void;
  onSubcontractToggle: (value: boolean) => void;
}

export const JobInfoSubcontract: React.FC<Props> = ({
  showSubcontractToggle,
  subcontracted,
  jobComplete,
  lifecycle,
  isPartiallySubcontractJob,
  isFullySubcontractJob,
  inHouseProduced,
  converting,
  onConvert,
  onSubcontractToggle,
}) => (
  <>
      {(showSubcontractToggle ||
        (subcontracted && !jobComplete && !lifecycle?.hideConvertToInternal) ||
        (subcontracted && lifecycle?.hideConvertToInternal)) && (
        <div className="pt-1">
          {showSubcontractToggle && (
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#ececee]">
              <div className="min-w-0">
                <p className="text-[15px] font-bold text-[#1c1c1e]">Subcontract This Job</p>
                <p className="text-[12px] text-[#8a8a90] mt-0.5">
                  Outsource to vendor. Hides internal BOM and Routing
                </p>
              </div>
              <Switch checked={false} aria-label="Subcontract This Job" onChange={() => onSubcontractToggle(true)} />
            </div>
          )}

          {subcontracted && !jobComplete && !lifecycle?.hideConvertToInternal && (
            <div className="space-y-3 pb-4 border-b border-[#ececee]">
              <Notice
                tone="neutral"
                icon={<Info className="w-4 h-4" />}
                title="Subcontracted job"
                action={
                  <Button
                    block
                    htmlType="button"
                    onClick={onConvert}
                    loading={converting}
                    disabled={converting}
                    className="job-notice-btn"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Convert to Internal Production
                  </Button>
                }
              >
                Linked Purchase Order status drives completion. Convert back only if you need in-house production
                again.
              </Notice>
            </div>
          )}

          {subcontracted && isPartiallySubcontractJob && (
            <div className="mb-4">
              <Notice tone="neutral" icon={<Info className="w-4 h-4" />} title="Partially subcontracted">
                {`${inHouseProduced} unit(s) produced in-house. Remaining balance outsourced to vendor.`}
              </Notice>
            </div>
          )}

          {subcontracted && isFullySubcontractJob && lifecycle?.hideConvertToInternal && (
            <div className="mb-4">
              <Notice tone="neutral" icon={<Info className="w-4 h-4" />} title="Fully subcontracted">
                This job stays with the vendor. Internal production conversion is not available.
              </Notice>
            </div>
          )}
        </div>
      )}
  </>
);
