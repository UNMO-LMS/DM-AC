import React from "react";
import { SchedulingStatusPill } from "./SchedulingStatusPill";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { EmployeeHoverCard } from "../employees/EmployeeHoverCard";

interface Props {
  schedulingStatus?: string;
  displayStatus?: string;
  originalStatusLabel?: string | null;
  activeOperatorName?: string | null;
  activeOperatorAvatarUrl?: string | null;
  activeOperatorAvatarPresetId?: string | null;
  latestComment?: string | null;
  hideStatusPill?: boolean;
}

export const ScheduleJobStatusRow: React.FC<Props> = ({
  schedulingStatus,
  displayStatus,
  originalStatusLabel,
  activeOperatorName,
  activeOperatorAvatarUrl,
  activeOperatorAvatarPresetId,
  latestComment,
  hideStatusPill = false,
}) => {
  const base = originalStatusLabel || "Pending";
  const live = displayStatus;
  const showBoth = live && live !== base && live.toLowerCase() !== base.toLowerCase();
  const setupAwaitingLabor = displayStatus === "Setup Complete";
  const operatorLabel = setupAwaitingLabor ? "Setup done ·" : "Machinist:";

  return (
    <div className="space-y-2">
      {!hideStatusPill && (
        <div className="flex flex-wrap items-center gap-1.5">
          <SchedulingStatusPill status={schedulingStatus} displayStatus={showBoth ? live : displayStatus} />
          {showBoth ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 text-gray-600">
              Was: {base}
            </span>
          ) : null}
        </div>
      )}
      {activeOperatorName ? (
        <EmployeeHoverCard
          employee={{
            name: activeOperatorName,
            avatarUrl: activeOperatorAvatarUrl,
            avatarPresetId: activeOperatorAvatarPresetId,
          }}
          className="inline-block"
        >
          <p
            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold border rounded-lg px-2 py-1 cursor-pointer ${setupAwaitingLabor
                ? "text-[#B45309] bg-amber-50 border-amber-100"
                : "text-[#047857] bg-emerald-50 border-emerald-100"
              }`}
          >
            <EmployeeAvatar
              name={activeOperatorName}
              avatarUrl={activeOperatorAvatarUrl}
              avatarPresetId={activeOperatorAvatarPresetId}
              size="xs"
            />
            {operatorLabel} {activeOperatorName}
          </p>
        </EmployeeHoverCard>
      ) : null}
      {latestComment ? (
        <p className="text-[11px] text-gray-600 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1.5 leading-snug">
          <span className="font-semibold text-amber-800">Note: </span>
          {latestComment}
        </p>
      ) : null}
    </div>
  );
};
