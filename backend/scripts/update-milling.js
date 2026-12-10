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
            `UPDATE machines SET category = 'machine' WHERE name = 'Milling'`
        );
        console.log("Updated Milling to machine");

    } catch (err) {
        console.error("Error:", err.message);
        process.exit(1);
    } finally {
        if (connection) await connection.end();
    }
}
run();
