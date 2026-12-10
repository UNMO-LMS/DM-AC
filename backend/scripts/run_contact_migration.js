const mysql = require("mysql2/promise");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

async function runContactMigration() {
	let connection;

	try {
		const migrationFile = "020_add_vendor_point_of_contact.sql";
		const sqlFile = path.join(__dirname, "../database/migrations", migrationFile);

		console.log(`\n🚀 Running migration: ${migrationFile}\n`);

		if (!fs.existsSync(sqlFile)) {
			throw new Error(`SQL file not found: ${sqlFile}`);
		}

		connection = await mysql.createConnection({
			host: process.env.DB_HOST || "localhost",
			port: Number(process.env.DB_PORT) || 3306,
			user: process.env.DB_USER || "root",
			password: process.env.DB_PASS || "",
			database: process.env.DB_NAME || "mrp_db",
			multipleStatements: true,
		});

		console.log("✅ Connected to database:", process.env.DB_NAME || "mrp_db");

		const sql = fs.readFileSync(sqlFile, "utf8");
		console.log("📄 SQL file loaded");
		console.log(`   SQL length: ${sql.length} characters\n`);

		console.log("🔄 Executing migration...\n");

		try {
			await connection.query(sql);
			console.log("✅ Migration executed successfully!\n");
		} catch (err) {
			if (
				err.message &&
				(err.message.includes("already exists") ||
					err.message.includes("Duplicate column"))
			) {
				console.log("⚠️  Migration already applied (column exists)\n");
			} else {
				console.error("❌ SQL Execution Error:");
				console.error("   Message:", err.message);
				console.error("   Code:", err.code);
				throw err;
			}
		}
	} catch (error) {
		console.error("\n❌ Migration failed!");
		console.error("Error:", error.message);
		process.exit(1);
	} finally {
		if (connection) {
			await connection.end();
			console.log("✅ Database connection closed\n");
		}
	}
}

runContactMigration();
