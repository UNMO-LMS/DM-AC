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
  schedule?: {
    cronExpression: string;
    timezone: string;
    nextRunAt: string | null;
  } | null;
}

interface PolicyMeta {
  emailsEnabled: boolean;
  emailsEnabledDb: boolean;
  sandboxRedirectEnabled: boolean;
  sandboxRedirectEmail: string | null;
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

type CategoryTab = "all" | "cron" | "sales" | "shopfloor" | "security" | "activity_log" | "audit_log";

interface PolicyAuditRow {
  id: string;
  action: string;
  message: string;
  meta: Record<string, unknown> | null;
  actorUserId: number | null;
  actorName: string | null;
  actorEmail: string | null;
  createdAt: string;
}

interface EmailLogRow {
  id: string;
  typeKey: string;
  recipients: { to?: string[]; cc?: string[]; bcc?: string[] } | null;
  status: "sent" | "skipped" | "failed" | "already_sent";
  skipReason: string | null;
  subject: string | null;
  createdAt: string;
}

interface EmailLogSummary24h {
  sent: number;
  skipped: number;
  already_sent: number;
  failed: number;
}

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

  const [logs, setLogs] = useState<EmailLogRow[]>([]);
  const [logTotal, setLogTotal] = useState(0);
  const [logSummary, setLogSummary] = useState<EmailLogSummary24h>({
    sent: 0,
    skipped: 0,
    already_sent: 0,
    failed: 0,
  });
  const [logLoading, setLogLoading] = useState(false);
  const [logStatusFilter, setLogStatusFilter] = useState("");
  const [logTypeFilter, setLogTypeFilter] = useState("");
  const [logSearch, setLogSearch] = useState("");

  const [audits, setAudits] = useState<PolicyAuditRow[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditLoading, setAuditLoading] = useState(false);

  const [sandboxEmailDraft, setSandboxEmailDraft] = useState("");
  const [sandboxConfirmOpen, setSandboxConfirmOpen] = useState(false);

  const [testSendOpen, setTestSendOpen] = useState(false);
  const [testSendTo, setTestSendTo] = useState("");
  const [testSendTypeKey, setTestSendTypeKey] = useState("auth_user");
  const [testSending, setTestSending] = useState(false);

  const [runDigestTarget, setRunDigestTarget] = useState<EmailTypeRow | null>(null);
  const [runningDigest, setRunningDigest] = useState(false);

  const [criticalConfirm, setCriticalConfirm] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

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
      const loadedPolicy = policyRes.data?.policy || null;
      setPolicy(loadedPolicy);
      setSandboxEmailDraft(loadedPolicy?.sandboxRedirectEmail || "");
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

  const loadLogs = useCallback(async () => {
    setLogLoading(true);
    try {
      const params: Record<string, string | number> = { limit: 100 };
      if (logStatusFilter) params.status = logStatusFilter;
      if (logTypeFilter) params.typeKey = logTypeFilter;
      if (logSearch.trim()) params.search = logSearch.trim();
      const res = await api.get("/api/email-settings/policy/log", { params });
      setLogs(Array.isArray(res.data?.logs) ? res.data.logs : []);
      setLogTotal(Number(res.data?.total) || 0);
      if (res.data?.summary24h) setLogSummary(res.data.summary24h);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to load email activity logs");
    } finally {
      setLogLoading(false);
    }
  }, [logStatusFilter, logTypeFilter, logSearch]);

  useEffect(() => {
    if (category === "activity_log") {
      void loadLogs();
    }
  }, [category, loadLogs]);

  const loadAudits = useCallback(async () => {
    setAuditLoading(true);
    try {
      const res = await api.get("/api/email-settings/policy/audit", { params: { limit: 100 } });
      setAudits(Array.isArray(res.data?.audits) ? res.data.audits : []);
      setAuditTotal(Number(res.data?.total) || 0);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to load policy change history");
    } finally {
      setAuditLoading(false);
    }
  }, []);

