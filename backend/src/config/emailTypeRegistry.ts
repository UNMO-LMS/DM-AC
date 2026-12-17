/**
 * Canonical email type registry for the Email Settings control center.
 * Gate and log by type_key (not EmailKind).
 */

export type EmailTypeKey =
  | "auth_user"
  | "auth_approval"
  | "login_logout"
  | "daily_admin_brief"
  | "daily_calendar_summary"
  | "end_of_day_reminder"
  | "weekly_team_hours"
  | "weekly_overview"
  | "calendar_event"
  | "new_task"
  | "director_summary"
  | "quotation"
  | "sales_order"
  | "purchase_order"
  | "job"
  | "workflow"
  | "other_feedback"
  | "customer_feedback"
  | "despatch_note_raised"
  | "other_rfq"
  | "free_issue_tool"
  | "vendor_nda_request"
  | "vendor_nda_submitted_admin"
  | "vendor_nda_confirmation_vendor"
  | "vendor_nda_reminder"
  | "unclassified";

export type RecipientMode = "fixed" | "fixed_with_cc" | "event_with_recipients" | "dynamic";

export interface EmailTypeDef {
  key: EmailTypeKey;
  name: string;
  description: string;
  trigger: "cron" | "event";
  triggerDetail: string;
  recipientMode: RecipientMode;
  /** Pre-seed fallback: SEND_* env var name */
  envFlag: string;
  envFlagDefault: boolean;
  /** Legacy email_unsubscribes.topic used when seeding disabled rows */
  legacyUnsubscribeTopic?: string;
  supportsCc?: boolean;
  uiWarning?: string;
}

