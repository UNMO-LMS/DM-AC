const fs = require("fs");
const path = require("path");

function loadLiveEnv(envDir) {
  const envPath = path.join(envDir, "live-db.env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

function dbConfigFromEnv() {
  return {
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "u885961279_strategic_user",
    password: process.env.DB_PASS || "",
    database: process.env.DB_NAME || "u885961279_strategic_db",
  };
}

module.exports = { loadLiveEnv, dbConfigFromEnv };
