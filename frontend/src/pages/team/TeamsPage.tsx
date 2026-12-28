import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Loader2,
  Network,
  ChevronRight,
  Clock,
  FileText,
  Check,
  X,
  Download,
  UserPlus,
  Tags,
  Cpu,
  Wrench,
  ExternalLink,
  CheckCircle2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  ChevronDown,
} from "lucide-react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { MachinistLayout } from "../../components/machinist/MachinistLayout";
import { NotificationBellButton } from "../../components/notifications/NotificationBellButton";
import { BoxedPager } from "../../components/ui/pagination";
import { EmployeeHoverCard } from "../../components/employees/EmployeeHoverCard";
import {
  ManagementKpiCards,
  type ManagementKpiCardItem,
} from "../../components/dashboard/ManagementKpiCards";
import { EmployeeAvatar } from "../../components/shared/EmployeeAvatar";
import { ProfileChangeRequestCard } from "../../components/profile/ProfileChangeRequestCard";
import { orgTreeService, type MyTeamResponse, type TeamMemberDto } from "../../api/orgTreeService";
import {
  teamOpsService,
  type LeavePendingItem,
  type LeaveRecordItem,
  type MachineAssignmentPendingItem,
  type OvertimeHistoryItem,
  type OvertimePendingItem,
  type PayslipItem,
  type ToolResolutionPendingItem,
  type WeeklyHoursRow,
} from "../../api/teamOpsService";
import { machinistPortalService } from "../../api/machinistPortalService";
import { employeeService } from "../../api/employeeService";
import type { Employee } from "../../types/employee.types";
import { useCurrentUser } from "../../hooks/useCurrentUser";

type Space = "mine" | "team";

function formatUkDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-GB", {
    timeZone: "Europe/London",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatPlannedReportedMinutes(plannedSeconds: unknown, requestedSeconds: unknown): string {
  const plannedMin = Number.isFinite(Number(plannedSeconds))
    ? Math.round(Number(plannedSeconds) / 60)
    : null;
  const reportedMin = Number.isFinite(Number(requestedSeconds))
    ? Math.round(Number(requestedSeconds) / 60)
    : null;
  const plannedLabel = plannedMin == null ? "—" : `${plannedMin}`;
  const reportedLabel = reportedMin == null ? "—" : `${reportedMin}`;
  return `Planned ${plannedLabel} min → reported ${reportedLabel} min`;
}
type Tab = "overview" | "approvals" | "hours" | "leave" | "payslips";

const MY_TABS: { id: Tab; label: string }[] = [
  { id: "leave", label: "My leave" },
  { id: "payslips", label: "My payslips" },
];

const TEAM_TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "approvals", label: "Approvals" },
  { id: "hours", label: "Hours" },
  { id: "leave", label: "Leave" },
  { id: "payslips", label: "Payslips" },
];

function PersonCard({ person, badge }: { person: TeamMemberDto; badge?: string }) {
  return (
    <Link
      to={`/employees/${person.id}`}
      className="flex items-center gap-3 rounded-[12px] border border-gray-200/90 bg-white p-3 hover:border-[#9E0000]/40 hover:bg-gray-50/70 transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.03)]"
    >
      <EmployeeAvatar
        name={person.fullName}
        avatarUrl={person.profileImage}
        avatarPresetId={person.avatarPresetId}
        size="md"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="font-semibold text-sm text-gray-900 truncate">{person.fullName}</p>
          {badge ? (
            <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">
              {badge}
            </span>
          ) : null}
        </div>
        <p className="text-xs text-gray-500 truncate">{person.jobTitle || person.roleName}</p>
      </div>
      <ChevronRight className="w-4 h-4 text-gray-300 shrink-0" />
    </Link>
  );
}

function Section({
  title,
  subtitle,
  children,
  empty,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  empty?: string;
}) {
  const hasKids = React.Children.count(children) > 0;
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-sm font-bold uppercase tracking-wide text-gray-500">{title}</h2>
        {subtitle ? <p className="text-sm text-gray-500 mt-0.5">{subtitle}</p> : null}
      </div>
      {hasKids ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">{children}</div>
      ) : (
        <p className="text-sm text-gray-400 rounded-xl border border-dashed border-gray-200 px-4 py-6 text-center">
          {empty || "No one listed yet."}
        </p>
      )}
    </section>
  );
}

