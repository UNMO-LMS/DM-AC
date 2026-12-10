import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  FileText,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Users,
  Wrench,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { api } from "../../lib/api";
import { employeeService } from "../../api/employeeService";
import type { Employee } from "../../types/employee.types";

type RecipientRole = "to" | "cc";

interface RecipientRow {
  email: string;
  enabled: boolean;
}

interface EmailTypeRow {
  key: string;
  name: string;
  description: string;
  trigger: "cron" | "event";
  triggerDetail: string;
  recipientMode: "fixed" | "fixed_with_cc" | "event_with_recipients" | "dynamic";
  supportsCc: boolean;
  uiWarning: string | null;
  enabled: boolean;
  source: "db" | "env_fallback";
  recipients: { to: RecipientRow[]; cc: RecipientRow[] };
  enabledToCount: number;
  enabledCcCount: number;
  emptyListWarning: string | null;
  lastSent: { at: string; status: string } | null;
}

interface PolicyMeta {
  emailsEnabled: boolean;
  emailsEnabledDb: boolean;
  envForcedOff: boolean;
  seeded: boolean;
  seededAt: string | null;
  roleListSnapshotNote: string;
  authUserWarning: string;
  testEmailNote: string;
}

interface ImportPreviewType {
  typeKey: string;
  name: string;
  recipientMode: string;
  enabled: boolean;
  to: RecipientRow[];
  cc: RecipientRow[];
  note: string;
}

