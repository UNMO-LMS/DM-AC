import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { machinistPortalService } from "../../api/machinistPortalService";
import { queueLoginSuccessToast } from "../../lib/appToast";

export const MachinistLogin: React.FC = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pinFocused, setPinFocused] = useState(false);

  // Keypad / hardware keys only feed the PIN when the PIN field is focused
  // (or nothing is focused). Never steal digits/backspace from the email field.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isTypingInField =
        tag === "input" || tag === "textarea" || target?.isContentEditable;

      // Let the email (and any other) input handle its own typing/deletion.
      if (isTypingInField && !pinFocused) return;

      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        handleKeypadPress(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleKeypadPress("delete");
      } else if (e.key === "Delete") {
        e.preventDefault();
        handleKeypadPress("clear");
      } else if (e.key === "Enter") {
        if (email && pin.length === 4) {
          e.preventDefault();
          void handleSubmit();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [email, pin, pinFocused]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const data = await machinistPortalService.login(email, pin);
      if (data.ok !== false) {
        queueLoginSuccessToast(data.user?.fullName);
        navigate("/machinist-portal/dashboard");
      } else {
        throw new Error(data.message || "Invalid credentials");
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleKeypadPress = (val: string) => {
    if (val === "clear") setPin("");
    else if (val === "delete") setPin((prev) => prev.slice(0, -1));
    else if (pin.length < 4) setPin((prev) => prev + val);
  };

  return (
    <div className="flex min-h-screen bg-[#F0D9DB] font-sans">
      <div className="hidden md:flex flex-1 bg-gradient-to-br from-[#1e293b] to-[#0f172a] text-white p-12 flex-col justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Ampracore MRP</h2>
          <p className="text-slate-400 mt-2">Workcenter Shop Floor Interface</p>
        </div>
        <div className="max-w-md bg-white/5 p-6 rounded-2xl border border-white/10">
          <h3 className="font-semibold text-lg">Shop Floor Job Tracking</h3>
          <p className="text-sm text-slate-300 mt-2">
            Log in to view assigned tasks, run setup and runtime timers, and record completions.
          </p>
        </div>
        <p className="text-sm text-slate-500">© Ampracore Systems</p>
      </div>

      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-sm space-y-6 bg-white rounded-2xl shadow-md border border-black/5 p-8">
          <div className="text-center md:text-left">
            <h1 className="text-2xl font-bold text-[#9F111E]">Machinist Login</h1>
            <p className="text-sm text-gray-500 mt-1">Enter your email and PIN code</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-4 rounded-lg bg-red-50 text-red-700 text-sm font-semibold">{error}</div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700">Email Address</label>
              <input
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onFocus={() => setPinFocused(false)}
                className="mt-1 block w-full rounded-xl border border-gray-300 px-3 py-2.5 text-sm focus:border-[#A00000] focus:outline-none"
                placeholder="you@company.com"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">PIN Code</label>
              <div className="relative mt-1">
                <input
                  type={showPin ? "text" : "password"}
                  required
                  readOnly
                  value={pin}
                  inputMode="numeric"
                  onFocus={() => setPinFocused(true)}
                  onBlur={() => setPinFocused(false)}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-center text-lg font-semibold tracking-widest focus:outline-none focus:border-[#A00000]"
                  placeholder="••••"
                  maxLength={4}
                />
                <button
                  type="button"
                  onClick={() => setShowPin((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  aria-label={showPin ? "Hide PIN" : "Show PIN"}
                >
                  {showPin ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 py-2">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => handleKeypadPress(num)}
                  className="h-12 rounded-xl bg-gray-50 border border-gray-200 font-semibold text-lg hover:bg-gray-100"
                >
                  {num}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleKeypadPress("clear")}
                className="h-12 rounded-xl bg-gray-100 text-gray-700 text-sm font-medium"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => handleKeypadPress("0")}
                className="h-12 rounded-xl bg-gray-50 border border-gray-200 font-semibold text-lg"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => handleKeypadPress("delete")}
                className="h-12 rounded-xl bg-gray-100 text-gray-700 text-sm font-medium"
              >
                Del
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-[#A00000] hover:bg-[#8A0E1A] text-white rounded-xl text-sm font-semibold disabled:opacity-50"
            >
              {loading ? "Authenticating…" : "Login to Portal"}
            </button>

            <Link
              to="/login"
              className="flex w-full items-center justify-center py-2.5 rounded-xl border border-gray-300 text-gray-700 text-sm font-semibold hover:bg-gray-50 transition-colors"
            >
              Admin / Director Login
            </Link>
          </form>
        </div>
      </div>
    </div>
  );
};
