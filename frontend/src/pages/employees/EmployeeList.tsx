import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  Ban,
  Check,
  Eye,
  MoreHorizontal,
  Trash2,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import {
  ManagementListShell,
  type ManagementStatusOption,
  type ManagementTableColumn,
} from "../../components/dashboard/ManagementListShell";
import type { ManagementKpiCardItem } from "../../components/dashboard/ManagementKpiCards";
import { PageSkeleton } from "../../components/ui/Skeleton";
import { calculateTrendData } from "../../lib/trendUtils";
import { exportToCsv } from "../../lib/exportCsv";
import { useEmployees } from "../../hooks/useEmployees";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { employeeService } from "../../api/employeeService";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { EmployeeAvatar } from "../../components/shared/EmployeeAvatar";
import { AssignedMachinesList } from "../../components/shared/AssignedMachinesList";
import { EmployeeHoverCard } from "../../components/employees/EmployeeHoverCard";
import { EmployeeStatusPill } from "../../components/employees/EmployeeStatusPill";
import { EmployeeRolePills } from "../../components/employees/EmployeeRolePills";
import {
  EmployeeRoleHistoryModal,
  type EmployeeRoleHistoryRow,
} from "../../components/employees/EmployeeRoleHistoryModal";
import { EmployeeForm } from "./EmployeeForm";
import {
  EmployeePendingDeletionsModal,
  type PendingDeletionUser,
} from "../../components/employees/EmployeePendingDeletionsModal";
import {
  employeeStatusLabel,
  formatAccessRoles,
  type Employee,
} from "../../types/employee.types";

const STATUS_OPTIONS: ManagementStatusOption[] = [
  { label: "All Status", value: "all" },
  { label: "Active", value: "approved" },
  { label: "Pending", value: "pending" },
  { label: "Blocked / Rejected", value: "blocked" },
  { label: "Rejected", value: "rejected" },
];

