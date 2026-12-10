import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie, Cell } from "recharts";
import { Activity, CalendarDays, CheckCircle2, Clock, Clock3, Gauge, Plane, ShieldCheck, Timer, Loader2, Pencil, Download } from "lucide-react";
import toast from "react-hot-toast";
import { MachinistLayout } from "../../components/machinist/MachinistLayout";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { useMyProfile } from "../../hooks/useMyProfile";
import { useMachinistPortal } from "../../hooks/useMachinistPortal";
import { employeeDetailService } from "../../api/employeeDetailService";
import { EmployeeAvatar } from "../../components/shared/EmployeeAvatar";
import { machinistPortalService } from "../../api/machinistPortalService";
import { AssignedMachinesList } from "../../components/shared/AssignedMachinesList";
import { MachinistMachineTasksPanel } from "../../components/machinist/MachinistMachineTasksPanel";
import { SelfProfileEditModal, parseSkills } from "../../components/profile/SelfProfileEditModal";
import type { MachinistMachine } from "../../types/machinist.types";
import type { EmployeeDetail, EmployeeAnalytics, EmployeeActivityFeed } from "../../types/employeeDetail.types";

const TIME_COLORS = ["#059669", "#F59E0B", "#94A3B8"];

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

const Kpi: React.FC<{ icon: React.ElementType; color: string; value: string; label: string }> = ({ icon: Icon, color, value, label }) => (
  <div className="bg-white rounded-2xl border-2 border-gray-200 shadow-sm p-4">
    <span className="h-9 w-9 rounded-full flex items-center justify-center" style={{ background: `${color}18` }}>
      <Icon className="w-4 h-4" style={{ color }} />
    </span>
    <p className="text-2xl font-bold text-gray-900 mt-3">{value}</p>
    <p className="text-sm text-gray-500">{label}</p>
  </div>
);

const Ring: React.FC<{ percent: number; label: string; color: string; icon: React.ElementType; sub?: string }> = ({ percent, label, color, icon: Icon, sub }) => (
  <div className="bg-white rounded-2xl border-2 border-gray-200 shadow-sm p-4 flex items-center gap-3">
    <div className="relative h-14 w-14 shrink-0">
      <svg viewBox="0 0 36 36" className="h-14 w-14 -rotate-90">
        <circle cx="18" cy="18" r="15.9" fill="none" stroke="#EEF2F6" strokeWidth="3" />
        <circle cx="18" cy="18" r="15.9" fill="none" stroke={color} strokeWidth="3" strokeDasharray={`${percent} 100`} strokeLinecap="round" />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-gray-800">{percent}%</span>
    </div>
    <div>
      <div className="flex items-center gap-1.5 text-gray-700 text-xs font-semibold"><Icon className="w-3.5 h-3.5" style={{ color }} />{label}</div>
      {sub && <p className="text-[10px] text-gray-400 font-medium mt-0.5">{sub}</p>}
    </div>
  </div>
);

