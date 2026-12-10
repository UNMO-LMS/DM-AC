import { useEffect, useState } from "react";
import { employeeDetailService } from "../api/employeeDetailService";
import { activityService, type EmployeeUsageSummary } from "../api/activityService";
import { listenToProfileUpdates } from "../lib/profileSync";
import type {
  EmployeeActivityFeed,
  EmployeeAnalytics,
  EmployeeDetail,
  EmployeeSideInfo,
  EmployeeWorkflowTag,
} from "../types/employeeDetail.types";

export function useEmployeeDetail(employeeId: string) {
  const [detail, setDetail] = useState<EmployeeDetail | null>(null);
  const [analytics, setAnalytics] = useState<EmployeeAnalytics | null>(null);
  const [activity, setActivity] = useState<EmployeeActivityFeed | null>(null);
  const [sideInfo, setSideInfo] = useState<EmployeeSideInfo | null>(null);
  const [usage, setUsage] = useState<EmployeeUsageSummary | null>(null);
  const [workflowTags, setWorkflowTags] = useState<EmployeeWorkflowTag[]>([]);
  const [canAssignToEmployee, setCanAssignToEmployee] = useState(false);
  const [assignableTagIds, setAssignableTagIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setDetail(null);
    setAnalytics(null);
    setActivity(null);
    setSideInfo(null);
    setWorkflowTags([]);
    setCanAssignToEmployee(false);
    setAssignableTagIds([]);

    const load = async () => {
      try {
        // Detail is required; secondary sections must not blank the whole profile.
        const d = await employeeDetailService.getDetail(employeeId);
        if (cancelled) return;
        setDetail(d);

        const settled = await Promise.allSettled([
          employeeDetailService.getAnalytics(employeeId),
          employeeDetailService.getActivityFeed(employeeId),
          employeeDetailService.getSideInfo(employeeId),
          employeeDetailService.getWorkflowTags(employeeId),
        ]);
        if (cancelled) return;

        if (settled[0].status === "fulfilled") {
          setAnalytics(settled[0].value);
        } else {
          console.warn("[EmployeeDetail] analytics failed:", settled[0].reason);
          // Soft fallback so KPI cards show 0 instead of permanent dashes
          setAnalytics({
            kpis: {
              totalWorkingHoursThisMonth: 0,
              overtimeHoursThisMonth: 0,
              averageDailyHours: 0,
              leavesTakenThisMonth: 0,
              holidayRemaining: 0,
              holidayEntitlement: 0,
              holidayTakenThisYear: 0,
            },
            attendancePercent: 0,
            productivityPercent: 0,
            qualityScorePercent: 0,
            jobsCompletedPercent: 0,
            timeDistribution: { workingPercent: 0, breakPercent: 0, idlePercent: 0, totalHours: 0 },
            inspectionTrend: [],
            productivityByMonth: [],
            qualityTrendByDay: [],
          });
        }
        if (settled[1].status === "fulfilled") setActivity(settled[1].value);
        if (settled[2].status === "fulfilled") setSideInfo(settled[2].value);
        if (settled[3].status === "fulfilled") {
          setWorkflowTags(settled[3].value.tags ?? []);
          setCanAssignToEmployee(!!settled[3].value.canAssignToEmployee);
          setAssignableTagIds(settled[3].value.assignableTagIds ?? []);
        }
      } catch (err: any) {
        if (cancelled) return;
        setError(
          err?.response?.data?.message ||
          err?.response?.data?.error ||
          err?.message ||
          "Failed to load employee"
        );
        setDetail(null);
        setAnalytics(null);
        setActivity(null);
        setSideInfo(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();

    // Usage is permission-gated; failure must not block the rest of the page.
    activityService
      .getEmployeeUsage(employeeId)
      .then((u) => {
        if (!cancelled) setUsage(u);
      })
      .catch(() => {
        if (!cancelled) setUsage(null);
      });

    return () => {
      cancelled = true;
    };
  }, [employeeId]);

  useEffect(() => {
    if (!employeeId) return;
    return listenToProfileUpdates((update) => {
      if (!update?.userId || String(update.userId) !== String(employeeId)) return;
      const nextAvatarUrl = update.avatarUrl ?? null;
      setDetail((prev) => prev ? { ...prev, avatarUrl: nextAvatarUrl || undefined, avatarPresetId: update.avatarPresetId ?? prev.avatarPresetId } : prev);
    });
  }, [employeeId]);

  return {
    detail,
    setDetail,
    analytics,
    activity,
    sideInfo,
    usage,
    workflowTags,
    canAssignToEmployee,
    assignableTagIds,
    loading,
    error,
  };
}
