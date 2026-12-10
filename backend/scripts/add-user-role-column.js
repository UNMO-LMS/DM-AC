/**
 * Add role column to users table for RBAC.
 * Usage: node scripts/add-user-role-column.js
 * Or: npm run db:add-user-role
 */

const mysql = require("mysql2/promise");
require("dotenv").config();

async function run() {
  let connection;
  try {
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || "127.0.0.1",
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || "root",
      password: process.env.DB_PASS || "",
      database: process.env.DB_NAME || "mrp_db",
    });
    const dbName = process.env.DB_NAME || "mrp_db";
    const [cols] = await connection.query(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS 
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'`,
      [dbName]
    );
    if (cols.length > 0) {
      console.log("Role column already exists.");
      return;
    }
    await connection.query(
      `ALTER TABLE users ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'admin'`
    );
    console.log("Added role column to users table.");
  } catch (err) {
    console.error("Error:", err.message);
    process.exit(1);
  } finally {
    if (connection) await connection.end();
  }
}
run();
