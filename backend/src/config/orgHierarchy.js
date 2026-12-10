/**
 * Strategic Innovations org hierarchy job titles (backend copy for scripts).
 * Keep in sync with frontend/src/lib/orgHierarchy.ts
 */

const ORG_JOB_TITLES = [
  { title: "Director", systemRole: "director", group: "director" },
  { title: "General Manager", systemRole: "admin", group: "management" },
  { title: "Quality Manager", systemRole: "admin", group: "management" },
  { title: "Business Development Manager", systemRole: "admin", group: "management" },
  { title: "Production Manager", systemRole: "admin", group: "management" },
  { title: "Accounts and Admin", systemRole: "admin", group: "management" },
  { title: "Manufacturing Manager", systemRole: "admin", group: "management" },
  { title: "Turner", systemRole: "machinist", group: "machine_engineer" },
  { title: "Wire Operator", systemRole: "machinist", group: "machine_engineer" },
  { title: "Operator", systemRole: "machinist", group: "machine_engineer" },
  { title: "Miller", systemRole: "machinist", group: "machine_engineer" },
  { title: "Head of Testing & Assembly", systemRole: "machinist", group: "machine_engineer" },
];

const TITLE_ALIASES = {
  director: "Director",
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
  machinist: "Operator",
};

/** Optional convenience map from the org chart screenshot (name → job title). */
const ORG_CHART_NAME_MAP = {
  "lynn black": "Director",
  "garry hutton": "Director",
  "andy warwick": "General Manager",
  "daniel jennings": "Quality Manager",
  "fahad mughal": "Business Development Manager",
  "lyall shand": "Production Manager",
  "humaira noor": "Accounts and Admin",
  "humaira noor malik": "Accounts and Admin",
  "alistair anderson": "Manufacturing Manager",
  "terry wilson": "Turner",
  "harris torrance": "Wire Operator",
  "harris torance": "Wire Operator",
  "brian o'brien": "Operator",
  "brian obrien": "Operator",
  "jason welsh": "Miller",
  "glen priestley": "Head of Testing & Assembly",
};

function resolveTitle(raw) {
  if (!raw) return null;
  const key = String(raw).trim().toLowerCase();
  const aliased = TITLE_ALIASES[key] || raw.trim();
  return ORG_JOB_TITLES.find((t) => t.title.toLowerCase() === String(aliased).toLowerCase()) || null;
}

module.exports = {
  ORG_JOB_TITLES,
  TITLE_ALIASES,
  ORG_CHART_NAME_MAP,
  resolveTitle,
};
