import { clearCalendarCache } from "../../lib/calendarCache";
import React, { useState, useEffect } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff } from "lucide-react";
import { AuthLayout } from "../../components/auth/AuthLayout";
import { AuthInput } from "../../components/auth/AuthInput";
import { AuthPrimaryButton } from "../../components/auth/AuthPrimaryButton";
import { AuthGhostButton } from "../../components/auth/AuthGhostButton";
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
    <AuthLayout
      headline="Run the floor from one place"
      tagline="Jobs, quality, scheduling and inventory — one system, built for how your team actually works."
    >
      <div className="fade-in" style={{ animationDelay: "0ms" }}>
        <h2 className="text-xl font-semibold text-gray-900 mb-1">Sign in</h2>
        <p className="text-sm text-gray-500 mb-6">Enter your credentials to access your dashboard.</p>
      </div>

      {error && (
        <div className="fade-in" style={{ animationDelay: "40ms" }}>
          <AuthMessage type="error">{error}</AuthMessage>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="fade-in" style={{ animationDelay: "60ms" }}>
          <AuthInput
            icon={Mail}
            label="Email address"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </div>
        <div className="fade-in" style={{ animationDelay: "120ms" }}>
          <AuthInput
            icon={Lock}
            label="Password"
            type={showPassword ? "text" : "password"}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            containerClassName="mb-1.5"
            rightSlot={
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="text-gray-400 hover:text-gray-600 transition-colors p-1"
                title={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />
          <div className="flex justify-end mb-4">
            <Link to="/forgot-password" className="text-xs text-[#A00000] font-medium hover:underline">
              Forgot password?
            </Link>
          </div>
        </div>
        <div className="fade-in" style={{ animationDelay: "180ms" }}>
          <AuthPrimaryButton type="submit" loading={loading} loadingText="Authenticating…">
            Login
          </AuthPrimaryButton>
        </div>
      </form>

      <p className="fade-in text-center text-sm text-gray-500 my-5" style={{ animationDelay: "220ms" }}>
        Don't have an account?{" "}
        <Link to="/signup" className="text-[#A00000] font-semibold hover:underline">
          Register here
        </Link>
      </p>

      <div className="fade-in border-t border-gray-200 pt-4" style={{ animationDelay: "260ms" }}>
        <AuthGhostButton to="/machinist-portal">Login as Machinist</AuthGhostButton>
      </div>
    </AuthLayout>
  );
};
