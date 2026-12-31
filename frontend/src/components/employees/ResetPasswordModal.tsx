import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import {
  Check,
  Eye,
  EyeClosed,
  KeyRound,
  Lock,
  MonitorSmartphone,
  X,
} from "lucide-react";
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
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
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
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setLogoutOtherDevices(true);
    setError("");
    onClose();
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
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
    <div
      className="fixed inset-0 bg-black/45 backdrop-blur-[3px] flex items-center justify-center z-50 p-4 font-['Inter',sans-serif]"
      onClick={() => !submitting && handleClose()}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-[20px] border border-[#E2E8F0] shadow-[0_24px_64px_rgba(15,23,42,0.18)] w-full max-w-[520px] max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-[#E2E8F0] bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-[#FDF2F2] text-[#990F0F] border border-[#F8DFDF]">
              <KeyRound className="w-5 h-5" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <h3 className="text-[17px] font-bold text-[#0F172A] tracking-[-0.01em] leading-tight truncate">
                Change password for {employeeName}
              </h3>
              <p className="text-[12px] text-[#64748B] mt-0.5 leading-snug">
                {employeeName} will be notified that their password was changed by you.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={handleClose}
            aria-label="Close modal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Devices / login sessions card */}
          <div className="rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <MonitorSmartphone className="w-4 h-4 text-[#990F0F]" strokeWidth={2} />
                <h4 className="text-[13px] font-bold text-[#0F172A]">Devices / login sessions</h4>
              </div>
              {activeSessions.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
                  {activeSessions.length} active
                </span>
              )}
            </div>

            {sessionsLoading ? (
              <p className="text-[12px] text-[#64748B]">Loading sessions…</p>
            ) : recentSessions.length === 0 ? (
              <p className="text-[12px] text-[#94A3B8]">No recorded login sessions.</p>
            ) : (
              <ul className="space-y-2 max-h-36 overflow-y-auto pr-1">
                {recentSessions.map((s) => (
                  <li
                    key={s.id}
                    className="rounded-[10px] border border-[#E2E8F0] bg-white px-3 py-2 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold text-[#0F172A] flex items-center gap-1.5 truncate">
                        <span>{s.deviceLabel}</span>
                        {s.active && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D]">
                            · Active
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-0.5 truncate">
                        {s.locationLabel || "Location unknown"} · {s.ipAddress || "—"} ·{" "}
                        {formatWhen(s.loginAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {sessionsNote && (
              <p className="text-[11px] text-[#94A3B8] mt-2.5 leading-snug">{sessionsNote}</p>
            )}
          </div>

          {/* Logout all other devices checkbox */}
          <label className="flex items-start gap-3 rounded-[12px] border border-[#E2E8F0] bg-white px-4 py-3 cursor-pointer hover:border-[#CBD5E1] transition-colors select-none">
            <span className="relative mt-0.5 flex h-[17px] w-[17px] shrink-0 items-center justify-center">
              <input
                type="checkbox"
                className="peer sr-only"
                checked={logoutOtherDevices}
                onChange={(e) => setLogoutOtherDevices(e.target.checked)}
              />
              <span
                className={`h-[17px] w-[17px] rounded-[4px] border transition-colors flex items-center justify-center ${
                  logoutOtherDevices
                    ? "bg-[#990F0F] border-[#990F0F] text-white"
                    : "bg-white border-[#CBD5E1]"
                }`}
              >
                {logoutOtherDevices && <Check className="w-3 h-3" strokeWidth={3} />}
              </span>
            </span>
            <span>
              <span className="block text-[13px] font-semibold text-[#0F172A]">
                Log out all other devices?
              </span>
              <span className="block text-[11.5px] text-[#64748B] mt-0.5 leading-snug">
                Recommended if the account may have been compromised. Forces them to sign in again
                everywhere with the new password.
              </span>
            </span>
          </label>

          {/* New Password fields */}
          <div className="space-y-3">
            <div>
              <label className="block text-[12px] font-semibold text-[#1E293B] mb-1">
                New Password
              </label>
              <div className="flex items-center gap-2 border border-[#E2E8F0] rounded-[10px] px-3 h-[40px] bg-white overflow-hidden transition-all focus-within:border-[#990F0F] focus-within:ring-2 focus-within:ring-[#990F0F]/10">
                <Lock className="w-4 h-4 text-[#64748B] shrink-0" strokeWidth={1.75} />
                <input
                  type={showNewPassword ? "text" : "password"}
                  placeholder="Minimum 8 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="auth-input-field flex-1 min-w-0 outline-none text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] bg-transparent h-full"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  className="text-[#64748B] hover:text-[#0F172A] p-0.5 cursor-pointer"
                  aria-label={showNewPassword ? "Hide password" : "Show password"}
                >
                  {showNewPassword ? (
                    <Eye className="w-4 h-4" strokeWidth={1.75} />
                  ) : (
                    <EyeClosed className="w-4 h-4" strokeWidth={1.75} />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[#1E293B] mb-1">
                Confirm New Password
              </label>
              <div className="flex items-center gap-2 border border-[#E2E8F0] rounded-[10px] px-3 h-[40px] bg-white overflow-hidden transition-all focus-within:border-[#990F0F] focus-within:ring-2 focus-within:ring-[#990F0F]/10">
                <Lock className="w-4 h-4 text-[#64748B] shrink-0" strokeWidth={1.75} />
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="auth-input-field flex-1 min-w-0 outline-none text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] bg-transparent h-full"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  className="text-[#64748B] hover:text-[#0F172A] p-0.5 cursor-pointer"
                  aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                >
                  {showConfirmPassword ? (
                    <Eye className="w-4 h-4" strokeWidth={1.75} />
                  ) : (
                    <EyeClosed className="w-4 h-4" strokeWidth={1.75} />
                  )}
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-[10px] bg-red-50 border border-red-200 text-red-700 text-[12.5px] font-medium">
              {error}
            </div>
          )}
        </form>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-[#E2E8F0] bg-[#F8FAFC]">
          <button
            type="button"
            disabled={submitting}
            onClick={handleClose}
            className="h-[38px] px-4 rounded-full border border-[#E2E8F0] text-[#334155] text-[13px] font-semibold bg-white hover:bg-[#F1F5F9] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={submitting}
            className="h-[38px] px-5 rounded-full bg-[#990F0F] text-white text-[13px] font-semibold hover:bg-[#7D0C0C] active:scale-[0.98] transition-all shadow-[0_2px_8px_rgba(153,15,15,0.2)] disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "Saving…" : "Set password"}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