export const TeamsPage: React.FC<{ machinistPortal?: boolean }> = ({ machinistPortal }) => {
  const { user } = useCurrentUser();
  const location = useLocation();
  const [space, setSpace] = useState<Space>("mine");
  const [tab, setTab] = useState<Tab>("leave");
  const [approvalFilter, setApprovalFilter] = useState<
    "all" | "accounts" | "leave" | "overtime" | "shop_floor"
  >("all");
  const [otPage, setOtPage] = useState(1);
  const [otPerPage, setOtPerPage] = useState(10);
  const [otSort, setOtSort] = useState<{ key: string; asc: boolean } | null>(null);
  const [otSearch, setOtSearch] = useState("");
  const [otStatus, setOtStatus] = useState("all");
  const [hoursSort, setHoursSort] = useState<{ key: string; asc: boolean } | null>(null);
  const [hoursSearch, setHoursSearch] = useState("");
  const [hoursStatus, setHoursStatus] = useState("all");
  const [allEmployees, setAllEmployees] = useState<Employee[]>([]);

  const employeeById = useMemo(
    () => new Map(allEmployees.map((e) => [e.id, e])),
    [allEmployees]
  );

  const renderEmpInline = useCallback(
    (empId?: number | null, fallbackName?: string | null) => {
      const emp = empId != null ? employeeById.get(empId) : undefined;
      const name = emp?.fullName || fallbackName || "—";
      if (!emp && !fallbackName) {
        return <span className="text-[13px] text-gray-400">—</span>;
      }
      return (
        <EmployeeHoverCard
          employee={{
            id: emp?.id ?? empId ?? 0,
            name,
            jobTitle: emp?.designation,
            status: emp?.approvalStatus === "blocked" ? "inactive" : "active",
            avatarUrl: emp?.profileImage,
            avatarPresetId: emp?.avatarPresetId,
          }}
        >
          {(display) => (
            <div className="flex items-center gap-2.5 min-w-0">
              <EmployeeAvatar
                name={display.name || name}
                avatarUrl={display.avatarUrl}
                avatarPresetId={display.avatarPresetId}
                size="sm"
              />
              <span className="text-[13px] font-semibold text-[#111827] truncate">
                {display.name || name}
              </span>
            </div>
          )}
        </EmployeeHoverCard>
      );
    },
    [employeeById]
  );
  const [data, setData] = useState<MyTeamResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [pending, setPending] = useState<LeavePendingItem[]>([]);
  const [pendingOvertime, setPendingOvertime] = useState<OvertimePendingItem[]>([]);
  const [pendingMachines, setPendingMachines] = useState<MachineAssignmentPendingItem[]>([]);
  const [pendingToolResolutions, setPendingToolResolutions] = useState<ToolResolutionPendingItem[]>([]);
  const [pendingOperationTimes, setPendingOperationTimes] = useState<
    import("../../api/teamOpsService").OperationTimePendingItem[]
  >([]);
  const [pendingProfileChanges, setPendingProfileChanges] = useState<import("../../api/teamOpsService").ProfileChangePendingItem[]>([]);
  const [pendingEmployees, setPendingEmployees] = useState<Employee[]>([]);
  const [overtimeHistory, setOvertimeHistory] = useState<OvertimeHistoryItem[]>([]);
  const [leaveRecords, setLeaveRecords] = useState<LeaveRecordItem[]>([]);
  const [hours, setHours] = useState<{ weekLabel: string; rows: WeeklyHoursRow[] } | null>(null);
  const [payslips, setPayslips] = useState<PayslipItem[]>([]);
  const [opsLoading, setOpsLoading] = useState(false);

  const [payslipForm, setPayslipForm] = useState({
    userId: "",
    periodLabel: "",
    amount: "",
    notes: "",
  });
  const [payslipFile, setPayslipFile] = useState<File | null>(null);
  const [savingPayslip, setSavingPayslip] = useState(false);
  const [workflowTeams, setWorkflowTeams] = useState<
    Awaited<ReturnType<typeof machinistPortalService.getMyWorkflowTeams>>
  >([]);
  const [teamsLoading, setTeamsLoading] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await orgTreeService.getMyTeam();
      setData(res);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to load team");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadOps = useCallback(async () => {
    setOpsLoading(true);
    try {
      const [approvals, l, h, pay, ot, emps] = await Promise.all([
        teamOpsService.getApprovals(),
        teamOpsService.getLeaveRecords(),
        teamOpsService.getWeeklyHours(),
        teamOpsService.getPayslips(),
        teamOpsService.getOvertimeHistory(),
        employeeService.getAll().catch(() => []),
      ]);
      setPending(approvals.pending);
      setPendingOvertime(approvals.pendingOvertime);
      setPendingMachines(approvals.pendingMachines || []);
      setPendingToolResolutions(approvals.pendingToolResolutions || []);
      setPendingOperationTimes(approvals.pendingOperationTimes || []);
      setPendingProfileChanges(approvals.pendingProfileChanges || []);
      setAllEmployees(emps);
      setPendingEmployees(emps.filter((e) => e.approvalStatus === "pending"));
      window.dispatchEvent(new Event("approval-pending-count:update"));
      setLeaveRecords(l);
      setHours({ weekLabel: h.weekLabel, rows: h.rows || [] });
      setPayslips(pay);
      setOvertimeHistory(ot);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to load team ops");
    } finally {
      setOpsLoading(false);
    }
  }, []);

  const handleApproveEmployee = async (id: number) => {
    try {
      await employeeService.approve(id);
      toast.success("Employee account approved");
      void loadOps();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to approve employee");
    }
  };

  const handleRejectEmployee = async (id: number) => {
    try {
      await employeeService.reject(id);
      toast.success("Employee account rejected");
      void loadOps();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to reject employee");
    }
  };

  const handleApproveProfileChange = async (id: number) => {
    try {
      await import("../../api/profileService").then(m => m.profileService.approveChangeRequest(id));
      toast.success("Profile changes approved");
      void loadOps();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to approve changes");
    }
  };

  const handleRejectProfileChange = async (id: number) => {
    try {
      await import("../../api/profileService").then(m => m.profileService.rejectChangeRequest(id, "Declined by manager"));
      toast.success("Profile changes rejected");
      void loadOps();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to reject changes");
    }
  };

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    void loadOps();
  }, [loadOps, space, tab]);

  useEffect(() => {
    if (!machinistPortal) return;
    setTeamsLoading(true);
    machinistPortalService
      .getMyWorkflowTeams()
      .then(setWorkflowTeams)
      .catch(() => setWorkflowTeams([]))
      .finally(() => setTeamsLoading(false));
  }, [machinistPortal]);

  const isDirector = data?.viewMode === "director" || user?.role === "director";
  const isAdmin = user?.role === "admin" || user?.role === "director";
  const hasTeam =
    (data?.directReports?.length || 0) > 0 ||
    data?.viewMode === "manager" ||
    data?.viewMode === "director" ||
    isAdmin;
  const showSpaceSwitcher = hasTeam; // team lead who may also report up — both spaces

  // Default space when overview loads: team leads → My team; members → My records
  useEffect(() => {
    if (!data) return;

    const tabParam = new URLSearchParams(location.search).get("tab");
    const requestedTab = tabParam && (TEAM_TABS.some((t) => t.id === tabParam) || MY_TABS.some((t) => t.id === tabParam))
      ? (tabParam as Tab)
      : null;

    if (requestedTab) {
      setSpace(requestedTab === "approvals" || requestedTab === "hours" || requestedTab === "leave" || requestedTab === "payslips" ? "team" : "mine");
      setTab(requestedTab);
      return;
    }

    if (hasTeam) {
      setSpace("team");
      setTab("overview");
    } else {
      setSpace("mine");
      setTab("leave");
    }
  }, [data, hasTeam, location.search]);

  const myId = user?.id || data?.me?.id;

  const reportOptions = useMemo(() => {
    if (!data) return [];
    // Payslips: only people under you — never yourself
    const list: TeamMemberDto[] = [...data.directReports];
    if (data.viewMode === "director" && data.managerTeams) {
      for (const t of data.managerTeams) {
        list.push(...t.members);
      }
    }
    const seen = new Set<number>();
    return list.filter((p) => {
      if (p.id === myId) return false;
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }, [data, myId]);

  const myLeave = useMemo(
    () => leaveRecords.filter((r) => r.employeeId === myId),
    [leaveRecords, myId]
  );
  const teamLeave = useMemo(
    () => leaveRecords.filter((r) => r.employeeId !== myId),
    [leaveRecords, myId]
  );
  const myPayslips = useMemo(
    () => payslips.filter((p) => p.userId === myId),
    [payslips, myId]
  );
  const teamPayslips = useMemo(
    () => payslips.filter((p) => p.userId !== myId),
    [payslips, myId]
  );
  const teamHours = useMemo(
    () => (hours ? { ...hours, rows: hours.rows.filter((r) => r.userId !== myId) } : null),
    [hours, myId]
  );

  const activeTabs = space === "mine" ? MY_TABS : TEAM_TABS;
  const approvalCount =
    pending.length +
    pendingOvertime.length +
    pendingMachines.length +
    pendingToolResolutions.length +
    pendingOperationTimes.length +
    pendingEmployees.length;

  const switchSpace = (next: Space) => {
    setSpace(next);
    setTab(next === "mine" ? "leave" : "overview");
  };

  const review = async (id: number, status: "approved" | "rejected") => {
    try {
      await teamOpsService.reviewLeave(id, status);
      toast.success(status === "approved" ? "Leave approved" : "Leave rejected");
      await loadOps();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Review failed");
    }
  };

  const reviewOt = async (id: number, status: "approved" | "rejected") => {
    try {
      await teamOpsService.reviewOvertime(id, status);
      toast.success(status === "approved" ? "Overtime approved" : "Overtime rejected");
      await loadOps();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Overtime review failed");
    }
  };

  const reviewMachine = async (id: number, status: "approved" | "rejected") => {
    try {
      await teamOpsService.reviewMachineAssignment(id, status);
      toast.success(
        status === "approved" ? "Machine assignment approved" : "Machine assignment rejected"
      );
      await loadOps();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Machine review failed");
    }
  };

  const confirmToolResolution = async (assignmentId: number) => {
    try {
      await teamOpsService.reviewToolResolution(assignmentId);
      toast.success("Tool replacement confirmed, job unblocked");
      await loadOps();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to confirm tool resolution");
    }
  };

  const reviewOperationTime = async (
    assignmentId: number,
    appealId: string,
    status: "approved" | "rejected"
  ) => {
    if (!appealId || appealId === "undefined" || appealId === "null") {
      toast.error("This approval is incomplete, refresh the page and try again.");
      await loadOps();
      return;
    }
    try {
      await teamOpsService.reviewOperationTime(assignmentId, appealId, status);
      toast.success(status === "approved" ? "Reported time approved" : "Planned time applied");
      await loadOps();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Time review failed");
    }
  };

  const downloadOtCsv = async () => {
    try {
      await teamOpsService.downloadOvertimeCsv();
      toast.success("CSV downloaded");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to download CSV");
    }
  };

  const submitPayslip = async () => {
    const uid = Number(payslipForm.userId);
    if (!uid || uid === myId) {
      toast.error("Select a team member, you cannot add a payslip for yourself");
      return;
    }
    if (!payslipForm.periodLabel.trim()) {
      toast.error("Period label is required");
      return;
    }
    setSavingPayslip(true);
    try {
      const form = new FormData();
      form.append("userId", String(uid));
      form.append("periodLabel", payslipForm.periodLabel.trim());
      if (payslipForm.amount) form.append("amount", payslipForm.amount);
      if (payslipForm.notes) form.append("notes", payslipForm.notes);
      if (payslipFile) form.append("file", payslipFile);
      await teamOpsService.createPayslip(form);
      toast.success("Payslip saved");
      setPayslipForm({ userId: "", periodLabel: "", amount: "", notes: "" });
      setPayslipFile(null);
      await loadOps();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save payslip");
    } finally {
      setSavingPayslip(false);
    }
  };

  const Layout = machinistPortal ? MachinistLayout : DashboardLayout;
  const layoutProps = machinistPortal
    ? { title: "My Team", subtitle: "Leave, payslips, and team approvals" }
    : { hideHeader: true };

  return (
    <Layout {...layoutProps}>
      <div className="w-full min-w-0 max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-7 py-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[22px] sm:text-[24px] font-bold text-[#111827] tracking-tight leading-tight">
            Teams &amp; Approvals
          </h1>
          <div className="flex items-center gap-2.5">
            {space === "team" && tab === "payslips" ? (
              <button
                type="button"
                onClick={() => void downloadOtCsv()}
                disabled={overtimeHistory.length === 0}
                className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-white border border-gray-200 text-[13px] font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.03)] disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-gray-500" />
                <span>Export</span>
              </button>
            ) : null}
            {isDirector && !machinistPortal ? (
              <Link
                to="/employees/hierarchy"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-gray-200 bg-white text-[13px] font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <Network className="w-3.5 h-3.5 text-gray-500" />
                Full hierarchy
              </Link>
            ) : null}
            {!machinistPortal && <NotificationBellButton />}
          </div>
        </div>

        {machinistPortal ? (
          <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-red-50 flex items-center justify-center shrink-0">
                <Tags className="w-4 h-4 text-[#A00000]" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-gray-900">My workflow teams</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Tags you belong to. For Machine/Process tags, priority #1 gets operations first —
                  use <strong>Pass to next</strong> on a job to hand off to the next teammate.
                </p>
              </div>
            </div>
            {teamsLoading ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#A00000]" />
            ) : workflowTeams.length === 0 ? (
              <p className="text-sm text-gray-400 rounded-xl border border-dashed border-gray-200 px-4 py-6 text-center">
                You are not assigned to any workflow tags yet. Ask an admin to add you in Settings →
                Workflow Tag.
              </p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {workflowTeams.map((team) => (
                  <div
                    key={team.tagId}
                    className="rounded-xl border border-gray-200 bg-[#fbfafb] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-sm text-gray-900">{team.tagName}</p>
                      <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">
                        {team.tagType}
                      </span>
                      {team.isCurrentResponsible ? (
                        <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-[#A00000]/10 text-[#A00000]">
                          You are on duty
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-50 text-amber-800">
                          Priority #{team.myPriorityOrder}
                        </span>
                      )}
                    </div>
                    {team.resourceName ? (
                      <p className="text-xs text-gray-600">
                        Linked {team.resourceCategory || team.tagType}:{" "}
                        <span className="font-semibold">{team.resourceName}</span>
                      </p>
                    ) : null}
                    {team.description ? (
                      <p className="text-xs text-gray-500">{team.description}</p>
                    ) : null}
                    <div className="space-y-1.5">
                      {team.members.map((m) => (
                        <div
                          key={m.employeeId}
                          className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${
                            m.isMe ? "bg-white border border-[#A00000]/20" : ""
                          }`}
                        >
                          <span className="text-[10px] font-bold text-[#A00000] w-5">#{m.priorityOrder}</span>
                          <EmployeeAvatar
                            name={m.name}
                            avatarUrl={m.avatarUrl}
                            avatarPresetId={m.avatarPresetId}
                            size="sm"
                          />
                          <span className="text-xs font-medium text-gray-800 truncate">
                            {m.name}
                            {m.isMe ? " (you)" : ""}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          {showSpaceSwitcher ? (
            <div className="inline-flex rounded-lg border border-gray-200/80 bg-gray-100 p-0.5 text-[12.5px] font-semibold">
              <button
                type="button"
                onClick={() => switchSpace("mine")}
                className={`h-8 px-3.5 rounded-md transition-all cursor-pointer ${
                  space === "mine" ? "bg-white text-[#111827] shadow-xs" : "text-gray-600 hover:text-gray-900"
                }`}
              >
                My records
              </button>
              <button
                type="button"
                onClick={() => switchSpace("team")}
                className={`h-8 px-3.5 rounded-md transition-all cursor-pointer inline-flex items-center ${
                  space === "team" ? "bg-white text-[#9E0000] shadow-xs" : "text-gray-600 hover:text-gray-900"
                }`}
              >
                My team
                {approvalCount > 0 ? (
                  <span className="ml-1.5 inline-flex items-center rounded-full bg-[#9E0000] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {approvalCount > 9 ? "9+" : approvalCount}
                  </span>
                ) : null}
              </button>
            </div>
          ) : null}

          <div className="inline-flex flex-wrap rounded-lg border border-gray-200/80 bg-gray-100 p-0.5 text-[12.5px] font-semibold">
            {activeTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`h-8 px-3.5 rounded-md transition-all cursor-pointer inline-flex items-center ${
                  tab === t.id ? "bg-white text-[#9E0000] shadow-xs" : "text-gray-600 hover:text-gray-900"
                }`}
              >
                {t.label}
                {space === "team" && t.id === "approvals" && approvalCount > 0 ? (
                  <span className="ml-1.5 inline-flex items-center rounded-full bg-[#9E0000] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {approvalCount > 9 ? "9+" : approvalCount}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </div>

        {loading && space === "team" && tab === "overview" ? (
          <div className="bg-white rounded-[12px] border border-gray-200/90 p-16 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-[#9E0000]" />
          </div>
        ) : error && space === "team" && tab === "overview" ? (
          <div className="rounded-[12px] border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">{error}</div>
        ) : null}

        {space === "team" && tab === "overview" && data ? (
          <>
            <div className="rounded-[12px] border border-gray-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
              <p className="text-xs font-bold uppercase tracking-wide text-gray-400 mb-3">You</p>
              <PersonCard person={data.me} badge={data.viewMode === "manager" ? "Team lead" : undefined} />
              {data.managementChain.length > 0 ? (
                <p className="text-xs text-gray-500 mt-3">
                  Reports up:{" "}
                  {data.managementChain.map((m, i) => (
                    <span key={m.id}>
                      {i > 0 ? " → " : null}
                      <Link to={`/employees/${m.id}`} className="font-semibold text-[#9E0000] hover:underline">
                        {m.fullName}
                      </Link>
                    </span>
                  ))}
                </p>
              ) : (
                <p className="text-xs text-gray-400 mt-3">No line manager above you in the working hierarchy.</p>
              )}
            </div>

            {data.lineManager ? (
              <Section title="Team admin / line manager" subtitle="Calendar leave requests route here for approval.">
                <PersonCard person={data.lineManager} badge="Line manager" />
              </Section>
            ) : null}

            {data.directReports.length > 0 ? (
              <Section title="Your team (direct reports)" empty="No direct reports yet.">
                {data.directReports.map((p) => (
                  <PersonCard key={p.id} person={p} />
                ))}
              </Section>
            ) : null}

            {data.peers.length > 0 ? (
              <Section
                title="Teammates"
                subtitle={
                  data.lineManager
                    ? `Also reporting to ${data.lineManager.fullName}.`
                    : "Others at your level."
                }
              >
                {data.peers.map((p) => (
                  <PersonCard key={p.id} person={p} />
                ))}
              </Section>
            ) : null}

            {data.viewMode === "director" && data.managerTeams ? (
              <section className="space-y-4">
                <h2 className="text-sm font-bold uppercase tracking-wide text-gray-500">
                  All line-manager teams
                </h2>
                {data.managerTeams.length === 0 ? (
                  <p className="text-sm text-gray-400 rounded-xl border border-dashed border-gray-200 px-4 py-6 text-center">
                    No line-manager teams yet.
                  </p>
                ) : (
                  data.managerTeams.map((team) => (
                    <div
                      key={team.manager.id}
                      className="rounded-[12px] border border-gray-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] space-y-3"
                    >
                      <PersonCard person={team.manager} badge="Line manager" />
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                        {team.members.map((m) => (
                          <PersonCard key={m.id} person={m} />
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </section>
            ) : null}
          </>
        ) : null}

        {space === "team" && tab === "approvals" ? (() => {
          const accountsCount = pendingEmployees.length + pendingProfileChanges.length;
          const leaveCount = pending.length;
          const overtimeCount = pendingOvertime.length;
          const shopFloorCount =
            pendingMachines.length +
            pendingOperationTimes.length +
            pendingToolResolutions.length;
          const totalApprovalsCount =
            accountsCount + leaveCount + overtimeCount + shopFloorCount;

          const approvalKpis: ManagementKpiCardItem[] = [
            {
              id: "all",
              label: "All Pending",
              count: totalApprovalsCount,
              amount: "Awaiting review",
              sparklineData: [0, totalApprovalsCount],
              accentColor: "#9E0000",
              activeBackground: "linear-gradient(135deg, #A80000 0%, #8A0000 100%)",
            },
            {
              id: "accounts",
              label: "Accounts & Profiles",
              count: accountsCount,
              amount: `${pendingEmployees.length} signups · ${pendingProfileChanges.length} edits`,
              sparklineData: [0, accountsCount],
              accentColor: "#2563EB",
              activeBackground: "linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)",
            },
            {
              id: "leave",
              label: "Leave Requests",
              count: leaveCount,
              amount: "Time off",
              sparklineData: [0, leaveCount],
              accentColor: "#15803D",
              activeBackground: "linear-gradient(135deg, #16A34A 0%, #15803D 100%)",
            },
            {
              id: "overtime",
              label: "Overtime",
              count: overtimeCount,
              amount: "Extra hours",
              sparklineData: [0, overtimeCount],
              accentColor: "#C26D1F",
              activeBackground: "linear-gradient(135deg, #D97706 0%, #B45309 100%)",
            },
            {
              id: "shop_floor",
              label: "Shop Floor",
              count: shopFloorCount,
              amount: "Machines, time & tools",
              sparklineData: [0, shopFloorCount],
              accentColor: "#6D28D9",
              activeBackground: "linear-gradient(135deg, #7C3AED 0%, #6D28D9 100%)",
            },
          ];

          const showAccounts =
            approvalFilter === "accounts" ||
            (approvalFilter === "all" && accountsCount > 0);
          const showSignups =
            approvalFilter === "accounts" ||
            (approvalFilter === "all" && pendingEmployees.length > 0);
          const showProfileChanges =
            approvalFilter === "accounts" ||
            (approvalFilter === "all" && pendingProfileChanges.length > 0);
          const showLeave =
            approvalFilter === "leave" ||
            (approvalFilter === "all" && leaveCount > 0);
          const showOvertime =
            approvalFilter === "overtime" ||
            (approvalFilter === "all" && overtimeCount > 0);
          const showShopFloor =
            approvalFilter === "shop_floor" ||
            (approvalFilter === "all" && shopFloorCount > 0);
          const showMachines =
            approvalFilter === "shop_floor" ||
            (approvalFilter === "all" && pendingMachines.length > 0);
          const showOpTimes =
            approvalFilter === "shop_floor" ||
            (approvalFilter === "all" && pendingOperationTimes.length > 0);
          const showTools =
            approvalFilter === "shop_floor" ||
            (approvalFilter === "all" && pendingToolResolutions.length > 0);

          return (
          <div className="space-y-6">
            <ManagementKpiCards
              cards={approvalKpis}
              activeId={approvalFilter}
              onSelect={(id) =>
                setApprovalFilter(
                  id as "all" | "accounts" | "leave" | "overtime" | "shop_floor"
                )
              }
            />

            {opsLoading ? (
              <div className="bg-white rounded-[12px] border border-gray-200/90 p-12 flex justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-[#9E0000]" />
              </div>
            ) : approvalFilter === "all" && totalApprovalsCount === 0 ? (
              <div className="bg-white rounded-[12px] border border-gray-200/90 p-12 text-center shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto mb-2.5" />
                <p className="text-[15px] font-semibold text-gray-900">All caught up</p>
                <p className="text-[13px] text-gray-500 mt-1">
                  There are no pending approvals across accounts, leave, overtime, or shop floor.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {showAccounts && showSignups && (
                  <div className="space-y-3">
                    <div>
                      <h2 className="text-[14px] font-bold text-gray-900 flex items-center gap-2">
                        <UserPlus className="w-4 h-4 text-[#9E0000]" />
                        New Employee Account Signups
                      </h2>
                      <p className="text-[12.5px] text-gray-500 mt-0.5">
                        Newly registered user accounts awaiting system access approval.
                      </p>
                    </div>
                    {pendingEmployees.length === 0 ? (
                      <p className="text-[13px] text-gray-400 rounded-[12px] border border-dashed border-gray-200 bg-white px-4 py-6 text-center">
                        No pending new employee signups.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {pendingEmployees.map((item) => (
                          <div
                            key={`emp-${item.id}`}
                            className="rounded-[12px] border border-gray-200/90 bg-white p-4 flex flex-col sm:flex-row sm:items-center gap-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11.5px] font-semibold rounded-full border border-blue-200 bg-blue-50 text-blue-700">
                                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                                  New Signup
                                </span>
                                {renderEmpInline(item.id, item.fullName)}
                              </div>
                              <p className="text-[13px] text-gray-600 mt-1">
                                {item.designation || "No Job Title"} · {item.email}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleApproveEmployee(item.id)}
                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-semibold transition-colors cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" /> Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRejectEmployee(item.id)}
                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-600 text-[12.5px] font-semibold transition-colors cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" /> Reject
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {showAccounts && showProfileChanges && (
                  <div className="space-y-3">
                    <div>
                      <h2 className="text-[14px] font-bold text-gray-900">Profile change approvals</h2>
                      <p className="text-[12.5px] text-gray-500 mt-0.5">
                        Pending profile updates from your team members.
                      </p>
                    </div>
                    {pendingProfileChanges.length === 0 ? (
                      <p className="text-[13px] text-gray-400 rounded-[12px] border border-dashed border-gray-200 bg-white px-4 py-6 text-center">
                        No pending profile changes.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {pendingProfileChanges.map((item) => (
                          <ProfileChangeRequestCard
                            key={`profile-change-${item.id}`}
                            employeeName={item.employeeName}
                            submittedAt={item.createdAt}
                            profileImage={item.profileImage}
                            avatarPresetId={item.avatarPresetId}
                            currentValues={item.currentValues}
                            proposedChanges={item.proposedChanges}
                            onApprove={() => handleApproveProfileChange(item.id)}
                            onReject={() => handleRejectProfileChange(item.id)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {showLeave && (
                  <div className="space-y-3">
                    <div>
                      <h2 className="text-[14px] font-bold text-gray-900">Leave approvals</h2>
                      <p className="text-[12.5px] text-gray-500 mt-0.5">
                        Pending leave requests for people who report to you
                        {user?.role === "director" || user?.role === "admin" ? " (all teams — not your own)" : ""}.
                      </p>
                    </div>
                    {pending.length === 0 ? (
                      <p className="text-[13px] text-gray-400 rounded-[12px] border border-dashed border-gray-200 bg-white px-4 py-6 text-center">
                        No pending leave approvals.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {pending.map((item) => (
                          <div
                            key={`leave-${item.id}`}
                            className="rounded-[12px] border border-gray-200/90 bg-white p-4 flex flex-col sm:flex-row sm:items-center gap-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 mb-1">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11.5px] font-semibold rounded-full border border-rose-200 bg-rose-50 text-rose-700">
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                                  Leave
                                </span>
                                {renderEmpInline(item.employeeId, item.employeeName)}
                              </div>
                              <p className="text-[13px] text-gray-600">
                                {item.absenceType} · {item.startDate} → {item.endDate}
                              </p>
                              {item.notes ? <p className="text-xs text-gray-400 mt-1">{item.notes}</p> : null}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => void review(item.id, "approved")}
                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-semibold transition-colors cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" /> Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => void review(item.id, "rejected")}
                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-600 text-[12.5px] font-semibold transition-colors cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" /> Reject
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {showOvertime && (
                  <div className="space-y-3">
                    <div>
                      <h2 className="text-[14px] font-bold text-gray-900">Overtime / extra hours</h2>
                      <p className="text-[12.5px] text-gray-500 mt-0.5">
                        Team members who worked beyond contracted hours this week — approve or reject for payslip records.
                      </p>
                    </div>
                    {pendingOvertime.length === 0 ? (
                      <p className="text-[13px] text-gray-400 rounded-[12px] border border-dashed border-gray-200 bg-white px-4 py-6 text-center">
                        No pending overtime approvals.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {pendingOvertime.map((item) => (
                          <div
                            key={`ot-${item.id}`}
                            className="rounded-[12px] border border-gray-200/90 bg-white p-4 flex flex-col sm:flex-row sm:items-center gap-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 mb-1">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11.5px] font-semibold rounded-full border border-amber-200 bg-amber-50 text-amber-700">
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
                                  Overtime
                                </span>
                                {renderEmpInline(item.employeeId, item.employeeName)}
                              </div>
                              <p className="text-[13px] text-gray-600">
                                {item.overtimeHours}h overtime · week {item.weekLabel}
                              </p>
                              <p className="text-xs text-gray-500 mt-1">
                                Worked {item.workedHours}h / contracted {item.contractedHours}h
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => void reviewOt(item.id, "approved")}
                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-semibold transition-colors cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" /> Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => void reviewOt(item.id, "rejected")}
                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-600 text-[12.5px] font-semibold transition-colors cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" /> Reject
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {showShopFloor && showMachines && (
                  <div className="space-y-3">
                    <div>
                      <h2 className="text-[14px] font-bold text-gray-900 flex items-center gap-2">
                        <Cpu className="w-4 h-4 text-sky-600" />
                        Machine / process requests
                      </h2>
                      <p className="text-[12.5px] text-gray-500 mt-0.5">
                        Machinists requesting new machines or processes on their shop-floor assignments.
                      </p>
                    </div>
                    {pendingMachines.length === 0 ? (
                      <p className="text-[13px] text-gray-400 rounded-[12px] border border-dashed border-gray-200 bg-white px-4 py-6 text-center">
                        No pending machine requests.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {pendingMachines.map((item) => (
                          <div
                            key={`machine-${item.id}`}
                            className="rounded-[12px] border border-gray-200/90 bg-white p-4 flex flex-col sm:flex-row sm:items-center gap-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 mb-1">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11.5px] font-semibold rounded-full border border-sky-200 bg-sky-50 text-sky-700">
                                  <span className="w-1.5 h-1.5 rounded-full bg-sky-600" />
                                  Machine Request
                                </span>
                                {renderEmpInline(item.employeeId, item.employeeName)}
                              </div>
                              <p className="text-[13px] text-gray-600">
                                {(item.machineNames || []).join(", ") || "Machine / process"}
                              </p>
                              <p className="text-xs text-gray-500 mt-1">
                                {item.machineIds?.length || 0} resource
                                {(item.machineIds?.length || 0) === 1 ? "" : "s"} requested
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => void reviewMachine(item.id, "approved")}
                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-semibold transition-colors cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" /> Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => void reviewMachine(item.id, "rejected")}
                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-600 text-[12.5px] font-semibold transition-colors cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" /> Reject
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {showShopFloor && showOpTimes && (
                  <div className="space-y-3">
                    <div>
                      <h2 className="text-[14px] font-bold text-gray-900 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-slate-600" />
                        Setup &amp; labor time
                      </h2>
                      <p className="text-[12.5px] text-gray-500 mt-0.5">
                        Approve reported shop-floor time or reject to keep the planned routing minutes.
                      </p>
                    </div>
                    {pendingOperationTimes.length === 0 ? (
                      <p className="text-[13px] text-gray-400 rounded-[12px] border border-dashed border-gray-200 bg-white px-4 py-6 text-center">
                        No pending operation time approvals.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {pendingOperationTimes.map((item) => {
                          const requestedUk = formatUkDateTime(item.requestedAt);
                          const plannedMin = Number.isFinite(Number(item.plannedSeconds))
                            ? Math.round(Number(item.plannedSeconds) / 60)
                            : null;
                          return (
                            <div
                              key={`time-${item.assignmentId}-${item.appealId || item.requestedAt}`}
                              className="rounded-[12px] border border-gray-200/90 bg-white p-4 flex flex-col sm:flex-row sm:items-center gap-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
                            >
                              <div className="flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2 mb-1">
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11.5px] font-semibold rounded-full border border-slate-200 bg-slate-100 text-slate-700">
                                    <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                                    {item.phase} time
                                  </span>
                                  {renderEmpInline(item.employeeId, item.employeeName)}
                                </div>
                                <p className="text-[13px] text-gray-700 mt-0.5">
                                  {formatPlannedReportedMinutes(item.plannedSeconds, item.requestedSeconds)}
                                  {item.machineName ? (
                                    <span className="text-gray-500"> · {item.machineName}</span>
                                  ) : null}
                                </p>
                                <p className="text-xs text-gray-500 mt-1">
                                  Job {item.jobNumber || item.jobId} · {item.operationName}
                                </p>
                                {item.note ? <p className="text-xs text-gray-500 mt-1 italic">"{item.note}"</p> : null}
                                {requestedUk ? (
                                  <p className="text-[10px] text-gray-400 mt-1">
                                    Requested {requestedUk} (UK)
                                  </p>
                                ) : null}
                                {plannedMin === 0 ? (
                                  <p className="text-[10px] text-amber-700 mt-1">
                                    No planned routing minutes on this operation — approving will book the reported time.
                                  </p>
                                ) : null}
                              </div>
                              <div className="flex items-center gap-2 flex-wrap shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void reviewOperationTime(item.assignmentId, item.appealId, "rejected")}
                                  className="h-8 px-3 rounded-lg border border-gray-200 bg-white text-[12.5px] font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                                >
                                  Use planned
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void reviewOperationTime(item.assignmentId, item.appealId, "approved")}
                                  className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-semibold cursor-pointer"
                                >
                                  Approve reported
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {showShopFloor && showTools && (
                  <div className="space-y-3">
                    <div>
                      <h2 className="text-[14px] font-bold text-gray-900 flex items-center gap-2">
                        <Wrench className="w-4 h-4 text-amber-600" />
                        Tool Breakage Resolutions
                      </h2>
                      <p className="text-[12.5px] text-gray-500 mt-0.5">
                        Machinists waiting for a tool replacement — confirm once the new tool has been provided to unblock the job.
                      </p>
                    </div>
                    {pendingToolResolutions.length === 0 ? (
                      <p className="text-[13px] text-gray-400 rounded-[12px] border border-dashed border-gray-200 bg-white px-4 py-6 text-center">
                        No pending tool replacement requests.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {pendingToolResolutions.map((item) => (
                          <div
                            key={`tool-${item.assignmentId}`}
                            className="rounded-[12px] border border-gray-200/90 bg-white p-4 flex flex-col sm:flex-row sm:items-center gap-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1 flex-wrap">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11.5px] font-semibold rounded-full border border-amber-200 bg-amber-50 text-amber-700">
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
                                  Tool Breakage
                                </span>
                                {renderEmpInline(item.requestedByUserId, item.requestedByName || "Unknown operator")}
                              </div>
                              <p className="text-[13px] text-gray-700 font-medium">
                                {item.toolName || "Tool"}
                                {item.machineName ? <span className="text-gray-500 font-normal"> · {item.machineName}</span> : null}
                              </p>
                              <p className="text-xs text-gray-500 mt-1">
                                Job: <span className="font-semibold text-gray-700">{item.jobNumber}</span>
                                {item.operationName ? <> · <span>{item.operationName}</span></> : null}
                              </p>
                              {item.resolutionNotes ? (
                                <p className="text-xs text-gray-500 mt-1 italic">"{item.resolutionNotes}"</p>
                              ) : null}
                              <p className="text-[10px] text-gray-400 mt-1">
                                Requested {formatUkDateTime(item.requestedAt) || new Date(item.requestedAt).toLocaleString("en-GB")} (UK)
                              </p>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap shrink-0">
                              <a
                                href={`/machinist/jobs/${item.assignmentId}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-gray-200 bg-white text-[12.5px] font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
                              >
                                <ExternalLink className="w-3.5 h-3.5" /> View
                              </a>
                              <button
                                type="button"
                                onClick={() => void confirmToolResolution(item.assignmentId)}
                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-semibold transition-colors cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" /> Tool Replaced
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
          );
        })() : null}


        {space === "team" && tab === "hours" ? (() => {
          const hourCols: Array<{ key: string; label: string; getVal: (r: WeeklyHoursRow) => string | number }> = [
            { key: "person", label: "Person", getVal: (r) => r.fullName },
            { key: "contracted", label: "Contracted", getVal: (r) => r.contractedHours },
            { key: "worked", label: "Worked", getVal: (r) => r.workedHours },
            { key: "overtime", label: "Overtime", getVal: (r) => r.overtimeHours },
            { key: "status", label: "OT Status", getVal: (r) => r.overtimeHours > 0 ? (r.overtimeApprovalStatus || "pending") : "" },
            { key: "remaining", label: "Remaining", getVal: (r) => r.pendingHours },
          ];
          const activeHourCol = hourCols.find((c) => c.key === hoursSort?.key);
          const filteredHoursRows = (teamHours?.rows ?? []).filter((r) => {
            if (hoursStatus === "overtime" && r.overtimeHours <= 0) return false;
            if (hoursStatus === "pending" && !(r.overtimeHours > 0 && (r.overtimeApprovalStatus || "pending") === "pending")) return false;
            if (hoursStatus === "approved" && !(r.overtimeHours > 0 && r.overtimeApprovalStatus === "approved")) return false;
            const q = hoursSearch.trim().toLowerCase();
            if (q && !r.fullName.toLowerCase().includes(q)) return false;
            return true;
          });
          const sortedHoursRows =
            hoursSort && activeHourCol
              ? [...filteredHoursRows].sort((a, b) => {
                  const x = activeHourCol.getVal(a);
                  const y = activeHourCol.getVal(b);
                  const cmp =
                    typeof x === "number" && typeof y === "number"
                      ? x - y
                      : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" });
                  return hoursSort.asc ? cmp : -cmp;
                })
              : filteredHoursRows;

          return (
          <div className="space-y-4">
            <div>
              <h2 className="text-[15px] font-bold text-gray-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-gray-500" /> Weekly hours
              </h2>
              <p className="text-[12.5px] text-gray-500 mt-0.5">
                Weekly block-out{teamHours?.weekLabel ? ` · ${teamHours.weekLabel}` : ""}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={hoursSearch}
                  onChange={(e) => setHoursSearch(e.target.value)}
                  placeholder="Search Employee..."
                  className="w-full h-10 pl-10 pr-9 rounded-lg bg-white border border-gray-200 text-[13px] text-gray-800 placeholder:text-gray-400 focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10 transition-all shadow-[0_1px_2px_rgba(16,24,40,0.02)]"
                />
                {hoursSearch && (
                  <button
                    type="button"
                    onClick={() => setHoursSearch("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-gray-400 hover:text-gray-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="relative shrink-0">
                <select
                  aria-label="Filter hours status"
                  value={hoursStatus}
                  onChange={(e) => setHoursStatus(e.target.value)}
                  className="appearance-none h-10 min-w-[136px] pl-3.5 pr-9 rounded-lg bg-white border border-gray-200 text-[13px] font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10 transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.02)] cursor-pointer w-full sm:w-auto"
                >
                  <option value="all">All Status</option>
                  <option value="overtime">Has Overtime</option>
                  <option value="pending">OT Pending</option>
                  <option value="approved">OT Approved</option>
                </select>
                <ChevronDown className="w-4 h-4 text-gray-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>
            {opsLoading || !teamHours ? (
              <div className="bg-white rounded-[12px] border border-gray-200/90 p-12 flex justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-[#9E0000]" />
              </div>
            ) : (
              <div className="bg-white border border-gray-200/90 rounded-[12px] shadow-[0_1px_3px_rgba(16,24,40,0.04)] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#CBD5E1] bg-slate-50">
                        {hourCols.map((col) => {
                          const active = hoursSort?.key === col.key;
                          const Icon = !active ? ArrowUpDown : hoursSort?.asc ? ArrowUp : ArrowDown;
                          return (
                            <th
                              key={col.key}
                              aria-sort={active ? (hoursSort?.asc ? "ascending" : "descending") : "none"}
                              className={`border-r border-slate-200 last:border-r-0 p-0 ${
                                active ? "bg-[#A00000]/10 shadow-[inset_0_-2px_0_#A00000]" : ""
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setHoursSort({ key: col.key, asc: active ? !hoursSort?.asc : true })}
                                className={`flex w-full items-center gap-1.5 whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase cursor-pointer hover:text-[#A00000] ${
                                  active ? "text-[#A00000]" : "text-slate-500"
                                }`}
                              >
                                {col.label}
                                <Icon className={`size-3.5 ${active ? "" : "opacity-40"}`} aria-hidden />
                              </button>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {sortedHoursRows.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-6 py-12 text-center">
                            <div className="text-sm font-semibold text-gray-800">No hours records found</div>
                            <div className="text-xs text-gray-400 mt-1">
                              Try adjusting your search or status filter.
                            </div>
                          </td>
                        </tr>
                      ) : (
                        sortedHoursRows.map((r) => (
                        <tr key={r.userId} className="bg-white hover:bg-[#FAFAFA] transition-colors">
                          <td className={`px-4 py-3 border-r border-slate-200 ${hoursSort?.key === "person" ? "bg-[#A00000]/[0.05]" : ""}`}>
                            {renderEmpInline(r.userId, r.fullName)}
                          </td>
                          <td className={`px-4 py-3 text-[13px] text-gray-700 border-r border-slate-200 ${hoursSort?.key === "contracted" ? "bg-[#A00000]/[0.05]" : ""}`}>
                            {r.contractedHours}h
                          </td>
                          <td className={`px-4 py-3 text-[13px] text-gray-700 border-r border-slate-200 ${hoursSort?.key === "worked" ? "bg-[#A00000]/[0.05]" : ""}`}>
                            {r.workedHours}h
                          </td>
                          <td
                            className={`px-4 py-3 text-[13px] font-semibold border-r border-slate-200 ${
                              r.isOverContract ? "text-amber-700" : "text-gray-500"
                            } ${hoursSort?.key === "overtime" ? "bg-[#A00000]/[0.05]" : ""}`}
                          >
                            {r.overtimeHours}h
                          </td>
                          <td className={`px-4 py-3 border-r border-slate-200 ${hoursSort?.key === "status" ? "bg-[#A00000]/[0.05]" : ""}`}>
                            {r.overtimeHours > 0 ? (
                              <span
                                className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full border capitalize ${
                                  r.overtimeApprovalStatus === "approved"
                                    ? "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]"
                                    : r.overtimeApprovalStatus === "rejected"
                                      ? "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]"
                                      : "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]"
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    r.overtimeApprovalStatus === "approved"
                                      ? "bg-[#10B981]"
                                      : r.overtimeApprovalStatus === "rejected"
                                        ? "bg-[#EF4444]"
                                        : "bg-[#F59E0B]"
                                  }`}
                                />
                                {r.overtimeApprovalStatus || "pending"}
                              </span>
                            ) : (
                              <span className="text-gray-400 text-[13px]">—</span>
                            )}
                          </td>
                          <td className={`px-4 py-3 text-[13px] text-gray-500 ${hoursSort?.key === "remaining" ? "bg-[#A00000]/[0.05]" : ""}`}>
                            {r.pendingHours}h
                          </td>
                        </tr>
                      ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
          );
        })() : null}

        {tab === "leave" ? (
          <div className="space-y-5">
            {space === "mine" ? (
              <div className="rounded-[12px] border border-amber-200 bg-amber-50/70 px-4 py-3 text-[13px] text-amber-950">
                Request leave from the{" "}
                <Link to="/calendar" className="font-semibold text-[#9E0000] underline underline-offset-2">
                  Calendar
                </Link>{" "}
                (Absence event). Your line manager approves it — you cannot approve your own leave.
              </div>
            ) : (
              <div className="rounded-[12px] border border-amber-200 bg-amber-50/70 px-4 py-3 text-[13px] text-amber-950">
                Team leave requested via Calendar. Pending items appear under Approvals.
              </div>
            )}

            <div>
              <h2 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-3">
                {space === "mine" ? "My leave requests" : "Team leave requests"}
              </h2>
              {opsLoading ? (
                <div className="bg-white rounded-[12px] border border-gray-200/90 p-12 flex justify-center">
                  <Loader2 className="w-7 h-7 animate-spin text-[#9E0000]" />
                </div>
              ) : (space === "mine" ? myLeave : teamLeave).length === 0 ? (
                <p className="text-[13px] text-gray-400 rounded-[12px] border border-dashed border-gray-200 bg-white px-4 py-8 text-center">
                  {space === "mine" ? "You have no leave requests yet." : "No leave requests for your team yet."}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {(space === "mine" ? myLeave : teamLeave).map((r) => (
                    <div
                      key={r.id}
                      className="rounded-[12px] border border-gray-200/90 bg-white px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
                    >
                      <div>
                        {space === "mine" ? (
                          <p className="font-semibold text-[13.5px] text-gray-900">
                            {r.absenceType}
                          </p>
                        ) : (
                          renderEmpInline(r.employeeId, r.employeeName)
                        )}
                        <p className="text-xs text-gray-500 mt-1">
                          {space === "mine"
                            ? `${r.startDate} → ${r.endDate}`
                            : `${r.absenceType} · ${r.startDate} → ${r.endDate}`}
                        </p>
                        {r.approvalStatus === "approved" && r.reviewedByName ? (
                          <p className="text-xs text-emerald-700 mt-0.5">
                            Approved by {r.reviewedByName}
                          </p>
                        ) : null}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full border capitalize ${
                          r.approvalStatus === "approved"
                            ? "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]"
                            : r.approvalStatus === "rejected"
                              ? "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]"
                              : "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            r.approvalStatus === "approved"
                              ? "bg-[#10B981]"
                              : r.approvalStatus === "rejected"
                                ? "bg-[#EF4444]"
                                : "bg-[#F59E0B]"
                          }`}
                        />
                        {r.approvalStatus}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}

        {tab === "payslips" ? (
          <div className="space-y-5">
            {space === "team" ? (() => {
              const otCols: Array<{ key: string; label: string; getVal: (r: OvertimeHistoryItem) => string | number }> = [
                { key: "employee", label: "Employee", getVal: (r) => r.employeeName },
                { key: "week", label: "Week", getVal: (r) => r.weekLabel },
                { key: "worked", label: "Worked", getVal: (r) => r.workedHours },
                { key: "overtime", label: "Overtime", getVal: (r) => r.overtimeHours },
                { key: "status", label: "Status", getVal: (r) => r.approvalStatus },
                { key: "reviewed", label: "Reviewed By", getVal: (r) => r.reviewedByName || "" },
              ];
              const activeOtCol = otCols.find((c) => c.key === otSort?.key);
              const filteredOt = overtimeHistory.filter((r) => {
                if (otStatus !== "all" && r.approvalStatus !== otStatus) return false;
                const q = otSearch.trim().toLowerCase();
                if (q && ![r.employeeName, r.weekLabel, r.reviewedByName].some((f) => f?.toLowerCase().includes(q))) {
                  return false;
                }
                return true;
              });
              const sortedOt =
                otSort && activeOtCol
                  ? [...filteredOt].sort((a, b) => {
                      const x = activeOtCol.getVal(a);
                      const y = activeOtCol.getVal(b);
                      const cmp =
                        typeof x === "number" && typeof y === "number"
                          ? x - y
                          : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" });
                      return otSort.asc ? cmp : -cmp;
                    })
                  : filteredOt;

              const otTotalPages = Math.max(1, Math.ceil(sortedOt.length / otPerPage));
              const otSafePage = Math.min(otPage, otTotalPages);
              const otStart = (otSafePage - 1) * otPerPage;
              const otRows = sortedOt.slice(otStart, otStart + otPerPage);
              const otTokens: Array<number | "ellipsis"> =
                otTotalPages <= 5
                  ? Array.from({ length: otTotalPages }, (_, i) => i + 1)
                  : otSafePage <= 3
                    ? [1, 2, 3, "ellipsis", otTotalPages]
                    : otSafePage >= otTotalPages - 2
                      ? [1, "ellipsis", otTotalPages - 2, otTotalPages - 1, otTotalPages]
                      : [1, "ellipsis", otSafePage - 1, otSafePage, otSafePage + 1, "ellipsis", otTotalPages];

              return (
              <div className="space-y-4">
                <div>
                  <h2 className="text-[15px] font-bold text-gray-900 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-gray-500" /> Weekly overtime history
                  </h2>
                  <p className="text-[12.5px] text-gray-500 mt-0.5">
                    Extra hours for your team by week. Approve pending items under Approvals.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={otSearch}
                      onChange={(e) => {
                        setOtSearch(e.target.value);
                        setOtPage(1);
                      }}
                      placeholder="Search Employee or Week..."
                      className="w-full h-10 pl-10 pr-9 rounded-lg bg-white border border-gray-200 text-[13px] text-gray-800 placeholder:text-gray-400 focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10 transition-all shadow-[0_1px_2px_rgba(16,24,40,0.02)]"
                    />
                    {otSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setOtSearch("");
                          setOtPage(1);
                        }}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-gray-400 hover:text-gray-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="relative shrink-0">
                    <select
                      aria-label="Filter overtime status"
                      value={otStatus}
                      onChange={(e) => {
                        setOtStatus(e.target.value);
                        setOtPage(1);
                      }}
                      className="appearance-none h-10 min-w-[136px] pl-3.5 pr-9 rounded-lg bg-white border border-gray-200 text-[13px] font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10 transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.02)] cursor-pointer w-full sm:w-auto"
                    >
                      <option value="all">All Status</option>
                      <option value="approved">Approved</option>
                      <option value="pending">Pending</option>
                      <option value="rejected">Rejected</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-gray-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

              <div className="bg-white border border-gray-200/90 rounded-[12px] shadow-[0_1px_3px_rgba(16,24,40,0.04)] overflow-hidden">
                {opsLoading ? (
                  <div className="py-10 flex justify-center">
                    <Loader2 className="w-6 h-6 animate-spin text-[#9E0000]" />
                  </div>
                ) : sortedOt.length === 0 ? (
                  <p className="text-[13px] text-gray-400 px-4 py-10 text-center">
                    No overtime records found.
                  </p>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="border-b border-[#CBD5E1] bg-slate-50">
                            {otCols.map((col) => {
                              const active = otSort?.key === col.key;
                              const Icon = !active ? ArrowUpDown : otSort?.asc ? ArrowUp : ArrowDown;
                              return (
                                <th
                                  key={col.key}
                                  aria-sort={active ? (otSort?.asc ? "ascending" : "descending") : "none"}
                                  className={`border-r border-slate-200 last:border-r-0 p-0 ${
                                    active ? "bg-[#A00000]/10 shadow-[inset_0_-2px_0_#A00000]" : ""
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOtSort({ key: col.key, asc: active ? !otSort?.asc : true });
                                      setOtPage(1);
                                    }}
                                    className={`flex w-full items-center gap-1.5 whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase cursor-pointer hover:text-[#A00000] ${
                                      active ? "text-[#A00000]" : "text-slate-500"
                                    }`}
                                  >
                                    {col.label}
                                    <Icon className={`size-3.5 ${active ? "" : "opacity-40"}`} aria-hidden />
                                  </button>
                                </th>
                              );
                            })}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {otRows.map((r) => (
                            <tr key={r.id} className="bg-white hover:bg-[#FAFAFA] transition-colors">
                              <td className={`px-4 py-3 border-r border-slate-200 ${otSort?.key === "employee" ? "bg-[#A00000]/[0.05]" : ""}`}>
                                {renderEmpInline(r.employeeId, r.employeeName)}
                              </td>
                              <td className={`px-4 py-3 text-[13px] text-gray-600 border-r border-slate-200 ${otSort?.key === "week" ? "bg-[#A00000]/[0.05]" : ""}`}>
                                {r.weekLabel}
                              </td>
                              <td className={`px-4 py-3 text-[13px] text-gray-700 border-r border-slate-200 ${otSort?.key === "worked" ? "bg-[#A00000]/[0.05]" : ""}`}>
                                {r.workedHours}h
                              </td>
                              <td className={`px-4 py-3 text-[13px] font-semibold text-amber-700 border-r border-slate-200 ${otSort?.key === "overtime" ? "bg-[#A00000]/[0.05]" : ""}`}>
                                {r.overtimeHours}h
                              </td>
                              <td className={`px-4 py-3 border-r border-slate-200 ${otSort?.key === "status" ? "bg-[#A00000]/[0.05]" : ""}`}>
                                <span
                                  className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full border capitalize ${
                                    r.approvalStatus === "approved"
                                      ? "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]"
                                      : r.approvalStatus === "rejected"
                                        ? "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]"
                                        : "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]"
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      r.approvalStatus === "approved"
                                        ? "bg-[#10B981]"
                                        : r.approvalStatus === "rejected"
                                          ? "bg-[#EF4444]"
                                          : "bg-[#F59E0B]"
                                    }`}
                                  />
                                  {r.approvalStatus}
                                </span>
                              </td>
                              <td className={`px-4 py-3 text-[13px] text-gray-500 ${otSort?.key === "reviewed" ? "bg-[#A00000]/[0.05]" : ""}`}>
                                {r.reviewedByName || "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="px-4 py-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="text-[12.5px] text-gray-500">
                          Showing{" "}
                          <span className="font-semibold text-gray-800">
                            {otStart + 1}–{Math.min(otStart + otPerPage, sortedOt.length)}
                          </span>{" "}
                          of <span className="font-semibold text-gray-800">{sortedOt.length}</span> records
                        </span>
                        <select
                          aria-label="Rows per page"
                          value={otPerPage}
                          onChange={(e) => {
                            setOtPerPage(Number(e.target.value));
                            setOtPage(1);
                          }}
                          className="h-8 rounded-lg border border-gray-200 bg-white px-2 text-sm"
                        >
                          {[10, 25, 50].map((n) => (
                            <option key={n} value={n}>
                              {n} / page
                            </option>
                          ))}
                        </select>
                      </div>
                      <BoxedPager
                        page={otSafePage}
                        total={otTotalPages}
                        items={otTokens.map((tok, i) =>
                          tok === "ellipsis"
                            ? {
                                label: -i,
                                isEllipsis: true,
                                targetPage:
                                  i < otTokens.indexOf(otSafePage)
                                    ? Math.max(1, otSafePage - 2)
                                    : Math.min(otTotalPages, otSafePage + 2),
                              }
                            : { label: tok, targetPage: tok }
                        )}
                        onPage={setOtPage}
                      />
                    </div>
                  </>
                )}
              </div>
              </div>
              );
            })() : null}

            {space === "team" && reportOptions.length > 0 ? (
              <div className="rounded-[12px] border border-gray-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] space-y-3">
                <h2 className="text-[15px] font-bold text-gray-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-gray-500" /> Add payslip for a team member
                </h2>
                <p className="text-[12.5px] text-gray-500">You cannot add a payslip for yourself.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[12.5px] font-semibold text-gray-700">Employee</label>
                    <select
                      value={payslipForm.userId}
                      onChange={(e) => setPayslipForm((f) => ({ ...f, userId: e.target.value }))}
                      className="mt-1 w-full h-10 rounded-lg border border-gray-200 bg-white px-3 text-[13px] text-gray-800 focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10"
                    >
                      <option value="">Select team member…</option>
                      {reportOptions.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[12.5px] font-semibold text-gray-700">Period label</label>
                    <input
                      value={payslipForm.periodLabel}
                      onChange={(e) => setPayslipForm((f) => ({ ...f, periodLabel: e.target.value }))}
                      placeholder="e.g. July 2026"
                      className="mt-1 w-full h-10 rounded-lg border border-gray-200 bg-white px-3 text-[13px] text-gray-800 focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10"
                    />
                  </div>
                  <div>
                    <label className="text-[12.5px] font-semibold text-gray-700">Amount (optional)</label>
                    <input
                      value={payslipForm.amount}
                      onChange={(e) => setPayslipForm((f) => ({ ...f, amount: e.target.value }))}
                      placeholder="0.00"
                      className="mt-1 w-full h-10 rounded-lg border border-gray-200 bg-white px-3 text-[13px] text-gray-800 focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10"
                    />
                  </div>
                  <div>
                    <label className="text-[12.5px] font-semibold text-gray-700">File (optional)</label>
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      onChange={(e) => setPayslipFile(e.target.files?.[0] || null)}
                      className="mt-2 w-full text-[13px] text-gray-600"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={savingPayslip}
                  onClick={() => void submitPayslip()}
                  className="h-9 px-4 rounded-lg bg-[#9E0000] hover:bg-[#820000] text-white text-[13px] font-semibold disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {savingPayslip ? "Saving…" : "Save payslip"}
                </button>
              </div>
            ) : null}

            <div>
              <h2 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-3">
                {space === "mine" ? "My payslips" : "Team payslip records"}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {opsLoading ? (
                  <div className="col-span-full py-8 flex justify-center">
                    <Loader2 className="w-6 h-6 animate-spin text-[#9E0000]" />
                  </div>
                ) : (space === "mine" ? myPayslips : teamPayslips).length === 0 ? (
                  <p className="col-span-full text-[13px] text-gray-400 rounded-[12px] border border-dashed border-gray-200 bg-white px-4 py-8 text-center">
                    {space === "mine"
                      ? "No payslips on your record yet. Your line manager adds these."
                      : "No team payslip records yet."}
                  </p>
                ) : (
                  (space === "mine" ? myPayslips : teamPayslips).map((p) => (
                    <div key={p.id} className="rounded-[12px] border border-gray-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                      <p className="font-semibold text-[14px] text-gray-900">{p.periodLabel}</p>
                      {space === "team" ? (
                        <div className="mt-1.5">{renderEmpInline(p.userId, p.employeeName)}</div>
                      ) : null}
                      {p.amount ? (
                        <p className="text-lg font-bold text-gray-900 mt-2">
                          {p.currency} {p.amount}
                        </p>
                      ) : null}
                      {p.fileUrl ? (
                        <a
                          href={p.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block mt-2 text-[13px] font-semibold text-[#9E0000] hover:underline"
                        >
                          Open file
                        </a>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </Layout>
  );
};
