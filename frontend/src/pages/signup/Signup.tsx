import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { User, Mail, Lock, KeyRound } from "lucide-react";
import { AuthLayout } from "../../components/auth/AuthLayout";
import { AuthInput } from "../../components/auth/AuthInput";
import { AuthPrimaryButton } from "../../components/auth/AuthPrimaryButton";
import { AuthMessage } from "../../components/auth/AuthMessage";
import { jobTitlesGrouped, systemRoleForJobTitle } from "../../lib/orgHierarchy";

const JOB_TITLE_GROUPS = jobTitlesGrouped();

export const Signup: React.FC = () => {
  const navigate = useNavigate();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [jobTitle, setJobTitle] = useState("General Manager");
  const role = systemRoleForJobTitle(jobTitle) || "admin";
  const [pin, setPin] = useState("");
  const [selectedMachines, setSelectedMachines] = useState<number[]>([]);
  const [machines, setMachines] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Fetch machine list for signup
  useEffect(() => {
    fetch("/api/machines/list-for-signup")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.ok) {
          setMachines(data.machines || []);
        }
      })
      .catch(() => {});
  }, []);

  const handleMachineToggle = (id: number) => {
    setSelectedMachines((prev) =>
      prev.includes(id) ? prev.filter((mId) => mId !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);

    const isMachinist = role === "machinist";
    if (!isMachinist) {
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        setLoading(false);
        return;
      }
    }

    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          password: isMachinist ? undefined : password,
          confirmPassword: isMachinist ? undefined : confirmPassword,
          role,
          designation: jobTitle,
          pin: role === "machinist" || role === "admin" ? pin : undefined,
          machineIds: role === "machinist" ? selectedMachines : [],
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setSuccess("Registration successful! Redirecting to login...");
        setTimeout(() => navigate("/login"), 2000);
      } else {
        throw new Error(data.message || "Registration failed.");
      }
    } catch (err: any) {
      setError(err.message || "Server not reachable.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      headline="Join the team"
      tagline="Create your account to manage jobs, quality, scheduling and inventory — all in one place."
    >
      <div className="fade-in" style={{ animationDelay: "0ms" }}>
        <h2 className="text-xl font-semibold text-gray-900 mb-1">Create account</h2>
        <p className="text-sm text-gray-500 mb-6">Sign up to get access to the system.</p>
      </div>

      {error && (
        <div className="fade-in" style={{ animationDelay: "40ms" }}>
          <AuthMessage type="error">{error}</AuthMessage>
        </div>
      )}
      {success && (
        <div className="fade-in" style={{ animationDelay: "40ms" }}>
          <AuthMessage type="success">{success}</AuthMessage>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="fade-in" style={{ animationDelay: "60ms" }}>
          <AuthInput
            icon={User}
            label="Full name"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="John Doe"
          />
        </div>
        <div className="fade-in" style={{ animationDelay: "100ms" }}>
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
        <div className="fade-in" style={{ animationDelay: "140ms" }}>
          {role !== "machinist" && (
            <AuthInput
              icon={Lock}
              label="Create password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          )}
        </div>
        <div className="fade-in" style={{ animationDelay: "180ms" }}>
          {role !== "machinist" && (
            <AuthInput
              icon={Lock}
              label="Confirm password"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
            />
          )}
        </div>

        <div className="fade-in mb-4" style={{ animationDelay: "220ms" }}>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">Job Title / Role</label>
          <select
            value={jobTitle}
            onChange={(e) => setJobTitle(e.target.value)}
            className="block w-full rounded-full border border-gray-300 px-4 h-11 text-sm bg-white outline-none transition-all focus:border-[#A00000] focus:ring-4 focus:ring-[#A00000]/10"
          >
            {JOB_TITLE_GROUPS.map((g) => (
              <optgroup key={g.groupLabel} label={g.groupLabel}>
                {g.options.map((o) => (
                  <option key={o.title} value={o.title}>
                    {o.title}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <p className="mt-1.5 text-[11px] text-gray-500 px-1">
            Management titles → Admin access · Machine engineers → Machinist access
          </p>
        </div>

        {(role === "machinist" || role === "admin") && (
          <div className="fade-in" style={{ animationDelay: "240ms" }}>
            <AuthInput
              icon={KeyRound}
              label="Create PIN (4 digits)"
              type="password"
              required
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="••••"
            />
          </div>
        )}

        {role === "machinist" && (
          <div className="fade-in mb-4" style={{ animationDelay: "260ms" }}>
            <label className="block text-sm font-medium text-gray-700 mb-2">Select your machine(s)</label>
            <div className="max-h-32 overflow-y-auto rounded-2xl border border-gray-200 p-3 space-y-2 bg-gray-50">
              {machines.length === 0 ? (
                <p className="text-xs text-gray-400">No machinery available.</p>
              ) : (
                machines.map((machine) => (
                  <label key={machine.id} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedMachines.includes(machine.id)}
                      onChange={() => handleMachineToggle(machine.id)}
                      className="rounded border-gray-300 text-[#A00000] focus:ring-[#A00000]"
                    />
                    <span>{machine.name}</span>
                  </label>
                ))
              )}
            </div>
          </div>
        )}

        <div className="fade-in" style={{ animationDelay: "280ms" }}>
          <AuthPrimaryButton type="submit" loading={loading} loadingText="Registering…">
            Sign Up
          </AuthPrimaryButton>
        </div>
      </form>

      <p className="fade-in text-center text-sm text-gray-500 mt-5" style={{ animationDelay: "320ms" }}>
        Already have an account?{" "}
        <Link to="/login" className="text-[#A00000] font-semibold hover:underline">
          Login here
        </Link>
      </p>
    </AuthLayout>
  );
};
