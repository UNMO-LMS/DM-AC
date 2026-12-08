/**
 * Set PIN for an existing user (director, admin, or machinist).
 * PIN must be 4–6 digits. Stored as bcrypt hash in users.pin_hash.
 *
 * Usage: node scripts/set-user-pin.js <email|userId> <PIN>
 * Example: node scripts/set-user-pin.js director@example.com 1234
 * Example: node scripts/set-user-pin.js 1 5678
 *
 * Loads .env.local then .env for DB and uses same bcrypt as the app.
 */

const bcrypt = require("bcryptjs");
const mysql = require("mysql2/promise");
const path = require("path");
const fs = require("fs");

// Load .env.local first so it overrides .env
const envLocal = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envLocal)) {
  require("dotenv").config({ path: envLocal });
}
require("dotenv").config();

async function run() {
  const arg = process.argv[2];
  const pin = process.argv[3];
  const hashOnly = arg === "--hash-only";

  if (hashOnly) {
    const pinForHash = pin;
    if (!pinForHash || !/^\d{4,6}$/.test(pinForHash)) {
      console.error("Usage: node scripts/set-user-pin.js --hash-only <PIN>");
      console.error("  PIN must be 4–6 digits. Prints bcrypt hash for use in SQL.");
      process.exit(1);
    }
    const pinHash = await bcrypt.hash(pinForHash, 10);
    console.log("Use this in SQL (replace single quotes if needed):");
    console.log(pinHash);
    return;
  }

  if (!arg || !pin) {
    console.error("Usage: node scripts/set-user-pin.js <email|userId> <PIN>");
    console.error("  PIN must be 4–6 digits. Example: node scripts/set-user-pin.js director@example.com 1234");
    console.error("  To only get hash for SQL: node scripts/set-user-pin.js --hash-only 1234");
    process.exit(1);
  }

  if (!/^\d{4,6}$/.test(pin)) {
    console.error("PIN must be 4–6 digits.");
    process.exit(1);
  }

  const pinHash = await bcrypt.hash(pin, 10);

  let connection;
  try {
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || "127.0.0.1",
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || "root",
      password: process.env.DB_PASS || "",
      database: process.env.DB_NAME || "mrp_db",
    });

    const isId = /^\d+$/.test(arg);
    const [rows] = await connection.query(
      isId
        ? "SELECT id, fullName, email, role FROM users WHERE id = ?"
        : "SELECT id, fullName, email, role FROM users WHERE email = ?",
      [isId ? parseInt(arg, 10) : arg]
    );

    if (!rows.length) {
      console.error("User not found.");
      process.exit(1);
    }

    const user = rows[0];
    await connection.query("UPDATE users SET pin_hash = ? WHERE id = ?", [pinHash, user.id]);

    console.log("PIN set successfully for:", user.fullName || user.email, `(${user.role}, id=${user.id})`);
    console.log("They can now use this PIN on the clock-in portal.");
  } catch (err) {
    console.error("Error:", err.message);
    process.exit(1);
  } finally {
    if (connection) await connection.end();
  }
}

run();