  const saveSandboxRedirect = async (nextEnabled: boolean) => {
    const email = sandboxEmailDraft.trim().toLowerCase();
    if (nextEnabled && !isValidEmail(email)) {
      toast.error("Enter a valid redirect email address before enabling Sandbox Mode.");
      return;
    }
    setSavingKey("sandbox");
    try {
      await api.put("/api/email-settings/policy", {
        sandboxRedirectEnabled: nextEnabled,
        sandboxRedirectEmail: email || null,
      });
      toast.success(
        nextEnabled
          ? `Sandbox Mode enabled — all outbound emails redirect to ${email}`
          : "Sandbox Mode disabled"
      );
      setSandboxConfirmOpen(false);
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update Sandbox Mode");
    } finally {
      setSavingKey(null);
    }
  };

  const handleTestSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const to = testSendTo.trim().toLowerCase();
    if (!isValidEmail(to)) {
      toast.error("Enter a valid recipient email address.");
      return;
    }
    setTestSending(true);
    try {
      const res = await api.post("/api/email-settings/policy/test-send", {
        to,
        typeKey: testSendTypeKey,
      });
      toast.success(res.data?.message || `Test email sent to ${to}`);
      setTestSendOpen(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Test email failed");
    } finally {
      setTestSending(false);
    }
  };

  useEffect(() => {
    if (category === "audit_log") {
      void loadAudits();
    }
  }, [category, loadAudits]);

