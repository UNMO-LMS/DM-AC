import { Link } from "react-router-dom";
import { Briefcase, Clock, LogIn, Wrench } from "lucide-react";
import type { ReactNode } from "react";
import type { EmployeeDetail } from "../../types/employeeDetail.types";

function StatusRow({
  icon,
  label,
  primary,
  secondary,
  href,
}: {
  icon: ReactNode;
  label: string;
  primary: string;
  secondary?: string;
  href?: string;
}) {
  const body = (
    <>
      <div className="w-8 h-8 rounded-md bg-gray-50 border border-black/10 flex items-center justify-center shrink-0 text-gray-600">
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-sm text-gray-500">{label}</div>
        <div className="text-base font-semibold text-gray-900">{primary}</div>
        {secondary ? <div className="text-sm text-gray-500 mt-0.5">{secondary}</div> : null}
      </div>
    </>
  );

  if (href) {
    return (
      <Link to={href} className="flex gap-3 rounded-[6px] hover:bg-[#fbfafb] p-1 -m-1 transition-colors">
        {body}
      </Link>
    );
  }

  return <div className="flex gap-3">{body}</div>;
}

export function EmployeeLiveStatusPanel({
  detail,
  loginCount30d,
  isSelf = false,
}: {
  detail: EmployeeDetail;
  loginCount30d?: number;
  isSelf?: boolean;
}) {
  const live = detail.liveStatus;
  const isClockedIn =
    live?.attendanceToday?.toLowerCase().includes("clocked in") &&
    !live?.attendanceToday?.toLowerCase().includes("not clocked");

  return (
    <div className="bg-white rounded-[8px] border border-black/10 shadow-sm p-5 w-full">
      <h3 className="text-[18px] font-semibold text-gray-900 mb-5">Activity Today</h3>
      <div className="space-y-6">
        <StatusRow
          icon={<Clock className="w-4 h-4" />}
          label="Current Shift"
          primary={live?.currentShift || detail.shiftLabel || "—"}
          secondary={
            [
              detail.shiftLabel
                ? `${detail.shiftLabel} · ${isClockedIn ? "Clocked in" : "Not clocked in"}`
                : isClockedIn
                  ? "Clocked in"
                  : "Not clocked in",
              detail.breakMinutes != null && detail.breakMinutes > 0
                ? `Break ${detail.breakMinutes} min`
                : null,
            ]
              .filter(Boolean)
              .join(" · ")
          }
          href={isSelf ? "/clock-in" : undefined}
        />
        <StatusRow
          icon={<Wrench className="w-4 h-4" />}
          label="Current Machine"
          primary={live?.currentMachine || "—"}
        />
        <StatusRow
          icon={<Briefcase className="w-4 h-4" />}
          label="Current Job"
          primary={live?.currentJob || "—"}
        />
        <StatusRow
          icon={<Clock className="w-4 h-4" />}
          label="Attendance Today"
          primary={live?.attendanceToday || "—"}
          href={isSelf ? "/clock-in" : undefined}
        />
        <StatusRow
          icon={<LogIn className="w-4 h-4" />}
          label="Last Login"
          primary={detail.lastLogin || "Never logged in"}
          secondary={
            loginCount30d != null ? `${loginCount30d} logins in last 30 days` : undefined
          }
        />
      </div>
    </div>
  );
}
