import React, { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Monitor, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { employeeService, type EmployeeSession } from "../../../api/employeeService";
import { showConfirmModal } from "../../ui/ConfirmModal";
import { showSuccessToast } from "../../ui/CustomToast";

function formatShortDate(dateStr: string): string {
  if (!dateStr) return "";
  const m = dateStr.match(/(\d{2})-(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}`;
  return dateStr;
}

interface ProfileScreentimeDevicesCardProps {
  employeeId: string | number;
  dailyUsage: { date: string; activeMinutes: number }[];
  loginCount30d: number;
  avgDailyMinutes: number;
  canViewDevices?: boolean;
  canManageDevices?: boolean;
  onActiveDeviceChange?: (label: string | null) => void;
}

export const ProfileScreentimeDevicesCard: React.FC<ProfileScreentimeDevicesCardProps> = ({
  employeeId,
  dailyUsage,
  loginCount30d,
  avgDailyMinutes,
  canViewDevices = true,
  canManageDevices = false,
  onActiveDeviceChange,
}) => {
  const [sessions, setSessions] = useState<EmployeeSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(canViewDevices);
  const [loggingOut, setLoggingOut] = useState(false);

  const loadSessions = useCallback(async () => {
    if (!canViewDevices) return;
    setLoadingSessions(true);
    try {
      const res = await employeeService.listSessions(String(employeeId));
      const list = res.sessions || [];
      setSessions(list);
      const firstActive = list.find((s) => s.active);
      if (firstActive) {
        const loc = firstActive.locationLabel ? ` · ${firstActive.locationLabel}` : "";
        onActiveDeviceChange?.(`${firstActive.deviceLabel}${loc}`);
      } else {
        onActiveDeviceChange?.(null);
      }
    } catch {
      setSessions([]);
      onActiveDeviceChange?.(null);
    } finally {
      setLoadingSessions(false);
    }
  }, [employeeId, canViewDevices, onActiveDeviceChange]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const activeSessions = sessions.filter((s) => s.active);

  const handleLogoutAll = () => {
    showConfirmModal({
      title: "Log out all devices?",
      message:
        "This ends every open session for this account. They will need to sign in again on each device.",
      confirmText: "Log out all",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: () => {
        void (async () => {
          setLoggingOut(true);
          try {
            const res = await employeeService.logoutDevices(String(employeeId));
            showSuccessToast(res.message || "All devices logged out");
            await loadSessions();
          } catch (err: any) {
            toast.error(err?.response?.data?.message || "Failed to log out devices");
          } finally {
            setLoggingOut(false);
          }
        })();
      },
    });
  };

  const chartData = dailyUsage.map((d) => ({
    ...d,
    label: formatShortDate(d.date),
  }));

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
      className="bg-white rounded-[16px] border border-[#E2E8F0] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-5 h-full"
    >
      {/* Top: Screentime Usage chart */}
      <div>
        <h3 className="text-[16px] font-bold text-[#0F172A] leading-tight">Screentime Usage</h3>
        <p className="text-[12px] text-[#64748B] mt-0.5 mb-4">
          Last 30 days · {loginCount30d} logins · {Math.round(avgDailyMinutes)} min avg
        </p>

        <div className="rounded-[12px] border border-[#E2E8F0] bg-white px-3 pt-4 pb-2 h-[195px]">
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 4, right: 6, left: 6, bottom: 0 }}>
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10.5, fill: "#475569", fontWeight: 500 }}
                  axisLine={{ stroke: "#F1F5F9" }}
                  tickLine={false}
                  minTickGap={22}
                />
                <YAxis hide domain={[0, "dataMax + 10"]} />
                <Tooltip
                  cursor={{ fill: "#F8FAFC", radius: 6 }}
                  formatter={(value: any) => [`${value ?? 0} min`, "Active"] as [string, string]}
                  contentStyle={{
                    borderRadius: 10,
                    border: "1px solid #E2E8F0",
                    boxShadow: "0 4px 12px rgba(15,23,42,0.06)",
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="activeMinutes"
                  fill="#990F0F"
                  radius={[5, 5, 2, 2]}
                  maxBarSize={11}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-[12.5px] text-[#94A3B8]">
              No screentime data recorded yet
            </div>
          )}
        </div>
      </div>

      {/* Bottom: Devices & Location */}
      {canViewDevices && (
        <div className="pt-4 border-t border-[#E2E8F0]/80">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h4 className="text-[14.5px] font-bold text-[#0F172A]">Devices &amp; Location</h4>
            {canManageDevices && (
              <button
                type="button"
                disabled={loggingOut || activeSessions.length === 0}
                onClick={handleLogoutAll}
                className="text-[12px] font-semibold text-[#990F0F] hover:underline disabled:opacity-45 disabled:no-underline cursor-pointer"
              >
                {loggingOut ? "Logging out…" : "Log out all"}
              </button>
            )}
          </div>

          {loadingSessions ? (
            <div className="flex items-center justify-center py-4 text-gray-400">
              <Loader2 className="w-4 h-4 animate-spin" />
            </div>
          ) : activeSessions.length === 0 ? (
            <div className="rounded-[10px] border border-dashed border-[#E2E8F0] px-3.5 py-3 text-[12.5px] text-[#94A3B8]">
              No active sessions right now.
            </div>
          ) : (
            <div className="space-y-2 max-h-[120px] overflow-y-auto pr-0.5">
              {activeSessions.slice(0, 3).map((s) => (
                <div
                  key={s.id}
                  className="flex items-center gap-3 rounded-[10px] bg-[#F1F5F9] border border-[#E2E8F0] px-3.5 py-2.5"
                >
                  <Monitor className="w-4 h-4 text-[#15803D] shrink-0" strokeWidth={2} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-semibold text-[#0F172A] truncate">
                      {s.deviceLabel} · Active Now
                    </p>
                    <p className="text-[11.5px] text-[#64748B] truncate">
                      {s.locationLabel || "Location unknown"}
                      {s.ipAddress ? ` · ${s.ipAddress}` : ""}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
};
