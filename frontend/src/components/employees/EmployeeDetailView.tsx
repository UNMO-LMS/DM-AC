import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Clock3,
  Pencil,
  Trash2,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { ReferenceLine } from "recharts";
import { ProfileUserCard } from "./ProfileUserCard";
import { CircularKpiCard } from "./CircularKpiCard";
import { ProfileSideCalendar } from "./ProfileSideCalendar";
import { ProfileActivityPanel } from "./ProfileActivityPanel";
import { ProfileTaskPanel } from "./ProfileTaskPanel";
import { DashboardLayout } from "../layout/DashboardLayout";
import { useEmployeeDetail } from "../../hooks/useEmployeeDetail";
import { SelfProfileEditModal } from "../profile/SelfProfileEditModal";
import { ProfileChangeRequestCard } from "../profile/ProfileChangeRequestCard";
import { notifyProfileUpdated } from "../../lib/profileSync";
import { UsageActivityCard } from "./UsageActivityCard";
import { EmployeeDevicesPanel } from "./EmployeeDevicesPanel";
import { EmployeeClockRecordsPanel } from "./EmployeeClockRecordsPanel";
import { EmployeeWorkflowTagsPanel } from "./EmployeeWorkflowTagsPanel";
import { EmployeeForm } from "../../pages/employees/EmployeeForm";
import { PageSkeleton } from "../ui/Skeleton";
import { EmployeeRolePills } from "./EmployeeRolePills";
import { EmployeeStatusPill } from "./EmployeeStatusPill";
import { employeeService } from "../../api/employeeService";
import { employeeDetailService } from "../../api/employeeDetailService";
import { profileService } from "../../api/profileService";
import { showConfirmModal } from "../ui/ConfirmModal";
import { showSuccessToast } from "../ui/CustomToast";
import toast from "react-hot-toast";

type ViewerRole = "director" | "admin" | "accountant" | "machinist";

function isPrivileged(role: ViewerRole) {
  return role === "director" || role === "admin";
}

function clampPct(v: unknown) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

