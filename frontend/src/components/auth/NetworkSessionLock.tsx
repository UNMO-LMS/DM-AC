import { clearCalendarCache } from "../../lib/calendarCache";
import React, { useEffect, useState } from "react";
import { Lock, Mail, WifiOff } from "lucide-react";
import { AuthInput } from "./AuthInput";
import { AuthPrimaryButton } from "./AuthPrimaryButton";
import { AuthMessage } from "./AuthMessage";
import { useNetworkSessionLock } from "../../hooks/useNetworkSessionLock";
import { getNetworkLockEmail } from "../../lib/networkSessionLock";

/**
 * Full-screen gate: after WiFi/network disconnect, password is required before
 * the rest of the app is usable again.
 */
export const NetworkSessionLock: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { locked, unlock } = useNetworkSessionLock();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [online, setOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  useEffect(() => {
    if (locked) {
      setEmail(getNetworkLockEmail());
      setPassword("");
      setError(null);
    }
  }, [locked]);

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!navigator.onLine) {
      setError("Still offline. Reconnect to WiFi, then enter your password.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const loginResponse = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim(), password }),
      });

      let data = await loginResponse.json().catch(() => ({}));

      if ((!loginResponse.ok || !data.ok) && /^\d{4}$/.test(password)) {
        const machinistResponse = await fetch("/api/auth/login-machinist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ email: email.trim(), pin: password }),
        });
        data = await machinistResponse.json().catch(() => ({}));
        if (!machinistResponse.ok || !data.ok) {
          throw new Error(data.message || "Invalid credentials");
        }
      } else if (!loginResponse.ok || !data.ok) {
        throw new Error(data.message || "Invalid credentials");
      }
      clearCalendarCache();
      unlock();
      setPassword("");
    } catch (err: any) {
      setError(err?.message || "Could not verify password. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {children}
      {locked ? (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-gray-950/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-gray-200 overflow-hidden">
            <div className="px-6 pt-6 pb-2 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#FDF4F6]">
                <WifiOff className="h-7 w-7 text-[#A00000]" />
              </div>
              <h2 className="text-xl font-bold text-gray-900">Connection lost</h2>
              <p className="mt-2 text-sm text-gray-600">
                WiFi or network disconnected. Enter your password to unlock the system.
              </p>
            </div>
            <form onSubmit={handleSubmit} className="px-6 pb-6 pt-2">
              {error ? <AuthMessage type="error">{error}</AuthMessage> : null}
              <AuthInput
                icon={Mail}
                label="Email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="username"
              />
              <AuthInput
                icon={Lock}
                label="Password or machinist PIN"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
              <AuthPrimaryButton
                type="submit"
                loading={loading}
                loadingText="Unlocking…"
                disabled={!email.trim() || !password}
              >
                Unlock with password
              </AuthPrimaryButton>
              {!online ? (
                <p className="mt-3 text-center text-xs text-amber-700">
                  Waiting for network… reconnect WiFi to continue.
                </p>
              ) : null}
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
};
