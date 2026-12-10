import React, { useCallback, useEffect, useState } from "react";
import { LogOut, MapPin, MonitorSmartphone, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { employeeService, type EmployeeSession } from "../../api/employeeService";
import { showConfirmModal } from "../ui/ConfirmModal";
import { showSuccessToast } from "../ui/CustomToast";

function formatWhen(iso?: string | Date | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface Props {
  employeeId: string | number;
  /** Self can always see; admin/director can see others. */
  canManage?: boolean;
  canView?: boolean;
}

/**
 * Visible on employee / profile pages — lists current and recent login devices.
 * Not a hidden control; sits with screentime usage.
 */
export const EmployeeDevicesPanel: React.FC<Props> = ({
  employeeId,
  canManage = false,
  canView = true,
}) => {
  const [sessions, setSessions] = useState<EmployeeSession[]>([]);
  const [activeCount, setActiveCount] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);

  const load = useCallback(async () => {
    if (!canView) return;
    setLoading(true);
    try {
      const res = await employeeService.listSessions(String(employeeId));
      setSessions(res.sessions || []);
      setActiveCount(res.activeCount || 0);
      setNote(res.note || null);
    } catch {
      setSessions([]);
      setActiveCount(0);
      setNote("Could not load device sessions.");
    } finally {
      setLoading(false);
    }
  }, [employeeId, canView]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!canView) return null;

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
            await load();
          } catch (err: unknown) {
            toast.error(
              (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
                "Failed to log out devices"
            );
          } finally {
            setLoggingOut(false);
          }
        })();
      },
    });
  };

  const active = sessions.filter((s) => s.active);
  const recent = sessions.filter((s) => !s.active).slice(0, 6);

  return (
    <div className="bg-white rounded-[8px] border border-black/10 shadow-sm p-5 w-full">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-[18px] font-semibold text-gray-900 flex items-center gap-2">
            <MonitorSmartphone className="w-5 h-5 text-[#A00000]" />
            Devices &amp; location
          </h3>
          <p className="text-sm text-gray-500 mt-0.5">
            Where this account is signed in right now (and recent logins)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          {canManage ? (
            <button
              type="button"
              disabled={loggingOut || activeCount === 0}
              onClick={() => handleLogoutAll()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#A00000] text-white text-xs font-semibold hover:bg-[#8A0E1A] disabled:opacity-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              {loggingOut ? "Logging out…" : "Log out all devices"}
            </button>
          ) : null}
        </div>
      </div>

      {loading ? (
        <div className="py-8 text-center text-sm text-gray-400">Loading sessions…</div>
      ) : (
        <>
          <div className="mb-4">
            <h4 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-2">
              Active now ({active.length})
            </h4>
            {active.length === 0 ? (
              <p className="text-sm text-gray-500 rounded-[6px] border border-dashed border-gray-200 px-4 py-3">
                No active login sessions recorded.
              </p>
            ) : (
              <ul className="space-y-2">
                {active.map((s) => (
                  <li
                    key={s.id}
                    className="rounded-[6px] border border-emerald-100 bg-emerald-50/50 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-semibold text-gray-900">
                        {s.deviceLabel}{" "}
                        <span className="text-emerald-700 font-bold text-xs">● Active</span>
                      </p>
                      <p className="text-xs text-gray-600 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#A00000]" />
                          {s.locationLabel || "Location unknown"}
                        </span>
                        <span className="text-gray-400">·</span>
                        <span>IP {s.ipAddress || "—"}</span>
                      </p>
                    </div>
                    <div className="text-xs text-gray-500 sm:text-right">
                      <div>Signed in {formatWhen(s.loginAt)}</div>
                      <div>Last seen {formatWhen(s.lastHeartbeatAt)}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {recent.length > 0 ? (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-2">
                Recent (signed out)
              </h4>
              <ul className="space-y-2">
                {recent.map((s) => (
                  <li
                    key={s.id}
                    className="rounded-[6px] border border-gray-100 bg-[#fbfafb] px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-semibold text-gray-800">{s.deviceLabel}</p>
                      <p className="text-xs text-gray-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {s.locationLabel || "Location unknown"}
                        </span>
                        <span>·</span>
                        <span>IP {s.ipAddress || "—"}</span>
                      </p>
                    </div>
                    <div className="text-xs text-gray-500 sm:text-right">
                      {formatWhen(s.loginAt)} → {formatWhen(s.logoutAt)}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {note ? <p className="text-[11px] text-gray-400 mt-3">{note}</p> : null}
        </>
      )}
    </div>
  );
};
