/**
 * Legacy env feature flags (SEND_* / EMAILS_ENABLED).
 * Runtime gating for production sends is now type_key-based via emailPolicy.service
 * (with env fallback until email_policy.seeded_at is set). Keep these helpers for
 * scripts/diagnostics and EMAILS_ENABLED emergency override detection.
 */

export type EmailKind =
  | "auth"
  | "login_logout"
  | "daily_admin_brief"
  | "daily_calendar_summary"
  | "end_of_day_reminder"
  | "weekly_team_hours"
  | "weekly_overview"
  | "calendar_event"
  | "new_task"
  | "sales_order"
  | "purchase_order"
  | "quotation"
  | "job"
  | "workflow"
  | "director_summary"
  | "other";

function envFlag(name: string, defaultValue: boolean): boolean {
  const raw = (process.env[name] || "").trim().toLowerCase();
  if (!raw) return defaultValue;
  if (["0", "false", "no", "off"].includes(raw)) return false;
  if (["1", "true", "yes", "on"].includes(raw)) return true;
  return defaultValue;
}

/** Master switch. Unset = on (backward compatible when SMTP is configured). */
export function isEmailsEnabled(): boolean {
  return envFlag("EMAILS_ENABLED", true);
}

/**
 * Per-kind switches.
 * Existing product emails default ON when unset.
 * Login/logout + daily calendar + EOD default OFF (opt-in; calendar was previously disabled in code).
 */
export function isEmailKindEnabled(kind: EmailKind): boolean {
  if (!isEmailsEnabled()) return false;

  switch (kind) {
    case "auth":
      return envFlag("SEND_AUTH_EMAILS", true);
    case "login_logout":
      return envFlag("SEND_LOGIN_LOGOUT_EMAILS", false);
    case "daily_admin_brief":
      return envFlag("SEND_DAILY_ADMIN_BRIEF", true);
    case "daily_calendar_summary":
      return envFlag("SEND_DAILY_CALENDAR_SUMMARY", false);
    case "end_of_day_reminder":
      return envFlag("SEND_END_OF_DAY_REMINDER", false);
    case "weekly_team_hours":
      return envFlag("SEND_WEEKLY_TEAM_HOURS", true);
    case "weekly_overview":
      return envFlag("SEND_WEEKLY_OVERVIEW", true);
    case "calendar_event":
      return envFlag("SEND_CALENDAR_EVENT_EMAILS", true);
    case "new_task":
      return envFlag("SEND_NEW_TASK_EMAILS", true);
    case "sales_order":
      return envFlag("SEND_SALES_ORDER_EMAILS", true);
    case "purchase_order":
      return envFlag("SEND_PURCHASE_ORDER_EMAILS", true);
    case "quotation":
      return envFlag("SEND_QUOTATION_EMAILS", true);
    case "job":
      return envFlag("SEND_JOB_EMAILS", true);
    case "workflow":
      return envFlag("SEND_WORKFLOW_EMAILS", true);
    case "director_summary":
      return envFlag("SEND_DIRECTOR_SUMMARY_EMAILS", true);
    case "other":
    default:
      return envFlag("SEND_OTHER_EMAILS", true);
  }
}

export function emailKindSkipReason(kind: EmailKind): string | null {
  if (!isEmailsEnabled()) return "EMAILS_ENABLED=false";
  if (!isEmailKindEnabled(kind)) {
    const map: Record<EmailKind, string> = {
      auth: "SEND_AUTH_EMAILS",
      login_logout: "SEND_LOGIN_LOGOUT_EMAILS",
      daily_admin_brief: "SEND_DAILY_ADMIN_BRIEF",
      daily_calendar_summary: "SEND_DAILY_CALENDAR_SUMMARY",
      end_of_day_reminder: "SEND_END_OF_DAY_REMINDER",
      weekly_team_hours: "SEND_WEEKLY_TEAM_HOURS",
      weekly_overview: "SEND_WEEKLY_OVERVIEW",
      calendar_event: "SEND_CALENDAR_EVENT_EMAILS",
      new_task: "SEND_NEW_TASK_EMAILS",
      sales_order: "SEND_SALES_ORDER_EMAILS",
      purchase_order: "SEND_PURCHASE_ORDER_EMAILS",
      quotation: "SEND_QUOTATION_EMAILS",
      job: "SEND_JOB_EMAILS",
      workflow: "SEND_WORKFLOW_EMAILS",
      director_summary: "SEND_DIRECTOR_SUMMARY_EMAILS",
      other: "SEND_OTHER_EMAILS",
    };
    return `${map[kind]}=false`;
  }
  return null;
}
