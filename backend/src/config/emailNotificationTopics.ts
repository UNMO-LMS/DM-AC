/**
 * Unsubscribe topics that the app actually checks before sending.
 * A row in email_unsubscribes means the topic is off for that address.
 */

export type EmailTopicRole = "admin" | "director" | "accountant" | "machinist";

export interface EmailTopicUser {
  email: string;
  role: string | null | undefined;
}

export interface EmailNotificationTopic {
  key: string;
  label: string;
  description: string;
  /** Shown under the column header. */
  columnNote?: string;
  eligible: (user: EmailTopicUser) => boolean;
}

function envEmail(...names: string[]): string | null {
  for (const name of names) {
    const value = (process.env[name] || "").trim().toLowerCase();
    if (value) return value;
  }
  return null;
}

function hasRole(user: EmailTopicUser, roles: EmailTopicRole[]): boolean {
  return roles.includes((user.role || "") as EmailTopicRole);
}

function emailMatches(user: EmailTopicUser, expected: string): boolean {
  return user.email.trim().toLowerCase() === expected;
}

export const EMAIL_NOTIFICATION_TOPICS: EmailNotificationTopic[] = [
  {
    key: "new_task",
    label: "New task and shop-floor alerts",
    description: "One toggle controls both new-task emails and shop-floor alerts. Sent to admins and directors.",
    eligible: (user) => hasRole(user, ["admin", "director"]),
  },
  {
    key: "director_summary",
    label: "Director summary",
    description: "Sent to directors when a quotation, order, or other record needs executive attention.",
    eligible: (user) => hasRole(user, ["director"]),
  },
  {
    key: "daily_admin_brief",
    label: "Daily admin brief",
    description:
      "Morning brief. When DAILY_ADMIN_BRIEF_MAIN_EMAIL is set, only that address receives it. Otherwise admins and directors.",
    eligible: (user) => {
      const override = envEmail("DAILY_ADMIN_BRIEF_MAIN_EMAIL");
      if (override) return emailMatches(user, override);
      return hasRole(user, ["admin", "director"]);
    },
  },
  {
    key: "weekly_overview",
    label: "Weekly overview",
    description:
      "Weekly MRP overview. When WEEKLY_OVERVIEW_MAIN_EMAIL or WEEKLY_REPORT_MAIN_EMAIL is set, only that address receives it. Otherwise admins and directors.",
    eligible: (user) => {
      const override = envEmail("WEEKLY_OVERVIEW_MAIN_EMAIL", "WEEKLY_REPORT_MAIN_EMAIL");
      if (override) return emailMatches(user, override);
      return hasRole(user, ["admin", "director"]);
    },
  },
  {
    key: "weekly_attendance_email",
    label: "Weekly team hours",
    description:
      "Weekly team hours report. When WEEKLY_REPORT_MAIN_EMAIL is set, only that address is the To recipient. Otherwise directors.",
    columnNote: "CC recipients still receive a copy regardless of this setting.",
    eligible: (user) => {
      const override = envEmail("WEEKLY_REPORT_MAIN_EMAIL");
      if (override) return emailMatches(user, override);
      return hasRole(user, ["director"]);
    },
  },
];

export function findEmailNotificationTopic(key: string): EmailNotificationTopic | null {
  return EMAIL_NOTIFICATION_TOPICS.find((topic) => topic.key === key) || null;
}
