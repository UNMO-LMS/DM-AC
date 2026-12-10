import React from "react";
import { Clock } from "lucide-react";

type Props = {
  phase?: "Setup" | "Labor" | string | null;
  plannedSeconds?: number;
  requestedSeconds?: number;
};

export const ScheduleTimeApprovalRow: React.FC<Props> = ({ phase, plannedSeconds, requestedSeconds }) => {
  const plannedMin = Math.round(Number(plannedSeconds || 0) / 60);
  const reqMin = Math.round(Number(requestedSeconds || 0) / 60);
  const label = phase === "Labor" ? "Labor time" : "Setup time";

  return (
    <div className="flex items-center justify-between gap-2 h-[30px] px-2.5 rounded-md border border-slate-300 bg-slate-50">
      <div className="flex items-center gap-1.5 min-w-0">
        <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
        <span className="text-[11px] font-medium text-[#2a2726]">{label}</span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0 text-[11px] font-semibold text-slate-700">
        <span className="text-slate-500">Pending LM</span>
        <span>
          {plannedMin}m → {reqMin}m
        </span>
      </div>
    </div>
  );
};
