import React, { useState, useEffect } from "react";
import { useSearchParams, Link, useNavigate } from "react-router-dom";
import { Lock } from "lucide-react";
import { AuthLayout } from "../../components/auth/AuthLayout";
import { AuthInput } from "../../components/auth/AuthInput";
import { AuthPrimaryButton } from "../../components/auth/AuthPrimaryButton";
import { AuthMessage } from "../../components/auth/AuthMessage";

export const ResetPassword: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get("token") || "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [logoutOtherDevices, setLogoutOtherDevices] = useState(true);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!token) {
      setMessage({ type: "error", text: "Invalid or missing reset token. Please request a new password reset." });
    }
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setMessage({ type: "error", text: "Passwords do not match." });
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword, confirmPassword, logoutOtherDevices }),
      });
      const data = await res.json();
      if (data.ok) {
        setMessage({
          type: "success",
          text: data.message || "Password reset successfully! Redirecting to login...",
        });
        setTimeout(() => navigate("/login"), 2000);
      } else {
        setMessage({ type: "error", text: data.message || "Reset failed." });
      }
    } catch {
      setMessage({ type: "error", text: "Server not reachable." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      headline="Choose a new password"
      tagline="Pick a strong, secure password to keep your account and your shop floor protected."
    >
      <div className="fade-in" style={{ animationDelay: "0ms" }}>
        <h2 className="text-xl font-semibold text-gray-900 mb-1">Reset password</h2>
        <p className="text-sm text-gray-500 mb-6">Choose a new secure password for your account.</p>
      </div>

      {message && (
        <div className="fade-in" style={{ animationDelay: "40ms" }}>
          <AuthMessage type={message.type}>{message.text}</AuthMessage>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="fade-in" style={{ animationDelay: "60ms" }}>
          <AuthInput
            icon={Lock}
            label="New password"
            type="password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>
        <div className="fade-in" style={{ animationDelay: "120ms" }}>
          <AuthInput
            icon={Lock}
            label="Confirm new password"
            type="password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>
        <label
          className="fade-in flex items-start gap-3 mb-5 cursor-pointer"
          style={{ animationDelay: "150ms" }}
        >
          <input
            type="checkbox"
            className="mt-1 rounded border-gray-300 text-[#A00000] focus:ring-[#A00000]"
            checked={logoutOtherDevices}
            onChange={(e) => setLogoutOtherDevices(e.target.checked)}
          />
          <span>
            <span className="block text-sm font-medium text-gray-800">
              Log out all other devices?
            </span>
            <span className="block text-xs text-gray-500 mt-0.5">
              Recommended. Ends any open sessions on phones, tablets, or other browsers.
            </span>
          </span>
        </label>
        <div className="fade-in" style={{ animationDelay: "180ms" }}>
          <AuthPrimaryButton type="submit" loading={loading} disabled={!token} loadingText="Resetting…">
            Reset Password
          </AuthPrimaryButton>
        </div>
      </form>

      <p className="fade-in text-center text-sm text-gray-500 mt-5" style={{ animationDelay: "220ms" }}>
        Back to{" "}
        <Link to="/login" className="text-[#A00000] font-semibold hover:underline">
          Login
        </Link>
      </p>
    </AuthLayout>
  );
};
