import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Mail, Lock, Eye, EyeClosed, ChevronDown, UserPlus, Check } from "lucide-react";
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
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [jobTitle, setJobTitle] = useState("Accounts and Admin");
  const role = systemRoleForJobTitle(jobTitle) || "admin";
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [agreedToPolicy, setAgreedToPolicy] = useState(false);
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

    if (!agreedToPolicy) {
      setError("Please agree to the Ampracore Plant Security Policy and device guidelines.");
      setLoading(false);
      return;
    }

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

  const showPinField = role === "machinist" || role === "admin";

  return (
    <AuthLayout activeTab="signup">
      <div className="fade-in text-center" style={{ animationDelay: "0ms" }}>
        <h2 className="text-[22px] font-bold text-[#0F172A] tracking-[-0.02em] leading-[1.25]">
          Create your account
        </h2>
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

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <div className="fade-in" style={{ animationDelay: "60ms" }}>
          <AuthInput
            label="Full Name"
            type="text"
            required
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Enter Your Name"
          />
        </div>

        <div className="fade-in" style={{ animationDelay: "90ms" }}>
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

        <div
          className={`fade-in grid gap-3 ${showPinField ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}
          style={{ animationDelay: "120ms" }}
        >
          <div>
            <label className="block text-[12px] font-semibold text-[#1E293B] leading-4 mb-1">
              Job Title / Role
            </label>
            <div className="relative">
              <select
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                className="block w-full appearance-none rounded-[10px] border border-[#E2E8F0] pl-3 pr-7 h-[40px] text-[13px] text-[#0F172A] bg-white outline-none transition-all focus:border-[#990F0F] focus:ring-2 focus:ring-[#990F0F]/10"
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
              <ChevronDown
                size={15}
                strokeWidth={1.75}
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B]"
              />
            </div>
          </div>

          {showPinField && (
            <AuthInput
              label="Create PIN (4 digits)"
              type={showPin ? "text" : "password"}
              required
              inputMode="numeric"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="****"
              rightSlot={
                <button
                  type="button"
                  onClick={() => setShowPin(!showPin)}
                  className="text-[#64748B] hover:text-[#0F172A] transition-colors p-0.5"
                  title={showPin ? "Hide PIN" : "Show PIN"}
                  aria-label={showPin ? "Hide PIN" : "Show PIN"}
                >
                  <ChevronDown
                    size={15}
                    strokeWidth={1.75}
                    className={`transition-transform duration-150 ${showPin ? "rotate-180" : ""}`}
                  />
                </button>
              }
            />
          )}
        </div>

        {role !== "machinist" && (
          <>
            <div className="fade-in" style={{ animationDelay: "150ms" }}>
              <AuthInput
                icon={Lock}
                label="Create Password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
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

            <div className="fade-in" style={{ animationDelay: "180ms" }}>
              <AuthInput
                icon={Lock}
                label="Confirm Password"
                type={showConfirmPassword ? "text" : "password"}
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                rightSlot={
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="text-[#64748B] hover:text-[#0F172A] transition-colors p-0.5"
                    title={showConfirmPassword ? "Hide password" : "Show password"}
                    aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                  >
                    {showConfirmPassword ? (
                      <Eye size={16} strokeWidth={1.75} />
                    ) : (
                      <EyeClosed size={16} strokeWidth={1.75} />
                    )}
                  </button>
                }
              />
            </div>
          </>
        )}

        {role === "machinist" && (
          <div className="fade-in" style={{ animationDelay: "200ms" }}>
            <label className="block text-[12px] font-semibold text-[#1E293B] leading-4 mb-1">
              Select your machine(s)
            </label>
            <div className="max-h-32 overflow-y-auto rounded-[10px] border border-[#E2E8F0] p-3 space-y-2 bg-[#F8FAFC]">
              {machines.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">No machinery available.</p>
              ) : (
                machines.map((machine) => (
                  <label
                    key={machine.id}
                    className="flex items-center gap-2 text-[13px] text-[#334155] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedMachines.includes(machine.id)}
                      onChange={() => handleMachineToggle(machine.id)}
                      className="rounded border-[#CBD5E1] text-[#990F0F] focus:ring-[#990F0F]"
                    />
                    <span>{machine.name}</span>
                  </label>
                ))
              )}
            </div>
          </div>
        )}

        <label
          className="fade-in flex items-start gap-2.5 pt-0.5 cursor-pointer select-none"
          style={{ animationDelay: "210ms" }}
        >
          <span className="relative mt-0.5 flex h-[16px] w-[16px] shrink-0 items-center justify-center">
            <input
              type="checkbox"
              checked={agreedToPolicy}
              onChange={(e) => setAgreedToPolicy(e.target.checked)}
              className="peer sr-only"
            />
            <span
              className={`h-[16px] w-[16px] rounded-[4px] border transition-colors flex items-center justify-center ${
                agreedToPolicy
                  ? "bg-[#990F0F] border-[#990F0F] text-white"
                  : "bg-[#E2E8F0] border-[#E2E8F0] hover:border-[#CBD5E1]"
              }`}
            >
              {agreedToPolicy && <Check size={11} strokeWidth={3} />}
            </span>
          </span>
          <span className="text-[12px] text-[#64748B] leading-[1.4]">
            I agree to the Ampracore Plant Security Policy and device guidelines.
          </span>
        </label>

        <div className="fade-in pt-0.5" style={{ animationDelay: "240ms" }}>
          <AuthPrimaryButton type="submit" loading={loading} loadingText="Registering…">
            <span>Request Account Access</span>
            <UserPlus size={16} strokeWidth={2} />
          </AuthPrimaryButton>
        </div>
      </form>

      <div
        className="fade-in border-t border-[#E2E8F0] pt-3.5 text-center"
        style={{ animationDelay: "280ms" }}
      >
        <p className="text-[12.5px] text-[#64748B]">
          Already have an account?{" "}
          <Link to="/login" className="text-[#990F0F] font-semibold hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
};
