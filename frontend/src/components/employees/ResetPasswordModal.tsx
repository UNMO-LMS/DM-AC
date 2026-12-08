import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { MonitorSmartphone } from "lucide-react";
import { employeeService, type EmployeeSession } from "../../api/employeeService";

interface Props {
  employeeId: string;
  employeeName: string;
  isOpen: boolean;
  onClose: () => void;
}

function formatWhen(iso?: string | Date | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const ResetPasswordModal: React.FC<Props> = ({
  employeeId,
  employeeName,
  isOpen,
  onClose,
}) => {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [logoutOtherDevices, setLogoutOtherDevices] = useState(true);
  const [sessions, setSessions] = useState<EmployeeSession[]>([]);
  const [sessionsNote, setSessionsNote] = useState<string | null>(null);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSessionsLoading(true);
    employeeService
      .listSessions(employeeId)
      .then((res) => {
        setSessions(res.sessions || []);
        setSessionsNote(res.note || null);
      })
      .catch(() => {
        setSessions([]);
        setSessionsNote("Could not load device sessions.");
      })
      .finally(() => setSessionsLoading(false));
  }, [isOpen, employeeId]);

  if (!isOpen) return null;

  const handleClose = () => {
    setNewPassword("");
    setConfirmPassword("");
    setLogoutOtherDevices(true);
    setError("");
    onClose();
  };

  const handleSubmit = async () => {
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const result = await employeeService.setEmployeePassword(
        employeeId,
        newPassword,
        logoutOtherDevices
      );
      toast.success(result.message || "Password updated");
      handleClose();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Failed to update password";
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const activeSessions = sessions.filter((s) => s.active);
  const recentSessions = sessions.slice(0, 8);

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-[24px] p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <h3 className="text-lg font-semibold mb-2">Change password for {employeeName}</h3>
        <p className="text-sm text-gray-500 mb-4">
          Set a permanent password. {employeeName} will get a notification that their password was
          changed by you.
        </p>

        <div className="mb-4 rounded-2xl border border-gray-200 bg-gray-50 p-4">
          <div className="flex items-center gap-2 mb-2">
            <MonitorSmartphone className="w-4 h-4 text-[#A00000]" />
            <h4 className="text-sm font-semibold text-gray-900">Devices / login sessions</h4>
          </div>
          {sessionsLoading ? (
            <p className="text-xs text-gray-500">Loading sessions…</p>
          ) : recentSessions.length === 0 ? (
            <p className="text-xs text-gray-500">No recorded login sessions.</p>
          ) : (
            <ul className="space-y-2 max-h-40 overflow-y-auto">
              {recentSessions.map((s) => (
                <li key={s.id} className="text-xs text-gray-700 flex justify-between gap-2">
                  <span>
                    <span className="font-semibold">{s.deviceLabel}</span>
                    {s.active ? (
                      <span className="ml-1 text-emerald-700 font-semibold">· active</span>
                    ) : null}
                    <span className="block text-gray-500">
                      {s.locationLabel || "Location unknown"} · {s.ipAddress || "—"} ·{" "}
                      {formatWhen(s.loginAt)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {sessionsNote ? <p className="text-[11px] text-gray-400 mt-2">{sessionsNote}</p> : null}
          {activeSessions.length > 0 ? (
            <p className="text-xs text-amber-700 mt-2">
              {activeSessions.length} active session{activeSessions.length === 1 ? "" : "s"} found.
            </p>
          ) : null}
        </div>

        <label className="flex items-start gap-3 mb-4 cursor-pointer">
          <input
            type="checkbox"
            className="mt-1 rounded border-gray-300 text-[#A00000] focus:ring-[#A00000]"
            checked={logoutOtherDevices}
            onChange={(e) => setLogoutOtherDevices(e.target.checked)}
          />
          <span>
            <span className="block text-sm font-semibold text-gray-800">
              Log out all other devices?
            </span>
            <span className="block text-xs text-gray-500 mt-0.5">
              Recommended if the account may have been compromised. Forces them to sign in again
              everywhere with the new password.
            </span>
          </span>
        </label>

        <input
          type="password"
          placeholder="New password (min 8 characters)"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="w-full mb-3 px-4 py-2.5 rounded-full border border-gray-200 outline-none focus:border-[#A00000]"
          autoComplete="new-password"
        />
        <input
          type="password"
          placeholder="Confirm new password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className="w-full mb-3 px-4 py-2.5 rounded-full border border-gray-200 outline-none focus:border-[#A00000]"
          autoComplete="new-password"
        />

        {error ? <p className="text-red-600 text-sm mb-3">{error}</p> : null}

        <div className="flex gap-3 justify-end">
          <button type="button" onClick={handleClose} className="px-4 py-2 rounded-full border border-gray-200">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={submitting}
            className="px-4 py-2.5 rounded-full bg-[#A00000] text-white font-semibold disabled:opacity-50"
          >
            {submitting ? "Saving…" : "Set password"}
          </button>
        </div>
      </div>
    </div>
  );
};
