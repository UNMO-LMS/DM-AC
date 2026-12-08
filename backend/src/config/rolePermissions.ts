export type UserRole = "director" | "admin" | "accountant" | "machinist";

/** Route prefixes that require specific roles. Director has access to all. */
export const ROLE_ROUTE_ACCESS: Record<
  UserRole,
  { allowedPrefixes: string[]; deniedPrefixes: string[] }
> = {
  director: {
    allowedPrefixes: ["*"],
    deniedPrefixes: [],
  },
  admin: {
    allowedPrefixes: ["*"],
    deniedPrefixes: [
      "/api/auth/employees",
      "/api/auth/invite",
      "/api/auth/block",
    ],
  },
  accountant: {
    allowedPrefixes: [
      "/api/quotations",
      "/api/quotation-comments",
      "/api/quotation-items",
      "/api/estimation",
      "/api/customers",
      "/api/profile",
      "/api/dashboard-data",
      "/api/auth/me",
      "/api/auth/refresh",
      "/api/auth/logout",
      "/api/auth/all",
      "/api/uploads",
      "/api/integrations/quickbooks",
      "/api/integrations/xero",
      "/api/integrations/mapping",
      "/api/machine-chat",
      "/api/ai",
      "/api/activity",
      "/api/employees",
      "/api/org",
      "/api/machinist-absences",
      "/api/workflow",
      "/api/inventory",
      "/api/support-system",
      "/api/client-log",
    ],
    deniedPrefixes: [],
  },
  machinist: {
    allowedPrefixes: [
      "/api/inventory",
      "/api/profile",
      "/api/auth/me",
      "/api/auth/all",
      "/api/auth/refresh",
      "/api/auth/logout",
      "/api/dashboard-data",
      "/api/machinist-portal",
      "/api/scheduling/assignments",
      "/api/scheduling/queue",
      "/api/scheduling/tasks",
      "/api/machines",
      "/api/notifications",
      "/api/calendar-events",
      "/api/integrations/quickbooks",
      "/api/integrations/xero",
      "/api/integrations/mapping",
      "/api/machine-chat",
      "/api/clock",
      "/api/ai",
      "/api/activity",
      "/api/employees",
      "/api/org",
      "/api/machinist-absences",
      "/api/workflow",
      "/api/first-off",
      "/api/support-system",
      "/api/client-log",
    ],
    deniedPrefixes: [],
  },
};

export function canAccessRoute(role: UserRole, path: string): boolean {
  const config = ROLE_ROUTE_ACCESS[role];
  if (!config) return false;

  if (role === "director") return true;

  // Check denied first
  for (const prefix of config.deniedPrefixes) {
    if (path.startsWith(prefix)) return false;
  }

  // Accountant/machinist: only allowed prefixes
  if (config.allowedPrefixes.length > 0 && !config.allowedPrefixes.includes("*")) {
    for (const prefix of config.allowedPrefixes) {
      if (path.startsWith(prefix)) return true;
    }
    return false;
  }

  return true;
}
