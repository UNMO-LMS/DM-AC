import { useCallback, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Clock3, ExternalLink, X } from "lucide-react";
import toast from "react-hot-toast";

import { DashboardLayout } from "../layout/DashboardLayout";
import { NotificationBellButton } from "../notifications/NotificationBellButton";
import { PinPad } from "../clock/PinPad";
import { useEmployeeDetail } from "../../hooks/useEmployeeDetail";
import { SelfProfileEditModal } from "../profile/SelfProfileEditModal";
import { ProfileChangeRequestCard } from "../profile/ProfileChangeRequestCard";
import { notifyProfileUpdated } from "../../lib/profileSync";
import { EmployeeForm } from "../../pages/employees/EmployeeForm";
import { PageSkeleton } from "../ui/Skeleton";
import { employeeService } from "../../api/employeeService";
import { employeeDetailService } from "../../api/employeeDetailService";
import { profileService } from "../../api/profileService";
import { clockService } from "../../api/clockService";
import { showConfirmModal } from "../ui/ConfirmModal";
import { showSuccessToast } from "../ui/CustomToast";

import { ProfileHeroBanner } from "./profile/ProfileHeroBanner";
import { ProfileKpiCards, type ProfileKpiItem } from "./profile/ProfileKpiCards";
import { ProfileTasksCard, type TaskStats } from "./profile/ProfileTasksCard";
import { ProfileScreentimeDevicesCard } from "./profile/ProfileScreentimeDevicesCard";
import { ProfileCalendarCard } from "./profile/ProfileCalendarCard";

type ViewerRole = "director" | "admin" | "accountant" | "machinist";

function isPrivileged(role: ViewerRole) {
  return role === "director" || role === "admin";
}

function formatHoursMinutes(val?: number | null): string {
  if (val === undefined || val === null) return "0h 0m";
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return "0h 0m";
  const totalMinutes = Math.round(n * 60);
  return `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`;
}

function formatMinutesAsHM(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes || 0));
  return `${Math.floor(safe / 60)}h ${safe % 60}m`;
}