export const EMAIL_TYPE_REGISTRY: EmailTypeDef[] = [
  {
    key: "auth_user",
    name: "Auth emails to user",
    description: "Password reset and account approval status emails sent to the user.",
    trigger: "event",
    triggerDetail: "Password reset, signup status",
    recipientMode: "dynamic",
    envFlag: "SEND_AUTH_EMAILS",
    envFlagDefault: true,
    uiWarning: "Disabling this blocks password reset emails.",
  },
  {
    key: "auth_approval",
    name: "Admin approval inbox",
    description: "Signup and become-machinist requests sent to the approval inbox.",
    trigger: "event",
    triggerDetail: "New signup / machinist request",
    recipientMode: "fixed",
    envFlag: "SEND_AUTH_EMAILS",
    envFlagDefault: true,
    uiWarning: "If this list is empty after import, approval emails go to nobody.",
  },
  {
    key: "login_logout",
    name: "Login / logout notices",
    description: "Security notices when a user signs in or out.",
    trigger: "event",
    triggerDetail: "Login / logout",
    recipientMode: "dynamic",
    envFlag: "SEND_LOGIN_LOGOUT_EMAILS",
    envFlagDefault: false,
  },
  {
    key: "daily_admin_brief",
    name: "Daily admin brief",
    description: "Morning brief for staff.",
    trigger: "cron",
    triggerDetail: "DAILY_ADMIN_BRIEF_CRON (default 06:00 Europe/London)",
    recipientMode: "fixed",
    envFlag: "SEND_DAILY_ADMIN_BRIEF",
    envFlagDefault: true,
    legacyUnsubscribeTopic: "daily_admin_brief",
  },
  {
    key: "daily_calendar_summary",
    name: "Daily calendar summary",
    description: "Morning digest of today's calendar items.",
    trigger: "cron",
    triggerDetail: "DAILY_CALENDAR_SUMMARY_CRON",
    recipientMode: "fixed",
    envFlag: "SEND_DAILY_CALENDAR_SUMMARY",
    envFlagDefault: false,
  },
  {
    key: "end_of_day_reminder",
    name: "End-of-day reminder",
    description: "Reminder to assignees/creators of incomplete commitments.",
    trigger: "cron",
    triggerDetail: "END_OF_DAY_REMINDER_CRON",
    recipientMode: "dynamic",
    envFlag: "SEND_END_OF_DAY_REMINDER",
    envFlagDefault: false,
  },
  {
    key: "weekly_team_hours",
    name: "Weekly team hours",
    description: "Weekly attendance / hours report.",
    trigger: "cron",
    triggerDetail: "WEEKLY_REPORT_CRON",
    recipientMode: "fixed_with_cc",
    envFlag: "SEND_WEEKLY_TEAM_HOURS",
    envFlagDefault: true,
    legacyUnsubscribeTopic: "weekly_attendance_email",
    supportsCc: true,
  },
  {
    key: "weekly_overview",
    name: "Weekly MRP overview",
    description: "Weekly MRP overview report.",
    trigger: "cron",
    triggerDetail: "WEEKLY_OVERVIEW_CRON",
    recipientMode: "fixed",
    envFlag: "SEND_WEEKLY_OVERVIEW",
    envFlagDefault: true,
    legacyUnsubscribeTopic: "weekly_overview",
  },
  {
    key: "calendar_event",
    name: "Calendar event reminders",
    description: "Per-event reminders to assignees/creators.",
    trigger: "event",
    triggerDetail: "Cron every minute + calendar create/update",
    recipientMode: "event_with_recipients",
    envFlag: "SEND_CALENDAR_EVENT_EMAILS",
    envFlagDefault: true,
    supportsCc: true,
  },
  {
    key: "new_task",
    name: "New task & shop-floor alerts",
    description:
      "New task created notifications and shop-floor alerts. Same audience (admins + directors); one type_key.",
    trigger: "event",
    triggerDetail: "PO/SO/job/quote/contract create; shop-floor alerts",
    recipientMode: "fixed",
    envFlag: "SEND_NEW_TASK_EMAILS",
    envFlagDefault: true,
    legacyUnsubscribeTopic: "new_task",
  },
  {
    key: "director_summary",
    name: "Director summary",
    description: "Executive attention notices for quote/order activity.",
    trigger: "event",
    triggerDetail: "Quotation / SO / related saves",
    recipientMode: "fixed",
    envFlag: "SEND_DIRECTOR_SUMMARY_EMAILS",
    envFlagDefault: true,
    legacyUnsubscribeTopic: "director_summary",
  },
  {
    key: "quotation",
    name: "Quotation emails",
    description: "Customer quotation emails from the send dialog.",
    trigger: "event",
    triggerDetail: "Send quotation",
    recipientMode: "event_with_recipients",
    envFlag: "SEND_QUOTATION_EMAILS",
    envFlagDefault: true,
    supportsCc: true,
  },
  {
    key: "sales_order",
    name: "Sales order emails",
    description: "Customer SO emails, in-progress notices, despatch raised.",
    trigger: "event",
    triggerDetail: "Send SO / status / despatch",
    recipientMode: "event_with_recipients",
    envFlag: "SEND_SALES_ORDER_EMAILS",
    envFlagDefault: true,
    supportsCc: true,
  },
  {
    key: "purchase_order",
    name: "Purchase order emails",
    description: "Vendor PO PDF emails.",
    trigger: "event",
    triggerDetail: "Send PO",
    recipientMode: "event_with_recipients",
    envFlag: "SEND_PURCHASE_ORDER_EMAILS",
    envFlagDefault: true,
    supportsCc: true,
  },
  {
    key: "job",
    name: "Job allocation emails",
    description: "Machinist notices when a job is allocated to their machine.",
    trigger: "event",
    triggerDetail: "Job resource allocation",
    recipientMode: "event_with_recipients",
    envFlag: "SEND_JOB_EMAILS",
    envFlagDefault: true,
    supportsCc: true,
  },
  {
    key: "workflow",
    name: "Workflow emails",
    description: "Workflow status-transition emails (currently unused in code).",
    trigger: "event",
    triggerDetail: "Status transition (disabled path)",
    recipientMode: "event_with_recipients",
    envFlag: "SEND_WORKFLOW_EMAILS",
    envFlagDefault: true,
    supportsCc: true,
  },
  {
    key: "other_feedback",
    name: "Sales order feedback",
    description: "Internal notice when a customer submits SO feedback.",
    trigger: "event",
    triggerDetail: "Feedback form submit",
    recipientMode: "fixed",
    envFlag: "SEND_OTHER_EMAILS",
    envFlagDefault: true,
  },
  {
    key: "customer_feedback",
    name: "Customer feedback request",
    description: "Feedback form link emailed to the customer after order completion.",
    trigger: "event",
    triggerDetail: "Sales order feedback dispatch",
    recipientMode: "dynamic",
    envFlag: "ENABLE_CUSTOMER_FEEDBACK_EMAIL",
    envFlagDefault: false,
  },
  {
    key: "despatch_note_raised",
    name: "Despatch note raised",
    description: "Internal notification with PDF when a despatch note is raised.",
    trigger: "event",
    triggerDetail: "Despatch note created",
    recipientMode: "fixed",
    envFlag: "SEND_SALES_ORDER_EMAILS",
    envFlagDefault: true,
  },
  {
    key: "other_rfq",
    name: "RFQ to vendors",
    description: "RFQ emails BCC'd to selected vendors.",
    trigger: "event",
    triggerDetail: "Send RFQ",
    recipientMode: "event_with_recipients",
    envFlag: "SEND_OTHER_EMAILS",
    envFlagDefault: true,
    supportsCc: true,
  },
  {
    key: "free_issue_tool",
    name: "Free-issue tool replacement",
    description: "Machinist portal free-issue / tool replacement request emails.",
    trigger: "event",
    triggerDetail: "Machinist portal request",
    recipientMode: "event_with_recipients",
    envFlag: "SEND_OTHER_EMAILS",
    envFlagDefault: true,
    supportsCc: true,
  },
  {
    key: "vendor_nda_request",
    name: "Supplier Assessment Form request",
    description: "Secure link emailed to a vendor to complete the Supplier Assessment Form and NDA.",
    trigger: "event",
    triggerDetail: "Admin sends form from vendor profile",
    recipientMode: "dynamic",
    envFlag: "SEND_OTHER_EMAILS",
    envFlagDefault: true,
  },
  {
    key: "vendor_nda_submitted_admin",
    name: "Supplier Assessment Form submitted (admin)",
    description: "Notifies admins/directors when a vendor submits the Supplier Assessment Form.",
    trigger: "event",
    triggerDetail: "Vendor public form submit",
    recipientMode: "fixed",
    envFlag: "SEND_OTHER_EMAILS",
    envFlagDefault: true,
  },
  {
    key: "vendor_nda_confirmation_vendor",
    name: "Supplier Assessment Form vendor notices",
    description: "Confirmation and outcome emails to the vendor signatory.",
    trigger: "event",
    triggerDetail: "Form submit / accept / reject",
    recipientMode: "dynamic",
    envFlag: "SEND_OTHER_EMAILS",
    envFlagDefault: true,
  },
  {
    key: "vendor_nda_reminder",
    name: "Supplier Assessment Form reminder",
    description: "One reminder per request if the link was not opened before the reminder day.",
    trigger: "cron",
    triggerDetail: "Vendor NDA expiry cron (daily)",
    recipientMode: "dynamic",
    envFlag: "SEND_OTHER_EMAILS",
    envFlagDefault: true,
  },
  {
    key: "unclassified",
    name: "Unclassified",
    description: "Sends that did not pass a known type_key. Should be zero in normal use.",
    trigger: "event",
    triggerDetail: "Unknown / missing type_key",
    recipientMode: "dynamic",
    envFlag: "SEND_OTHER_EMAILS",
    envFlagDefault: true,
    uiWarning: "Appears only for mis-tagged sends. Fix the call site.",
  },
];

