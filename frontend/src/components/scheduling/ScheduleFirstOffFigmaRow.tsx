import React, { useState } from "react";
import { CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import firstOffIcon from "../../assets/machine/firstoff.svg";

type Props = {
  status?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  approvedByAvatarUrl?: string | null;
  approvedByAvatarPresetId?: string | null;
  setupCompleted?: boolean;
};

export const ScheduleFirstOffFigmaRow: React.FC<Props> = ({
  status,
  approvedByName,
  approvedAt,
  approvedByAvatarUrl,
  approvedByAvatarPresetId,
  setupCompleted,
}) => {
  const [showTooltip, setShowTooltip] = useState(false);
  const s = String(status || "pending").toLowerCase();
  const approved = s === "approved";
  const rejected = s === "rejected";
  const pending = !approved && !rejected;

  if (pending && !setupCompleted) {
    return null;
  }

  return (
    <div className="relative">
      <div
        className={`flex items-center justify-between gap-2 h-[30px] px-2.5 rounded-md border border-[#d3d3d3] ${
          approved ? "bg-[#f3faf3]" : rejected ? "bg-rose-50/90" : "bg-[#fff8ed] border-amber-200/80"
        }`}
        onMouseEnter={() => approved && setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {approved ? (
            <CheckCircle2 className="w-4 h-4 text-[#30a30d] shrink-0" />
          ) : pending ? (
            <img src={firstOffIcon} alt="" className="w-[19px] h-[19px] shrink-0" draggable={false} />
          ) : (
            <ShieldCheck className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span className="text-[11px] font-medium text-[#2a2726]">First-Off</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {approved ? (
            <>
              <span className="text-[11px] font-medium text-[#A00000]">Approved by:</span>
              <EmployeeAvatar
                name={approvedByName || "Admin"}
                avatarUrl={approvedByAvatarUrl}
                avatarPresetId={approvedByAvatarPresetId}
                size="xs"
              />
            </>
          ) : pending ? (
            <>
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              <span className="text-[11px] font-semibold text-amber-900">Pending sign-off</span>
            </>
          ) : (
            <span className="text-[11px] font-semibold text-rose-800">Rejected</span>
          )}
        </div>
      </div>

      {approved && showTooltip && (approvedByName || approvedAt) && (
        <div className="absolute z-20 left-0 top-full mt-1 w-[111px] rounded bg-white border border-[#e8e8e8]/60 shadow-[0_2px_4px_rgba(0,0,0,0.1)] p-2 space-y-1.5">
          <p className="text-[11px] font-medium text-[#A00000]">Approved by:</p>
          <div className="flex items-center gap-1.5">
            <EmployeeAvatar
              name={approvedByName || "Admin"}
              avatarUrl={approvedByAvatarUrl}
              avatarPresetId={approvedByAvatarPresetId}
              size="xs"
            />
            <span className="text-[10px] font-medium text-black truncate">{approvedByName || "Admin"}</span>
          </div>
          {approvedAt ? (
            <div>
              <p className="text-[11px] font-medium text-[#A00000]">Time:</p>
              <p className="text-[9px] text-[#3c3c3c]">{new Date(approvedAt).toLocaleString()}</p>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};
