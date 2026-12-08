import { Link } from "react-router-dom";
import { Check, ChevronRight, UserPlus, X } from "lucide-react";
import type { ClockSessionRecord, Employee } from "../../types/employee.types";
import { formatAccessRoles, timeAgo } from "../../types/employee.types";
import { EmployeeAvatar } from "./EmployeeAvatar";

export function EmployeeDirectorySidebar({
  employees,
  attendance,
  className = "",
  canManageAccounts = false,
  onApprove,
  onReject,
}: {
  employees: Employee[];
  attendance: ClockSessionRecord[];
  className?: string;
  canManageAccounts?: boolean;
  onApprove?: (id: number) => void;
  onReject?: (id: number) => void;
}) {
  const recentlyAdded = [...employees]
    .sort((a, b) => {
      const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (bTime !== aTime) return bTime - aTime;
      return (b.id || 0) - (a.id || 0);
    })
    .slice(0, 4);

  const missingClockOut = attendance.filter((r) => !r.clockOutAt);
  const pending = employees.filter((e) => e.approvalStatus === "pending");

  const roleChanges = employees
    .filter((e) => e.alsoMachinistApprovedAt)
    .slice(0, 3)
    .map((e) => ({
      id: e.id,
      name: e.fullName,
      text: `${formatAccessRoles(e.role, e.alsoMachinistApprovedAt)} access`,
      time: timeAgo(e.alsoMachinistApprovedAt),
    }));

  return (
    <div className={`space-y-5 w-full min-w-0 max-w-full overflow-hidden ${className}`}>
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
        <h3 className="text-sm font-bold text-gray-900 mb-4">Recently Added</h3>
        <div className="space-y-4">
          {recentlyAdded.length === 0 ? (
            <p className="text-sm text-gray-500">No recent hires</p>
          ) : (
            recentlyAdded.map((emp) => (
              <div key={emp.id} className="flex items-center gap-3">
                <EmployeeAvatar employee={emp} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-gray-900 truncate">{emp.fullName}</p>
                  <p className="text-xs text-gray-500 truncate">
                    {emp.designation
                      ? `${emp.designation} · ${formatAccessRoles(emp.role, emp.alsoMachinistApprovedAt)}`
                      : formatAccessRoles(emp.role, emp.alsoMachinistApprovedAt)}
                  </p>
                </div>
                <span className="text-[11px] text-gray-400 shrink-0">{timeAgo(emp.createdAt)}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {pending.length > 0 && canManageAccounts ? (
        <div className="bg-white rounded-2xl border border-amber-200 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-gray-900">Pending accounts</h3>
            <span className="text-xs font-bold text-white bg-amber-500 rounded-full px-2 py-0.5">
              {pending.length}
            </span>
          </div>
          <div className="space-y-3">
            {pending.map((emp) => (
              <div key={emp.id} className="rounded-xl border border-amber-100 bg-amber-50/60 p-3">
                <div className="flex items-center gap-2 mb-2">
                  <EmployeeAvatar employee={emp} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-gray-900 truncate">{emp.fullName}</p>
                    <p className="text-xs text-gray-500 truncate">{emp.email}</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onApprove?.(emp.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-semibold"
                  >
                    <Check className="w-3.5 h-3.5" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => onReject?.(emp.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-full bg-red-600 text-white text-xs font-semibold"
                  >
                    <X className="w-3.5 h-3.5" /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <Link
            to="/employees/attendance"
            className="text-sm font-bold text-gray-900 hover:text-[#A00000] transition-colors"
          >
            Attendance Alert
          </Link>
          {missingClockOut.length > 0 && (
            <span className="text-xs font-bold text-white bg-[#A00000] rounded-full px-2 py-0.5">
              {missingClockOut.length}
            </span>
          )}
        </div>
        <div className="space-y-3">
          {missingClockOut.length > 0 ? (
            <Link
              to="/employees/attendance"
              className="flex items-center justify-between gap-2 p-3 rounded-xl bg-amber-50 border border-amber-100 hover:bg-amber-100/80 transition-colors group"
            >
              <p className="text-sm text-gray-800">
                <span className="font-semibold">{missingClockOut.length}</span> employee
                {missingClockOut.length !== 1 ? "s" : ""} missing clock out
              </p>
              <ChevronRight className="w-4 h-4 text-gray-400 shrink-0 group-hover:text-[#A00000]" />
            </Link>
          ) : (
            <Link
              to="/employees/attendance"
              className="block text-sm text-gray-500 hover:text-[#A00000] transition-colors"
            >
              No attendance alerts — view attendance
            </Link>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
        <h3 className="text-sm font-bold text-gray-900 mb-4">Role Changes</h3>
        <div className="space-y-4">
          {roleChanges.length === 0 ? (
            <p className="text-sm text-gray-500">No recent role changes</p>
          ) : (
            roleChanges.map((item) => (
              <div key={item.id} className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-[#FDF4F6] flex items-center justify-center shrink-0">
                  <UserPlus className="w-4 h-4 text-[#A00000]" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm text-gray-800">
                    <span className="font-semibold text-[#A00000]">{item.name}</span> — {item.text}
                  </p>
                  <p className="text-[11px] text-gray-400 mt-0.5">{item.time}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
