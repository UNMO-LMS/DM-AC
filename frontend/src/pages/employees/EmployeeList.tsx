import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import {
  ManagementKpiCards,
  type ManagementKpiCardItem,
} from "../../components/dashboard/ManagementKpiCards";
import { NotificationBellButton } from "../../components/notifications/NotificationBellButton";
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
import {
  EmployeeRoleHistoryModal,
  type EmployeeRoleHistoryRow,
} from "../../components/employees/EmployeeRoleHistoryModal";
import { EmployeeForm } from "./EmployeeForm";
import {
  EmployeePendingDeletionsModal,
  type PendingDeletionUser,
} from "../../components/employees/EmployeePendingDeletionsModal";

export const EmployeeList: React.FC = () => {
  const { user } = useCurrentUser();
  const canManageAccounts = user?.role === "director" || user?.role === "admin";
  const [searchParams, setSearchParams] = useSearchParams();
  const [addOpen, setAddOpen] = useState(false);
  const [activeKpi, setActiveKpi] = useState("all");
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
      message:
        "This employee will be permanently removed from the system. This action cannot be undone.",
      confirmText: "Permanently Delete",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        try {
          await employeeService.approveDeletion(id);
          showSuccessToast("Employee permanently deleted");
          loadPendingDeletions();
        } catch (err: any) {
          toast.error(
            err?.response?.data?.message || "Failed to permanently delete employee"
          );
        }
      },
    });
  };

  const handleRejectDeletion = (id: number) => {
    showConfirmModal({
      title: "Reject Deletion & Restore?",
      message:
        "This employee will be restored and will be able to access the system again.",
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
      <DashboardLayout hideHeader>
        <div className="flex items-center justify-center h-full min-h-[60vh] p-12">
          <div className="animate-spin rounded-full h-11 w-11 border-b-2 border-[#9E0000]" />
        </div>
      </DashboardLayout>
    );
  }

  if (error) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex flex-col items-center justify-center h-full min-h-[60vh] p-12 text-center max-w-lg mx-auto">
          <p className="text-lg font-semibold text-gray-900 mb-2">
            Could not load employees
          </p>
          <p className="text-sm text-gray-500 mb-6">{error}</p>
          <button
            type="button"
            onClick={() => refetchEmployees()}
            className="px-4 py-2 bg-[#9E0000] text-white rounded-lg text-sm font-semibold hover:bg-[#820000] cursor-pointer"
          >
            Retry
          </button>
        </div>
      </DashboardLayout>
    );
  }

  const approvedCount = employees.filter((e) => e.approvalStatus === "approved").length;
  const pendingCount = employees.filter((e) => e.approvalStatus === "pending").length;
  const blockedOrRejectedCount = employees.filter((e) =>
    ["blocked", "rejected"].includes(e.approvalStatus || "")
  ).length;

  const allTrend = calculateTrendData(employees, "createdAt");
  const activeTrend = calculateTrendData(
    employees,
    "createdAt",
    undefined,
    (e) => e.approvalStatus === "approved"
  );
  const pendingTrend = calculateTrendData(
    employees,
    "createdAt",
    undefined,
    (e) => e.approvalStatus === "pending"
  );
  const inactiveTrend = calculateTrendData(
    employees,
    "createdAt",
    undefined,
    (e) => ["blocked", "rejected"].includes(e.approvalStatus || "")
  );

  const kpiCards: ManagementKpiCardItem[] = [
    {
      id: "all",
      label: "All Employees",
      count: stats.total,
      amount: "Registered staff",
      changePercent: allTrend.percentage,
      sparklineData: allTrend.sparklineData,
      accentColor: "#9E0000",
      activeBackground: "linear-gradient(135deg, #A80000 0%, #8A0000 100%)",
    },
    {
      id: "approved",
      label: "Approved",
      count: approvedCount,
      amount: `${stats.activeNow} clocked in`,
      changePercent: activeTrend.percentage,
      sparklineData: activeTrend.sparklineData,
      accentColor: "#15803D",
      activeBackground: "linear-gradient(135deg, #16A34A 0%, #15803D 100%)",
    },
    {
      id: "pending",
      label: "Pending",
      count: pendingCount,
      amount: "Awaiting approval",
      changePercent: pendingTrend.percentage,
      sparklineData: pendingTrend.sparklineData,
      accentColor: "#C26D1F",
      activeBackground: "linear-gradient(135deg, #D97706 0%, #B45309 100%)",
    },
    {
      id: "blocked",
      label: "Blocked / Rejected",
      count: blockedOrRejectedCount,
      amount: "Restricted access",
      changePercent: inactiveTrend.percentage,
      sparklineData: inactiveTrend.sparklineData,
      accentColor: "#C81E1E",
      activeBackground: "linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)",
    },
    {
      id: "hours",
      label: "Avg Hours Today",
      count: stats.avgHoursToday,
      amount: `${stats.onBreak} on break`,
      sparklineData: allTrend.sparklineData,
      accentColor: "#2563EB",
      activeBackground: "linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)",
    },
  ];

  const displayedEmployees =
    activeKpi === "approved"
      ? employees.filter((e) => e.approvalStatus === "approved")
      : activeKpi === "pending"
        ? employees.filter((e) => e.approvalStatus === "pending")
        : activeKpi === "blocked"
          ? employees.filter((e) =>
              ["blocked", "rejected"].includes(e.approvalStatus || "")
            )
          : employees;

  return (
    <DashboardLayout hideHeader>
      <div className="p-4 sm:p-6 lg:p-8 w-full max-w-[1600px] mx-auto space-y-5">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-[22px] sm:text-[24px] font-bold text-[#111827] tracking-tight leading-tight">
              Employee Management
            </h1>
            <p className="text-[13px] text-gray-500 mt-0.5">
              HR overview — roles, attendance and staff management
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto max-w-full">
            <div className="inline-flex flex-wrap items-center rounded-lg bg-gray-100 p-0.5 border border-gray-200/80 max-w-full">
              <span className="h-8 px-3 rounded-md bg-white text-[#9E0000] shadow-xs text-[12.5px] font-semibold inline-flex items-center">
                Directory
              </span>
              <Link
                to="/team"
                className="h-8 px-3 rounded-md text-[12.5px] font-semibold text-gray-600 hover:text-gray-900 inline-flex items-center"
              >
                Teams
              </Link>
              <Link
                to="/employees/attendance"
                className="h-8 px-3 rounded-md text-[12.5px] font-semibold text-gray-600 hover:text-gray-900 inline-flex items-center"
              >
                Attendance
              </Link>
              <Link
                to="/employees/hierarchy"
                className="h-8 px-3 rounded-md text-[12.5px] font-semibold text-gray-600 hover:text-gray-900 inline-flex items-center"
              >
                Hierarchy
              </Link>
            </div>

            {user?.role === "director" && (
              <button
                type="button"
                onClick={handleOpenPendingDeletions}
                className="h-9 px-3.5 rounded-lg border border-red-200 bg-white text-[#9E0000] text-[13px] font-semibold hover:bg-red-50 transition-colors cursor-pointer"
              >
                Pending Deletions
              </button>
            )}
            {canManageAccounts && (
              <button
                type="button"
                onClick={handleOpenRoleHistory}
                className="h-9 px-3.5 rounded-lg border border-gray-200 bg-white text-gray-700 text-[13px] font-semibold hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Role History
              </button>
            )}
            <NotificationBellButton />
            {canManageAccounts && (
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="inline-flex items-center justify-center h-9 px-4 rounded-lg bg-[#9E0000] hover:bg-[#820000] text-white text-[13px] font-semibold transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.08)] cursor-pointer"
              >
                New Employee
              </button>
            )}
          </div>
        </div>

        {/* 5 KPI Sparkline Cards */}
        <ManagementKpiCards
          cards={kpiCards}
          activeId={activeKpi}
          onSelect={(id) => {
            if (id === "hours") return;
            setActiveKpi(id);
          }}
        />

        <div className="flex flex-col xl:flex-row gap-6 items-start">
          <div className="flex-1 min-w-0 space-y-5 pb-6">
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
                      loadAttendance();
                    } catch (err: any) {
                      toast.error(
                        err?.response?.data?.message || "Failed to delete session"
                      );
                    }
                  },
                });
              }}
            />

            <EmployeeDirectoryTable
              employees={displayedEmployees}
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
