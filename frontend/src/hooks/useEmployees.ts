import { useCallback, useEffect, useRef, useState } from "react";
import { employeeService } from "../api/employeeService";
import { clockService } from "../api/clockService";
import { listenToProfileUpdates } from "../lib/profileSync";
import type {
  ClockSessionRecord,
  Employee,
  EmployeeApprovalStatus,
  EmployeeDirectoryStats,
} from "../types/employee.types";

const todayStr = () => new Date().toISOString().slice(0, 10);

function computeStats(employees: Employee[], records: ClockSessionRecord[]): EmployeeDirectoryStats {
  const today = todayStr();
  const todayRecords = records.filter((r) => r.date === today);
  const openToday = todayRecords.filter((r) => !r.clockOutAt);
  const completedToday = todayRecords.filter((r) => r.clockOutAt && r.durationMinutes != null);
  const avgMins =
    completedToday.length > 0
      ? completedToday.reduce((s, r) => s + (r.durationMinutes || 0), 0) / completedToday.length
      : 0;

  return {
    total: employees.length,
    activeNow: openToday.length,
    onBreak: employees.filter((e) => e.approvalStatus === "pending").length,
    avgHoursToday: Math.round((avgMins / 60) * 10) / 10,
    pendingApproval: employees.filter((e) => e.approvalStatus === "pending").length,
  };
}

export function useEmployees() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [attendance, setAttendance] = useState<ClockSessionRecord[]>([]);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const lastAttendanceParamsRef = useRef<{ from: string; to: string; userId?: number }>({
    from: todayStr(),
    to: todayStr(),
  });

  const stats = computeStats(employees, attendance);

  const refetchEmployees = useCallback(async (opts?: { quiet?: boolean }) => {
    if (!opts?.quiet) setLoading(true);
    setError(null);
    try {
      const list = await employeeService.getAll();
      setEmployees(list);
    } catch (err: any) {
      const status = err?.response?.status;
      const backendMsg = err?.response?.data?.message || err?.response?.data?.error;
      if (status === 403) {
        setError(backendMsg || "You do not have permission to view employees.");
      } else {
        setError(backendMsg || err?.message || "Failed to load employees");
      }
      if (!opts?.quiet) setEmployees([]);
    } finally {
      if (!opts?.quiet) setLoading(false);
    }
  }, []);

  const setEmployeeApprovalStatus = useCallback((id: number, approvalStatus: EmployeeApprovalStatus) => {
    setEmployees((prev) => prev.map((e) => (e.id === id ? { ...e, approvalStatus } : e)));
  }, []);

  const loadAttendance = useCallback(async (params?: { from?: string; to?: string; userId?: number; quiet?: boolean }) => {
    if (!params?.quiet) setAttendanceLoading(true);
    try {
      const prev = lastAttendanceParamsRef.current;
      const from = params?.from ?? prev.from ?? todayStr();
      const to = params?.to ?? prev.to ?? todayStr();
      const userId = params?.userId !== undefined ? params.userId : prev.userId;
      lastAttendanceParamsRef.current = { from, to, userId };
      const records = await clockService.getRecords({ from, to, userId });
      setAttendance(records);
      return records;
    } catch {
      setAttendance([]);
      return [];
    } finally {
      if (!params?.quiet) setAttendanceLoading(false);
    }
  }, []);

  useEffect(() => {
    refetchEmployees();
    void loadAttendance({ quiet: true });
    return listenToProfileUpdates(() => {
      refetchEmployees({ quiet: true });
    });
  }, [refetchEmployees, loadAttendance]);

  // Keep directory presence fresh — reuse the last attendance date range the user loaded
  useEffect(() => {
    const id = window.setInterval(() => {
      refetchEmployees({ quiet: true });
      const { from, to, userId } = lastAttendanceParamsRef.current;
      loadAttendance({ from, to, userId, quiet: true });
    }, 60_000);
    return () => window.clearInterval(id);
  }, [refetchEmployees, loadAttendance]);

  return {
    loading,
    error,
    employees,
    attendance,
    attendanceLoading,
    stats,
    refetchEmployees,
    setEmployeeApprovalStatus,
    loadAttendance,
  };
}