export const MachinistProfile: React.FC = () => {
  const navigate = useNavigate();
  const { user, loading: userLoading } = useCurrentUser();
  const { profile, loading: profileLoading } = useMyProfile();
  const [detail, setDetail] = useState<EmployeeDetail | null>(null);
  const [analytics, setAnalytics] = useState<EmployeeAnalytics | null>(null);
  const [activity, setActivity] = useState<EmployeeActivityFeed | null>(null);
  const [machines, setMachines] = useState<MachinistMachine[]>([]);
  const [loading, setLoading] = useState(true);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportFrom, setExportFrom] = useState(() => defaultClockExportRange().from);
  const [exportTo, setExportTo] = useState(() => defaultClockExportRange().to);

  const handleExportClocks = async () => {
    const targetId = user?.id || detail?.id;
    if (!targetId) return;
    if (!exportFrom || !exportTo) {
      toast.error("Select a from and to date");
      return;
    }
    try {
      setExportingCsv(true);
      await employeeDetailService.exportClockHistoryCsv(String(targetId), {
        from: exportFrom,
        to: exportTo,
      });
      toast.success("Clock history CSV downloaded");
    } catch {
      toast.error("Failed to export CSV");
    } finally {
      setExportingCsv(false);
    }
  };

  const { loading: portalLoading, statusCounts, assignments, machines: portalMachines, error: portalError, refetch } =
    useMachinistPortal("all", "", undefined, false);

  useEffect(() => {
    if (userLoading) return;
    if (!user) {
      navigate("/machinist-portal");
      return;
    }
    const eid = String(user.id);
    Promise.all([
      employeeDetailService.getDetail(eid).catch(() => null),
      employeeDetailService.getAnalytics(eid).catch(() => null),
      employeeDetailService.getActivityFeed(eid).catch(() => null),
      machinistPortalService.getMyMachines().catch(() => []),
    ]).then(([d, a, act, m]) => {
      setDetail(d);
      setAnalytics(a);
      setActivity(act);
      setMachines(m);
      setLoading(false);
    });
  }, [user, userLoading, navigate]);

  if (loading || portalLoading) {
    return (
      <MachinistLayout title="My Profile" counts={statusCounts || { ready: 0, running: 0, pending: 0, complete: 0 }} countsPending={portalLoading}>
        <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 text-[#A00000] animate-spin" /></div>
      </MachinistLayout>
    );
  }

  const name = profile?.fullName || detail?.name || user?.fullName || "Machinist";
  const avatarUrl = profile?.avatarUrl || detail?.avatarUrl || null;
  const avatarPresetId = profile?.avatarPresetId || detail?.avatarPresetId || null;
  const k = analytics?.kpis;
  const timeDist = analytics?.timeDistribution;
  const donut = timeDist
    ? [
        { name: "Working", value: timeDist.workingPercent },
        { name: "Break", value: timeDist.breakPercent },
        { name: "Idle", value: timeDist.idlePercent },
      ]
    : [];

  return (
    <MachinistLayout title="My Profile" subtitle="Your performance and shop-floor activity" counts={statusCounts || { ready: 0, running: 0, pending: 0, complete: 0 }} countsPending={portalLoading}>
      <div className="p-5 space-y-5 max-w-[1400px] mx-auto">
        {/* Header */}
        <div className="bg-white rounded-2xl border-2 border-gray-200 shadow-sm p-6 flex flex-wrap items-center gap-4">
          <EmployeeAvatar
            name={name}
            avatarUrl={avatarUrl}
            avatarPresetId={avatarPresetId}
            size="lg"
            pending={profileLoading && !avatarUrl && !avatarPresetId}
          />
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-bold text-gray-900">{name}</h1>
            <p className="text-sm text-gray-500 capitalize">{profile?.designation || detail?.jobTitle || user?.role || "Machinist"} · {detail?.employeeCode || `ID ${user?.id}`}</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setEditModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#A00000] text-white text-sm font-semibold hover:bg-[#800000] transition-all shadow-sm active:scale-[0.98]"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Profile
            </button>
            <div className="text-right border-l border-gray-200 pl-3">
              <p className="text-xs text-gray-400">Joined</p>
              <p className="text-sm font-semibold text-gray-800">{detail?.joinedDate ? new Date(detail.joinedDate).toLocaleDateString() : "—"}</p>
            </div>
          </div>
        </div>

        {/* Pending Change Request Banner */}
        {detail?.pendingProfileChangeRequest && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3 text-amber-900 shadow-sm">
            <Clock3 className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-amber-950">
                Profile Update Pending Approval
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                Your profile update submitted on {detail.pendingProfileChangeRequest.createdAt} is awaiting approval from your reporting manager{detail.managerName ? ` (${detail.managerName})` : ""}.
              </p>
            </div>
          </div>
        )}

        <div className="bg-white rounded-2xl border-2 border-gray-200 shadow-sm p-5">
          <h3 className="text-sm font-semibold text-gray-900 mb-3">My Machines</h3>
          <AssignedMachinesList
            machines={machines.length ? machines : portalMachines}
            emptyLabel="No machines assigned yet."
          />
        </div>

        <MachinistMachineTasksPanel
          machines={machines.length ? machines : portalMachines}
          assignments={assignments}
          loading={portalLoading}
          error={portalError}
          onRetry={() => void refetch()}
          title="Tasks"
          subtitle="Tabs per machine. If nothing is started, jobs stay pending. Once one is in setup/running, the rest wait in queue."
        />

        {/* KPIs */}
        {(() => {
          const fmtH = (val?: number | null): string => {
            if (val === undefined || val === null) return "0h 0m";
            const n = Number(val);
            if (!Number.isFinite(n) || n < 0) return "0h 0m";
            const totalMinutes = Math.round(n * 60);
            const hrs = Math.floor(totalMinutes / 60);
            const mins = totalMinutes % 60;
            return `${hrs}h ${mins}m`;
          };
          return (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Kpi icon={Clock} color="#A00000" value={fmtH(k?.totalWorkingHoursThisMonth)} label="Total Hours (Month)" />
              <Kpi icon={Timer} color="#F59E0B" value={fmtH(k?.overtimeHoursThisMonth)} label="Overtime" />
              <Kpi icon={CalendarDays} color="#2563EB" value={fmtH(k?.averageDailyHours)} label="Avg Daily Hours" />
              <Kpi icon={Plane} color="#059669" value={String(k?.holidayTakenThisYear ?? k?.leavesTakenThisMonth ?? 0)} label="Leaves Taken" />
            </div>
          );
        })()}

        {/* Performance rings */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Ring percent={analytics?.jobsCompletedPercent ?? 0} label="Operations Completed" sub="This Month" color="#059669" icon={CheckCircle2} />
          <Ring percent={analytics?.productivityPercent ?? 0} label="Productivity" sub="This Month" color="#A00000" icon={Gauge} />
          <Ring percent={analytics?.qualityScorePercent ?? 0} label="Quality Score" sub="Overall" color="#2563EB" icon={ShieldCheck} />
          <Ring percent={analytics?.attendancePercent ?? 0} label="Attendance" sub="This Month" color="#F59E0B" icon={Activity} />
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white rounded-2xl border-2 border-gray-200 shadow-sm p-5">
            <h3 className="text-sm font-semibold text-gray-900 mb-4">Productivity Trend</h3>
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analytics?.productivityByMonth ?? []} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#EEF2F6" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#94A3B8", fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "#94A3B8", fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="value" stroke="#A00000" strokeWidth={2.5} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white rounded-2xl border-2 border-gray-200 shadow-sm p-5">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Time Distribution</h3>
            {donut.length === 0 ? (
              <div className="h-[200px] flex items-center justify-center text-sm text-gray-400">No data</div>
            ) : (
              <>
                <div className="h-[180px] relative">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={donut} innerRadius={52} outerRadius={72} paddingAngle={2} dataKey="value" stroke="none">
                        {donut.map((_, i) => <Cell key={i} fill={TIME_COLORS[i % TIME_COLORS.length]} />)}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-lg font-bold text-gray-900">{timeDist?.totalHours ?? 0}h</span>
                    <span className="text-[11px] text-gray-400">Total</span>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-3">
                  {donut.map((e, i) => (
                    <div key={e.name} className="flex items-center gap-1.5 text-[11px] text-gray-600">
                      <span className="w-2 h-2 rounded-full" style={{ background: TIME_COLORS[i % TIME_COLORS.length] }} />
                      {e.name}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Recent clock records */}
        <div className="bg-white rounded-2xl border-2 border-gray-200 shadow-sm p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <h3 className="text-sm font-semibold text-gray-900">Recent Attendance</h3>
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wide text-gray-400 mb-1">
                  From
                </label>
                <input
                  type="date"
                  value={exportFrom}
                  onChange={(e) => {
                    const next = e.target.value;
                    setExportFrom(next);
                    if (exportTo && next && next > exportTo) setExportTo(next);
                  }}
                  className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wide text-gray-400 mb-1">
                  To
                </label>
                <input
                  type="date"
                  value={exportTo}
                  onChange={(e) => {
                    const next = e.target.value;
                    setExportTo(next);
                    if (exportFrom && next && next < exportFrom) setExportFrom(next);
                  }}
                  className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
                />
              </div>
              <button
                type="button"
                onClick={handleExportClocks}
                disabled={exportingCsv || !exportFrom || !exportTo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 bg-white hover:bg-gray-50 transition-colors shadow-sm disabled:opacity-60 h-[34px]"
              >
                {exportingCsv ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#A00000]" />
                ) : (
                  <Download className="w-3.5 h-3.5 text-[#A00000]" />
                )}
                {exportingCsv ? "Exporting..." : "Export Clocks"}
              </button>
            </div>
          </div>
          {!activity?.clockRecords?.length ? (
            <p className="text-sm text-gray-400 py-6 text-center">No clock records</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="text-[11px] uppercase tracking-wide text-gray-400">
                    <th className="py-2 pr-3 font-semibold">Date</th>
                    <th className="py-2 pr-3 font-semibold">Clock In</th>
                    <th className="py-2 pr-3 font-semibold">Clock Out</th>
                    <th className="py-2 pr-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {activity.clockRecords.slice(0, 8).map((r: { date: string; clockIn: string; clockOut: string; status: string }, i: number) => (
                    <tr key={i} className="text-[13px] text-gray-700 border-t border-gray-50">
                      <td className="py-2.5 pr-3">{r.date}</td>
                      <td className="py-2.5 pr-3">{r.clockIn || "—"}</td>
                      <td className="py-2.5 pr-3">{r.clockOut || "—"}</td>
                      <td className="py-2.5 pr-3 capitalize">{r.status.replace(/_/g, " ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {editModalOpen && (
        <SelfProfileEditModal
          isOpen={editModalOpen}
          onClose={() => setEditModalOpen(false)}
          initial={{
            userId: user?.id,
            fullName: name,
            designation: profile?.designation || detail?.jobTitle,
            department: profile?.department || detail?.department,
            team: profile?.team || detail?.team,
            managerName: profile?.managerName || detail?.managerName,
            joinedDate: detail?.joinedDate,
            location: profile?.location || detail?.location,
            shiftLabel: profile?.shiftLabel || detail?.shiftLabel,
            clockStatus: detail?.liveStatus?.attendanceToday,
            skills: parseSkills(profile?.skills),
            avatarUrl: avatarUrl,
            avatarPresetId: avatarPresetId,
          }}
          onSaved={async () => {
            if (user?.id) {
              const d = await employeeDetailService.getDetail(String(user.id)).catch(() => null);
              if (d) setDetail(d);
            }
          }}
        />
      )}
    </MachinistLayout>
  );
};