type CategoryTab = "all" | "cron" | "sales" | "shopfloor" | "security";

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim().toLowerCase());
}

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "Never";
  try {
    return new Date(iso).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function Toggle({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 disabled:cursor-not-allowed disabled:opacity-40 ${
        checked ? "bg-[#A00000]" : "bg-gray-300"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}

function getTypeIcon(key: string) {
  switch (key) {
    case "quotation":
    case "sales_order":
    case "purchase_order":
    case "other_rfq":
      return FileText;
    case "daily_admin_brief":
    case "daily_calendar_summary":
    case "calendar_event":
      return Calendar;
    case "weekly_team_hours":
    case "weekly_overview":
      return Clock;
    case "job":
    case "free_issue_tool":
      return Wrench;
    case "auth_user":
    case "auth_approval":
    case "login_logout":
      return Shield;
    case "new_task":
    case "director_summary":
      return Bell;
    default:
      return Mail;
  }
}

export const EmailNotificationsPage: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [policy, setPolicy] = useState<PolicyMeta | null>(null);
  const [types, setTypes] = useState<EmailTypeRow[]>([]);
  const [unclassifiedCount, setUnclassifiedCount] = useState(0);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [draftEmail, setDraftEmail] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState("");
  const [category, setCategory] = useState<CategoryTab>("all");

  const [importOpen, setImportOpen] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [importSaving, setImportSaving] = useState(false);
  const [importPreview, setImportPreview] = useState<{
    emailsEnabled: boolean;
    types: ImportPreviewType[];
    warnings: string[];
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [policyRes, empList] = await Promise.all([
        api.get("/api/email-settings/policy"),
        employeeService.getAll().catch(() => [] as Employee[]),
      ]);
      setPolicy(policyRes.data?.policy || null);
      setTypes(Array.isArray(policyRes.data?.types) ? policyRes.data.types : []);
      setUnclassifiedCount(Number(policyRes.data?.unclassifiedCount) || 0);
      setEmployees(Array.isArray(empList) ? empList.filter((e) => e.email) : []);
    } catch (err: any) {
      const status = err?.response?.status;
      setPolicy(null);
      setTypes([]);
      setError(
        status === 403
          ? "You do not have access to email settings."
          : err?.response?.data?.message || "Unable to load email settings."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const matchesCategory = (t: EmailTypeRow, cat: CategoryTab) => {
    if (cat === "all") return true;
    if (cat === "cron") return t.trigger === "cron";
    if (cat === "sales") {
      return ["quotation", "sales_order", "purchase_order", "other_rfq", "other_feedback"].includes(t.key);
    }
    if (cat === "shopfloor") {
      return ["job", "new_task", "free_issue_tool", "workflow"].includes(t.key);
    }
    if (cat === "security") {
      return ["auth_user", "auth_approval", "login_logout", "director_summary", "calendar_event", "end_of_day_reminder"].includes(t.key);
    }
    return true;
  };

  const filteredTypes = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return types.filter((t) => {
      const inCat = matchesCategory(t, category);
      if (!inCat) return false;
      if (!needle) return true;
      return [t.name, t.key, t.description, t.triggerDetail].join(" ").toLowerCase().includes(needle);
    });
  }, [filter, types, category]);

  const stats = useMemo(() => {
    const total = types.length;
    const enabled = types.filter((t) => t.enabled).length;
    const crons = types.filter((t) => t.trigger === "cron").length;
    const listBacked = types.filter(
      (t) => t.recipientMode === "fixed" || t.recipientMode === "fixed_with_cc" || t.recipientMode === "event_with_recipients"
    ).length;
    return { total, enabled, crons, listBacked };
  }, [types]);

  const putPolicy = async (body: Record<string, unknown>, key: string) => {
    setSavingKey(key);
    try {
      await api.put("/api/email-settings/policy", body);
      await load();
      toast.success("Settings updated");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not save settings");
      throw err;
    } finally {
      setSavingKey(null);
    }
  };

  const toggleMaster = async () => {
    if (!policy || policy.envForcedOff) return;
    await putPolicy({ emailsEnabled: !policy.emailsEnabledDb }, "master");
  };

  const toggleType = async (row: EmailTypeRow) => {
    await putPolicy({ typeKey: row.key, enabled: !row.enabled }, `type:${row.key}`);
  };

  const saveRecipients = async (row: EmailTypeRow, to: RecipientRow[], cc: RecipientRow[]) => {
    await putPolicy(
      {
        typeKey: row.key,
        to: to.map((r) => ({ email: r.email, enabled: r.enabled })),
        cc: cc.map((r) => ({ email: r.email, enabled: r.enabled })),
      },
      `recip:${row.key}`
    );
  };

  const addRecipient = async (row: EmailTypeRow, role: RecipientRole, emailRaw: string) => {
    const email = emailRaw.trim().toLowerCase();
    if (!isValidEmail(email)) {
      toast.error("Enter a valid email address");
      return;
    }
    const to = [...(row.recipients?.to || [])];
    const cc = [...(row.recipients?.cc || [])];
    const list = role === "cc" ? cc : to;
    if (list.some((r) => r.email === email)) {
      toast.error("Address is already in this list");
      return;
    }
    list.push({ email, enabled: true });
    await saveRecipients(row, role === "cc" ? to : list, role === "cc" ? list : cc);
    setDraftEmail((c) => ({ ...c, [`${row.key}:${role}`]: "" }));
  };

  const removeRecipient = async (row: EmailTypeRow, role: RecipientRole, email: string) => {
    const to = (row.recipients?.to || []).filter((r) => !(role === "to" && r.email === email));
    const cc = (row.recipients?.cc || []).filter((r) => !(role === "cc" && r.email === email));
    await saveRecipients(row, to, cc);
  };

  const toggleRecipientEnabled = async (row: EmailTypeRow, role: RecipientRole, email: string) => {
    const mapList = (list: RecipientRow[]) =>
      list.map((r) => (r.email === email ? { ...r, enabled: !r.enabled } : r));
    const to = role === "to" ? mapList(row.recipients?.to || []) : [...(row.recipients?.to || [])];
    const cc = role === "cc" ? mapList(row.recipients?.cc || []) : [...(row.recipients?.cc || [])];
    await saveRecipients(row, to, cc);
  };

  const openImportPreview = async () => {
    setImportOpen(true);
    setImportLoading(true);
    setImportPreview(null);
    try {
      const res = await api.get("/api/email-settings/policy/import-preview");
      setImportPreview(res.data?.preview || null);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not load import preview");
      setImportOpen(false);
    } finally {
      setImportLoading(false);
    }
  };

  const confirmImport = async () => {
    setImportSaving(true);
    try {
      await api.post("/api/email-settings/policy/import-confirm", { confirm: true });
      toast.success("Settings successfully imported into database");
      setImportOpen(false);
      setImportPreview(null);
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Import failed");
    } finally {
      setImportSaving(false);
    }
  };

  const renderRecipientEditor = (row: EmailTypeRow, role: RecipientRole) => {
    const list = role === "cc" ? row.recipients?.cc || [] : row.recipients?.to || [];
    const draftKey = `${row.key}:${role}`;
    const draft = draftEmail[draftKey] || "";
    const busy = savingKey === `recip:${row.key}`;
    const availableEmployees = employees.filter(
      (e) => e.email && !list.some((r) => r.email === e.email.trim().toLowerCase())
    );

    return (
      <div className="mt-4 rounded-xl border border-gray-100 bg-white p-4 shadow-2xs">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-600 flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#A00000]" />
            {role === "cc" ? "CC Copies" : "To (Recipients)"}
            <span className="ml-1 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-700">
              {list.filter((r) => r.enabled).length} active / {list.length} total
            </span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {list.length === 0 && (
            <p className="text-xs text-gray-400 italic py-1">No addresses configured yet.</p>
          )}
          {list.map((r) => (
            <span
              key={`${role}-${r.email}`}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition-all ${
                r.enabled
                  ? "border-gray-200 bg-white text-gray-800 shadow-2xs hover:border-gray-300"
                  : "border-dashed border-gray-300 bg-gray-50 text-gray-400 line-through opacity-70"
              }`}
            >
              <button
                type="button"
                disabled={busy}
                onClick={() => void toggleRecipientEnabled(row, role, r.email)}
                className="font-medium hover:text-[#A00000] transition-colors"
                title={r.enabled ? "Click to disable (strike-through)" : "Click to re-enable"}
              >
                {r.email}
              </button>
              {!r.enabled && (
                <span className="no-underline text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-gray-200 text-gray-600">
                  Off
                </span>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void removeRecipient(row, role, r.email)}
                className="rounded p-0.5 text-gray-400 hover:bg-red-50 hover:text-[#A00000] transition-colors"
                aria-label={`Remove ${r.email}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
        </div>

        <div className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <input
            type="email"
            value={draft}
            disabled={busy}
            onChange={(e) => setDraftEmail((c) => ({ ...c, [draftKey]: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void addRecipient(row, role, draft);
              }
            }}
            placeholder="Type email address (e.g. name@company.com)"
            className="w-full max-w-sm h-9 px-3 rounded-lg border border-gray-200 text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000] transition-colors"
          />
          <button
            type="button"
            disabled={busy || !draft.trim()}
            onClick={() => void addRecipient(row, role, draft)}
            className="h-9 px-3.5 rounded-lg bg-[#A00000] hover:bg-[#800000] text-white text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
          {availableEmployees.length > 0 && (
            <div className="w-full max-w-sm">
              <select
                disabled={busy}
                defaultValue=""
                onChange={(e) => {
                  const email = e.target.value;
                  e.target.value = "";
                  if (email) void addRecipient(row, role, email);
                }}
                className="w-full h-9 px-3 rounded-lg border border-gray-200 bg-white text-xs text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000] transition-colors"
              >
                <option value="">Or select registered employee…</option>
                {availableEmployees.map((emp) => (
                  <option key={emp.id} value={emp.email}>
                    {emp.fullName} ({emp.email})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <DashboardLayout>
      <div className="p-6 max-w-[1700px] mx-auto min-h-screen flex flex-col gap-6">
        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-gray-500">
              Configure outbound dispatch rules, fixed & copy recipients, and scheduled background reports
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void load()}
              className="rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 shadow-2xs transition-colors flex items-center gap-2"
            >
              <RefreshCw className="h-4 w-4 text-gray-500" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => void openImportPreview()}
              className="rounded-lg bg-gradient-to-r from-[#BF0B1B] to-[#A00000] hover:from-[#A00000] hover:to-[#800000] px-4 py-2 text-sm font-semibold text-white shadow-xs flex items-center gap-2 transition-all"
            >
              <Download className="h-4 w-4" />
              Import Settings
            </button>
          </div>
        </div>

        {/* Loading state */}
        {loading && (
          <div className="flex items-center justify-center gap-3 rounded-2xl border border-gray-200/80 bg-white py-16 text-sm font-medium text-gray-500 shadow-2xs">
            <Loader2 className="h-5 w-5 animate-spin text-[#A00000]" />
            Loading email policies & recipient configurations…
          </div>
        )}

        {/* Error state */}
        {!loading && error && (
          <div className="rounded-2xl border border-red-200 bg-red-50/60 p-5 shadow-2xs">
            <div className="flex items-start gap-3 text-red-800">
              <AlertTriangle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
              <div>
                <p className="text-sm font-bold">{error}</p>
                <p className="mt-1 text-xs text-red-700">
                  Verify that your account has email admin privileges in <code>EMAIL_SETTINGS_ADMIN_EMAIL</code>.
                </p>
                <button
                  type="button"
                  onClick={() => void load()}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#A00000] px-3 py-1.5 text-xs font-semibold text-white shadow-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Try again
                </button>
              </div>
            </div>
          </div>
        )}

        {!loading && !error && policy && (
          <>
            {/* System Alert Banners */}
            {policy.envForcedOff && (
              <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50/70 p-4 shadow-2xs text-red-800">
                <AlertTriangle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
                <div>
                  <p className="text-sm font-bold">Emergency Kill Switch Active (EMAILS_ENABLED=false)</p>
                  <p className="mt-0.5 text-xs text-red-700">
                    All outbound email is currently disabled via the environment variable. Set <code>EMAILS_ENABLED=true</code> in <code>.env</code> and restart to enable sending.
                  </p>
                </div>
              </div>
            )}

            {!policy.seeded && (
              <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-2xs text-amber-900">
                <Sparkles className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
                <div>
                  <p className="text-sm font-bold">Using Environment & Role Fallbacks (Not Seeded)</p>
                  <p className="mt-0.5 text-xs text-amber-800">
                    Recipients and toggles currently mirror <code>.env</code> settings and live Admin/Director accounts. Click <strong>Import Settings</strong> to snapshot them into the database for full custom control.
                  </p>
                </div>
              </div>
            )}

            {unclassifiedCount > 0 && (
              <div className="flex items-start gap-3 rounded-2xl border border-orange-200 bg-orange-50/70 p-4 shadow-2xs text-orange-900">
                <AlertTriangle className="h-5 w-5 shrink-0 text-orange-600 mt-0.5" />
                <div>
                  <p className="text-sm font-bold">{unclassifiedCount} Unclassified Email Send(s) Detected</p>
                  <p className="mt-0.5 text-xs text-orange-800">
                    One or more outbound emails were triggered without an official <code>typeKey</code>. Check your recent email logs.
                  </p>
                </div>
              </div>
            )}

            {/* Metric & Executive Status Overview Bar */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {/* Master Switch Card */}
              <div className="rounded-2xl border border-gray-200/90 bg-white p-5 shadow-2xs flex flex-col justify-between">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500">Master Kill Switch</span>
                    <h3 className="mt-1 text-lg font-bold text-gray-900">
                      {policy.emailsEnabled ? "Outbound Enabled" : "Outbound Disabled"}
                    </h3>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${
                      policy.emailsEnabled
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-red-50 text-red-700 border border-red-200"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        policy.emailsEnabled ? "bg-emerald-500 animate-pulse" : "bg-red-500"
                      }`}
                    />
                    {policy.emailsEnabled ? "Active" : "Disabled"}
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3">
                  <span className="text-xs text-gray-500">Master email control</span>
                  <div className="flex items-center gap-2">
                    {savingKey === "master" && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#A00000]" />}
                    <Toggle
                      checked={policy.emailsEnabled}
                      disabled={policy.envForcedOff || savingKey === "master"}
                      onChange={() => void toggleMaster()}
                      label="Master emails enabled"
                    />
                  </div>
                </div>
              </div>

              {/* Active Email Types */}
              <div className="rounded-2xl border border-gray-200/90 bg-white p-5 shadow-2xs">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-500">Active Email Types</span>
                <h3 className="mt-1 text-2xl font-black text-gray-900">
                  {stats.enabled} <span className="text-sm font-semibold text-gray-400">/ {stats.total}</span>
                </h3>
                <p className="mt-2 text-xs text-gray-500 flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  {stats.enabled === stats.total ? "All notification types enabled" : `${stats.total - stats.enabled} types disabled`}
                </p>
              </div>

              {/* Scheduled Cron Jobs */}
              <div className="rounded-2xl border border-gray-200/90 bg-white p-5 shadow-2xs">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-500">Scheduled Reports</span>
                <h3 className="mt-1 text-2xl font-black text-gray-900">{stats.crons} Crons</h3>
                <p className="mt-2 text-xs text-gray-500 flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-purple-600" />
                  Daily admin, team hours, weekly overview
                </p>
              </div>

              {/* Storage Mode */}
              <div className="rounded-2xl border border-gray-200/90 bg-white p-5 shadow-2xs">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-500">Configuration Source</span>
                <h3 className="mt-1 text-lg font-bold text-gray-900">
                  {policy.seeded ? "Database Policy" : "Environment Defaults"}
                </h3>
                <p className="mt-2 text-xs text-gray-500">
                  {policy.seeded && policy.seededAt
                    ? `Seeded on ${formatWhen(policy.seededAt)}`
                    : "Running on environment variables"}
                </p>
              </div>
            </div>

            {/* Category Navigation & Search Bar */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-gray-200 pb-3">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { key: "all", label: "All Types", count: types.length },
                  { key: "cron", label: "Cron Reports", count: types.filter((t) => t.trigger === "cron").length },
                  {
                    key: "sales",
                    label: "Sales & Quotes",
                    count: types.filter((t) =>
                      ["quotation", "sales_order", "purchase_order", "other_rfq", "other_feedback"].includes(t.key)
                    ).length,
                  },
                  {
                    key: "shopfloor",
                    label: "Shop Floor & Tasks",
                    count: types.filter((t) =>
                      ["job", "new_task", "free_issue_tool", "workflow"].includes(t.key)
                    ).length,
                  },
                  {
                    key: "security",
                    label: "Security & Admin",
                    count: types.filter((t) =>
                      ["auth_user", "auth_approval", "login_logout", "director_summary", "calendar_event", "end_of_day_reminder"].includes(t.key)
                    ).length,
                  },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setCategory(tab.key as CategoryTab)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                      category === tab.key
                        ? "bg-[#A00000] text-white shadow-2xs"
                        : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                    }`}
                  >
                    {tab.label}
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${
                        category === tab.key ? "bg-white/20 text-white" : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                ))}
              </div>

              {/* Search Bar */}
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="search"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Search notification types…"
                  className="w-full h-9 pl-9 pr-8 rounded-lg border border-gray-200 bg-white text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000] transition-colors"
                />
                {filter && (
                  <button
                    type="button"
                    onClick={() => setFilter("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Email Type Cards List */}
            <div className="space-y-3">
              {filteredTypes.length === 0 && (
                <div className="rounded-2xl border border-gray-200/80 bg-white px-6 py-12 text-center shadow-2xs">
                  <Mail className="mx-auto h-8 w-8 text-gray-300" />
                  <p className="mt-2 text-sm font-semibold text-gray-700">No email notification types match</p>
                  <p className="mt-1 text-xs text-gray-400">Try clearing your search query or switching categories</p>
                </div>
              )}

              {filteredTypes.map((row) => {
                const open = !!expanded[row.key];
                const listBacked =
                  row.recipientMode === "fixed" ||
                  row.recipientMode === "fixed_with_cc" ||
                  row.recipientMode === "event_with_recipients";
                const busy = savingKey === `type:${row.key}` || savingKey === `recip:${row.key}`;
                const IconComponent = getTypeIcon(row.key);

                return (
                  <div
                    key={row.key}
                    className={`rounded-2xl border transition-all duration-200 bg-white ${
                      open
                        ? "border-[#A00000]/30 shadow-md ring-1 ring-[#A00000]/10"
                        : "border-gray-200/80 shadow-2xs hover:border-gray-300"
                    }`}
                  >
                    <div className="flex flex-col gap-3 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-start gap-3.5 text-left"
                        onClick={() => setExpanded((c) => ({ ...c, [row.key]: !open }))}
                      >
                        <div
                          className={`p-2.5 rounded-xl shrink-0 mt-0.5 flex items-center justify-center transition-colors ${
                            row.enabled
                              ? "bg-red-50 text-[#A00000]"
                              : "bg-gray-100 text-gray-400"
                          }`}
                        >
                          <IconComponent className="w-5 h-5" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-base font-bold text-gray-900">{row.name}</h2>
                            <span
                              className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                row.trigger === "cron"
                                  ? "bg-purple-50 text-purple-700 border border-purple-200/80"
                                  : "bg-blue-50 text-blue-700 border border-blue-200/80"
                              }`}
                            >
                              {row.trigger === "cron" ? "Cron Job" : "Event Trigger"}
                            </span>
                            <span
                              className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                row.source === "db"
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200/80"
                                  : "bg-amber-50 text-amber-700 border border-amber-200/80"
                              }`}
                            >
                              {row.source === "db" ? "DB Policy" : "Env Fallback"}
                            </span>
                          </div>

                          <p className="mt-1 text-xs text-gray-600 line-clamp-2">{row.description}</p>

                          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                            <span className="flex items-center gap-1.5 font-medium">
                              <Users className="h-3.5 w-3.5 text-gray-400" />
                              {listBacked
                                ? row.recipientMode === "event_with_recipients" &&
                                  row.enabledToCount === 0 &&
                                  row.enabledCcCount === 0
                                  ? "Event recipient (no extra copies)"
                                  : `${row.enabledToCount} to` + (row.supportsCc ? `, ${row.enabledCcCount} cc` : "")
                                : "Determined by event"}
                            </span>
                            <span className="text-gray-300">•</span>
                            <span className="flex items-center gap-1.5">
                              <Clock className="h-3.5 w-3.5 text-gray-400" />
                              Last sent: <strong className="text-gray-700">{formatWhen(row.lastSent?.at)}</strong>
                            </span>
                            <span className="text-gray-300">•</span>
                            <span className="text-gray-400 text-[11px]">{row.triggerDetail}</span>
                          </div>

                          {row.uiWarning && (
                            <p className="mt-2 text-xs font-semibold text-amber-700 flex items-center gap-1.5">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              {row.uiWarning}
                            </p>
                          )}
                          {row.emptyListWarning && (
                            <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-red-600">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              {row.emptyListWarning}
                            </p>
                          )}
                        </div>
                      </button>

                      {/* Right controls: Toggle & Expand indicator */}
                      <div className="flex items-center justify-between sm:justify-end gap-4 border-t border-gray-100 pt-3 sm:border-0 sm:pt-0 shrink-0">
                        <div className="flex items-center gap-2.5">
                          {busy && <Loader2 className="h-4 w-4 animate-spin text-[#A00000]" />}
                          <span className={`text-xs font-bold uppercase tracking-wider ${row.enabled ? "text-emerald-700" : "text-gray-400"}`}>
                            {row.enabled ? "Active" : "Disabled"}
                          </span>
                          <Toggle
                            checked={row.enabled}
                            disabled={busy || !policy.emailsEnabled}
                            onChange={() => void toggleType(row)}
                            label={`Enable ${row.name}`}
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => setExpanded((c) => ({ ...c, [row.key]: !open }))}
                          className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors"
                          aria-label="Expand recipient details"
                        >
                          {open ? (
                            <ChevronDown className="h-5 w-5" />
                          ) : (
                            <ChevronRight className="h-5 w-5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Expandable Recipient Configuration Area */}
                    {open && (
                      <div className="border-t border-gray-100 bg-slate-50/60 p-5 rounded-b-2xl">
                        {listBacked ? (
                          <>
                            <div className="mb-2 flex items-start gap-2 text-xs text-gray-600">
                              <Sparkles className="h-4 w-4 text-[#A00000] shrink-0 mt-0.5" />
                              <p>
                                {row.recipientMode === "event_with_recipients"
                                  ? "Primary recipient is decided by the event (customer / vendor / assignee). Any addresses added below will be automatically included as additional recipients or CC copies on every send."
                                  : "Configured recipient list is the source of truth for this notification. Disabled addresses remain saved so you can re-enable them at any time."}
                              </p>
                            </div>
                            {renderRecipientEditor(row, "to")}
                            {row.supportsCc && renderRecipientEditor(row, "cc")}
                          </>
                        ) : (
                          <div className="rounded-xl border border-gray-200/80 bg-white p-4 text-xs text-gray-600">
                            Recipient decided strictly dynamically by the system event (e.g. user requesting a password reset). Only master On/Off toggle applies.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Import Preview Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl border border-gray-100 flex flex-col">
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-red-50 text-[#A00000]">
                  <Download className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-gray-900">Import Current Settings</h2>
                  <p className="text-xs text-gray-500">Preview snapshot from environment & user roles before writing</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !importSaving && setImportOpen(false)}
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {importLoading && (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-gray-500">
                  <Loader2 className="h-5 w-5 animate-spin text-[#A00000]" />
                  Building configuration preview…
                </div>
              )}

              {!importLoading && importPreview && (
                <>
                  <div className="mb-4 space-y-2">
                    {(importPreview.warnings || []).map((w) => (
                      <p key={w} className="rounded-xl bg-amber-50/80 border border-amber-200/70 px-3 py-2 text-xs font-medium text-amber-900">
                        {w}
                      </p>
                    ))}
                    <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs text-gray-700">
                      Master outbound status will be set to: <strong>{importPreview.emailsEnabled ? "Active" : "Disabled"}</strong>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {importPreview.types.map((t) => (
                      <div key={t.typeKey} className="rounded-xl border border-gray-200/80 p-3.5 bg-white">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-bold text-gray-900">{t.name}</p>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                              t.enabled ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-gray-100 text-gray-600"
                            }`}
                          >
                            {t.enabled ? "Enabled" : "Disabled"}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-gray-500">{t.note}</p>
                        {t.recipientMode !== "dynamic" && (
                          <div className="mt-2 text-xs text-gray-700 bg-gray-50/80 rounded-lg p-2 font-mono text-[11px]">
                            <p>
                              <strong>To:</strong>{" "}
                              {t.to.length
                                ? t.to.map((r) => `${r.email}${r.enabled ? "" : " (off)"}`).join(", ")
                                : "(none)"}
                            </p>
                            {t.cc.length > 0 && (
                              <p className="mt-1">
                                <strong>CC:</strong> {t.cc.map((r) => `${r.email}${r.enabled ? "" : " (off)"}`).join(", ")}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="flex justify-end gap-2.5 border-t border-gray-100 px-6 py-4 bg-gray-50">
              <button
                type="button"
                disabled={importSaving}
                onClick={() => setImportOpen(false)}
                className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importSaving || importLoading || !importPreview}
                onClick={() => void confirmImport()}
                className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#BF0B1B] to-[#A00000] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:from-[#A00000] hover:to-[#800000] disabled:opacity-40"
              >
                {importSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Confirm & Snapshot to DB
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};
