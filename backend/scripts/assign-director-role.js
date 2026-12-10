/**
 * Assign director role to a user by email or ID.
 * Usage: node scripts/assign-director-role.js user@example.com
 *    or: node scripts/assign-director-role.js 1
 */

const mysql = require("mysql2/promise");
require("dotenv").config();

async function run() {
  const arg = process.argv[2];
  if (!arg) {
    console.error("Usage: node scripts/assign-director-role.js <email|userId>");
    process.exit(1);
  }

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
    await connection.query("UPDATE users SET role = ? WHERE id = ?", [
      "director",
      user.id,
    ]);
    console.log(
      `Assigned director role to: ${user.fullName || user.email} (id: ${user.id})`
    );
  } catch (err) {
    console.error("Error:", err.message);
    process.exit(1);
  } finally {
    if (connection) await connection.end();
  }
}
run();
