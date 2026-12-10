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

        await connection.query(
            `UPDATE machines SET category = 'process' WHERE name IN ('Debur', 'Inspection', 'Dispatch')`
        );
        console.log("Updated processes");

        // Also, anything named Heat Treatment, Plating, or Vendor should be subcontractor
        await connection.query(
            `UPDATE machines SET category = 'subcontractor' WHERE name IN ('Plating', 'Heat Treatment', 'Vendor')`
        );
        console.log("Updated subcontractors");

    } catch (err) {
        console.error("Error:", err.message);
        process.exit(1);
    } finally {
        if (connection) await connection.end();
    }
}
run();