function formatRelativeTime(iso?: string | null) {
  if (!iso) return "Never logged in";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "Never logged in";
  const diff = Math.max(0, Date.now() - t);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function exportEmployeesCsv(rows: Employee[]) {
  exportToCsv(`employees-${new Date().toISOString().slice(0, 10)}`, rows, [
    { header: "Full Name", value: (e) => e.fullName },
    { header: "Email", value: (e) => e.email },
    { header: "Designation", value: (e) => e.designation || "" },
    {
      header: "Role",
      value: (e) => formatAccessRoles(e.role, e.alsoMachinistApprovedAt),
    },
    { header: "Status", value: (e) => employeeStatusLabel(e.approvalStatus) },
    {
      header: "Assigned Machines",
      value: (e) =>
        (e.assignedMachines ?? []).map((m) => m.name).join(", "),
    },
    { header: "Last Active", value: (e) => e.lastActivityAt || "" },
  ]);
}

export const EmployeeList: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useCurrentUser();
  const canManageAccounts = user?.role === "director" || user?.role === "admin";
  const [searchParams, setSearchParams] = useSearchParams();
  const [addOpen, setAddOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState("all");
  const [openDropdownId, setOpenDropdownId] = useState<number | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [roleHistoryRows, setRoleHistoryRows] = useState<EmployeeRoleHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [pendingDeletionsOpen, setPendingDeletionsOpen] = useState(false);
  const [pendingDeletions, setPendingDeletions] = useState<PendingDeletionUser[]>([]);
  const [pendingDeletionsLoading, setPendingDeletionsLoading] = useState(false);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpenDropdownId(null);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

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
    stats,
    refetchEmployees,
    setEmployeeApprovalStatus,
  } = useEmployees();

  const handleDelete = useCallback(
    (id: number) => {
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
    },
    [employees, refetchEmployees]
  );

  const handleBlock = useCallback(
    (id: number) => {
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
    },
    [refetchEmployees, setEmployeeApprovalStatus]
  );

  const handleUnblock = useCallback(
    (id: number) => {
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
    },
    [refetchEmployees, setEmployeeApprovalStatus]
  );

  const handleApprove = useCallback(
    (id: number) => {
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
    },
    [employees, refetchEmployees, setEmployeeApprovalStatus]
  );

  const handleReject = useCallback(
    (id: number) => {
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
    },
    [employees, refetchEmployees, setEmployeeApprovalStatus]
  );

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

  const searchPredicate = useCallback((emp: Employee, term: string) => {
    const s = term.toLowerCase();
    return [
      emp.fullName,
      emp.email,
      emp.designation,
      emp.role,
      formatAccessRoles(emp.role, emp.alsoMachinistApprovedAt),
    ].some((f) => f?.toLowerCase().includes(s));
  }, []);

  const statusPredicate = useCallback((emp: Employee, statusValue: string) => {
    if (statusValue === "all") return true;
    if (statusValue === "blocked") {
      return ["blocked", "rejected"].includes(emp.approvalStatus || "");
    }
    return emp.approvalStatus === statusValue;
  }, []);

  const missingClockOutCount = useMemo(
    () => attendance.filter((r) => !r.clockOutAt).length,
    [attendance]
  );

  const sortedEmployees = useMemo(() => {
    return [...employees].sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [employees]);

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <PageSkeleton />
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

  const columns: ManagementTableColumn<Employee>[] = [
    {
      header: "Employee",
      className: "min-w-[230px]",
      sortValue: (emp) => emp.fullName,
      cell: (emp) => (
        <div className="min-w-0 max-w-[260px]">
          <EmployeeHoverCard
            employee={{
              id: emp.id,
              name: emp.fullName,
              jobTitle: emp.designation,
              department: undefined,
              status: emp.approvalStatus === "blocked" ? "inactive" : "active",
              avatarUrl: (emp as any).avatarUrl ?? emp.profileImage,
              avatarPresetId: (emp as any).avatarPresetId,
            }}
          >
            {(display) => (
              <div className="flex items-center gap-2.5 min-w-0">
                <EmployeeAvatar
                  name={display.name || emp.fullName}
                  avatarUrl={display.avatarUrl}
                  avatarPresetId={display.avatarPresetId}
                  size="sm"
                />
                <div className="min-w-0 leading-tight">
                  <div
                    className="font-semibold text-[#111827] text-[13px] truncate"
                    title={display.name || emp.fullName}
                  >
                    {display.name || emp.fullName}
                  </div>
                  <div
                    className="text-[11px] text-gray-400 truncate mt-0.5"
                    title={emp.designation || "—"}
                  >
                    {emp.designation || "—"}
                  </div>
                </div>
              </div>
            )}
          </EmployeeHoverCard>
        </div>
      ),
    },
    {
      header: "Email",
      className: "min-w-[190px]",
      sortValue: (emp) => emp.email,
      cell: (emp) => (
        <div className="text-[13px] text-gray-600 truncate max-w-[220px]" title={emp.email}>
          {emp.email}
        </div>
      ),
    },
    {
      header: "Role",
      className: "min-w-[165px] whitespace-nowrap",
      sortValue: (emp) => formatAccessRoles(emp.role, emp.alsoMachinistApprovedAt),
      cell: (emp) => (
        <EmployeeRolePills
          role={emp.role}
          alsoMachinistApprovedAt={emp.alsoMachinistApprovedAt}
        />
      ),
    },
    {
      header: "Machines",
      className: "min-w-[180px] max-w-[260px]",
      cell: (emp) =>
        (emp.assignedMachines?.length ?? 0) > 0 ? (
          <AssignedMachinesList machines={emp.assignedMachines!} compact />
        ) : emp.role === "machinist" || emp.alsoMachinistApprovedAt ? (
          <span className="text-[13px] text-gray-400">None</span>
        ) : (
          <span className="text-[13px] text-gray-300">—</span>
        ),
    },
    {
      header: "Status",
      className: "w-[125px] whitespace-nowrap",
      sortValue: (emp) => emp.approvalStatus || "",
      cell: (emp) => <EmployeeStatusPill status={emp.approvalStatus} />,
    },
    {
      header: "Last Active",
      className: "w-[130px] whitespace-nowrap",
      sortValue: (emp) =>
        emp.lastActivityAt ? new Date(emp.lastActivityAt).getTime() : 0,
      cell: (emp) => (
        <span className="text-[13px] text-gray-600 whitespace-nowrap">
          {formatRelativeTime(emp.lastActivityAt)}
        </span>
      ),
    },
    {
      header: "Action",
      className: "w-[96px] whitespace-nowrap",
      headerClassName: "text-center",
      cell: (emp) => {
        const isEmpDirector = emp.role === "director";
        const canManageThisEmp =
          canManageAccounts && (!isEmpDirector || user?.role === "director");
        const isMenuOpen = openDropdownId === emp.id;

        return (
          <div
            ref={isMenuOpen ? dropdownRef : undefined}
            className="flex items-center justify-center gap-1 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              title="View / Edit"
              aria-label="View or edit employee"
              onClick={() => navigate(`/employees/${emp.id}`)}
              className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
            >
              <Eye className="w-4 h-4" />
            </button>

            {canManageThisEmp ? (
              <div className="relative">
                <button
                  type="button"
                  title="More actions"
                  aria-label="More employee actions"
                  onClick={() => setOpenDropdownId(isMenuOpen ? null : emp.id)}
                  className={`p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-all cursor-pointer ${
                    isMenuOpen
                      ? "opacity-100 bg-gray-100 text-gray-900"
                      : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                  }`}
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                {isMenuOpen && (
                  <div className="absolute right-0 top-full mt-1 bg-white border border-gray-200 rounded-xl shadow-lg z-50 p-1 min-w-[136px] flex flex-col items-stretch">
                    {emp.approvalStatus === "pending" && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenDropdownId(null);
                            handleApprove(emp.id);
                          }}
                          className="flex items-center gap-2 px-3 py-2 text-[13px] text-emerald-700 hover:bg-emerald-50 rounded-lg text-left cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenDropdownId(null);
                            handleReject(emp.id);
                          }}
                          className="flex items-center gap-2 px-3 py-2 text-[13px] text-red-600 hover:bg-red-50 rounded-lg text-left cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" /> Reject
                        </button>
                      </>
                    )}
                    {emp.approvalStatus !== "pending" && (
                      <>
                        {emp.approvalStatus === "blocked" ? (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenDropdownId(null);
                              handleUnblock(emp.id);
                            }}
                            className="flex items-center gap-2 px-3 py-2 text-[13px] text-emerald-700 hover:bg-emerald-50 rounded-lg text-left cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" /> Unblock
                          </button>
                        ) : emp.approvalStatus === "approved" ? (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenDropdownId(null);
                              handleBlock(emp.id);
                            }}
                            className="flex items-center gap-2 px-3 py-2 text-[13px] text-[#9E0000] hover:bg-red-50 rounded-lg text-left cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" /> Block
                          </button>
                        ) : emp.approvalStatus === "rejected" ? (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenDropdownId(null);
                              handleApprove(emp.id);
                            }}
                            className="flex items-center gap-2 px-3 py-2 text-[13px] text-emerald-700 hover:bg-emerald-50 rounded-lg text-left cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" /> Approve
                          </button>
                        ) : null}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setOpenDropdownId(null);
                        handleDelete(emp.id);
                      }}
                      className="flex items-center gap-2 px-3 py-2 text-[13px] text-red-600 hover:bg-red-50 rounded-lg text-left cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <span className="w-7 h-7 shrink-0" aria-hidden />
            )}
          </div>
        );
      },
    },
  ];

  const headerControls = (
    <div className="flex flex-wrap items-center gap-2">
      {missingClockOutCount > 0 && (
        <Link
          to="/employees/attendance"
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-amber-300 bg-amber-50 text-[12px] font-semibold text-amber-900 hover:bg-amber-100/80 transition-colors"
          title="View open clock-in sessions in Attendance"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          {missingClockOutCount} open clock-in{missingClockOutCount === 1 ? "" : "s"}
        </Link>
      )}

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
    </div>
  );

  return (
    <DashboardLayout hideHeader>
      <ManagementListShell
        title="Employee Management"
        headerExtra={headerControls}
        primaryActionLabel={canManageAccounts ? "New Employee" : undefined}
        onPrimaryAction={canManageAccounts ? () => setAddOpen(true) : undefined}
        getExportDate={(e) => e.createdAt}
        onExport={(rows) => exportEmployeesCsv(rows)}
        kpiCards={kpiCards}
        activeKpiId={activeFilter}
        onKpiSelect={(id) => {
          if (id === "hours") return;
          setActiveFilter(id);
        }}
        searchPlaceholder="Search Employee..."
        searchPredicate={searchPredicate}
        statusOptions={STATUS_OPTIONS}
        activeStatus={activeFilter}
        onStatusChange={setActiveFilter}
        statusPredicate={statusPredicate}
        data={sortedEmployees}
        columns={columns}
        getRowKey={(emp) => emp.id}
        getRowLink={(emp) => `/employees/${emp.id}`}
        pageSize={12}
        ledgerStyle
        emptyTitle="No employees found"
        emptyDescription="Try adjusting your search term or selecting a different status."
      />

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
