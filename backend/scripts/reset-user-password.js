/**
 * Reset the login password for an existing user (director, admin, accountant, or machinist).
 * Password is stored as a bcrypt hash (salt rounds 10) in users.passwordHash — same as the app.
 *
 * Usage:
 *   node scripts/reset-user-password.js <email|userId> <newPassword>
 *   node scripts/reset-user-password.js hamza@example.com 1234
 *   node scripts/reset-user-password.js 5 1234
 *
 * Helpers:
 *   node scripts/reset-user-password.js --list-machinists     # print all machinist accounts
 *   node scripts/reset-user-password.js --hash-only <password> # print bcrypt hash for manual SQL
 *
 * Loads .env.local (if present) then .env for the DB connection.
 */

const bcrypt = require("bcryptjs");
const mysql = require("mysql2/promise");
const path = require("path");
const fs = require("fs");

const envLocal = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envLocal)) {
  require("dotenv").config({ path: envLocal });
}
require("dotenv").config();

function connect() {
  return mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || "",
    database: process.env.DB_NAME || "mrp_db",
  });
}

async function run() {
  const arg = process.argv[2];
  const newPassword = process.argv[3];

  if (arg === "--hash-only") {
    if (!newPassword) {
      console.error("Usage: node scripts/reset-user-password.js --hash-only <password>");
      process.exit(1);
    }
    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(newPassword, salt);
    console.log(hash);
    return;
  }

  if (arg === "--list-machinists") {
    let connection;
    try {
      connection = await connect();
      const [rows] = await connection.query(
        "SELECT id, fullName, email, role FROM users WHERE role = 'machinist' ORDER BY id"
      );
      if (!rows.length) {
        console.log("No machinist accounts found.");
      } else {
        console.log(`Found ${rows.length} machinist account(s):`);
        for (const r of rows) {
          console.log(`  id=${r.id}  ${r.fullName || "(no name)"}  <${r.email}>`);
        }
      }
    } catch (err) {
      console.error("Error:", err.message);
      process.exit(1);
    } finally {
      if (connection) await connection.end();
    }
    return;
  }

  if (!arg || !newPassword) {
    console.error("Usage: node scripts/reset-user-password.js <email|userId> <newPassword>");
    console.error("       node scripts/reset-user-password.js --list-machinists");
    process.exit(1);
  }

  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(newPassword, salt);

  let connection;
  try {
    connection = await connect();

    const isId = /^\d+$/.test(arg);
    const [rows] = await connection.query(
      isId
        ? "SELECT id, fullName, email, role FROM users WHERE id = ?"
        : "SELECT id, fullName, email, role FROM users WHERE email = ?",
      [isId ? parseInt(arg, 10) : arg]
    );

    if (!rows.length) {
      console.error("User not found for:", arg);
      process.exit(1);
    }

    const user = rows[0];
    // Reset password and clear the "must change password" flag so it is usable immediately.
    await connection.query(
      "UPDATE users SET passwordHash = ?, must_change_password = 0 WHERE id = ?",
      [passwordHash, user.id]
    );

    console.log(
      `Password reset for: ${user.fullName || user.email} (${user.role}, id=${user.id}, ${user.email})`
    );
    console.log(`New password: ${newPassword}`);
  } catch (err) {
    console.error("Error:", err.message);
    process.exit(1);
  } finally {
    if (connection) await connection.end();
  }
}

run();
