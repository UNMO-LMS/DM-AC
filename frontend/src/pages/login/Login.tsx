import { clearCalendarCache } from "../../lib/calendarCache";
import React, { useState, useEffect } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { Mail, Lock, Eye, EyeClosed, ArrowRight } from "lucide-react";
import { AuthLayout } from "../../components/auth/AuthLayout";
import { AuthInput } from "../../components/auth/AuthInput";
import { AuthPrimaryButton } from "../../components/auth/AuthPrimaryButton";
import { AuthMessage } from "../../components/auth/AuthMessage";
import { clearNetworkLock } from "../../lib/networkSessionLock";
import { queueLoginSuccessToast } from "../../lib/appToast";

/** Paths for react-router (basename is already /app). */
function resolvePostLoginPath(redirectParam: string, role?: string): string {
  if (role === "machinist") return "/machinist-portal/dashboard";
  if (!redirectParam) return "/dashboard";
  try {
    if (redirectParam.startsWith("http")) {
      const u = new URL(redirectParam);
      const p = u.pathname;
      if (p.startsWith("/app/")) return p.slice(4);
      if (p === "/app") return "/dashboard";
      return p.startsWith("/") ? p : `/${p}`;
    }
  } catch {
    /* use string fallback below */
  }
  if (redirectParam.startsWith("/app/")) return redirectParam.slice(4);
  if (redirectParam.startsWith("/app")) return "/dashboard";
  return redirectParam.startsWith("/") ? redirectParam : `/${redirectParam}`;
}

export const Login: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get("redirect") || "";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Check if already logged in
  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.ok && data.user) {
          navigate(resolvePostLoginPath(redirectParam, data.user.role));
        }
      })
      .catch(() => {});
  }, [redirectParam, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        clearNetworkLock();
        clearCalendarCache();
        queueLoginSuccessToast(data.user?.fullName);
        navigate(resolvePostLoginPath(redirectParam, data.user?.role));
      } else {
        throw new Error(data.message || "Invalid credentials");
      }
    } catch (err: any) {
      setError(err.message || "Server not reachable.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout activeTab="signin">
      <div className="fade-in text-center" style={{ animationDelay: "0ms" }}>
        <h2 className="text-[22px] font-bold text-[#0F172A] tracking-[-0.02em] leading-[1.25] mb-1.5">
          Welcome back
        </h2>
        <p className="text-[13px] text-[#64748B] leading-[1.4]">
          Sign in with your Ampracore credentials
          <br />
          to access your shift workspace.
        </p>
      </div>

      {error && (
        <div className="fade-in" style={{ animationDelay: "40ms" }}>
          <AuthMessage type="error">{error}</AuthMessage>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        <div className="fade-in" style={{ animationDelay: "60ms" }}>
          <AuthInput
            icon={Mail}
            label="Work Email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@ampracore.com"
          />
        </div>
        <div className="fade-in" style={{ animationDelay: "120ms" }}>
          <AuthInput
            icon={Lock}
            label="Password"
            labelRight={
              <Link
                to="/forgot-password"
                className="text-[12px] text-[#990F0F] font-semibold hover:underline"
              >
                Forgot?
              </Link>
            }
            type={showPassword ? "text" : "password"}
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter Password"
            rightSlot={
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="text-[#64748B] hover:text-[#0F172A] transition-colors p-0.5"
                title={showPassword ? "Hide password" : "Show password"}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <Eye size={16} strokeWidth={1.75} /> : <EyeClosed size={16} strokeWidth={1.75} />}
              </button>
            }
          />
        </div>
        <div className="fade-in pt-1" style={{ animationDelay: "180ms" }}>
          <AuthPrimaryButton type="submit" loading={loading} loadingText="Authenticating…">
            <span>Sign In to Workspace</span>
            <ArrowRight size={16} strokeWidth={2.25} />
          </AuthPrimaryButton>
        </div>
      </form>

      <div
        className="fade-in border-t border-[#E2E8F0] pt-3.5 text-center"
        style={{ animationDelay: "220ms" }}
      >
        <p className="text-[12.5px] text-[#64748B]">
          Shop-floor operator?{" "}
          <Link to="/machinist-portal" className="text-[#0F172A] font-semibold hover:underline">
            Machinist login
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
};