export function EmployeeDetailView({
  employeeId,
  viewerRole,
  isSelf = false,
  viewerUserId,
}: {
  employeeId: string | number;
  viewerRole: ViewerRole;
  isSelf?: boolean;
  viewerUserId?: string | number;
}) {
  const stringId = String(employeeId);
  const navigate = useNavigate();

  const isViewerMismatch =
    !isPrivileged(viewerRole) && viewerUserId != null && String(viewerUserId) !== stringId;

  const effectiveEmployeeId =
    isViewerMismatch && viewerUserId != null ? String(viewerUserId) : stringId;

  const {
    detail,
    setDetail,
    analytics,
    sideInfo,
    usage,
    loading,
    error,
  } = useEmployeeDetail(effectiveEmployeeId);

  const [selfEditOpen, setSelfEditOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [clockBusy, setClockBusy] = useState(false);
  const [clockPinModalOpen, setClockPinModalOpen] = useState(false);
  const [clockPinError, setClockPinError] = useState<string>("");
  const [calendarRefreshKey, setCalendarRefreshKey] = useState(0);
  const [reviewingReq, setReviewingReq] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [activeDeviceLabel, setActiveDeviceLabel] = useState<string | null>(null);
  const [taskStats, setTaskStats] = useState<TaskStats>({ total: 0, completed: 0, open: 0 });

  const handleTaskStatsChange = useCallback((stats: TaskStats) => {
    setTaskStats(stats);
  }, []);

  const handleActiveDeviceChange = useCallback((label: string | null) => {
    setActiveDeviceLabel(label);
  }, []);

  const isTargetDirector = detail?.role === "director";
  const isViewerDirector = viewerRole === "director";
  const isDirectManager = Boolean(
    detail?.managerId && viewerUserId && String(detail.managerId) === String(viewerUserId)
  );

  const refreshDetail = async () => {
    const updated = await employeeDetailService.getDetail(effectiveEmployeeId);
    if (updated) setDetail(updated);
  };

  const handleDeleteEmployee = () => {
    if (!detail) return;
    showConfirmModal({
      title: "Delete Employee?",
      message: `Are you sure you want to permanently delete ${detail.name}? This will remove all their records and cannot be undone.`,
      confirmText: "Delete",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        try {
          await employeeService.deleteEmployee(Number(detail.id));
          showSuccessToast("Employee deleted successfully");
          navigate("/employees");
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to delete employee");
        }
      },
    });
  };

  const handleApproveChangeRequest = async (requestId: number) => {
    setReviewingReq(true);
    try {
      await profileService.approveChangeRequest(requestId);
      showSuccessToast("Profile changes approved successfully");
      await refreshDetail();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to approve profile changes");
    } finally {
      setReviewingReq(false);
    }
  };

  const handleRejectChangeRequest = async (requestId: number) => {
    setReviewingReq(true);
    try {
      await profileService.rejectChangeRequest(requestId, rejectReason);
      showSuccessToast("Profile change request rejected");
      setRejectModalOpen(false);
      setRejectReason("");
      await refreshDetail();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to reject profile changes");
    } finally {
      setReviewingReq(false);
    }
  };

  const isClockedIn = Boolean(
    detail?.liveStatus?.attendanceToday?.toLowerCase().includes("clocked in") &&
      !detail?.liveStatus?.attendanceToday?.toLowerCase().includes("not clocked")
  );

  const handleOpenClockModal = () => {
    setClockPinError("");
    setClockPinModalOpen(true);
  };

  const handleClockPinSubmit = async (pin: string) => {
    if (!detail) return;
    setClockBusy(true);
    setClockPinError("");
    try {
      const verify = await clockService.validatePin(pin);
      if (!verify?.ok) {
        setClockPinError(verify?.message || "Invalid PIN. Please try again.");
        return;
      }
      if (verify.userId != null && Number(verify.userId) !== Number(detail.id)) {
        setClockPinError(`This PIN does not match ${detail.name}.`);
        return;
      }

      if (isClockedIn) {
        const res = await clockService.clockOut(Number(detail.id), null);
        if (!res?.ok) {
          setClockPinError(res?.message || "Unable to clock out.");
          return;
        }
        showSuccessToast(res.message || "Clocked out successfully");
      } else {
        const res = await clockService.clockIn(Number(detail.id), null);
        if (!res?.ok) {
          setClockPinError(res?.message || "Unable to clock in.");
          return;
        }
        showSuccessToast(res.message || "Clocked in successfully");
      }

      setClockPinModalOpen(false);
      await refreshDetail();
      setCalendarRefreshKey((k) => k + 1);
    } catch (err: any) {
      setClockPinError(
        err?.response?.data?.message || err?.message || "Unable to verify PIN or update clock status"
      );
    } finally {
      setClockBusy(false);
    }
  };

  const kpis = useMemo(() => analytics?.kpis, [analytics]);

  const kpiItems: ProfileKpiItem[] = useMemo(() => {
    const dailyUsage = usage?.dailyUsage ?? [];
    const totalScreentimeMins = dailyUsage.reduce((sum, d) => sum + (d.activeMinutes || 0), 0);
    const activeDaysCount = dailyUsage.filter((d) => (d.activeMinutes || 0) > 0).length;

    const hoursVal = kpis ? formatHoursMinutes(kpis.totalWorkingHoursThisMonth) : "0h 0m";
    const overtimeHrs = Math.round(Number(kpis?.overtimeHoursThisMonth ?? 0));

    const hasEntitlement = kpis?.holidayEntitlement != null && kpis.holidayEntitlement > 0;
    const leaveValue = hasEntitlement
      ? `${kpis?.holidayRemaining ?? 0} days`
      : `${kpis?.holidayRemaining ?? kpis?.leavesTakenThisMonth ?? 0} days`;
    const leaveSub = hasEntitlement
      ? `${kpis?.holidayRemaining ?? 0} / ${kpis?.holidayEntitlement} remaining`
      : `${kpis?.leavesTakenThisMonth ?? 0} taken this month`;

    return [
      {
        id: "hours",
        label: "Hours This Month",
        value: hoursVal,
        subtitle: `${overtimeHrs}h overtime`,
        variant: "hours",
      },
      {
        id: "leave",
        label: "Leave Balance",
        value: leaveValue,
        subtitle: leaveSub,
        variant: "leave",
      },
      {
        id: "screentime",
        label: "Screentime (30d)",
        value: formatMinutesAsHM(totalScreentimeMins),
        subtitle: `${activeDaysCount} active days`,
        variant: "screentime",
      },
      {
        id: "tasks",
        label: "Today's Tasks",
        value: `${taskStats.open} open`,
        subtitle: `${taskStats.completed} of ${taskStats.total} completed`,
        variant: "tasks",
      },
    ];
  }, [kpis, usage, taskStats]);

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <PageSkeleton />
      </DashboardLayout>
    );
  }

  if (isViewerMismatch) {
    return <Navigate to="/profile" replace />;
  }

  if (error || !detail) {
    return (
      <DashboardLayout>
        <div className="p-8 text-center text-red-600">{error || "Employee not found"}</div>
      </DashboardLayout>
    );
  }

  const canEditOtherProfile = isTargetDirector
    ? isViewerDirector
    : isPrivileged(viewerRole) || isDirectManager;
  const canEditOwnProfile = isSelf || (viewerUserId != null && String(viewerUserId) === stringId);
  const showEditButton = canEditOtherProfile || canEditOwnProfile;
  const canDeleteTarget = !isSelf && (isTargetDirector ? isViewerDirector : isPrivileged(viewerRole));
  const canClockToggle = canEditOwnProfile || isPrivileged(viewerRole);
  const canViewDevices = isSelf || viewerRole === "director" || viewerRole === "admin";
  const canManageDevices = showEditButton && (isSelf || viewerRole === "director");
  const isActive = detail.status === "active";

  const handleOpenEdit = () => {
    const canAdminEdit = isTargetDirector ? isViewerDirector : isPrivileged(viewerRole);
    if (canAdminEdit) {
      setEditOpen(true);
    } else {
      setSelfEditOpen(true);
    }
  };

  return (
    <DashboardLayout hideHeader>
      <div className="w-full min-w-0 max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-7 py-5 flex flex-col gap-4 font-['Inter',sans-serif]">
        {/* Header matching ManagementListShell style across the app */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-[22px] sm:text-[24px] font-bold text-[#111827] tracking-tight leading-tight truncate">
                Employee Profile
              </h1>
              {detail.employeeCode && (
                <span className="inline-flex items-center rounded-full bg-[#FDF2F2] border border-[#F8DFDF] px-2.5 py-0.5 text-[11px] font-bold text-[#990F0F] shrink-0">
                  {detail.employeeCode}
                </span>
              )}
            </div>
            <p className="text-[12.5px] text-gray-500 mt-0.5 leading-snug truncate">
              {detail.jobTitle || detail.department || detail.name}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <NotificationBellButton />
          </div>
        </div>

        {/* Main Content Stack */}
        <div className="w-full space-y-4">
          {/* Pending Change Request Banner for Managers / Directors */}
          {detail.pendingProfileChangeRequest && (isDirectManager || isPrivileged(viewerRole)) && (
            <ProfileChangeRequestCard
              employeeName={detail.name}
              submittedAt={
                detail.pendingProfileChangeRequest.rawCreatedAt ||
                detail.pendingProfileChangeRequest.createdAt
              }
              profileImage={detail.avatarUrl}
              avatarPresetId={detail.avatarPresetId}
              currentValues={{
                fullName: detail.name,
                phone: sideInfo?.contactEmergency?.personalPhone,
                designation: detail.jobTitle,
                department: detail.department,
                team: detail.team,
                location: detail.location,
                shiftLabel: detail.shiftLabel,
                skills: sideInfo?.skills ? JSON.stringify(sideInfo.skills) : undefined,
                profileImage: detail.avatarUrl,
                avatarPresetId: detail.avatarPresetId,
              }}
              proposedChanges={detail.pendingProfileChangeRequest.proposedChanges}
              onApprove={() => handleApproveChangeRequest(detail.pendingProfileChangeRequest!.id)}
              onReject={() => setRejectModalOpen(true)}
              busy={reviewingReq}
              defaultExpanded
            />
          )}

          {/* Pending Change Request Banner for Self */}
          {detail.pendingProfileChangeRequest && isSelf && (
            <div className="bg-amber-50 border border-amber-200 rounded-[12px] p-4 flex items-center gap-3 text-amber-900">
              <Clock3 className="w-5 h-5 text-amber-600 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-amber-950">Profile Update Pending Approval</p>
                <p className="text-xs text-amber-800 mt-0.5">
                  Your submitted profile updates are awaiting approval from your Line Manager
                  {detail.managerName ? ` (${detail.managerName})` : ""}.
                </p>
              </div>
            </div>
          )}

          {/* Crimson Hero Banner */}
          <ProfileHeroBanner
            detail={detail}
            isActive={isActive}
            isClockedIn={isClockedIn}
            activeDeviceLabel={activeDeviceLabel}
            showEditButton={showEditButton}
            canClockToggle={canClockToggle}
            clockBusy={clockBusy}
            canDeleteTarget={canDeleteTarget}
            onClockToggle={handleOpenClockModal}
            onEdit={handleOpenEdit}
            onDelete={handleDeleteEmployee}
          />

          {/* 4 Soft-Tinted KPI Cards with Watermark Icons */}
          <ProfileKpiCards items={kpiItems} />

          {/* Bottom 3-Column Bento Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-5">
              <ProfileTasksCard
                employeeId={Number(effectiveEmployeeId)}
                canUpdate={isSelf}
                onStatsChange={handleTaskStatsChange}
              />
            </div>

            <div className="lg:col-span-4">
              <ProfileScreentimeDevicesCard
                employeeId={detail.id}
                dailyUsage={usage?.dailyUsage ?? []}
                loginCount30d={usage?.loginCount30d ?? 0}
                avgDailyMinutes={usage?.avgDailyMinutes ?? 0}
                canViewDevices={canViewDevices}
                canManageDevices={canManageDevices}
                onActiveDeviceChange={handleActiveDeviceChange}
              />
            </div>

            <div className="lg:col-span-3">
              <ProfileCalendarCard
                employeeId={effectiveEmployeeId}
                refreshKey={calendarRefreshKey}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Self Profile Edit Modal */}
      {showEditButton && (
        <SelfProfileEditModal
          isOpen={selfEditOpen}
          onClose={() => setSelfEditOpen(false)}
          initial={{
            userId: detail.id,
            fullName: detail.name,
            designation: detail.jobTitle,
            department: detail.department,
            team: detail.team,
            managerName: detail.managerName,
            joinedDate: detail.joinedDate,
            location: detail.location,
            shiftLabel: detail.shiftLabel,
            clockStatus: detail.liveStatus?.attendanceToday,
            skills: sideInfo?.skills || [],
            avatarUrl: detail.avatarUrl || null,
            avatarPresetId: detail.avatarPresetId || null,
          }}
          onSaved={(updated) => {
            if (updated) {
              notifyProfileUpdated({
                userId: detail.id,
                fullName: updated.fullName,
                avatarUrl: updated.avatarUrl ?? undefined,
                avatarPresetId: updated.avatarPresetId ?? undefined,
              });
            }
          }}
        />
      )}

      {/* Admin / Director Employee Edit Modal */}
      <EmployeeForm
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        employeeId={Number(detail.id)}
        onSuccess={async () => {
          setEditOpen(false);
          await refreshDetail();
        }}
      />

      {/* Clock-In / Clock-Out PIN Verification Modal */}
      {clockPinModalOpen && (
        <div
          className="fixed inset-0 bg-black/45 backdrop-blur-[2px] flex items-center justify-center z-50 p-4"
          onClick={() => !clockBusy && setClockPinModalOpen(false)}
        >
          <div
            className="bg-white rounded-[18px] border border-[#E2E8F0] p-6 w-full max-w-[380px] shadow-[0_24px_60px_rgba(15,23,42,0.18)] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[17px] font-bold text-[#0F172A] leading-tight">
                  {isClockedIn ? "Clock Out" : "Clock In"}
                </h3>
                <p className="text-[12.5px] text-[#64748B] mt-0.5">
                  Enter {isSelf ? "your" : `${detail.name}'s`} 4-digit PIN to{" "}
                  {isClockedIn ? "clock out" : "clock in"}.
                </p>
              </div>
              <button
                type="button"
                disabled={clockBusy}
                onClick={() => setClockPinModalOpen(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors cursor-pointer"
                aria-label="Close PIN modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <PinPad
              mode={isClockedIn ? "out" : "in"}
              onSubmit={(pin) => void handleClockPinSubmit(pin)}
              error={clockPinError}
              loading={clockBusy}
              disabled={clockBusy}
            />

            <div className="pt-2 border-t border-[#F1F5F9] flex items-center justify-center">
              <button
                type="button"
                onClick={() => {
                  setClockPinModalOpen(false);
                  navigate("/clock-in");
                }}
                className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#64748B] hover:text-[#990F0F] transition-colors cursor-pointer"
              >
                <span>Open full Clock In / Out page</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Profile Change Modal */}
      {rejectModalOpen && detail.pendingProfileChangeRequest && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-[12px] p-6 w-full max-w-md shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-gray-900">Reject Profile Change Request</h3>
            <p className="text-sm text-gray-600">
              Are you sure you want to reject the profile change request from{" "}
              <span className="font-semibold">{detail.name}</span>? You can provide an optional
              reason below:
            </p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason for declining (e.g. Please discuss with your manager first)"
              className="w-full rounded-[8px] border border-gray-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#990F0F]/20 focus:border-[#990F0F]"
              rows={3}
            />
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRejectModalOpen(false);
                  setRejectReason("");
                }}
                disabled={reviewingReq}
                className="px-4 py-2 rounded-[8px] border border-gray-200 text-sm font-semibold hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleRejectChangeRequest(detail.pendingProfileChangeRequest!.id)}
                disabled={reviewingReq}
                className="px-4 py-2 rounded-[8px] bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {reviewingReq ? "Rejecting…" : "Confirm Rejection"}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
