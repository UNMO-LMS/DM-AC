/**
 * Add dueDate column to rfqs table.
 * Usage: node scripts/add-rfq-due-date-column.js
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
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'rfqs' AND COLUMN_NAME = 'dueDate'`,
      [dbName]
    );
    if (cols.length > 0) {
      console.log("dueDate column already exists.");
      return;
    }
    await connection.query(
      `ALTER TABLE rfqs ADD COLUMN dueDate VARCHAR(255) DEFAULT NULL`
    );
    console.log("Added dueDate column to rfqs table.");
  } catch (err) {
    console.error("Error:", err.message);
    process.exit(1);
  } finally {
    if (connection) await connection.end();
  }
}
run();
