/**
 * Add category column to machines table.
 * Usage: node scripts/add-machine-category-column.js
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
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'machines' AND COLUMN_NAME = 'category'`,
            [dbName]
        );

        if (cols.length > 0) {
            console.log("Category column already exists in machines table.");
        } else {
            await connection.query(
                `ALTER TABLE machines ADD COLUMN category ENUM('machine', 'process', 'subcontractor') NOT NULL DEFAULT 'machine'`
            );
            console.log("Added category column to machines table.");
        }

        // Also add JobScheduleAssignmentId to purchase_orders table if it doesn't exist
        const [poCols] = await connection.query(
            `SELECT COLUMN_NAME FROM information_schema.COLUMNS 
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'purchase_orders' AND COLUMN_NAME = 'job_schedule_assignment_id'`,
            [dbName]
        );
        if (poCols.length > 0) {
            console.log("job_schedule_assignment_id column already exists in purchase_orders table.");
        } else {
            await connection.query(
                `ALTER TABLE purchase_orders ADD COLUMN job_schedule_assignment_id INT NULL`
            );
            await connection.query(
                `ALTER TABLE purchase_orders ADD CONSTRAINT fk_po_job_schedule_assignment FOREIGN KEY (job_schedule_assignment_id) REFERENCES job_schedule_assignments(id) ON DELETE SET NULL`
            );
            console.log("Added job_schedule_assignment_id column mapping to purchase_orders table.");
        }

    } catch (err) {
        console.error("Error:", err.message);
        process.exit(1);
    } finally {
        if (connection) await connection.end();
    }
}
run();
