/**
 * Strategic Innovations org hierarchy job titles.
 *
 * System access roles stay: director | admin | machinist
 * Job titles (stored in `users.designation`) are what people select in the UI.
 *
 * - Directors → system role `director`
 * - Management / office titles → system role `admin`
 * - Machine engineer titles → system role `machinist`
 */

export type SystemAccessRole = "director" | "admin" | "machinist";

export type OrgJobTitle =
  | "Director"
  | "Managing Director"
  | "General Manager"
  | "Quality Manager"
  | "Business Development Manager"
  | "Production Manager"
  | "Accounts and Admin"
  | "Manufacturing Manager"
  | "Turner"
  | "Wire Operator"
  | "Operator"
  | "Miller"
  | "Head of Testing & Assembly";

export interface OrgJobTitleOption {
  title: OrgJobTitle;
  systemRole: SystemAccessRole;
  group: "director" | "management" | "machine_engineer";
  groupLabel: string;
}

/** Canonical list from the company hierarchy chart. */
export const ORG_JOB_TITLES: OrgJobTitleOption[] = [
  { title: "Director", systemRole: "director", group: "director", groupLabel: "Directors" },
  { title: "Managing Director", systemRole: "director", group: "director", groupLabel: "Directors" },

  { title: "General Manager", systemRole: "admin", group: "management", groupLabel: "Management (Admin access)" },
  { title: "Quality Manager", systemRole: "admin", group: "management", groupLabel: "Management (Admin access)" },
  { title: "Business Development Manager", systemRole: "admin", group: "management", groupLabel: "Management (Admin access)" },
  { title: "Production Manager", systemRole: "admin", group: "management", groupLabel: "Management (Admin access)" },
  { title: "Accounts and Admin", systemRole: "admin", group: "management", groupLabel: "Management (Admin access)" },
  { title: "Manufacturing Manager", systemRole: "admin", group: "management", groupLabel: "Management (Admin access)" },

  { title: "Turner", systemRole: "machinist", group: "machine_engineer", groupLabel: "Machine Engineers (Machinist access)" },
  { title: "Wire Operator", systemRole: "machinist", group: "machine_engineer", groupLabel: "Machine Engineers (Machinist access)" },
  { title: "Operator", systemRole: "machinist", group: "machine_engineer", groupLabel: "Machine Engineers (Machinist access)" },
  { title: "Miller", systemRole: "machinist", group: "machine_engineer", groupLabel: "Machine Engineers (Machinist access)" },
  { title: "Head of Testing & Assembly", systemRole: "machinist", group: "machine_engineer", groupLabel: "Machine Engineers (Machinist access)" },
];

export const MANAGEMENT_JOB_TITLES = ORG_JOB_TITLES.filter((t) => t.group === "management").map((t) => t.title);
export const MACHINE_ENGINEER_JOB_TITLES = ORG_JOB_TITLES.filter((t) => t.group === "machine_engineer").map((t) => t.title);

const byTitle = new Map(ORG_JOB_TITLES.map((t) => [t.title.toLowerCase(), t]));

/** Normalize common aliases from the chart / free text. */
const TITLE_ALIASES: Record<string, OrgJobTitle> = {
  director: "Director",
  "managing director": "Managing Director",
  md: "Managing Director",
  "general manager": "General Manager",
  "quality manager": "Quality Manager",
  "business development manager": "Business Development Manager",
  "bd manager": "Business Development Manager",
  "production manager": "Production Manager",
  "accounts and admin": "Accounts and Admin",
  "accounts & admin": "Accounts and Admin",
  accounts: "Accounts and Admin",
  admin: "Accounts and Admin",
  "manufacturing manager": "Manufacturing Manager",
  turner: "Turner",
  "wire operator": "Wire Operator",
  wirer: "Wire Operator",
  wire: "Wire Operator",
  operator: "Operator",
  miller: "Miller",
  milling: "Miller",
  "head of testing & assembly": "Head of Testing & Assembly",
  "head of testing and assembly": "Head of Testing & Assembly",
  "head of testing & assembley": "Head of Testing & Assembly",
  "testing & assembly": "Head of Testing & Assembly",
  machinist: "Operator",
};

export function resolveOrgJobTitle(raw?: string | null): OrgJobTitleOption | null {
  if (!raw) return null;
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  const aliased = TITLE_ALIASES[key];
  if (aliased) return byTitle.get(aliased.toLowerCase()) || null;
  return byTitle.get(key) || null;
}

export function systemRoleForJobTitle(title?: string | null): SystemAccessRole | null {
  return resolveOrgJobTitle(title)?.systemRole ?? null;
}

export function jobTitlesGrouped(): { groupLabel: string; options: OrgJobTitleOption[] }[] {
  const order: Array<OrgJobTitleOption["group"]> = ["director", "management", "machine_engineer"];
  return order.map((group) => {
    const options = ORG_JOB_TITLES.filter((t) => t.group === group);
    return { groupLabel: options[0]?.groupLabel || group, options };
  });
}

export function formatSystemAccessRole(role?: string | null): string {
  switch (role) {
    case "director":
      return "Director";
    case "admin":
      return "Admin access";
    case "machinist":
      return "Machine engineer";
    case "accountant":
      return "Accountant";
    default:
      return role ? role.charAt(0).toUpperCase() + role.slice(1) : "—";
  }
}
