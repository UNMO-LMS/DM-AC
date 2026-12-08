import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { clockService } from "../../api/clockService";
import { clearNetworkLock } from "../../lib/networkSessionLock";

/**
 * Deliberate shop-floor unlock screen.
 * Sets httpOnly `kiosk_token` and clears any leftover full MRP `auth_token`.
 * Bookmark this URL on the tablet; do not use it from your admin laptop.
 */
export const KioskUnlockPage: React.FC = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existingSessionName, setExistingSessionName] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.ok && data.user?.fullName) {
          setExistingSessionName(String(data.user.fullName));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const leaveToLogin = async () => {
    try {
      await clockService.lockKioskDevice();
    } catch {
      /* ignore — may not have been unlocked */
    }
    window.location.href = "/app/login";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const data = await clockService.unlockKioskDevice(email.trim(), password);
      if (!data.ok || !data.user) throw new Error(data.message || "Unlock failed");
      clearNetworkLock();
      toast.success("Kiosk unlocked — tablet locked to Clock In");
      navigate("/clock-in", { replace: true });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err instanceof Error ? err.message : "Unlock failed");
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0000] flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-[24px] p-10 border border-gray-200 shadow-2xl">
        <div className="w-12 h-12 rounded-full bg-[#9F111E] flex items-center justify-center mx-auto mb-4">
          <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
            />
          </svg>
        </div>
        <h1 className="text-center text-2xl font-bold text-slate-800 mb-2">Unlock Kiosk Tablet</h1>
        <p className="text-center text-slate-500 text-sm mb-6 leading-relaxed">
          Use this page <strong>only on the shop-floor tablet</strong>. Enter the credentials of the
          authorized unlock account. After unlock, employees clock in with their PIN as usual. This
          places the device into Clock In–only mode.
        </p>

        {existingSessionName && (
          <div className="mb-6 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-amber-900 text-xs leading-relaxed">
            This browser is still signed into MRP as <strong>{existingSessionName}</strong>. That is
            why you may have seen the director dashboard on this tablet. Unlocking below will clear
            that session and lock the device to Clock In only.
          </div>
        )}

        {!existingSessionName && (
          <p className="text-center text-amber-800 text-xs mb-6 leading-relaxed bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
            Opened this by mistake on your laptop? Use <strong>Cancel</strong> below or the browser{" "}
            <strong>Back</strong> button after unlock — you will return to login and can open the
            dashboard again.
          </p>
        )}

        {error && (
          <div className="mb-4 rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 mb-1">
              Authorized unlock email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="username"
              className="w-full h-12 rounded-xl border border-slate-300 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#9F111E]/25 focus:border-[#9F111E]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 mb-1">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              className="w-full h-12 rounded-xl border border-slate-300 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#9F111E]/25 focus:border-[#9F111E]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full h-12 rounded-xl bg-[#9F111E] text-white font-bold text-sm hover:bg-[#800d17] disabled:opacity-50 transition-colors"
          >
            {loading ? "Unlocking…" : "Unlock this tablet"}
          </button>
          <button
            type="button"
            onClick={() => void leaveToLogin()}
            className="w-full h-12 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold text-sm hover:bg-slate-50 transition-colors"
          >
            Cancel — go to login / dashboard
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-400">
          Normal work? Use{" "}
          <Link to="/login" className="text-[#9F111E] font-semibold hover:underline">
            Login
          </Link>{" "}
          instead of this page.
        </p>
      </div>
    </div>
  );
};
