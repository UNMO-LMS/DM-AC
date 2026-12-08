/**
 * Run only the AddAlsoMachinistAndRequests migration (adds also_machinist_approved_at
 * and machinist_requests table). Uses mysql2 with DB_* from .env (no TypeORM DataSource).
 *
 * Usage (from project root):
 *   node scripts/run-add-also-machinist-migration.js
 *
 * On server if .env is not loaded, pass env inline:
 *   DB_USER=xxx DB_PASS=xxx DB_NAME=xxx node scripts/run-add-also-machinist-migration.js
 */

const path = require("path");
const mysql = require("mysql2/promise");

// Load .env from project root so DB_* are set
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const MIGRATION_TIMESTAMP = 1772300000000;
const MIGRATION_NAME = "AddAlsoMachinistAndRequests1772300000000";

async function run() {
  const dbConfig = {
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || "",
    database: process.env.DB_NAME || "mrp_db",
  };

  if (!process.env.DB_USER || !process.env.DB_PASS) {
    console.error("DB_USER and DB_PASS must be set (in .env or environment).");
    process.exit(1);
  }

  const conn = await mysql.createConnection(dbConfig);

  try {
    // 1. Add column to users
    await conn.query(`
      ALTER TABLE \`users\`
      ADD COLUMN \`also_machinist_approved_at\` datetime NULL
    `);
    console.log("Added column users.also_machinist_approved_at");

    // 2. Create machinist_requests table
    await conn.query(`
      CREATE TABLE \`machinist_requests\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`user_id\` int NOT NULL,
        \`status\` varchar(20) DEFAULT 'pending',
        \`requested_machine_ids\` json DEFAULT NULL,
        \`pin_hash\` varchar(255) DEFAULT NULL,
        \`requested_at\` datetime DEFAULT CURRENT_TIMESTAMP,
        \`approved_at\` datetime DEFAULT NULL,
        \`approved_by_id\` int DEFAULT NULL,
        PRIMARY KEY (\`id\`)
      )
    `);
    console.log("Created table machinist_requests");

    // 3. Foreign keys
    await conn.query(`
      ALTER TABLE \`machinist_requests\`
      ADD CONSTRAINT \`FK_machinist_requests_user_id\`
      FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE
    `);
    await conn.query(`
      ALTER TABLE \`machinist_requests\`
      ADD CONSTRAINT \`FK_machinist_requests_approved_by_id\`
      FOREIGN KEY (\`approved_by_id\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL
    `);
    console.log("Added foreign keys");

    // 4. Ensure migrations table exists and record this migration
    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`migrations\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`timestamp\` bigint NOT NULL,
        \`name\` varchar(255) NOT NULL,
        PRIMARY KEY (\`id\`)
      )
    `);
    await conn.query(
      `INSERT INTO \`migrations\` (\`timestamp\`, \`name\`) VALUES (?, ?)`,
      [MIGRATION_TIMESTAMP, MIGRATION_NAME]
    );
    console.log("Migration " + MIGRATION_NAME + " completed and recorded.");
  } catch (err) {
    if (err.code === "ER_DUP_FIELDNAME") {
      console.log("Column also_machinist_approved_at already exists; recording migration only.");
      await conn.query(`
        CREATE TABLE IF NOT EXISTS \`migrations\` (
          \`id\` int NOT NULL AUTO_INCREMENT,
          \`timestamp\` bigint NOT NULL,
          \`name\` varchar(255) NOT NULL,
          PRIMARY KEY (\`id\`)
        )
      `);
      await conn.query(
        `INSERT IGNORE INTO \`migrations\` (\`timestamp\`, \`name\`) VALUES (?, ?)`,
        [MIGRATION_TIMESTAMP, MIGRATION_NAME]
      );
      return;
    }
    if (err.code === "ER_TABLE_EXISTS_ERROR" || err.code === "ER_TABLE_EXISTS") {
      console.log("Table machinist_requests already exists; recording migration only.");
      await conn.query(`
        CREATE TABLE IF NOT EXISTS \`migrations\` (
          \`id\` int NOT NULL AUTO_INCREMENT,
          \`timestamp\` bigint NOT NULL,
          \`name\` varchar(255) NOT NULL,
          PRIMARY KEY (\`id\`)
        )
      `);
      await conn.query(
        `INSERT IGNORE INTO \`migrations\` (\`timestamp\`, \`name\`) VALUES (?, ?)`,
        [MIGRATION_TIMESTAMP, MIGRATION_NAME]
      );
      return;
    }
    console.error("Migration failed:", err.message);
    throw err;
  } finally {
    await conn.end();
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
