import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Clock, Coffee, Users } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { StatCard, type StatCardData } from "../../components/dashboard/StatCards";
import { calculateTrendData } from "../../lib/trendUtils";
import { useEmployees } from "../../hooks/useEmployees";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { employeeService } from "../../api/employeeService";
import { clockService } from "../../api/clockService";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { AttendanceManagement } from "../../components/employees/AttendanceManagement";
import { EmployeeDirectoryTable } from "../../components/employees/EmployeeDirectoryTable";
import { EmployeeDirectorySidebar } from "../../components/employees/EmployeeDirectorySidebar";
import { EmployeeRoleHistoryModal, type EmployeeRoleHistoryRow } from "../../components/employees/EmployeeRoleHistoryModal";
import { EmployeeForm } from "./EmployeeForm";
import { EmployeePendingDeletionsModal, type PendingDeletionUser } from "../../components/employees/EmployeePendingDeletionsModal";

export const EmployeeList: React.FC = () => {
  const { user } = useCurrentUser();
  const canManageAccounts = user?.role === "director" || user?.role === "admin";
  const [searchParams, setSearchParams] = useSearchParams();
  const [addOpen, setAddOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [roleHistoryRows, setRoleHistoryRows] = useState<EmployeeRoleHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [pendingDeletionsOpen, setPendingDeletionsOpen] = useState(false);
  const [pendingDeletions, setPendingDeletions] = useState<PendingDeletionUser[]>([]);
  const [pendingDeletionsLoading, setPendingDeletionsLoading] = useState(false);

  // Header "Add Employee" dispatches this event (avoids broken /employees/add route).
  useEffect(() => {
    const open = () => setAddOpen(true);
    window.addEventListener("mrp:open-add-employee", open);
    return () => window.removeEventListener("mrp:open-add-employee", open);
  }, []);

  useEffect(() => {
    if (searchParams.get("add") === "1") {
      setAddOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("add");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const {
    loading,
    error,
    employees,
    attendance,
    attendanceLoading,
    stats,
    refetchEmployees,
    setEmployeeApprovalStatus,
    loadAttendance,
  } = useEmployees();

  const handleDelete = (id: number) => {
    const emp = employees.find((e) => e.id === id);
    if (!emp) return;
    showConfirmModal({
      title: "Delete Employee?",
      message: `Are you sure you want to permanently delete ${emp.fullName}? This will remove all their records and cannot be undone.`,
      confirmText: "Delete",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        try {
          await employeeService.deleteEmployee(id);
          showSuccessToast("Employee deleted successfully");
          refetchEmployees({ quiet: true });
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to delete employee");
        }
      },
    });
  };

  const handleBlock = (id: number) => {
    showConfirmModal({
      title: "Block this employee?",
      message: "They will no longer be able to sign in.",
      confirmText: "Block",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        try {
          await employeeService.block(id);
          setEmployeeApprovalStatus(id, "blocked");
          showSuccessToast("Employee blocked");
          refetchEmployees({ quiet: true });
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to block employee");
        }
      },
    });
  };

  const handleUnblock = (id: number) => {
    showConfirmModal({
      title: "Unblock this employee?",
      message: "They will regain access to the system.",
      confirmText: "Unblock",
      cancelText: "Cancel",
      type: "info",
      onConfirm: async () => {
        try {
          await employeeService.unblock(id);
          setEmployeeApprovalStatus(id, "approved");
          showSuccessToast("Employee unblocked");
          refetchEmployees({ quiet: true });
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to unblock employee");
        }
      },
    });
  };

  const handleApprove = (id: number) => {
    const emp = employees.find((e) => e.id === id);
    showConfirmModal({
      title: "Approve this account?",
      message: emp
        ? `${emp.fullName} will be able to sign in and use the system.`
        : "This account will become active.",
      confirmText: "Approve",
      cancelText: "Cancel",
      type: "info",
      onConfirm: async () => {
        try {
          await employeeService.approve(id);
          setEmployeeApprovalStatus(id, "approved");
          showSuccessToast("Account approved");
          refetchEmployees({ quiet: true });
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to approve account");
        }
      },
    });
  };

  const handleReject = (id: number) => {
    const emp = employees.find((e) => e.id === id);
    showConfirmModal({
      title: "Reject this account?",
      message: emp
        ? `${emp.fullName} will not be able to sign in.`
        : "This pending account will be rejected.",
      confirmText: "Reject",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        try {
          await employeeService.reject(id);
          setEmployeeApprovalStatus(id, "rejected");
          showSuccessToast("Account rejected");
          refetchEmployees({ quiet: true });
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to reject account");
        }
      },
    });
  };

  const handleOpenRoleHistory = async () => {
    try {
      setHistoryLoading(true);
      const data = await employeeService.getRoleHistory();
      setRoleHistoryRows(data.history ?? []);
      setHistoryOpen(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to load role history");
    } finally {
      setHistoryLoading(false);
    }
  };

  const loadPendingDeletions = async () => {
    try {
      setPendingDeletionsLoading(true);
      const data = await employeeService.getPendingDeletions();
      setPendingDeletions(data.employees ?? []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to load pending deletions");
    } finally {
      setPendingDeletionsLoading(false);
    }
  };

  const handleOpenPendingDeletions = () => {
    loadPendingDeletions();
    setPendingDeletionsOpen(true);
  };

  const handleApproveDeletion = (id: number) => {
    showConfirmModal({
      title: "Approve Permanent Deletion?",
      message: "This employee will be permanently removed from the system. This action cannot be undone.",
      confirmText: "Permanently Delete",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        try {
          await employeeService.approveDeletion(id);
          showSuccessToast("Employee permanently deleted");
          loadPendingDeletions();
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to permanently delete employee");
        }
      },
    });
  };

  const handleRejectDeletion = (id: number) => {
    showConfirmModal({
      title: "Reject Deletion & Restore?",
      message: "This employee will be restored and will be able to access the system again.",
      confirmText: "Restore Employee",
      cancelText: "Cancel",
      type: "info",
      onConfirm: async () => {
        try {
          await employeeService.rejectDeletion(id);
          showSuccessToast("Employee restored successfully");
          loadPendingDeletions();
          refetchEmployees({ quiet: true });
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to restore employee");
        }
      },
    });
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-full p-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
        </div>
      </DashboardLayout>
    );
  }

  if (error) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center h-full p-12 text-center max-w-lg mx-auto">
          <p className="text-lg font-semibold text-gray-900 mb-2">Could not load employees</p>
          <p className="text-sm text-gray-500 mb-6">{error}</p>
          <button
            type="button"
            onClick={() => refetchEmployees()}
            className="px-5 py-2.5 bg-[#A00000] text-white rounded-full text-sm font-semibold hover:bg-[#8A0E1A]"
          >
            Retry
          </button>
        </div>
      </DashboardLayout>
    );
  }

  const allTrend = calculateTrendData(employees, "createdAt");
  const activeTrend = calculateTrendData(employees, "createdAt", undefined, (e) => e.approvalStatus === "approved");
  const onBreakTrend = calculateTrendData(employees, "createdAt", undefined, (e) => e.approvalStatus === "pending");
  const inactiveTrend = calculateTrendData(employees, "createdAt", undefined, (e) => e.approvalStatus === "rejected");

  const statCards: StatCardData[] = [
    {
      title: "Total Employees",
      value: stats.total,
      subtitle: "Registered staff accounts",
      percentage: allTrend.percentage,
      icon: <Users className="text-[#A00000] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FDF4F6]",
      sparklineData: allTrend.sparklineData,
      sparklineColor: "#A00000",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#ffe4e6_0%,_transparent_60%)]",
    },
    {
      title: "Active Now",
      value: stats.activeNow,
      subtitle: "Currently clocked in",
      percentage: activeTrend.percentage,
      icon: <Clock className="text-[#7C3AED] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#F3E8FF]",
      sparklineData: activeTrend.sparklineData,
      sparklineColor: "#7C3AED",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#ede9fe_0%,_transparent_60%)]",
    },
    {
      title: "On Break",
      value: stats.onBreak,
      subtitle: "Pending approvals",
      percentage: onBreakTrend.percentage,
      icon: <Coffee className="text-[#059669] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#ECFDF5]",
      sparklineData: onBreakTrend.sparklineData,
      sparklineColor: "#059669",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#d1fae5_0%,_transparent_60%)]",
    },
    {
      title: "Avg Hours Today",
      value: stats.avgHoursToday,
      subtitle: "Completed sessions",
      percentage: inactiveTrend.percentage,
      icon: <Clock className="text-[#D97706] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FFFBEB]",
      sparklineData: inactiveTrend.sparklineData,
      sparklineColor: "#D97706",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#fef3c7_0%,_transparent_60%)]",
    },
  ];

  return (
    <DashboardLayout>
      <div className="p-4 sm:p-6 md:p-8 w-full min-w-0 max-w-[1600px] mx-auto">
        <div className="flex flex-col xl:flex-row gap-6 items-start">
          <div className="flex-1 min-w-0 space-y-6 pb-8">
            <div className="flex justify-between items-center flex-wrap gap-4">
              <div>
                <p className="text-sm text-gray-500">HR overview — roles and staff management</p>
                <div className="mt-3 inline-flex max-w-full overflow-x-auto custom-scrollbar rounded-xl sm:rounded-full border border-gray-200 bg-white p-0.5 text-xs sm:text-sm font-semibold">
                  <span className="px-4 py-1.5 rounded-full bg-[#A00000] text-white">Directory</span>
                  <Link
                    to="/team"
                    className="px-4 py-1.5 rounded-full text-gray-600 hover:bg-gray-50"
                  >
                    Teams
                  </Link>
                  <Link
                    to="/employees/attendance"
                    className="px-4 py-1.5 rounded-full text-gray-600 hover:bg-gray-50"
                  >
                    Attendance
                  </Link>
                  <Link
                    to="/employees/hierarchy"
                    className="px-4 py-1.5 rounded-full text-gray-600 hover:bg-gray-50"
                  >
                    Hierarchy
                  </Link>
                </div>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                {user?.role === "director" && (
                  <button
                    type="button"
                    onClick={handleOpenPendingDeletions}
                    className="flex items-center gap-2 px-4 py-2.5 border border-red-200 text-[#A00000] rounded-full text-sm font-semibold hover:bg-red-50"
                  >
                    Pending Deletions
                  </button>
                )}
                {canManageAccounts && (
                  <button
                    type="button"
                    onClick={handleOpenRoleHistory}
                    className="flex items-center gap-2 px-4 py-2.5 border border-[#A00000] text-[#A00000] rounded-full text-sm font-semibold hover:bg-[#FDF4F6]"
                  >
                    View Role History
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
              {statCards.map((card, idx) => (
                <StatCard key={card.title} {...card} index={idx} />
              ))}
            </div>

            <EmployeeDirectorySidebar
              employees={employees}
              attendance={attendance}
              className="block xl:hidden"
              canManageAccounts={canManageAccounts}
              onApprove={handleApprove}
              onReject={handleReject}
            />

            <AttendanceManagement
              employees={employees}
              records={attendance}
              loading={attendanceLoading}
              onLoad={loadAttendance}
              onCreate={async (payload) => {
                try {
                  await clockService.createSession({
                    userId: payload.userId,
                    date: payload.date,
                    clockInAt: payload.clockInAt,
                    clockOutAt: payload.clockOutAt || null,
                  });
                  showSuccessToast("Session added");
                } catch (err: any) {
                  toast.error(err?.response?.data?.message || "Failed to add session");
                  throw err;
                }
              }}
              onUpdate={async (id, payload) => {
                try {
                  await clockService.updateSession(id, {
                    date: payload.date,
                    clockInAt: payload.clockInAt,
                    clockOutAt: payload.clockOutAt || null,
                  });
                  showSuccessToast("Session updated");
                } catch (err: any) {
                  toast.error(err?.response?.data?.message || "Failed to update session");
                  throw err;
                }
              }}
              onDelete={async (id) => {
                showConfirmModal({
                  title: "Delete this session?",
                  message: "This cannot be undone.",
                  confirmText: "Delete",
                  cancelText: "Cancel",
                  type: "danger",
                  onConfirm: async () => {
                    try {
                      await clockService.deleteSession(id);
                      showSuccessToast("Session deleted");
                      // Keep the user's selected From/To range (don't reset to today)
                      loadAttendance();
                    } catch (err: any) {
                      toast.error(err?.response?.data?.message || "Failed to delete session");
                    }
                  },
                });
              }}
            />

            <EmployeeDirectoryTable
              employees={employees}
              onBlock={handleBlock}
              onUnblock={handleUnblock}
              onApprove={handleApprove}
              onReject={handleReject}
              onDelete={handleDelete}
              canManageAccounts={canManageAccounts}
              viewerRole={user?.role}
            />
          </div>

          <div className="w-full xl:w-[300px] shrink-0 hidden xl:block xl:sticky xl:top-6">
            <EmployeeDirectorySidebar
              employees={employees}
              attendance={attendance}
              canManageAccounts={canManageAccounts}
              onApprove={handleApprove}
              onReject={handleReject}
            />
          </div>
        </div>
      </div>
      <EmployeeRoleHistoryModal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        records={roleHistoryRows}
        loading={historyLoading}
      />
      <EmployeePendingDeletionsModal
        open={pendingDeletionsOpen}
        onClose={() => setPendingDeletionsOpen(false)}
        records={pendingDeletions}
        loading={pendingDeletionsLoading}
        onApprove={handleApproveDeletion}
        onReject={handleRejectDeletion}
      />
      <EmployeeForm
        isOpen={addOpen}
        onClose={() => setAddOpen(false)}
        onSuccess={refetchEmployees}
      />
    </DashboardLayout>
  );
};
