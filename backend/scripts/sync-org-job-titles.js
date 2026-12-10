/**
 * Sync user job titles (designation) + system roles from the org hierarchy.
 *
 * Usage (from backend/):
 *
 *   # List current users and available titles
 *   node scripts/sync-org-job-titles.js --list
 *
 *   # Dry-run: apply org-chart name map (screenshot names → titles)
 *   node scripts/sync-org-job-titles.js --from-org-chart
 *
 *   # Apply org-chart name map for real
 *   node scripts/sync-org-job-titles.js --from-org-chart --apply
 *
 *   # Set one user by email
 *   node scripts/sync-org-job-titles.js --set "user@example.com=Quality Manager" --apply
 *
 *   # Apply a JSON map file: { "email@x.com": "Turner", "Other Name": "Miller" }
 *   node scripts/sync-org-job-titles.js --map ./title-map.json --apply
 *
 * Available titles:
 *   Director
 *   General Manager, Quality Manager, Business Development Manager,
 *   Production Manager, Accounts and Admin, Manufacturing Manager
 *   Turner, Wire Operator, Operator, Miller, Head of Testing & Assembly
 */

const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const {
  ORG_JOB_TITLES,
  ORG_CHART_NAME_MAP,
  resolveTitle,
} = require("../src/config/orgHierarchy");

function hasFlag(name) {
  return process.argv.includes(name);
}

function readArg(name) {
  const i = process.argv.indexOf(name);
  if (i === -1) return null;
  return process.argv[i + 1] || null;
}

function printTitles() {
  console.log("\nAvailable job titles → system role:\n");
  for (const t of ORG_JOB_TITLES) {
    console.log(`  • ${t.title.padEnd(34)} → ${t.systemRole}`);
  }
  console.log("");
}

async function main() {
  const apply = hasFlag("--apply");
  const listOnly = hasFlag("--list");
  const fromOrgChart = hasFlag("--from-org-chart");
  const mapPath = readArg("--map");
  const setPair = readArg("--set");

  printTitles();

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "mrp_db",
  });

  const [users] = await connection.query(
    "SELECT id, fullName, email, role, designation FROM users ORDER BY fullName ASC"
  );

  if (listOnly || (!fromOrgChart && !mapPath && !setPair)) {
    console.log(`Users (${users.length}):\n`);
    for (const u of users) {
      console.log(
        `  #${u.id}  ${(u.fullName || "").padEnd(28)}  ${(u.email || "").padEnd(36)}  role=${String(u.role || "").padEnd(10)}  title=${u.designation || "—"}`
      );
    }
    if (!fromOrgChart && !mapPath && !setPair) {
      console.log("\nTip: re-run with --from-org-chart --apply  or  --set email=Title --apply\n");
    }
    await connection.end();
    return;
  }

  /** @type {Map<number, { title: string, systemRole: string, match: string }>} */
  const updates = new Map();

  const remember = (user, titleRaw, match) => {
    const resolved = resolveTitle(titleRaw);
    if (!resolved) {
      console.warn(`  ! Unknown title "${titleRaw}" for ${user.email || user.fullName}`);
      return;
    }
    updates.set(user.id, {
      title: resolved.title,
      systemRole: resolved.systemRole,
      match,
    });
  };

  if (fromOrgChart) {
    console.log("Building updates from org-chart name map…");
    for (const u of users) {
      const nameKey = String(u.fullName || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
      const title = ORG_CHART_NAME_MAP[nameKey];
      if (title) remember(u, title, `name:${u.fullName}`);
    }
  }

  if (mapPath) {
    const abs = path.isAbsolute(mapPath) ? mapPath : path.join(process.cwd(), mapPath);
    const raw = JSON.parse(fs.readFileSync(abs, "utf8"));
    for (const [key, title] of Object.entries(raw)) {
      const k = String(key).trim().toLowerCase();
      const user = users.find(
        (u) =>
          String(u.email || "").toLowerCase() === k ||
          String(u.fullName || "").trim().toLowerCase() === k ||
          String(u.id) === k
      );
      if (!user) {
        console.warn(`  ! No user matched map key "${key}"`);
        continue;
      }
      remember(user, title, `map:${key}`);
    }
  }

  if (setPair) {
    const eq = setPair.indexOf("=");
    if (eq === -1) {
      console.error('--set requires "emailOrName=Job Title"');
      process.exit(1);
    }
    const key = setPair.slice(0, eq).trim().toLowerCase();
    const title = setPair.slice(eq + 1).trim();
    const user = users.find(
      (u) =>
        String(u.email || "").toLowerCase() === key ||
        String(u.fullName || "").trim().toLowerCase() === key ||
        String(u.id) === key
    );
    if (!user) {
      console.error(`User not found for --set key "${setPair.slice(0, eq)}"`);
      process.exit(1);
    }
    remember(user, title, `set:${key}`);
  }

  if (updates.size === 0) {
    console.log("No matching users to update.");
    await connection.end();
    return;
  }

  console.log(`\n${apply ? "APPLYING" : "DRY-RUN"} ${updates.size} update(s):\n`);
  for (const u of users) {
    const next = updates.get(u.id);
    if (!next) continue;
    const roleChanged = String(u.role || "") !== next.systemRole;
    const titleChanged = String(u.designation || "") !== next.title;
    console.log(
      `  ${u.fullName} <${u.email}>` +
        `\n    title: ${u.designation || "—"} → ${next.title}${titleChanged ? "" : " (unchanged)"}` +
        `\n    role:  ${u.role || "—"} → ${next.systemRole}${roleChanged ? "" : " (unchanged)"}` +
        `\n    via:   ${next.match}`
    );
  }

  if (!apply) {
    console.log("\nRe-run with --apply to write changes.\n");
    await connection.end();
    return;
  }

  let n = 0;
  for (const [userId, next] of updates.entries()) {
    await connection.query(
      "UPDATE users SET designation = ?, role = ? WHERE id = ?",
      [next.title, next.systemRole, userId]
    );
    n += 1;
  }
  console.log(`\nUpdated ${n} user(s).\n`);
  await connection.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