const byKey = new Map(EMAIL_TYPE_REGISTRY.map((t) => [t.key, t]));

export function findEmailType(key: string): EmailTypeDef | null {
  return byKey.get(key as EmailTypeKey) || null;
}

export function isKnownEmailTypeKey(key: string): key is EmailTypeKey {
  return byKey.has(key as EmailTypeKey);
}

export function normalizeEmailTypeKey(key: unknown): EmailTypeKey {
  const raw = String(key ?? "").trim();
  if (isKnownEmailTypeKey(raw) && raw !== "unclassified") return raw;
  if (raw === "unclassified") return "unclassified";
  return "unclassified";
}

export function isListBackedType(key: EmailTypeKey): boolean {
  const def = byKey.get(key);
  return (
    !!def &&
    (def.recipientMode === "fixed" ||
      def.recipientMode === "fixed_with_cc" ||
      def.recipientMode === "event_with_recipients")
  );
}

/** Map legacy unsubscribe topic → type_key for list-backed types. */
export const LEGACY_TOPIC_TO_TYPE_KEY: Record<string, EmailTypeKey> = {
  weekly_attendance_email: "weekly_team_hours",
  daily_admin_brief: "daily_admin_brief",
  weekly_overview: "weekly_overview",
  director_summary: "director_summary",
  new_task: "new_task",
};

export function legacyTopicToTypeKey(topic: string): EmailTypeKey | null {
  return LEGACY_TOPIC_TO_TYPE_KEY[topic] || null;
}
