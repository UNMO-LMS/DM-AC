import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Mail } from "lucide-react";
import { AuthLayout } from "../../components/auth/AuthLayout";
import { AuthInput } from "../../components/auth/AuthInput";
import { AuthPrimaryButton } from "../../components/auth/AuthPrimaryButton";
import { AuthMessage } from "../../components/auth/AuthMessage";

export const ForgotPassword: React.FC = () => {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      setMessage({
        type: data.ok ? "success" : "error",
        text: data.message || (data.ok ? "Reset link sent." : "Something went wrong."),
      });
    } catch {
      setMessage({ type: "error", text: "Server not reachable." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      headline="Reset your access"
      tagline="Enter the email linked to your account and we'll send you a secure reset link."
    >
      <div className="fade-in" style={{ animationDelay: "0ms" }}>
        <h2 className="text-xl font-semibold text-gray-900 mb-1">Forgot password</h2>
        <p className="text-sm text-gray-500 mb-6">Enter your email and we'll send you a reset link.</p>
      </div>

      {message && (
        <div className="fade-in" style={{ animationDelay: "40ms" }}>
          <AuthMessage type={message.type}>{message.text}</AuthMessage>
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
          <AuthPrimaryButton type="submit" loading={loading} loadingText="Sending…">
            Send Reset Link
          </AuthPrimaryButton>
        </div>
      </form>

      <p className="fade-in text-center text-sm text-gray-500 mt-5" style={{ animationDelay: "160ms" }}>
        Remember your password?{" "}
        <Link to="/login" className="text-[#A00000] font-semibold hover:underline">
          Log in
        </Link>
      </p>
    </AuthLayout>
  );
};
