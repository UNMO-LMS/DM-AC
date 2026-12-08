import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Loader2,
  UsersRound,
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
} from "lucide-react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { MachinistLayout } from "../../components/machinist/MachinistLayout";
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
      className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-3 hover:border-[#A00000]/40 hover:bg-[#fbfafb] transition-colors"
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
      toast.success("Tool replacement confirmed — job unblocked");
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
      toast.error("This approval is incomplete — refresh the page and try again.");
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
      toast.error("Select a team member — you cannot add a payslip for yourself");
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
    : {};

  return (
    <Layout {...layoutProps}>
      <div className="p-4 sm:p-6 lg:p-8 max-w-[1200px] mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <UsersRound className="w-6 h-6 text-[#A00000]" />
              Teams
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              {space === "mine"
                ? "Your leave and payslip records."
                : "Your team — approvals, hours, leave, and payslips."}
            </p>
          </div>
          {isDirector && !machinistPortal ? (
            <Link
              to="/employees/hierarchy"
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              <Network className="w-4 h-4" />
              Full hierarchy
            </Link>
          ) : null}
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

        {showSpaceSwitcher ? (
          <div className="inline-flex rounded-xl border border-gray-200 bg-white p-1 text-sm font-bold">
            <button
              type="button"
              onClick={() => switchSpace("mine")}
              className={`px-5 py-2 rounded-lg ${space === "mine" ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-50"
                }`}
            >
              My records
            </button>
            <button
              type="button"
              onClick={() => switchSpace("team")}
              className={`px-5 py-2 rounded-lg ${space === "team" ? "bg-[#A00000] text-white" : "text-gray-600 hover:bg-gray-50"
                }`}
            >
              My team
              {approvalCount > 0 ? (
                <span className="ml-1.5 inline-flex items-center rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-sm">
                  {approvalCount > 9 ? "9+" : approvalCount}
                </span>
              ) : null}
            </button>
          </div>
        ) : null}

        <div className="inline-flex flex-wrap rounded-full border border-gray-200 bg-white p-0.5 text-sm font-semibold">
          {activeTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-1.5 rounded-full ${tab === t.id ? "bg-[#A00000] text-white" : "text-gray-600 hover:bg-gray-50"
                }`}
            >
              {t.label}
              {space === "team" && t.id === "approvals" && approvalCount > 0 ? (
                <span className="ml-1.5 inline-flex items-center rounded-full bg-gradient-to-r from-[#A00000] to-[#C21A1A] px-2 py-0.5 text-[10px] font-bold text-white shadow-[0_0_0_3px_rgba(160,0,0,0.15)]">
                  <span className="mr-1 h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                  {approvalCount > 9 ? "9+" : approvalCount}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        {loading && space === "team" && tab === "overview" ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-[#A00000]" />
          </div>
        ) : error && space === "team" && tab === "overview" ? (
          <div className="rounded-2xl border border-red-100 bg-red-50 px-5 py-4 text-sm text-red-700">{error}</div>
        ) : null}

        {space === "team" && tab === "overview" && data ? (
          <>
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wide text-gray-400 mb-3">You</p>
              <PersonCard person={data.me} badge={data.viewMode === "manager" ? "Team lead" : undefined} />
              {data.managementChain.length > 0 ? (
                <p className="text-xs text-gray-500 mt-3">
                  Reports up:{" "}
                  {data.managementChain.map((m, i) => (
                    <span key={m.id}>
                      {i > 0 ? " → " : null}
                      <Link to={`/employees/${m.id}`} className="font-semibold text-[#A00000] hover:underline">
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
                      className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm space-y-3"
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

        {space === "team" && tab === "approvals" ? (
          <div className="space-y-8">
            {/* New Employee Account Signups Section */}
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#A00000]" />
                  New Employee Account Signups
                </h2>
                <p className="text-sm text-gray-500 mt-1">
                  Newly registered user accounts awaiting system access approval.
                </p>
              </div>
              {opsLoading ? (
                <Loader2 className="w-6 h-6 animate-spin text-[#A00000]" />
              ) : pendingEmployees.length === 0 ? (
                <p className="text-sm text-gray-400 rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center">
                  No pending new employee signups.
                </p>
              ) : (
                <div className="space-y-3">
                  {pendingEmployees.map((item) => (
                    <div
                      key={`emp-${item.id}`}
                      className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 flex flex-col sm:flex-row sm:items-center gap-3 shadow-sm"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide rounded-full bg-blue-600 text-white shadow-sm">
                            New Employee Signup
                          </span>
                          <p className="font-semibold text-gray-900">{item.fullName}</p>
                        </div>
                        <p className="text-sm text-gray-600 mt-1">
                          {item.designation || "No Job Title"} · {item.email}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleApproveEmployee(item.id)}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors shadow-sm"
                        >
                          <Check className="w-4 h-4" /> Approve Account
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRejectEmployee(item.id)}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors shadow-sm"
                        >
                          <X className="w-4 h-4" /> Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Profile Change Approvals Section */}
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-gray-900">Profile change approvals</h2>
                <p className="text-sm text-gray-500 mt-1">
                  Pending profile updates from your team members.
                </p>
              </div>
              {opsLoading ? (
                <Loader2 className="w-6 h-6 animate-spin text-[#A00000]" />
              ) : pendingProfileChanges.length === 0 ? (
                <p className="text-sm text-gray-400 rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center">
                  No pending profile changes.
                </p>
              ) : (
                <div className="space-y-3">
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

            {/* Leave Approvals Section */}
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-gray-900">Leave approvals</h2>
                <p className="text-sm text-gray-500 mt-1">
                  Pending leave requests for people who report to you
                  {user?.role === "director" || user?.role === "admin" ? " (all teams — not your own)" : ""}.
                </p>
              </div>
              {opsLoading ? (
                <Loader2 className="w-6 h-6 animate-spin text-[#A00000]" />
              ) : pending.length === 0 ? (
                <p className="text-sm text-gray-400 rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center">
                  No pending leave approvals.
                </p>
              ) : (
                <div className="space-y-3">
                  {pending.map((item) => (
                    <div
                      key={`leave-${item.id}`}
                      className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 flex flex-col sm:flex-row sm:items-center gap-3 shadow-sm"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide rounded-full bg-rose-600 text-white shadow-sm">
                            Leave Approval
                          </span>
                          <p className="font-semibold text-gray-900">{item.employeeName}</p>
                        </div>
                        <p className="text-sm text-gray-600">
                          {item.absenceType} · {item.startDate} → {item.endDate}
                        </p>
                        {item.notes ? <p className="text-xs text-gray-400 mt-1">{item.notes}</p> : null}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void review(item.id, "approved")}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors shadow-sm"
                        >
                          <Check className="w-4 h-4" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void review(item.id, "rejected")}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors shadow-sm"
                        >
                          <X className="w-4 h-4" /> Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Overtime Approvals Section */}
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-gray-900">Overtime / extra hours</h2>
                <p className="text-sm text-gray-500 mt-1">
                  Team members who worked beyond contracted hours this week — approve or reject for payslip records.
                </p>
              </div>
              {opsLoading ? (
                <Loader2 className="w-6 h-6 animate-spin text-[#A00000]" />
              ) : pendingOvertime.length === 0 ? (
                <p className="text-sm text-gray-400 rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center">
                  No pending overtime approvals.
                </p>
              ) : (
                <div className="space-y-3">
                  {pendingOvertime.map((item) => (
                    <div
                      key={`ot-${item.id}`}
                      className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 flex flex-col sm:flex-row sm:items-center gap-3 shadow-sm"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide rounded-full bg-amber-600 text-white shadow-sm">
                            Overtime Approval
                          </span>
                          <p className="font-semibold text-gray-900">{item.employeeName}</p>
                        </div>
                        <p className="text-sm text-gray-600">
                          {item.overtimeHours}h overtime · week {item.weekLabel}
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                          Worked {item.workedHours}h / contracted {item.contractedHours}h
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void reviewOt(item.id, "approved")}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors shadow-sm"
                        >
                          <Check className="w-4 h-4" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void reviewOt(item.id, "rejected")}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors shadow-sm"
                        >
                          <X className="w-4 h-4" /> Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Machine assignment Approvals Section */}
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-gray-900">Machine / process requests</h2>
                <p className="text-sm text-gray-500 mt-1">
                  Machinists requesting new machines or processes on their shop-floor assignments.
                </p>
              </div>
              {opsLoading ? (
                <Loader2 className="w-6 h-6 animate-spin text-[#A00000]" />
              ) : pendingMachines.length === 0 ? (
                <p className="text-sm text-gray-400 rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center">
                  No pending machine requests.
                </p>
              ) : (
                <div className="space-y-3">
                  {pendingMachines.map((item) => (
                    <div
                      key={`machine-${item.id}`}
                      className="rounded-xl border border-sky-200 bg-sky-50/40 p-4 flex flex-col sm:flex-row sm:items-center gap-3 shadow-sm"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide rounded-full bg-sky-600 text-white shadow-sm inline-flex items-center gap-1">
                            <Cpu className="w-3 h-3" /> Machine Request
                          </span>
                          <p className="font-semibold text-gray-900">{item.employeeName}</p>
                        </div>
                        <p className="text-sm text-gray-600">
                          {(item.machineNames || []).join(", ") || "Machine / process"}
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                          {item.machineIds?.length || 0} resource
                          {(item.machineIds?.length || 0) === 1 ? "" : "s"} requested
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void reviewMachine(item.id, "approved")}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors shadow-sm"
                        >
                          <Check className="w-4 h-4" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void reviewMachine(item.id, "rejected")}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors shadow-sm"
                        >
                          <X className="w-4 h-4" /> Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Operation time (line manager) */}
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-600" />
                  Setup & labor time
                </h2>
                <p className="text-sm text-gray-500 mt-1">
                  Approve reported shop-floor time or reject to keep the planned routing minutes.
                </p>
              </div>
              {opsLoading ? (
                <Loader2 className="w-6 h-6 animate-spin text-[#A00000]" />
              ) : pendingOperationTimes.length === 0 ? (
                <p className="text-sm text-gray-400 rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center">
                  No pending operation time approvals.
                </p>
              ) : (
                <div className="space-y-3">
                  {pendingOperationTimes.map((item) => {
                    const requestedUk = formatUkDateTime(item.requestedAt);
                    const plannedMin = Number.isFinite(Number(item.plannedSeconds))
                      ? Math.round(Number(item.plannedSeconds) / 60)
                      : null;
                    return (
                    <div
                      key={`time-${item.assignmentId}-${item.appealId || item.requestedAt}`}
                      className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 flex flex-col sm:flex-row sm:items-center gap-3 shadow-sm"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-gray-900">
                          {item.employeeName} · {item.phase} time
                        </p>
                        <p className="text-sm text-gray-700 mt-0.5">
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
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => void reviewOperationTime(item.assignmentId, item.appealId, "rejected")}
                          className="px-3 py-2 rounded-full border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-white"
                        >
                          Use planned
                        </button>
                        <button
                          type="button"
                          onClick={() => void reviewOperationTime(item.assignmentId, item.appealId, "approved")}
                          className="px-3.5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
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

            {/* Tool Breakage Resolutions Section */}
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-amber-600" />
                  Tool Breakage Resolutions
                </h2>
                <p className="text-sm text-gray-500 mt-1">
                  Machinists waiting for a tool replacement — confirm once the new tool has been provided to unblock the job.
                </p>
              </div>
              {opsLoading ? (
                <Loader2 className="w-6 h-6 animate-spin text-[#A00000]" />
              ) : pendingToolResolutions.length === 0 ? (
                <p className="text-sm text-gray-400 rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center">
                  No pending tool replacement requests.
                </p>
              ) : (
                <div className="space-y-3">
                  {pendingToolResolutions.map((item) => (
                    <div
                      key={`tool-${item.assignmentId}`}
                      className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 flex flex-col sm:flex-row sm:items-center gap-3 shadow-sm"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className="px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide rounded-full bg-amber-600 text-white shadow-sm inline-flex items-center gap-1">
                            <Wrench className="w-3 h-3" /> Tool Breakage
                          </span>
                          <p className="font-semibold text-gray-900">{item.requestedByName || "Unknown operator"}</p>
                        </div>
                        <p className="text-sm text-gray-700 font-medium">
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
                      <div className="flex items-center gap-2 flex-wrap">
                        <a
                          href={`/machinist/jobs/${item.assignmentId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-gray-300 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> View
                        </a>
                        <button
                          type="button"
                          onClick={() => void confirmToolResolution(item.assignmentId)}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors shadow-sm"
                        >
                          <Check className="w-4 h-4" /> Tool Replaced
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}


        {space === "team" && tab === "hours" ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <Clock className="w-4 h-4" />
              Weekly block-out {teamHours?.weekLabel ? `· ${teamHours.weekLabel}` : ""}
            </div>
            {opsLoading || !teamHours ? (
              <Loader2 className="w-6 h-6 animate-spin text-[#A00000]" />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                    <tr>
                      <th className="px-4 py-3">Person</th>
                      <th className="px-4 py-3">Contracted</th>
                      <th className="px-4 py-3">Worked</th>
                      <th className="px-4 py-3">Overtime</th>
                      <th className="px-4 py-3">OT status</th>
                      <th className="px-4 py-3">Remaining</th>
                    </tr>
                  </thead>
                  <tbody>
                    {teamHours.rows.map((r) => (
                      <tr key={r.userId} className="border-t border-gray-100">
                        <td className="px-4 py-3 font-medium text-gray-900">{r.fullName}</td>
                        <td className="px-4 py-3">{r.contractedHours}h</td>
                        <td className="px-4 py-3">{r.workedHours}h</td>
                        <td
                          className={`px-4 py-3 font-semibold ${r.isOverContract ? "text-amber-700" : "text-gray-500"
                            }`}
                        >
                          {r.overtimeHours}h
                        </td>
                        <td className="px-4 py-3">
                          {r.overtimeHours > 0 ? (
                            <span
                              className={`text-[11px] font-bold uppercase px-2 py-1 rounded-full ${r.overtimeApprovalStatus === "approved"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : r.overtimeApprovalStatus === "rejected"
                                    ? "bg-red-50 text-red-700"
                                    : "bg-amber-50 text-amber-800"
                                }`}
                            >
                              {r.overtimeApprovalStatus || "pending"}
                            </span>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-gray-500">{r.pendingHours}h</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}

        {tab === "leave" ? (
          <div className="space-y-6">
            {space === "mine" ? (
              <div className="rounded-2xl border border-amber-100 bg-amber-50/60 px-4 py-3 text-sm text-amber-950">
                Request leave from the{" "}
                <Link to="/calendar" className="font-semibold text-[#A00000] underline underline-offset-2">
                  Calendar
                </Link>{" "}
                (Absence event). Your line manager approves it — you cannot approve your own leave.
              </div>
            ) : (
              <div className="rounded-2xl border border-amber-100 bg-amber-50/60 px-4 py-3 text-sm text-amber-950">
                Team leave requested via Calendar. Pending items appear under Approvals.
              </div>
            )}

            <div>
              <h2 className="text-sm font-bold uppercase tracking-wide text-gray-500 mb-3">
                {space === "mine" ? "My leave requests" : "Team leave requests"}
              </h2>
              {opsLoading ? (
                <Loader2 className="w-6 h-6 animate-spin text-[#A00000]" />
              ) : (space === "mine" ? myLeave : teamLeave).length === 0 ? (
                <p className="text-sm text-gray-400 rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center">
                  {space === "mine" ? "You have no leave requests yet." : "No leave requests for your team yet."}
                </p>
              ) : (
                <div className="space-y-2">
                  {(space === "mine" ? myLeave : teamLeave).map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-gray-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-medium text-gray-900">
                          {space === "mine" ? r.absenceType : r.employeeName}
                        </p>
                        <p className="text-xs text-gray-500">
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
                        className={`text-[11px] font-bold uppercase px-2 py-1 rounded-full ${r.approvalStatus === "approved"
                            ? "bg-emerald-50 text-emerald-700"
                            : r.approvalStatus === "rejected"
                              ? "bg-red-50 text-red-700"
                              : "bg-amber-50 text-amber-800"
                          }`}
                      >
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
          <div className="space-y-6">
            {space === "team" ? (
              <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                      <Clock className="w-4 h-4" /> Weekly overtime history
                    </h2>
                    <p className="text-xs text-gray-500 mt-1">
                      Extra hours for your team by week. Approve pending items under Approvals.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void downloadOtCsv()}
                    disabled={overtimeHistory.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                  >
                    <Download className="w-4 h-4" /> Download CSV
                  </button>
                </div>
                {opsLoading ? (
                  <Loader2 className="w-6 h-6 animate-spin text-[#A00000]" />
                ) : overtimeHistory.length === 0 ? (
                  <p className="text-sm text-gray-400 rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center">
                    No overtime records yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-gray-100">
                    <table className="min-w-full text-sm">
                      <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                        <tr>
                          <th className="px-3 py-2">Employee</th>
                          <th className="px-3 py-2">Week</th>
                          <th className="px-3 py-2">Worked</th>
                          <th className="px-3 py-2">Overtime</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">Reviewed by</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overtimeHistory.map((r) => (
                          <tr key={r.id} className="border-t border-gray-100">
                            <td className="px-3 py-2 font-medium text-gray-900">{r.employeeName}</td>
                            <td className="px-3 py-2 text-gray-600">{r.weekLabel}</td>
                            <td className="px-3 py-2">{r.workedHours}h</td>
                            <td className="px-3 py-2 font-semibold text-amber-700">{r.overtimeHours}h</td>
                            <td className="px-3 py-2">
                              <span
                                className={`text-[11px] font-bold uppercase px-2 py-1 rounded-full ${r.approvalStatus === "approved"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : r.approvalStatus === "rejected"
                                      ? "bg-red-50 text-red-700"
                                      : "bg-amber-50 text-amber-800"
                                  }`}
                              >
                                {r.approvalStatus}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-gray-500">{r.reviewedByName || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : null}

            {space === "team" && reportOptions.length > 0 ? (
              <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm space-y-3">
                <h2 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                  <FileText className="w-4 h-4" /> Add payslip for a team member
                </h2>
                <p className="text-xs text-gray-500">You cannot add a payslip for yourself.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-gray-500">Employee</label>
                    <select
                      value={payslipForm.userId}
                      onChange={(e) => setPayslipForm((f) => ({ ...f, userId: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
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
                    <label className="text-xs font-semibold text-gray-500">Period label</label>
                    <input
                      value={payslipForm.periodLabel}
                      onChange={(e) => setPayslipForm((f) => ({ ...f, periodLabel: e.target.value }))}
                      placeholder="e.g. July 2026"
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-500">Amount (optional)</label>
                    <input
                      value={payslipForm.amount}
                      onChange={(e) => setPayslipForm((f) => ({ ...f, amount: e.target.value }))}
                      placeholder="0.00"
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-500">File (optional)</label>
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      onChange={(e) => setPayslipFile(e.target.files?.[0] || null)}
                      className="mt-1 w-full text-sm"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={savingPayslip}
                  onClick={() => void submitPayslip()}
                  className="px-4 py-2.5 rounded-full bg-[#A00000] text-white text-sm font-semibold disabled:opacity-50"
                >
                  {savingPayslip ? "Saving…" : "Save payslip"}
                </button>
              </div>
            ) : null}

            <div>
              <h2 className="text-sm font-bold uppercase tracking-wide text-gray-500 mb-3">
                {space === "mine" ? "My payslips" : "Team payslip records"}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {opsLoading ? (
                  <Loader2 className="w-6 h-6 animate-spin text-[#A00000]" />
                ) : (space === "mine" ? myPayslips : teamPayslips).length === 0 ? (
                  <p className="col-span-full text-sm text-gray-400 rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center">
                    {space === "mine"
                      ? "No payslips on your record yet. Your line manager adds these."
                      : "No team payslip records yet."}
                  </p>
                ) : (
                  (space === "mine" ? myPayslips : teamPayslips).map((p) => (
                    <div key={p.id} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                      <p className="font-semibold text-gray-900">{p.periodLabel}</p>
                      {space === "team" ? (
                        <p className="text-sm text-gray-500">{p.employeeName}</p>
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
                          className="inline-block mt-2 text-sm font-semibold text-[#A00000] hover:underline"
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