  const handleRunDigest = async () => {
    if (!runDigestTarget) return;
    setRunningDigest(true);
    try {
      const res = await api.post("/api/email-settings/policy/run-digest", {
        typeKey: runDigestTarget.key,
      });
      toast.success(res.data?.message || `Executed ${runDigestTarget.name}`);
      setRunDigestTarget(null);
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to run digest");
    } finally {
      setRunningDigest(false);
    }
  };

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
    if (policy.emailsEnabledDb) {
      setCriticalConfirm({
        title: "Disable All Outbound Emails?",
        message:
          "Turning off the master outbound switch will immediately stop every email across the entire system, including password resets, quotes, POs, and approvals.",
        confirmLabel: "Disable All Emails",
        onConfirm: async () => {
          await putPolicy({ emailsEnabled: false }, "master");
          setCriticalConfirm(null);
        },
      });
      return;
    }
    await putPolicy({ emailsEnabled: true }, "master");
  };

  const toggleType = async (row: EmailTypeRow) => {
    if (row.key === "auth_user" && row.enabled) {
      setCriticalConfirm({
        title: "Disable Password Reset & Account Emails?",
        message:
          "Disabling auth_user will block password reset and account verification emails. Users will not be able to reset forgotten passwords.",
        confirmLabel: "Disable auth_user",
        onConfirm: async () => {
          await putPolicy({ typeKey: row.key, enabled: false }, `type:${row.key}`);
          setCriticalConfirm(null);
        },
      });
      return;
    }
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
              onClick={() => setTestSendOpen(true)}
              className="rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 shadow-2xs transition-colors flex items-center gap-2"
            >
              <Mail className="h-4 w-4 text-[#A00000]" />
              Send Test Email
            </button>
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

            {/* Sandbox Redirect Banner & Controls */}
            {policy.sandboxRedirectEnabled && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 shadow-2xs">
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <span className="font-bold">SANDBOX REDIRECT ACTIVE:</span> All outbound emails
                    (including password resets) are redirected to{" "}
                    <span className="font-mono font-bold">{policy.sandboxRedirectEmail}</span>.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={savingKey === "sandbox"}
                  onClick={() => void saveSandboxRedirect(false)}
                  className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                >
                  Disable Sandbox
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200/90 bg-white px-5 py-3.5 shadow-2xs">
              <div className="min-w-0">
                <div className="text-xs font-bold text-gray-800">Sandbox / Safe Redirect Mode</div>
                <div className="text-[11px] text-gray-500">
                  When enabled, all outbound To/CC/BCC addresses are rewritten to the test inbox below without editing .env.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="email"
                  value={sandboxEmailDraft}
                  onChange={(e) => setSandboxEmailDraft(e.target.value)}
                  placeholder="sandbox@company.com"
                  className="h-9 w-full sm:w-60 rounded-lg border border-gray-200 px-3 text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
                />
                <Toggle
                  checked={policy.sandboxRedirectEnabled}
                  disabled={savingKey === "sandbox"}
                  onChange={() => {
                    if (policy.sandboxRedirectEnabled) {
                      void saveSandboxRedirect(false);
                    } else {
                      if (!isValidEmail(sandboxEmailDraft.trim().toLowerCase())) {
                        toast.error("Enter a valid redirect email address first.");
                        return;
                      }
                      setSandboxConfirmOpen(true);
                    }
                  }}
                  label="Sandbox redirect mode"
                />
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
                  { key: "activity_log", label: "Activity Log", count: null },
                  { key: "audit_log", label: "Change History", count: null },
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
                    {tab.count !== null ? (
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${
                          category === tab.key ? "bg-white/20 text-white" : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {tab.count}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>

              {/* Search Bar */}
              {category !== "activity_log" && category !== "audit_log" && (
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
              )}
            </div>

            {category === "audit_log" ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-3">
                  <div>
                    <h3 className="text-xs font-bold text-gray-800">Policy Change Audit History</h3>
                    <p className="text-[11px] text-gray-500">
                      Tracks who changed master switches, type toggles, or recipient lists.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-gray-500">
                      Showing {audits.length} of {auditTotal}
                    </span>
                    <button
                      type="button"
                      onClick={() => void loadAudits()}
                      disabled={auditLoading}
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${auditLoading ? "animate-spin" : ""}`} />
                      Refresh
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-gray-200/90 bg-white shadow-2xs">
                  <table className="min-w-full divide-y divide-gray-200 text-xs">
                    <thead className="bg-gray-50/80 text-left text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      <tr>
                        <th className="px-4 py-3">Time</th>
                        <th className="px-4 py-3">Admin</th>
                        <th className="px-4 py-3">Action</th>
                        <th className="px-4 py-3">Summary</th>
                        <th className="px-4 py-3">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {auditLoading && audits.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-10 text-center text-gray-400">
                            <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#A00000]" />
                            <p className="mt-2">Loading change history…</p>
                          </td>
                        </tr>
                      ) : audits.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-10 text-center text-gray-400">
                            No policy changes recorded yet.
                          </td>
                        </tr>
                      ) : (
                        audits.map((a) => (
                          <tr key={a.id} className="hover:bg-gray-50/60">
                            <td className="px-4 py-2.5 whitespace-nowrap text-gray-600">
                              {formatWhen(a.createdAt)}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap text-gray-800">
                              {a.actorName || a.actorEmail || (a.actorUserId ? `User #${a.actorUserId}` : "System")}
                              {a.actorName && a.actorEmail ? (
                                <span className="block text-[10px] text-gray-400">{a.actorEmail}</span>
                              ) : null}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap font-mono text-[11px] font-semibold text-gray-700">
                              {a.action}
                            </td>
                            <td className="px-4 py-2.5 text-gray-800">{a.message}</td>
                            <td
                              className="px-4 py-2.5 max-w-[260px] truncate font-mono text-[11px] text-gray-500"
                              title={a.meta ? JSON.stringify(a.meta) : ""}
                            >
                              {a.meta ? JSON.stringify(a.meta) : "—"}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : category === "activity_log" ? (
              <div className="space-y-4">
                {/* 24h Summary Bar */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Sent (24h)</div>
                    <div className="mt-1 text-xl font-black text-emerald-900">{logSummary.sent}</div>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Deduped (24h)</div>
                    <div className="mt-1 text-xl font-black text-amber-900">{logSummary.already_sent}</div>
                  </div>
                  <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-gray-600">Skipped (24h)</div>
                    <div className="mt-1 text-xl font-black text-gray-900">{logSummary.skipped}</div>
                  </div>
                  <div className="rounded-xl border border-red-200 bg-red-50/70 px-4 py-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-red-700">Failed (24h)</div>
                    <div className="mt-1 text-xl font-black text-red-900">{logSummary.failed}</div>
                  </div>
                </div>

                {/* Log Filters */}
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-white p-3">
                  <select
                    value={logTypeFilter}
                    onChange={(e) => setLogTypeFilter(e.target.value)}
                    className="h-9 rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20"
                  >
                    <option value="">All Email Types</option>
                    {types.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.name} ({t.key})
                      </option>
                    ))}
                  </select>

                  <select
                    value={logStatusFilter}
                    onChange={(e) => setLogStatusFilter(e.target.value)}
                    className="h-9 max-w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20"
                  >
                    <option value="">All Statuses</option>
                    <option value="sent">Sent</option>
                    <option value="already_sent">Already Sent (Deduped)</option>
                    <option value="skipped">Skipped</option>
                    <option value="failed">Failed</option>
                  </select>

                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                    <input
                      type="search"
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      placeholder="Filter by recipient, subject, or reason…"
                      className="w-full h-9 pl-8 pr-3 rounded-lg border border-gray-200 bg-white text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => void loadLogs()}
                    disabled={logLoading}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${logLoading ? "animate-spin" : ""}`} />
                    Refresh
                  </button>
                  <span className="text-[11px] text-gray-500 ml-auto">
                    Showing {logs.length} of {logTotal}
                  </span>
                </div>

                {/* Log Table */}
                <div className="overflow-x-auto rounded-2xl border border-gray-200/90 bg-white shadow-2xs">
                  <table className="min-w-full divide-y divide-gray-200 text-xs">
                    <thead className="bg-gray-50/80 text-left text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      <tr>
                        <th className="px-4 py-3">Time</th>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Recipients</th>
                        <th className="px-4 py-3">Subject</th>
                        <th className="px-4 py-3">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {logLoading && logs.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-10 text-center text-gray-400">
                            <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#A00000]" />
                            <p className="mt-2">Loading activity logs…</p>
                          </td>
                        </tr>
                      ) : logs.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-10 text-center text-gray-400">
                            No email logs match the current filters.
                          </td>
                        </tr>
                      ) : (
                        logs.map((log) => {
                          const toList = log.recipients?.to || [];
                          const ccList = log.recipients?.cc || [];
                          const badgeClass =
                            log.status === "sent"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : log.status === "already_sent"
                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                : log.status === "failed"
                                  ? "bg-red-50 text-red-700 border-red-200"
                                  : "bg-gray-100 text-gray-700 border-gray-200";
                          return (
                            <tr key={log.id} className="hover:bg-gray-50/60">
                              <td className="px-4 py-2.5 whitespace-nowrap text-gray-600">
                                {formatWhen(log.createdAt)}
                              </td>
                              <td className="px-4 py-2.5 whitespace-nowrap font-mono text-[11px] font-semibold text-gray-800">
                                {log.typeKey}
                              </td>
                              <td className="px-4 py-2.5 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${badgeClass}`}
                                >
                                  {log.status}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 max-w-[260px] truncate text-gray-700" title={[...toList, ...ccList].join(", ")}>
                                {toList.length > 0 ? toList.join(", ") : "—"}
                                {ccList.length > 0 ? ` (CC: ${ccList.join(", ")})` : ""}
                              </td>
                              <td className="px-4 py-2.5 max-w-[280px] truncate text-gray-800" title={log.subject || ""}>
                                {log.subject || "—"}
                              </td>
                              <td className="px-4 py-2.5 whitespace-nowrap text-gray-500 font-mono text-[11px]">
                                {log.skipReason || "—"}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
            <>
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
                            {row.schedule?.nextRunAt && (
                              <>
                                <span className="text-gray-300">•</span>
                                <span
                                  className="inline-flex items-center gap-1 rounded-md bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-800 border border-purple-200/70"
                                  title={`Cron: ${row.schedule.cronExpression} (${row.schedule.timezone})`}
                                >
                                  <Calendar className="h-3 w-3 text-purple-600" />
                                  Next run: {formatWhen(row.schedule.nextRunAt)}
                                </span>
                              </>
                            )}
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
                        {row.schedule && (
                          <button
                            type="button"
                            disabled={busy || !policy.emailsEnabled || !row.enabled || runningDigest}
                            onClick={() => setRunDigestTarget(row)}
                            className="rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1.5 text-[11px] font-bold text-purple-800 hover:bg-purple-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                          >
                            Run Now
                          </button>
                        )}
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
          </>
        )}
      </div>

      {/* Critical Toggle Confirmation Modal */}
      {criticalConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-red-50 text-[#A00000] shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-900">{criticalConfirm.title}</h3>
                <p className="mt-1 text-xs text-gray-600 leading-relaxed">
                  {criticalConfirm.message}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={Boolean(savingKey)}
                onClick={() => setCriticalConfirm(null)}
                className="rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(savingKey)}
                onClick={() => void criticalConfirm.onConfirm()}
                className="rounded-lg bg-[#A00000] hover:bg-[#800000] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {savingKey ? "Updating…" : criticalConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Run Digest Confirmation Modal */}
      {runDigestTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-purple-50 text-purple-700 shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  Run {runDigestTarget.name} Now?
                </h3>
                <p className="mt-1 text-xs text-gray-600 leading-relaxed">
                  This will execute the scheduled digest immediately using current policy recipients.
                  Send-once deduplication remains active, so recipients who already received it today
                  will be safely skipped.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={runningDigest}
                onClick={() => setRunDigestTarget(null)}
                className="rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={runningDigest}
                onClick={() => void handleRunDigest()}
                className="rounded-lg bg-[#A00000] hover:bg-[#800000] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {runningDigest ? "Running…" : "Run Digest"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sandbox Enable Confirmation Modal */}
      {sandboxConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-amber-50 text-amber-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-900">Enable Sandbox Redirect Mode?</h3>
                <p className="mt-1 text-xs text-gray-600 leading-relaxed">
                  While active, <strong>every outbound email</strong> (including customer quotes, POs, and password resets) will be redirected to{" "}
                  <span className="font-mono font-semibold">{sandboxEmailDraft.trim().toLowerCase()}</span> instead of real recipients.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSandboxConfirmOpen(false)}
                className="rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingKey === "sandbox"}
                onClick={() => void saveSandboxRedirect(true)}
                className="rounded-lg bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {savingKey === "sandbox" ? "Enabling…" : "Enable Sandbox Mode"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Send Test Email Modal */}
      {testSendOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleTestSend}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-gray-100 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900">Send Test Email</h3>
              <button
                type="button"
                onClick={() => setTestSendOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Recipient Email
                </label>
                <input
                  type="email"
                  required
                  value={testSendTo}
                  onChange={(e) => setTestSendTo(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full h-9 rounded-lg border border-gray-200 px-3 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Email Type Reference
                </label>
                <select
                  value={testSendTypeKey}
                  onChange={(e) => setTestSendTypeKey(e.target.value)}
                  className="w-full h-9 rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20"
                >
                  {types.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.name} ({t.key})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTestSendOpen(false)}
                className="rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={testSending}
                className="rounded-lg bg-[#A00000] hover:bg-[#800000] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {testSending ? "Sending…" : "Send Test"}
              </button>
            </div>
          </form>
        </div>
      )}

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