function toYmd(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function defaultClockExportRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  return { from: toYmd(from), to: toYmd(now) };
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
    activity,
    sideInfo,
    usage,
    workflowTags,
    
    loading,
    error,
  } = useEmployeeDetail(effectiveEmployeeId);
  const [selfEditOpen, setSelfEditOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [breakMinutesDraft, setBreakMinutesDraft] = useState<string>("0");
  const [savingBreak, setSavingBreak] = useState(false);
  const [editingBreak, setEditingBreak] = useState(false);
  const [reviewingReq, setReviewingReq] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportFrom, setExportFrom] = useState(() => defaultClockExportRange().from);
  const [exportTo, setExportTo] = useState(() => defaultClockExportRange().to);

  useEffect(() => {
    if (detail) setBreakMinutesDraft(String(detail.breakMinutes ?? 0));
  }, [detail?.id, detail?.breakMinutes]);

  const isTargetDirector = detail?.role === "director";
  const isViewerDirector = viewerRole === "director";
  const isDirectManager = Boolean(
    detail?.managerId && viewerUserId && String(detail.managerId) === String(viewerUserId)
  );

  const canEditBreak = isTargetDirector
    ? isViewerDirector
    : isPrivileged(viewerRole) || (!isSelf && viewerRole !== "machinist");

  const handleSaveBreakMinutes = async () => {
    if (!detail) return;
    const next = Math.max(0, Math.min(480, Math.round(Number(breakMinutesDraft) || 0)));
    setSavingBreak(true);
    try {
      const res = await employeeService.updateBreakMinutes(detail.id, next);
      const saved = Number(res?.breakMinutes ?? res?.user?.breakMinutes ?? next);
      setBreakMinutesDraft(String(saved));
      setDetail((prev) => (prev ? { ...prev, breakMinutes: saved } : prev));
      setEditingBreak(false);
      showSuccessToast(`Break time set to ${saved} minutes`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update break time");
      setBreakMinutesDraft(String(detail.breakMinutes ?? 0));
    } finally {
      setSavingBreak(false);
    }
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
      const updated = await employeeDetailService.getDetail(effectiveEmployeeId);
      if (updated) setDetail(updated);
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
      const updated = await employeeDetailService.getDetail(effectiveEmployeeId);
      if (updated) setDetail(updated);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to reject profile changes");
    } finally {
      setReviewingReq(false);
    }
  };

  const handleExportClockHistory = async () => {
    if (!exportFrom || !exportTo) {
      toast.error("Select a from and to date");
      return;
    }
    try {
      setExportingCsv(true);
      await employeeDetailService.exportClockHistoryCsv(effectiveEmployeeId, {
        from: exportFrom,
        to: exportTo,
      });
      toast.success("Clock history CSV downloaded");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to download clock history CSV");
    } finally {
      setExportingCsv(false);
    }
  };

  const kpis = useMemo(() => analytics?.kpis, [analytics]);
  const clockRecords = activity?.clockRecords ?? [];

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

  // Non-directors cannot edit or delete a Director's profile
  const canEditOtherProfile = isTargetDirector
    ? isViewerDirector
    : isPrivileged(viewerRole) || isDirectManager;
  const canEditOwnProfile = isSelf || (viewerUserId != null && String(viewerUserId) === stringId);
  const showEditButton = canEditOtherProfile || canEditOwnProfile;
  const canDeleteTarget = !isSelf && (isTargetDirector ? isViewerDirector : isPrivileged(viewerRole));
  const canExportClocks =
    isSelf ||
    isPrivileged(viewerRole) ||
    (viewerUserId != null && String(viewerUserId) === stringId);

  const isActive = detail.status === "active";
  const isClockedIn =
    detail.liveStatus?.attendanceToday?.toLowerCase().includes("clocked in") &&
    !detail.liveStatus?.attendanceToday?.toLowerCase().includes("not clocked");

  return (
    <DashboardLayout hideHeader>
      <div className="p-4 sm:p-6 md:p-8 max-w-[1600px] mx-auto w-full space-y-5">
        {/* Top Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {!isSelf && (
              <button
                type="button"
                onClick={() => navigate("/employees")}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-gray-200 bg-white text-gray-600 hover:text-gray-900 hover:bg-gray-50 transition-colors shrink-0 cursor-pointer"
                title="Back to Employee Directory"
                aria-label="Back to Employee Directory"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[20px] sm:text-[22px] font-bold text-[#111827] tracking-tight truncate">
                  {detail.name}
                </h1>
                <EmployeeStatusPill
                  status={detail.status === "active" ? "approved" : "blocked"}
                />
                <EmployeeRolePills
                  role={detail.role}
                  alsoMachinistApprovedAt={detail.alsoMachinistApproved ? "approved" : null}
                />
              </div>
              <p className="text-[12.5px] text-gray-500 mt-0.5 truncate">
                {detail.jobTitle || detail.department || "Employee Profile"}
                {detail.employeeCode ? ` · ${detail.employeeCode}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canDeleteTarget && (
              <button
                type="button"
                onClick={handleDeleteEmployee}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-red-200 bg-white text-red-600 text-[13px] font-semibold hover:bg-red-50 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}
            {showEditButton && (
              <button
                type="button"
                onClick={() => {
                  const canAdminEdit = isTargetDirector
                    ? isViewerDirector
                    : isPrivileged(viewerRole);
                  if (canAdminEdit) {
                    setEditOpen(true);
                  } else {
                    setSelfEditOpen(true);
                  }
                }}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#9E0000] hover:bg-[#820000] text-white text-[13px] font-semibold transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.08)] cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Profile
              </button>
            )}
          </div>
        </div>
        {/* Pending Change Request Banner for Managers / Directors */}
        {detail.pendingProfileChangeRequest && (isDirectManager || isPrivileged(viewerRole)) && (
          <ProfileChangeRequestCard
            employeeName={detail.name}
            submittedAt={detail.pendingProfileChangeRequest.rawCreatedAt || detail.pendingProfileChangeRequest.createdAt}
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
              skills: sideInfo?.skills
                ? JSON.stringify(sideInfo.skills)
                : undefined,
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
          <div className="bg-amber-50 border border-amber-200 rounded-[10px] p-4 flex items-center gap-3 text-amber-900 shadow-sm">
            <Clock3 className="w-5 h-5 text-amber-600 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-amber-950">
                Profile Update Pending Approval
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                Your submitted profile updates are awaiting approval from your Line Manager{detail.managerName ? ` (${detail.managerName})` : ""}.
              </p>
            </div>
          </div>
        )}

        
        <div className="flex flex-col xl:flex-row gap-6">
          {/* Left Column */}
          <div className="w-full xl:w-[320px] 2xl:w-[350px] flex-shrink-0 flex flex-col gap-6">
            <ProfileUserCard 
              detail={detail}
              isActive={isActive}
              isClockedIn={!!isClockedIn}
              canDeleteTarget={canDeleteTarget}
              showEditButton={showEditButton}
              canEditOtherProfile={canEditOtherProfile}
              canEditOwnProfile={canEditOwnProfile}
              onEdit={() => {
                const canAdminEdit = isTargetDirector
                  ? isViewerDirector
                  : isPrivileged(viewerRole);
                if (canAdminEdit) {
                  setEditOpen(true);
                } else {
                  setSelfEditOpen(true);
                }
              }}
              onDelete={handleDeleteEmployee}
              isSelf={isSelf}
              breakMinutesDraft={breakMinutesDraft}
              setBreakMinutesDraft={setBreakMinutesDraft}
              editingBreak={editingBreak}
              setEditingBreak={setEditingBreak}
              savingBreak={savingBreak}
              handleSaveBreakMinutes={handleSaveBreakMinutes}
              canEditBreak={canEditBreak}
            />
            <ProfileActivityPanel activities={activity?.systemActivities || []} />
          </div>

          {/* Middle Column */}
          <div className="flex-1 min-w-0 flex flex-col gap-6">
            {/* KPI row */}
            {(() => {
              const formatDisplayHours = (val?: number | null): string => {
                if (val === undefined || val === null) return "0h 0m";
                const n = Number(val);
                if (!Number.isFinite(n) || n < 0) return "0h 0m";
                const totalMinutes = Math.round(n * 60);
                const hrs = Math.floor(totalMinutes / 60);
                const mins = totalMinutes % 60;
                return `${hrs}h ${mins}m`;
              };
return (
                <div className="grid grid-cols-1 min-[420px]:grid-cols-2 xl:grid-cols-4 gap-4">
                  <CircularKpiCard 
                    label="Total Working Hours" 
                    value={kpis ? formatDisplayHours(kpis.totalWorkingHoursThisMonth) : "—"} 
                    subtitle="This month" 
                    color="#9E0000" 
                    percent={clampPct((Number(kpis?.totalWorkingHoursThisMonth) || 0) / 1.6)} 
                  />
                  <CircularKpiCard 
                    label="Overtime Hours" 
                    value={kpis ? formatDisplayHours(kpis.overtimeHoursThisMonth) : "—"} 
                    subtitle="This month" 
                    color="#4F46E5" 
                    percent={clampPct(((Number(kpis?.overtimeHoursThisMonth) || 0) / 20) * 100)} 
                  />
                  <CircularKpiCard 
                    label="Average Daily Hours" 
                    value={kpis ? formatDisplayHours(kpis.averageDailyHours) : "—"} 
                    subtitle="This month" 
                    color="#10B981" 
                    percent={clampPct(((Number(kpis?.averageDailyHours) || 0) / 8) * 100)} 
                  />
                  <CircularKpiCard 
                    label="Remaining Holiday" 
                    value={
                      kpis && kpis.holidayEntitlement != null
                        ? `${kpis.holidayRemaining ?? 0}/${kpis.holidayEntitlement} days`
                        : kpis
                          ? `${kpis.leavesTakenThisMonth} days`
                          : "—"
                    }
                    subtitle="Remaining" 
                    color="#D97706" 
                    percent={kpis?.holidayEntitlement ? clampPct((Number(kpis.holidayRemaining) / Number(kpis.holidayEntitlement)) * 100) : 0} 
                  />
                </div>
              );
            })()}

            {/* Productivity Chart */}
            <div className="bg-white rounded-[12px] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] border border-gray-200/90">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-semibold text-[16px] text-gray-900">Productivity Chart</h3>
                  <p className="text-[12px] text-gray-400 mt-0.5">Monthly performance vs 86% target</p>
                </div>
              </div>
              <div className="h-[240px]">
                {(analytics?.productivityByMonth?.length ?? 0) > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics!.productivityByMonth} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke="#F3F4F6" />
                      <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#6B7280" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 12, fill: "#6B7280" }} axisLine={false} tickLine={false} />
                      <Tooltip
                        cursor={{ fill: "#F9FAFB" }}
                        formatter={(value: any) => [`${value ?? 0}%`, "Productivity"] as [string, string]}
                        contentStyle={{ borderRadius: 8, border: "1px solid #e5e7eb", fontSize: 12 }}
                      />
                      <Bar dataKey="value" fill="#9E0000" radius={[6, 6, 0, 0]} barSize={26} />
                      <ReferenceLine
                        y={86}
                        stroke="#10B981"
                        strokeDasharray="3 3"
                        label={{ value: "86% target", position: "insideTopRight", fill: "#059669", fontSize: 11 }}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full rounded-lg border border-dashed border-gray-200 flex items-center justify-center text-sm text-gray-400">
                    No productivity data yet
                  </div>
                )}
              </div>
            </div>

            {/* Clock Records */}
            <EmployeeClockRecordsPanel
              records={clockRecords}
              fromDate={exportFrom}
              toDate={exportTo}
              onFromDateChange={canExportClocks ? setExportFrom : undefined}
              onToDateChange={canExportClocks ? setExportTo : undefined}
              onExportCsv={canExportClocks ? handleExportClockHistory : undefined}
              exportingCsv={exportingCsv}
            />
            

          </div>

          {/* Right Column */}
          <div className="w-full xl:w-[320px] 2xl:w-[350px] flex-shrink-0 flex flex-col gap-6">
            <ProfileSideCalendar employeeId={effectiveEmployeeId} />
            <EmployeeWorkflowTagsPanel tags={workflowTags} />
            <ProfileTaskPanel employeeId={Number(effectiveEmployeeId)} canUpdate={isSelf} />
          </div>
        </div>

        {/* 
{/* Devices currently / recently signed in */}
        {(isSelf || viewerRole === "director") && (
          <EmployeeDevicesPanel
            employeeId={detail.id}
            canView
            canManage={showEditButton && (isSelf || viewerRole === "director")}
          />
        )}

        {/* Screentime usage */}
        <UsageActivityCard
          dailyUsage={usage?.dailyUsage ?? []}
          loginCount30d={usage?.loginCount30d ?? 0}
          avgDailyMinutes={usage?.avgDailyMinutes ?? 0}
        />
      </div>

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

      <EmployeeForm
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        employeeId={Number(detail.id)}
        onSuccess={async () => {
          setEditOpen(false);
          const updated = await employeeDetailService.getDetail(effectiveEmployeeId);
          if (updated) setDetail(updated);
        }}
      />

      {rejectModalOpen && detail.pendingProfileChangeRequest && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-[12px] p-6 w-full max-w-md shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-gray-900">
              Reject Profile Change Request
            </h3>
            <p className="text-sm text-gray-600">
              Are you sure you want to reject the profile change request from <span className="font-semibold">{detail.name}</span>? You can provide an optional reason below:
            </p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason for declining (e.g. Please discuss with your manager first)"
              className="w-full rounded-[6px] border border-black/20 p-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#A00000]"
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
                className="px-4 py-2 rounded-[6px] border border-gray-200 text-sm font-semibold hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleRejectChangeRequest(detail.pendingProfileChangeRequest!.id)}
                disabled={reviewingReq}
                className="px-4 py-2 rounded-[6px] bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:opacity-60"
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
